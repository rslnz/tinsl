import type { AtmosphereWidget } from "../../shared/index.js";
import { ATMO_PRESETS } from "../state/presets.js";
import { Button } from "../ui/button.js";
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
          <Button
            key={preset.id}
            type="button"
            onClick={() => onApplyPreset({ ...preset.patch, assets: [], poolOrder: undefined })}
          >
            <FlakeShapeIcon shape={preset.shapeIcon} size={ICON_SIZE.sm} />
            <span>{preset.label}</span>
          </Button>
        ))}
      </div>
    </Card>
  );
}
