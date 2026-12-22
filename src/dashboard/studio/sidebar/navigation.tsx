import { type CSSProperties, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { blank } from "../../../shared/scene/scene.js";
import { IconDownload, IconLayers, IconMore } from "../../ui/icons.js";
import { Popover } from "../../ui/popover.js";
import { Action } from "../action.js";
import { SceneView } from "../canvas/sources.js";
import j from "../journey.module.css";
import { ConnectionMenu, SceneWarning } from "../obs/publish.js";
import pub from "../obs/publish.module.css";
import type { State } from "../obs/use-output.js";
import { exportScene } from "../persistence/quick-export.js";
import { SceneContext } from "../scene-context.js";
import type { Session } from "../session.js";
import s from "../studio.module.css";

interface Props {
  output: State;
  scene: number;
  go: (scene: number) => void;
}

function Thumbnail({ scene }: { scene: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [visible, show] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;

    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      show(true);
      observer.disconnect();
    });
    observer.observe(node);

    return () => observer.disconnect();
  }, []);

  return (
    <span ref={ref} className={s.thumbnail} aria-hidden="true">
      {visible && <SceneView scene={scene} />}
    </span>
  );
}

function WidgetsEntry({ session }: { session: Session }) {
  const inWidgets = session.screen === "manual";

  function chooseWidgets() {
    if (!session.go("manual")) return;
    if (!session.widgets.list.length) session.widgets.add();
  }

  return (
    <button
      type="button"
      className={pub.widgetsRow}
      aria-label="Widgets"
      aria-pressed={inWidgets}
      onClick={chooseWidgets}
    >
      <span className={pub.widgetsThumb} aria-hidden="true">
        <IconLayers size={15} />
      </span>
      <span className={s.sceneName}>Widgets</span>
    </button>
  );
}

function SceneList({ output, scene, go }: Props) {
  const { session, changes } = output;
  const { obsScenes, program, sidebar, onAir } = session;
  const list = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (scene === blank) return;

    const key = sidebar.requestedScene.current;
    sidebar.requestedScene.current = undefined;
    const index = obsScenes.findIndex((item) => item.key === key);
    if (index >= 0 && index !== scene) go(index);
  }, [scene, go, sidebar, obsScenes]);

  useEffect(() => {
    if (scene >= 0) list.current?.children[scene]?.scrollIntoView({ block: "nearest" });
  }, [scene]);

  function choose(index: number) {
    if (scene !== blank) {
      if (index !== scene) go(index);
      return;
    }

    sidebar.requestedScene.current = obsScenes[index]?.key;
    session.go("obs");
  }

  const obsSceneContext = useMemo(
    () => ({ scenes: obsScenes, program, scope: session.scope }),
    [obsScenes, program, session.scope],
  );
  const inWidgets = session.screen === "manual";

  return (
    <SceneContext.Provider value={obsSceneContext}>
      <div ref={list} className={s.sceneOptions}>
        {obsScenes.map((entry, i) => (
          <div className={s.sceneRow} key={entry.key}>
            <button
              type="button"
              aria-label={`Scene: ${entry.name}`}
              aria-pressed={!inWidgets && i === scene}
              onClick={() => choose(i)}
            >
              <Thumbnail scene={i} />
              <span className={s.sceneName}>{entry.name}</span>
              {changes.includes(i) && (
                <span className={s.changed} title="Unapplied changes">
                  ●
                </span>
              )}
              {onAir && i === program && <small className={j.live}>On air</small>}
            </button>
            <SceneWarning session={session} name={entry.name} />
            <Popover
              triggerIcon
              triggerQuiet
              trigger={<IconMore size={15} />}
              screenKey={`scene:${entry.key}`}
              triggerLabel={`Options for ${entry.name}`}
              focusOptions
            >
              {(close) => (
                <Action
                  icon={<IconDownload />}
                  onClick={() => {
                    close();
                    exportScene(session, i);
                  }}
                >
                  Export JSON
                </Action>
              )}
            </Popover>
          </div>
        ))}
      </div>
    </SceneContext.Provider>
  );
}

function panelHeight(divider: HTMLInputElement) {
  return divider.previousElementSibling?.getBoundingClientRect().height ?? 0;
}

function useDividerBounds() {
  const ref = useRef<HTMLInputElement>(null);
  const [bounds, setBounds] = useState({ height: 0, max: 0 });

  useLayoutEffect(() => {
    const divider = ref.current;
    const panel = divider?.parentElement;
    const head = divider?.previousElementSibling;
    if (!divider || !panel || !(head instanceof HTMLElement)) return;

    const observer = new ResizeObserver(() => {
      const style = getComputedStyle(panel);
      const padding = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
      const available = panel.clientHeight - padding;
      // Keep the source heading and one row reachable below the divider.
      const footer = panel.querySelector("footer")?.offsetHeight ?? 0;
      const reserved =
        divider.offsetHeight + footer + 2 * parseFloat(style.getPropertyValue("--row-height"));
      const max = Math.max(32, Math.floor(Math.min(available * 0.76, available - reserved)));
      head.style.setProperty("--nav-limit", `${max}px`);
      setBounds({ height: panelHeight(divider), max });
    });
    observer.observe(panel);
    observer.observe(head);

    return () => observer.disconnect();
  }, []);

  return { ref, bounds };
}

function Divider({ sidebar }: Pick<Session, "sidebar">) {
  const { ref, bounds } = useDividerBounds();
  const drag = useRef<{ y: number; height: number } | null>(null);

  function clamp(height: number) {
    return Math.max(32, Math.min(bounds.max, height));
  }

  return (
    <input
      ref={ref}
      type="range"
      className={s.divider}
      aria-label="Navigation height"
      aria-orientation="vertical"
      min={32}
      max={Math.max(32, bounds.max)}
      value={bounds.height}
      onChange={(event) => sidebar.resize(event.target.valueAsNumber)}
      onPointerDown={(event) => {
        if (event.button !== 0 || !event.isPrimary) return;
        event.preventDefault();

        drag.current = { y: event.clientY, height: panelHeight(event.currentTarget) };
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={(event) => {
        const start = drag.current;
        if (!start || !event.currentTarget.hasPointerCapture(event.pointerId)) return;

        sidebar.previewHeight(clamp(start.height + (event.clientY - start.y)));
      }}
      onLostPointerCapture={(event) => {
        const height = panelHeight(event.currentTarget);
        if (drag.current && height !== drag.current.height) sidebar.resize(height);

        drag.current = null;
      }}
      onKeyDown={(event) => {
        if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
        event.preventDefault();

        const delta = event.key === "ArrowUp" ? -8 : 8;
        sidebar.resize(clamp(panelHeight(event.currentTarget) + delta));
      }}
      onDoubleClick={() => sidebar.resize(undefined)}
    />
  );
}

export function Navigation(props: Props) {
  const { session } = props.output;
  const { sidebar, obsScenes } = session;
  const height = sidebar.height ? `${sidebar.height}px` : undefined;
  const video = session.video;
  const ratio = video ? video.width / video.height : 16 / 9;

  return (
    <>
      <div
        className={session.connected ? s.sidebarHead : pub.connectHead}
        style={{ "--nav-height": height, "--obs-ratio": ratio } as CSSProperties}
      >
        {session.connected && <WidgetsEntry session={session} />}
        <ConnectionMenu state={props.output} />
        {session.connected && obsScenes.length > 0 && <SceneList {...props} />}
      </div>
      {session.connected && <Divider sidebar={sidebar} />}
    </>
  );
}
