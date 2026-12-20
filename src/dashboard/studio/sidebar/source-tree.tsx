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
import {
  IconDuplicate,
  IconExpand,
  IconFrame,
  IconImage,
  IconLayers,
  IconMore,
  IconSmoothCurve,
  IconTrash,
  IconVideo,
} from "../../ui/icons.js";
import { popoverStyles as menu, Popover } from "../../ui/popover.js";
import { Action } from "../action.js";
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

export function SourceList({
  scene,
  items,
  styles,
  session,
  active,
  onSelect,
  onRemove,
}: {
  scene: number;
  items: Placement[];
  styles: Project["styles"];
  session: Session;
  active: Source;
  onSelect: (src: Source) => void;
  onRemove?: (src: Source) => void;
}) {
  const sceneEntry = useScenes().scenes[scene];
  const sources = sceneEntry?.sources ?? [];
  const disabled = sceneEntry?.disabled;
  const all = availableSources(sources, items);
  const activeKey = sourceKey(active);

  function saveAsWidget(src: Source) {
    const video = session.video;
    if (!video) return;

    try {
      const project = sourceProject(items, styles, src);
      if (!session.go("manual")) return;

      const name = src.id === screen.id ? (session.scenes[scene]?.name ?? src.name) : src.name;
      const width = Math.max(1, Math.round((src.box[2] * video.width) / W));
      const height = Math.max(1, Math.round((src.box[3] * video.height) / H));
      session.widgets.add({ project, name, size: { width, height } });
    } catch {
      session.notify("Couldn’t save as widget");
    }
  }

  return (
    <div className={`${s.tree} ${s.sourceSection}`}>
      <h2>Sources</h2>
      {all.map((src) => {
        const key = sourceKey(src);
        const count = items.filter((p) => sourceKey(p.target) === key).length;
        const selected = key === activeKey;
        const Icon = sourceIcons[src.kind ?? src.id] ?? IconFrame;
        const label = sourceName(src, scene);
        const canSave = count > 0 && src.id !== "path" && Boolean(session.video);
        const missing = custom(src) && !!src.input && !disabled?.includes(key);
        const canRemove = missing && Boolean(onRemove);

        return (
          <div key={key} className={s.effect} data-active={selected}>
            <button
              type="button"
              className={s.name}
              aria-pressed={selected}
              onClick={() => onSelect(src)}
            >
              <Icon size={14} />
              <span>{label}</span>
              {count > 0 && <small>{count}</small>}
            </button>
            {(canSave || canRemove) && (
              <Popover
                triggerIcon
                triggerQuiet
                trigger={<IconMore size={15} />}
                screenKey={`source:${key}`}
                triggerLabel={`Options for ${label}`}
                triggerTitle="Source options"
                focusOptions
              >
                {(close) => (
                  <div className={s.menu}>
                    {canSave && (
                      <Action
                        icon={<IconDuplicate size={15} />}
                        onClick={() => {
                          close();
                          saveAsWidget(src);
                        }}
                      >
                        Save as widget
                      </Action>
                    )}
                    {canSave && canRemove && <div className={menu.divider} />}
                    {canRemove && (
                      <Action
                        danger
                        icon={<IconTrash size={15} />}
                        onClick={() => {
                          close();
                          onRemove?.(src);
                        }}
                      >
                        Delete
                      </Action>
                    )}
                  </div>
                )}
              </Popover>
            )}
          </div>
        );
      })}
    </div>
  );
}
