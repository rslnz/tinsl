import {
  custom,
  H,
  type Placement,
  type Project,
  type Source,
  screen,
  sourceKey,
  sourceName,
  W,
} from "../../../shared/scene/scene.js";
import { IconButton } from "../../ui/icon-button.js";
import {
  IconDuplicate,
  IconExpand,
  IconEye,
  IconEyeOff,
  IconFrame,
  IconImage,
  IconLayers,
  IconSmoothCurve,
  IconTrash,
  IconVideo,
} from "../../ui/icons.js";
import { MenuButton, popoverStyles as menu } from "../../ui/popover.js";
import { Action } from "../action.js";
import { sourceSummaries } from "../layer-summary.js";
import { useScenes } from "../scene-context.js";
import type { Session } from "../session.js";
import { sourceProject } from "../widget-copy.js";
import s from "./source-tree.module.css";

const sourceIcons: Record<string, typeof IconFrame> = {
  screen: IconExpand,
  video_capture_device: IconVideo,
  av_capture_input: IconVideo,
  image_source: IconImage,
  browser_source: IconLayers,
  path: IconSmoothCurve,
};

export function availableSources(sources: Source[], items: Placement[]) {
  const free = [
    ...new Map(
      items.filter((p) => custom(p.target)).map((p) => [sourceKey(p.target), p.target] as const),
    ).values(),
  ];
  return [screen, ...sources, ...free];
}

interface SourceRowData {
  src: Source;
  label: string;
  count: number;
  hidden: boolean;
  toggleDisabled: boolean;
  selected: boolean;
}

function SourceRow({
  row,
  onSelect,
  onToggle,
  onSave,
  onRemove,
}: {
  row: SourceRowData;
  onSelect: () => void;
  onToggle?: () => void;
  onSave?: () => void;
  onRemove?: () => void;
}) {
  const { src, label, count, hidden, toggleDisabled, selected } = row;
  const key = sourceKey(src);
  const Icon = sourceIcons[src.kind ?? src.id] ?? IconFrame;

  return (
    <div className={s.effect} data-active={selected} data-hidden={hidden}>
      <button type="button" className={s.name} aria-pressed={selected} onClick={onSelect}>
        <Icon size={14} />
        <span>{label}</span>
        {count > 0 && <small>{count}</small>}
      </button>
      {(count > 0 || hidden) && onToggle && (
        <IconButton
          quiet
          data-visibility="true"
          disabled={toggleDisabled}
          title={
            toggleDisabled
              ? "Hidden in OBS"
              : hidden
                ? `Show ${label} decorations`
                : `Hide ${label} decorations`
          }
          onClick={onToggle}
        >
          {hidden ? <IconEyeOff size={14} /> : <IconEye size={14} />}
        </IconButton>
      )}
      {(onSave || onRemove) && (
        <MenuButton
          screenKey={`source:${key}`}
          label={`Options for ${label}`}
          title="Source options"
        >
          {(close) => (
            <div className={s.menu}>
              {onSave && (
                <Action
                  icon={<IconDuplicate size={15} />}
                  onClick={() => {
                    close();
                    onSave();
                  }}
                >
                  Save as widget
                </Action>
              )}
              {onSave && onRemove && <div className={menu.divider} />}
              {onRemove && (
                <Action
                  danger
                  icon={<IconTrash size={15} />}
                  onClick={() => {
                    close();
                    onRemove();
                  }}
                >
                  Delete
                </Action>
              )}
            </div>
          )}
        </MenuButton>
      )}
    </div>
  );
}

export function SourceList({
  scene,
  items,
  project,
  session,
  active,
  onSelect,
  onToggle,
  onRemove,
}: {
  scene: number;
  items: Placement[];
  project: Pick<Project, "styles" | "hiddenSources">;
  session: Session;
  active: Source;
  onSelect: (src: Source) => void;
  onToggle?: (src: Source, hidden: boolean) => void;
  onRemove?: (src: Source) => void;
}) {
  const sceneEntry = useScenes().scenes[scene];
  const sources = sceneEntry?.sources ?? [];
  const disabled = sceneEntry?.disabled;
  const all = availableSources(sources, items);
  const activeKey = sourceKey(active);
  const summary = sourceSummaries(items, scene, project);

  function saveAsWidget(src: Source) {
    const video = session.video;
    if (!video) return;

    try {
      const name = src.id === screen.id ? (session.scenes[scene]?.name ?? src.name) : src.name;
      const width = Math.max(1, Math.min(16384, Math.round((src.box[2] * video.width) / W)));
      const height = Math.max(1, Math.min(16384, Math.round((src.box[3] * video.height) / H)));
      const saved = sourceProject(items, project.styles, src, { width, height });
      if (!session.go("manual")) return;

      session.widgets.add({ project: saved, name, size: { width, height } });
    } catch {
      session.notify("Couldn’t save as widget");
    }
  }

  return (
    <div className={`${s.tree} ${s.sourceSection}`}>
      <h2>Sources</h2>
      {all.map((src) => {
        const key = sourceKey(src);
        const { count, hidden, toggleDisabled } = summary(src);
        const canSave = count > 0 && src.id !== "path" && Boolean(session.video);
        const canRemove = Boolean(onRemove && custom(src) && src.input && !disabled?.includes(key));

        return (
          <SourceRow
            key={key}
            row={{
              src,
              label: sourceName(src, scene),
              count,
              hidden,
              toggleDisabled,
              selected: key === activeKey,
            }}
            onSelect={() => onSelect(src)}
            onToggle={onToggle ? () => onToggle(src, !hidden) : undefined}
            onSave={canSave ? () => saveAsWidget(src) : undefined}
            onRemove={canRemove ? () => onRemove?.(src) : undefined}
          />
        );
      })}
    </div>
  );
}
