import { type ReactNode, useEffect, useRef } from "react";

import { basePath } from "../../shared/routes.js";
import { Button } from "../ui/button.js";
import { IconButton } from "../ui/icon-button.js";
import {
  IconDownload,
  IconEye,
  IconEyeOff,
  IconKeyboard,
  IconRedo,
  IconUndo,
} from "../ui/icons.js";
import { Popover } from "../ui/popover.js";
import bar from "./bar.module.css";
import { canUseShortcut } from "./editor-controls.js";
import type { useOutput } from "./obs/use-output.js";
import { ProjectMenu } from "./project-menu.js";
import type { Workspace } from "./session.js";
import s from "./toolbar.module.css";
import type { Studio } from "./use-studio.js";

interface ToolbarProps {
  studio: Studio;
  workspace: Workspace;
  output: ReturnType<typeof useOutput>;
  preview: boolean;
  onTogglePreview: () => void;
}

export function useUndo(
  { canUndo, canRedo, step, cutout, showCutout }: Studio,
  output: ToolbarProps["output"],
) {
  const { session } = output;
  const sceneName = (id: number) => session.scenes[id]?.name;

  function history(redo = false) {
    if (cutout?.draft) {
      if (redo) return;
      showCutout({ ...cutout, draft: cutout.draft.slice(0, -1) });
      return;
    }

    const available = redo ? canRedo : canUndo;
    if (!available) return;

    const next = step(redo);

    if (next !== undefined && next !== output.scene)
      session.notify(`${redo ? "Redo" : "Undo"} · ${sceneName(next)}`);
  }

  const latest = useRef(history);
  latest.current = history;

  useEffect(() => {
    function keys(e: KeyboardEvent) {
      const key = e.key.toLowerCase();
      const isUndo = key === "z";
      const isRedoY = key === "y" && !e.shiftKey && e.ctrlKey && !e.metaKey;
      if (!(e.metaKey || e.ctrlKey) || e.altKey || (!isUndo && !isRedoY)) return;
      if (!canUseShortcut(e, "history")) return;

      e.preventDefault();
      latest.current(isRedoY || e.shiftKey);
    }

    document.addEventListener("keydown", keys);

    return () => document.removeEventListener("keydown", keys);
  }, []);

  return history;
}

function HistoryButtons({ studio, output }: Pick<ToolbarProps, "studio" | "output">) {
  const history = useUndo(studio, output);

  const { canUndo, canRedo, undoTitle } = studio;

  return (
    <>
      <IconButton
        quiet
        title={undoTitle}
        aria-label="Undo"
        disabled={studio.cutout?.draft ? !studio.cutout.draft.length : !canUndo}
        onClick={() => history(false)}
      >
        <IconUndo />
      </IconButton>
      <IconButton
        quiet
        title="Redo"
        disabled={!!studio.cutout?.draft || !canRedo}
        onClick={() => history(true)}
      >
        <IconRedo />
      </IconButton>
    </>
  );
}

export function Toolbar({ studio, workspace, output, preview, onTogglePreview }: ToolbarProps) {
  const { open, issue } = studio;
  const download = () => open("export");

  return (
    <header className={s.header}>
      <a className={s.logo} href={basePath()} translate="no" aria-label="tinsl home">
        <span aria-hidden="true">✦</span>tinsl
      </a>

      <ProjectMenu studio={studio} output={output} workspace={workspace} />

      <div className={s.commands}>
        <Button
          quiet
          variant={preview ? "selected" : "neutral"}
          className={s.previewToggle}
          aria-pressed={preview}
          title={preview ? "Hide canvas preview" : "Show canvas preview"}
          onClick={onTogglePreview}
        >
          {preview ? <IconEye size={15} /> : <IconEyeOff size={15} />}
          <span>Preview</span>
        </Button>
        <HistoryButtons studio={studio} output={output} />
        {(issue || output.issue) && <span role="alert">Changes not saved</span>}

        <Button
          aria-label="Export HTML"
          title={output.visible ? "Export standalone HTML file" : "Add a decoration to export"}
          className={s.export}
          disabled={!output.visible}
          onClick={download}
        >
          <IconDownload />
          <span>
            Export<span className={s.extension}> HTML</span>
          </span>
        </Button>
      </div>
    </header>
  );
}

