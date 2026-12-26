import { Fragment, type ReactNode, useEffect, useEffectEvent } from "react";
import { basePath } from "../../shared/routes.js";
import { Button } from "../ui/button.js";
import { IconButton } from "../ui/icon-button.js";
import {
  IconEye,
  IconEyeOff,
  IconFeedback,
  IconGitHub,
  IconKeyboard,
  IconRedo,
  IconUndo,
} from "../ui/icons.js";
import { MenuButton } from "../ui/popover.js";
import { canUseShortcut } from "./editor-controls.js";
import type { useOutput } from "./obs/use-output.js";
import s from "./toolbar.module.css";
import type { Studio } from "./use-studio.js";

interface ToolbarProps {
  studio: Studio;
  output: ReturnType<typeof useOutput>;
  preview: boolean;
  onTogglePreview: () => void;
}

export function useUndo(
  {
    history: { canUndo, canRedo, step },
    cutout,
    showCutout,
  }: Pick<Studio, "history" | "cutout" | "showCutout">,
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

  const onKeyDown = useEffectEvent((e: KeyboardEvent) => {
    const key = e.key.toLowerCase();
    const isUndo = key === "z";
    const isRedoY = key === "y" && !e.shiftKey && e.ctrlKey && !e.metaKey;
    if (!(e.metaKey || e.ctrlKey) || e.altKey || (!isUndo && !isRedoY)) return;
    if (!canUseShortcut(e, "history")) return;

    e.preventDefault();
    history(isRedoY || e.shiftKey);
  });

  useEffect(() => {
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  return history;
}

function HistoryButtons({ studio, output }: Pick<ToolbarProps, "studio" | "output">) {
  const history = useUndo(studio, output);
  const { canUndo, canRedo, undoTitle } = studio.history;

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

export function StudioHeader({ children }: { children?: ReactNode }) {
  return (
    <header className={s.header}>
      <a className={s.logo} href={basePath()} translate="no" aria-label="tinsl home">
        <span aria-hidden="true">✦</span>tinsl
      </a>
      <div className={s.commands}>
        {children}
        <HeaderLinks />
      </div>
    </header>
  );
}

export function Toolbar({ studio, output, preview, onTogglePreview }: ToolbarProps) {
  const { issue } = studio;

  return (
    <StudioHeader>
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
      <span className={s.sep} aria-hidden="true" />
    </StudioHeader>
  );
}

function HeaderLinks() {
  return (
    <>
      <a
        href="https://forms.gle/9G3pxEXWYU4bFF5T8"
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Send feedback"
        title="Send feedback"
        className={s.headerLink}
      >
        <IconFeedback />
      </a>
      <a
        href="https://github.com/rslnz/tinsl"
        target="_blank"
        rel="noopener noreferrer"
        aria-label="GitHub"
        title="GitHub"
        className={s.headerLink}
      >
        <IconGitHub />
      </a>
    </>
  );
}

type ShortcutRow = readonly [label: string, keys: string];

function shortcutGroups(manual: boolean): ReadonlyArray<{ title: string; rows: ShortcutRow[] }> {
  const unit = manual ? "decoration" : "layer";
  return [
    {
      title: "General",
      rows: [
        ["Undo / Redo", "Ctrl/⌘ + Z / ⇧ Z"],
        ["Delete selected", "Backspace / Del"],
        ["Exit / cancel", "Esc"],
        ["Cycle preview", "Tab / Shift + Tab"],
      ],
    },
    {
      title: "Canvas",
      rows: [
        ["Keep proportions", "Shift + resize"],
        ["Resize from center", "Alt + resize"],
        [`Select / cycle ${unit}`, "Ctrl/⌘ + click"],
        [`Previous / next ${unit}`, "[ / ]"],
        [manual ? "Decorations here" : "Layers here", "Right-click"],
        ["Zoom", "Ctrl/⌘ + scroll, + / - / 0"],
        ...(manual ? ([["Pan", "Space + drag"]] as ShortcutRow[]) : []),
      ],
    },
    {
      title: "Contour & segments",
      rows: [
        ["Edit points", "C / double-click shape"],
        ["Edit segments", "S"],
        ["Edit cutouts", "M"],
        ["Edit point", "Click point"],
        ["Select points", "Shift + click"],
        ["Sharp / rounded", "Double-click point"],
        ["Add point", "Drag midpoint"],
        ["Remove point", "Right-click / Backspace"],
        ["Ignore snapping", "Alt + drag point"],
        ...(manual ? ([["Extend path", "Shift + click empty space"]] as ShortcutRow[]) : []),
        ["Select a segment", "Click segment"],
        ["Select segments", "Shift + click segment"],
      ],
    },
  ];
}

export function ShortcutsPopover({
  manual,
  replay,
  align = "left",
}: {
  manual: boolean;
  replay: () => void;
  align?: "left" | "right";
}) {
  return (
    <MenuButton align={align} icon={<IconKeyboard />} label="Shortcuts" focusOptions={false}>
      {(close) => (
        <>
          <div className={s.shortcutList}>
            {shortcutGroups(manual).map((group) => (
              <section key={group.title} className={s.shortcutGroup}>
                <h3>{group.title}</h3>
                <dl className={s.shortcuts}>
                  {group.rows.map(([label, keys]) => (
                    <Fragment key={label}>
                      <dt>{label}</dt>
                      <dd>{keys}</dd>
                    </Fragment>
                  ))}
                </dl>
              </section>
            ))}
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
    </MenuButton>
  );
}
