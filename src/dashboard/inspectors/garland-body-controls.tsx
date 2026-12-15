import { resolveLightMounting } from "../../shared/index.js";
import { BULB_SHAPE_OPTIONS } from "../state/presets.js";
import { ScrubBar } from "../ui/scrub-bar.js";
import { ShapePoolEditor } from "../ui/shape-pool-editor.js";
import { effectSlider, type GarlandSubCardProps, readEffectValue } from "./effect-value.js";
import styles from "./inspectors.module.css";
import { DEFAULT_LIMITS } from "./param-limits.js";
import { sectionOverrideNote } from "./section-override-note.js";

export interface GarlandBodyControlsProps extends GarlandSubCardProps {
  spacingControl?: "edit" | "inherit";
  contourSectionCount?: number;
}

export function GarlandBodyControls(props: GarlandBodyControlsProps) {
  const {
    effect,
    side,
    limits = DEFAULT_LIMITS,
    spacingControl,
    contourSectionCount,
    onUpdate,
  } = props;

  const colorMode = readEffectValue(effect, side, "colorMode");
  const bulbShapes = readEffectValue(effect, side, "bulbShapes");
  const assets = readEffectValue(effect, side, "assets");
  const poolOrder = readEffectValue(effect, side, "poolOrder");
  const shapeMode = readEffectValue(effect, side, "shapeMode");

  const shapesList = bulbShapes.value ?? (assets.value?.length ? [] : ["classic"]);

  const mounting = resolveLightMounting(
    effect,
    effect.type === "fringe" || effect.kind === "fringe",
  );

  const spacing = limits.lightsSpacing;
  const size = limits.lightsSize;
  const localSection = spacingControl === "inherit" ? side : null;

  return (
    <div className={styles.sliderStack}>
      <div className={styles.lampSizeGrid}>
        {spacingControl !== undefined && (
          <ScrubBar
            label="Spacing"
            labelNote={sectionOverrideNote(effect, contourSectionCount, ["spacing"])}
            {...effectSlider(props, "spacing", 48)}
            min={spacing.min}
            max={spacing.max}
            unit="px"
          />
        )}
        {spacingControl === undefined && (
          <ScrubBar
            label={mounting === "wire" ? "Count" : mounting === "stakes" ? "Stakes" : "Strands"}
            {...effectSlider(props, "itemCount", 36)}
            min={2}
            max={120}
          />
        )}

        <ScrubBar
          label="Size"
          labelNote={sectionOverrideNote(effect, contourSectionCount, ["size"])}
          {...effectSlider(props, "size", 24)}
          min={size.min}
          max={size.max}
          unit="px"
        />
      </div>

      <ShapePoolEditor
        kind="bulb"
        labelNote={
          effect.mixed?.some((key) => ["bulbShapes", "assets", "poolOrder"].includes(key)) ? (
            <small>Mixed</small>
          ) : (
            sectionOverrideNote(
              effect,
              contourSectionCount,
              ["bulbShapes", "assets", "poolOrder"],
              { side: localSection },
            )
          )
        }
        orderNote={sectionOverrideNote(effect, contourSectionCount, ["shapeMode"], {
          side: localSection,
        })}
        options={BULB_SHAPE_OPTIONS}
        selectedShapes={shapesList}
        assets={assets.value ?? []}
        poolOrder={poolOrder.value}
        shapeMode={shapeMode.value ?? colorMode.value ?? "seq"}
        onChangeShapes={(nextShapes, nextOrder, nextAssets) =>
          onUpdate(
            {
              bulbShapes: nextShapes,
              poolOrder: nextOrder,
              ...(nextAssets && { assets: nextAssets }),
            },
            true,
          )
        }
        onReorderPool={(nextOrder) => onUpdate({ poolOrder: nextOrder }, true)}
        onChangeMode={(mode) => onUpdate({ shapeMode: mode }, true)}
      />
    </div>
  );
}