function Compare({ compare }: { compare: (active: boolean) => void }) {
  useEffect(() => () => compare(false), [compare]);

  return (
    <Button
      quiet
      aria-label="Compare"
      title="Hold to view applied decorations"
      className={s.compare}
      onPointerDown={(event) => {
        if (event.button !== 0) return;

        event.currentTarget.setPointerCapture(event.pointerId);
        compare(true);
      }}
      onLostPointerCapture={() => compare(false)}
      onBlur={() => compare(false)}
      onKeyDown={(event) => {
        if (event.key === " " || event.key === "Enter") compare(true);
        if (event.key === "Escape") compare(false);
      }}
      onKeyUp={() => compare(false)}
    >
      <IconEye size={16} />
      <span>Compare</span>
    </Button>
  );
}

export function PreviewTools({
  children,
  manual,
  replay,
  compare,
}: {
  children?: ReactNode;
  manual: boolean;
  replay: () => void;
  compare?: (active: boolean) => void;
}) {
  return (
    <footer className={bar.footer}>
      {children}
      <div className={s.actions}>
        {compare && <Compare compare={compare} />}

        <Popover
          triggerIcon
          triggerQuiet
          trigger={<IconKeyboard />}
          triggerLabel="Shortcuts"
          focusOptions
        >
          {(close) => (
            <>
              <div className={s.shortcutList}>
                <section className={s.shortcutGroup}>
                  <h3>General</h3>
                  <dl className={s.shortcuts}>
                    <dt>Undo / Redo</dt>
                    <dd>Ctrl/⌘ + Z / ⇧ Z</dd>
                    <dt>Delete selected</dt>
                    <dd>Backspace / Del</dd>
                    <dt>Exit / cancel</dt>
                    <dd>Esc</dd>
                    <dt>Cycle preview</dt>
                    <dd>Tab / Shift + Tab</dd>
                  </dl>
                </section>
                <section className={s.shortcutGroup}>
                  <h3>Canvas</h3>
                  <dl className={s.shortcuts}>
                    <dt>Keep proportions</dt>
                    <dd>Shift + resize</dd>
                    <dt>Resize from center</dt>
                    <dd>Alt + resize</dd>
                    <dt>{manual ? "Next decoration" : "Next layer"}</dt>
                    <dd>Click again</dd>
                    <dt>{manual ? "Decorations here" : "Layers here"}</dt>
                    <dd>Right-click</dd>
                    {manual ? (
                      <>
                        <dt>Zoom</dt>
                        <dd>Ctrl/⌘ + scroll, + / - / 0</dd>
                        <dt>Pan</dt>
                        <dd>Space + drag</dd>
                      </>
                    ) : (
                      <>
                        <dt>Zoom</dt>
                        <dd>Ctrl/⌘ + scroll, + / - / 0</dd>
                      </>
                    )}
                  </dl>
                </section>
                <section className={s.shortcutGroup}>
                  <h3>Contour &amp; segments</h3>
                  <dl className={s.shortcuts}>
                    <dt>Edit contour</dt>
                    <dd>C / double-click shape</dd>
                    <dt>Edit point</dt>
                    <dd>Click point</dd>
                    <dt>Select points</dt>
                    <dd>Shift + click</dd>
                    <dt>Sharp / rounded</dt>
                    <dd>Double-click point</dd>
                    <dt>Add point</dt>
                    <dd>Drag midpoint</dd>
                    <dt>Remove point</dt>
                    <dd>Right-click / Backspace</dd>
                    <dt>Ignore snapping</dt>
                    <dd>Alt + drag point</dd>
                    {manual && (
                      <>
                        <dt>Extend path</dt>
                        <dd>Shift + click empty space</dd>
                      </>
                    )}
                    <dt>Select a segment</dt>
                    <dd>Click segment</dd>
                    <dt>Select segments</dt>
                    <dd>Shift + click segment</dd>
                  </dl>
                </section>
              </div>
              <button
                className={s.replay}
                type="button"
                onClick={() => {
                  close();
                  replay();
                }}
              >
                Show tips
              </button>
            </>
          )}
        </Popover>
      </div>
    </footer>
  );
}
