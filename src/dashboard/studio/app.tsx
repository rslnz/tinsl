import { type CSSProperties, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { batchKey } from "../../shared/scene/output.js";
import type { Placement, Source } from "../../shared/scene/scene.js";
import { NavigationContext, useNavigationField } from "../state/navigation.js";
import { Button } from "../ui/button.js";
import { IconTrash } from "../ui/icons.js";
import { Actions, Modal } from "../ui/modal.js";
import { ScreenActive } from "../ui/screen.js";
import { Hints, useHints } from "./canvas/first-run.js";
import { Stage } from "./canvas/stage.js";
import type { WidgetView } from "./canvas/zoom.js";
import { Notices, useDeleteKey } from "./editor-controls.js";
import { useCorners } from "./inspector/corner-tools.js";
import { Inspector } from "./inspector/inspector.js";
import { Transfer } from "./inspector/panels.js";
import { useOutput } from "./obs/use-output.js";
import { BackupDialog } from "./persistence/backup-dialog.js";
import { Export } from "./persistence/export.js";
import { empty } from "./persistence/storage.js";
import type { Session, Workspace } from "./session.js";
import { CanvasTransfer, useCommitTransfer } from "./sidebar/canvas-transfer.js";
import { ActiveWidgetSize, DeleteWidget } from "./sidebar/widget-picker.js";
import { SourcePanel } from "./sidebar/workspace.js";
import s from "./studio.module.css";
import { Toolbar } from "./toolbar.js";
import { initialDocument, type WorkspaceHistory } from "./use-history.js";
import { type Studio, useStudio } from "./use-studio.js";

interface EditorProps {
  workspace: Workspace;
  session: Session;
}

interface WorkspaceProps extends EditorProps {
  studio: Studio;
  output: ReturnType<typeof useOutput>;
}

const small = "(max-width: 420px), (max-width: 619px) and (max-height: 519px)";

function usePanels(studio: Studio) {
  const { item, selection, navigation, historyRevision, scene } = studio;
  const corners = useCorners(studio);
  const [layers, setLayers] = useState(true);
  const [showPreview, setShowPreview] = useState(() => !window.matchMedia(small).matches);
  const previous = useRef({ id: item?.id, historyRevision, scene });
  const [outputSize, setOutputSize] =
    useState<import("../../shared/geometry/obs-geometry.js").Video>();

  useLayoutEffect(() => {
    const media = window.matchMedia(small);
    const sync = () => setShowPreview(!media.matches);
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  const id = item?.id;
  const exists = useEffectEvent((key: string) =>
    studio.items.some((entry) => entry.id === key && entry.style),
  );

  useLayoutEffect(() => {
    const last = previous.current;
    previous.current = { id, historyRevision, scene };
    if (!id) {
      setLayers(true);
      return;
    }

    // Undo and automatic selection after removal must not open a different inspector.
    if (last.historyRevision !== historyRevision) return;
    if (last.scene === scene && last.id && last.id !== id && !exists(last.id)) return;

    if (id !== last.id || selection) setLayers(false);
  }, [id, selection, historyRevision, scene]);

  const showLayers = layers || !studio.style;
  useNavigationField(
    "sidebar",
    showLayers ? "layers" : "inspector",
    (saved) => {
      setLayers(saved !== "inspector" || !studio.style);
    },
    navigation,
  );
  useNavigationField(
    "preview",
    String(showPreview),
    (saved) => {
      setShowPreview(saved === "true");
    },
    navigation,
  );

  return {
    layers: showLayers,
    setLayers,
    showPreview,
    setShowPreview,
    corners,
    outputSize,
    setOutputSize,
  };
}

export function Editor({
  workspace,
  session,
  history,
}: EditorProps & { history: WorkspaceHistory }) {
  const studio = useStudio(session, history);

  const output = useOutput(studio.scene, studio.project, studio.edited, session);

  const panels = usePanels(studio);
  const isolation = useIsolation(studio.layout, studio.item, studio.anchor, studio.scene);
  useDeleteKey(studio, panels.corners);
  useCommitTransfer(workspace, session, studio, output);
  const size = studio.layout?.size;

  function interactWithWidget(event: { target: EventTarget }) {
    if (workspace !== "manual" || !(event.target instanceof Element)) return;
    if (event.target.closest(`.${s.sourceList}, .${s.right}, .${s.middle}, [data-screen]`))
      session.cancelResume();
  }

  return (
    <NavigationContext.Provider value={studio.navigation}>
      <main
        style={
          { "--scene-ratio": size ? size.width / size.height : session.ratio } as CSSProperties
        }
        className={s.shell}
        onPointerDownCapture={interactWithWidget}
        onClickCapture={interactWithWidget}
        onInputCapture={interactWithWidget}
        data-layers={panels.layers}
        data-preview={panels.showPreview}
      >
        <Toolbar
          studio={studio}
          workspace={workspace}
          output={output}
          preview={panels.showPreview}
          onTogglePreview={() => panels.setShowPreview((v) => !v)}
        />

        <ActiveWidgetSize.Provider value={panels.outputSize}>
          <ScreenActive.Provider value={panels.layers}>
            <SourcePanel output={output} studio={studio} inspect={() => panels.setLayers(false)} />
          </ScreenActive.Provider>
        </ActiveWidgetSize.Provider>
        <Canvas
          studio={studio}
          session={session}
          workspace={workspace}
          output={output}
          panels={panels}
          isolation={isolation}
        />

        <ScreenActive.Provider value={!panels.layers}>
          <Inspector
            key={studio.item?.id}
            studio={studio}
            corners={panels.corners}
            onBack={() => panels.setLayers(true)}
          />
        </ScreenActive.Provider>
        <Notices notice={session.notice}>{studio.message}</Notices>
        {session.transfer && !session.transfer.commit && (
          <CanvasTransfer name={session.transfer.name} session={session} />
        )}
        {session.widgets.operation === "delete" && <DeleteWidget widgets={session.widgets} />}
        <EditorDialog studio={studio} session={session} workspace={workspace} output={output} />
      </main>
    </NavigationContext.Provider>
  );
}

type Panels = ReturnType<typeof usePanels>;

function publishedPreview(output: ReturnType<typeof useOutput>) {
  const { applied } = output;
  if (!applied || applied.hidden) return empty;
  if (!applied.muted) return applied.project;

  return {
    ...applied.project,
    items: applied.project.items.filter((item) => !applied.muted?.includes(batchKey(item))),
  };
}

function useIsolation(
  layout: Studio["layout"],
  item: Placement | undefined,
  anchor: Source | undefined,
  scene: number,
) {
  const [isolatedScene, setIsolatedScene] = useState<number | null>(null);
  const focusSource = !layout ? (item?.target ?? anchor) : undefined;
  const canIsolate = Boolean(focusSource && focusSource.id !== "screen");
  const active = isolatedScene === scene && canIsolate;

  return {
    canIsolate,
    isolatedSource: active ? focusSource : undefined,
    toggle: () => setIsolatedScene((prev) => (prev === scene ? null : scene)),
  };
}

function Canvas({
  studio,
  workspace,
  session,
  output,
  panels,
  isolation,
}: WorkspaceProps & { panels: Panels; isolation: ReturnType<typeof useIsolation> }) {
  const { cancel, anchor, item, items, scene, styles, modal } = studio;

  const { layout } = studio;
  const size = layout?.size ?? studio.canvasSize;
  const tips = useHints();
  const obsView = useRef<WidgetView>({ zoom: "fit", x: 0, y: 0 });

  const [comparing, compare] = useState(false);
  const blocking = Boolean(modal || session.dialog || session.transfer);
  const canCompare = output.connected && !output.auto && output.changes.includes(scene);

  return (
    <section className={s.middle}>
      <Stage
        studio={studio}
        key={scene}
        comparison={canCompare && comparing ? publishedPreview(output) : undefined}
        editPath={studio.editPath}
        corners={panels.corners}
        onOutputSize={panels.setOutputSize}
        onSelect={studio.focus}
        scene={scene}
        size={size}
        layout={layout}
        crop={layout?.crop}
        view={layout ? session.widgets.current?.view : obsView.current}
        compare={canCompare ? compare : undefined}
        isolatedSource={isolation.isolatedSource}
        canIsolate={isolation.canIsolate}
        onToggleIsolate={isolation.toggle}
        replay={tips.replay}
        cancel={cancel}
        items={items}
        styles={styles}
        selected={item}
        anchor={anchor}
        onPick={studio.pick}
      />

      {tips.show && !blocking && (
        <Hints dismiss={tips.dismiss} workspace={workspace} connected={output.connected} />
      )}
    </section>
  );
}

function EditorDialog({ studio, session, workspace, output }: WorkspaceProps) {
  const { modal, open, scene, items, styles, item, style } = studio;
  const close = () => open(null);
  if (!modal) return null;

  if (typeof modal === "object")
    return (
      <BackupDialog
        output={output}
        backup={modal.backup}
        studio={studio}
        session={session}
        workspace={workspace}
        close={close}
      />
    );

  if (modal === "export")
    return (
      <Export
        video={studio.canvasSize}
        standalone={studio.layout && { ...studio.layout, name: session.widgets.name }}
        onCrop={
          studio.layout
            ? (crop) => studio.layout && studio.configure({ ...studio.layout, crop })
            : undefined
        }
        scene={scene}
        items={items}
        styles={styles}
        close={close}
      />
    );

  function reset() {
    studio.cancel();
    studio.update(initialDocument(workspace, session.program));
  }

  return (
    <Modal title={modal === "transfer" ? "Copy to scenes" : "Clear canvas"} close={close}>
      {modal === "transfer" && item && style && (
        <Transfer close={close} item={item} done={studio.copy} />
      )}
      {modal === "reset" && (
        <>
          <p>Remove all decorations from this widget?</p>
          <Actions cancel={close}>
            <Button data-confirm-danger onClick={reset}>
              <IconTrash size={15} /> Clear canvas
            </Button>
          </Actions>
        </>
      )}
    </Modal>
  );
}
