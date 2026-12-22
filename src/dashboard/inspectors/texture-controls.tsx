import { TEXTURE_COVERAGE, TEXTURE_PROFILES, type Textures } from "../../shared/widget/textures.js";
import { AccordionCard } from "../ui/accordion-card.js";
import { ColorEditor } from "../ui/color-editor.js";
import { FieldRow } from "../ui/field-row.js";
import { ScrubBar } from "../ui/scrub-bar.js";
import { SeedControl } from "../ui/seed-control.js";
import { Select } from "../ui/select.js";
import { CutoutList, type CutoutListProps } from "./cutout-list.js";
import styles from "./inspectors.module.css";

interface TextureControlsProps {
  value: Textures;
  cutouts: CutoutListProps;
  onUpdate: (patch: Partial<Textures>, record?: boolean) => void;
}

type NumericField = {
  [K in keyof Textures]-?: Textures[K] extends number ? K : never;
}[keyof Textures];

export function TextureControls({ value, onUpdate, cutouts }: TextureControlsProps) {
  function slider(field: NumericField, label: string, min = 0, max = 100, unit = "%") {
    return (
      <ScrubBar
        label={label}
        min={min}
        max={max}
        unit={unit}
        value={value[field]}
        onChange={(next) => onUpdate({ [field]: next }, false)}
        onCommit={(next) => onUpdate({ [field]: next }, true)}
      />
    );
  }

  return (
    <>
      <AccordionCard title="Texture" preferenceKey="texture-style">
        <FieldRow label="Material">
          <Select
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
        </FieldRow>
        <FieldRow label="Coverage">
          <Select
            label="Coverage"
            options={TEXTURE_COVERAGE}
            value={value.coverage}
            onChange={(coverage) => onUpdate({ coverage }, true)}
          />
        </FieldRow>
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
          showOrderToggle={false}
          onChangeColors={([color], record = true) => {
            if (color) onUpdate({ color }, record);
          }}
        />
      </AccordionCard>
      <CutoutList {...cutouts} />
      <AccordionCard
        title="Advanced"
        defaultOpen={false}
        summary={value.seed ? `Seed ${value.seed}` : undefined}
      >
        <SeedControl value={value.seed} onCommit={(seed) => onUpdate({ seed }, true)} />
      </AccordionCard>
    </>
  );
}
