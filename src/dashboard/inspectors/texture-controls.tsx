import { TEXTURE_COVERAGE, TEXTURE_PROFILES, type Textures } from "../../shared/widget/textures.js";
import { AccordionCard } from "../ui/accordion-card.js";
import { ChoiceSelect } from "../ui/choice-select.js";
import { ColorEditor } from "../ui/color-editor.js";
import { ScrubBar } from "../ui/scrub-bar.js";
import { SeedCard } from "../ui/seed-control.js";
import { bindSlider, type NumericKey } from "./effect-value.js";
import styles from "./inspectors.module.css";

interface TextureControlsProps {
  value: Textures;
  onUpdate: (patch: Partial<Textures>, record?: boolean) => void;
}

export function TextureControls({ value, onUpdate }: TextureControlsProps) {
  function slider(field: NumericKey<Textures>, label: string, min = 0, max = 100, unit = "%") {
    return (
      <ScrubBar
        label={label}
        min={min}
        max={max}
        unit={unit}
        value={value[field]}
        {...bindSlider(onUpdate, field)}
      />
    );
  }

  return (
    <>
      <AccordionCard title="Texture" preferenceKey="texture-style">
        <ChoiceSelect
          label="Material"
          options={TEXTURE_PROFILES}
          value={value.profile}
          onChange={(profile) => {
            const current = TEXTURE_PROFILES.find((option) => option.value === value.profile);
            const next = TEXTURE_PROFILES.find((option) => option.value === profile);
            const color =
              current?.color === value.color ? (next?.color ?? value.color) : value.color;
            const coverage =
              (profile === "dust" || profile === "scratches") &&
              value.profile !== "dust" &&
              value.profile !== "scratches" &&
              value.coverage === "edges"
                ? "whole"
                : value.coverage;
            onUpdate({ profile, color, coverage }, true);
          }}
        />
        <ChoiceSelect
          label="Coverage"
          options={TEXTURE_COVERAGE}
          value={value.coverage}
          onChange={(coverage) => onUpdate({ coverage }, true)}
        />
        <div className={styles.textureGrid}>
          {slider("scale", "Scale", 25, 300)}
          {slider("opacity", "Opacity")}
          {slider("density", "Density")}
          {value.coverage !== "whole" && slider("depth", "Depth")}
          {slider("roughness", "Roughness")}
        </div>
        <ColorEditor
          colors={[value.color]}
          maxColors={1}
          fixedCount
          onChangeColors={([color], record = true) => {
            if (color) onUpdate({ color }, record);
          }}
        />
      </AccordionCard>
      <SeedCard seed={value.seed} onCommit={(seed) => onUpdate({ seed }, true)} />
    </>
  );
}
