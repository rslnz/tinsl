import type { AtmosphereWidget } from "@tinsl/shared";
import { ATMO_PRESETS } from "../state/presets.js";
import { Card } from "../ui/card.js";
import { FlakeShapeIcon } from "../ui/flake-shape-icon.js";
import { ICON_SIZE, IconCloudSnow } from "../ui/icons.js";
import styles from "./inspectors.module.css";

export interface AtmospherePresetsCardProps {
  onApplyPreset: (patch: Partial<AtmosphereWidget>) => void;
}

export function AtmospherePresetsCard({ onApplyPreset }: AtmospherePresetsCardProps) {
  return (
    <Card title="Presets" icon={<IconCloudSnow size={ICON_SIZE.sm} />}>
      <div className={styles.presetGrid}>
        {ATMO_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            className={styles.presetBtn}
            onClick={() => onApplyPreset({ ...preset.patch, assets: [], poolOrder: undefined })}
          >
            <FlakeShapeIcon shape={preset.shapeIcon} size={ICON_SIZE.sm} />
            <span>{preset.label}</span>
          </button>
        ))}
      </div>
    </Card>
  );
}
