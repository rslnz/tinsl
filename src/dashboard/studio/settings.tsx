import { useMemo } from "react";
import { type AtmosphereLayer, COLOR_PRESETS, type DecorEffect } from "../../shared/index.js";
import type { Video } from "../../shared/obs-geometry.js";
import { closedPath, isWeather, type Placement, type Style, styleFor } from "../../shared/scene.js";
import { type SectionScope, selectZones, zoneCount } from "../frame-selection.js";
import { ContourInspector } from "../inspectors/contour-section.js";
import { GarlandControls } from "../inspectors/garland-inspector.js";
import { DEFAULT_LIMITS, type ShapeLimits, shapeLimits } from "../inspectors/param-limits.js";
import { WinterControls } from "../inspectors/winter-inspector.js";
import { AccordionCard } from "../ui/accordion-card.js";
import { ColorEditor } from "../ui/color-editor.js";
import { ScrubBar } from "../ui/scrub-bar.js";
import type { Studio } from "./use-studio.js";
import { overflowZonesOf } from "./zone-editor.js";

interface Props {
  item: Placement;
  style: Style;
  change: (style: Style, record?: boolean) => void;
}

function Weather({ style, change, limits = DEFAULT_LIMITS }: Props & { limits?: ShapeLimits }) {
  const w = style.weather;
  const defaults = useMemo(() => styleFor(style.kind).weather, [style.kind]);

  const update = (patch: Partial<AtmosphereLayer>, record = true) =>
    change({ ...style, weather: { ...w, ...patch } }, record);

  const fields = [
    ["density", "Count", limits.weatherCount.min, limits.weatherCount.max, ""],
    ["size", "Size", limits.weatherSize.min, limits.weatherSize.max, "px"],
    ["speed", "Speed", 5, 140, "px/s"],
    ["wind", "Wind", -120, 120, "px/s"],
  ] as const;

  return (
    <AccordionCard title="Appearance">
      {fields.map(([key, label, min, max, unit]) => (
        <ScrubBar
          key={key}
          label={label}
          min={min}
          max={max}
          unit={unit}
          defaultValue={defaults[key]}
          value={w[key]}
          onChange={(v) => update({ [key]: v }, false)}
          onCommit={(v) => update({ [key]: v })}
        />
      ))}

      <ColorEditor
        colors={w.colors}
        presets={COLOR_PRESETS}
        onChangeColors={(colors, record = true) => update({ colors }, record)}
      />
    </AccordionCard>
  );
}

export function styleScope(
  item: Placement,
  style: Style,
  { selection, select }: Pick<Studio, "selection" | "select">,
): SectionScope | undefined {
  if (style.kind !== "lights") return;
  const count = zoneCount(style);
  if (!count) return;

  const selected = selection?.edit === "zones" ? selection.zones : [];
  return { count, selected, select: (zone) => select(selectZones(item.id, [zone])) };
}

export function Settings(props: Props & { scope?: SectionScope; canvasSize?: Video }) {
  const { item, style, scope, canvasSize } = props;
  const { kind } = style;
  const overflow = useMemo(
    () => (kind === "lights" && canvasSize ? overflowZonesOf(item, style, canvasSize) : undefined),
    [kind, canvasSize, item, style],
  );
  const limits = useMemo(
    () => (canvasSize ? shapeLimits(item, canvasSize, kind) : DEFAULT_LIMITS),
    [canvasSize, item, kind],
  );
  if (isWeather(kind)) return <Weather {...props} limits={limits} />;

  const effect = style.effect;
  const update = (patch: Partial<DecorEffect>, record = true) =>
    props.change({ ...style, effect: { ...effect, ...patch } }, record);

  const shared = { effect, side: null, limits, onUpdate: update, onResetSideKey: () => undefined };
  if (kind === "cap" || kind === "icicles") return <WinterControls {...shared} />;

  const closed = closedPath(item);

  return (
    <ContourInspector
      closed={closed}
      effect={effect}
      limits={limits}
      update={update}
      scope={scope}
      overflow={overflow}
    >
      <GarlandControls
        {...shared}
        contourSectionCount={style.kind === "lights" ? (scope?.count ?? 0) : undefined}
        closed={closed}
      />
    </ContourInspector>
  );
}
