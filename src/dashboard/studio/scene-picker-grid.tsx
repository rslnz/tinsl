import type { Scene } from "../../shared/scene/scene.js";
import { IconBroadcast, IconEyeOff } from "../ui/icons.js";
import { LazySceneView } from "./canvas/sources.js";
import s from "./scene-picker-grid.module.css";

export { s as scenePickerStyles };

export function SceneTitle({
  name,
  changed,
  hidden,
  nameClass = s.name,
}: {
  name: string;
  changed: boolean;
  hidden?: boolean;
  nameClass?: string;
}) {
  return (
    <span className={s.sceneTitle}>
      <span className={nameClass}>{name}</span>
      {changed && <span className={s.changed} title="Unapplied changes" />}
      {hidden && <IconEyeOff size={12} />}
    </span>
  );
}

export function SceneThumb({
  index,
  size = "md",
  live = false,
  liveTitle = "Active scene in OBS",
}: {
  index: number;
  size?: "sm" | "md" | "lg";
  live?: boolean;
  liveTitle?: string;
}) {
  return (
    <span className={s.thumb} data-size={size} aria-hidden="true">
      <LazySceneView scene={index} className={s.thumbFrame} />
      {live && (
        <span className={s.liveBadge} title={liveTitle}>
          <IconBroadcast size={size === "lg" ? 16 : 14} />
        </span>
      )}
    </span>
  );
}

export function ScenePickerGrid({
  scenes,
  value,
  label = "Target OBS scene",
  subtitle,
  onChange,
}: {
  scenes: Scene[];
  value: string;
  label?: string;
  subtitle?: (scene: Scene, index: number) => string | undefined;
  onChange: (key: string) => void;
}) {
  return (
    <fieldset className={s.grid} aria-label={label}>
      {scenes.map((entry, i) => {
        const active = entry.key === value;
        const meta = subtitle?.(entry, i);
        return (
          <button
            key={entry.key}
            type="button"
            className={s.tile}
            aria-pressed={active}
            onClick={() => {
              if (!active) onChange(entry.key);
            }}
          >
            <SceneThumb index={i} />
            <span className={s.meta}>
              <span className={s.name}>{entry.name}</span>
              {meta && <small>{meta}</small>}
            </span>
          </button>
        );
      })}
    </fieldset>
  );
}
