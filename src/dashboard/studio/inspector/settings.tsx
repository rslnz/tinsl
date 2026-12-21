import { useMemo } from "react";
import type { Video } from "../../../shared/geometry/obs-geometry.js";
import type { AtmosphereLayer, DecorEffect } from "../../../shared/index.js";
import { closedPath, isWeather, type Placement, type Style } from "../../../shared/scene/scene.js";
import { type SectionScope, selectZones, zoneCount } from "../../frame-selection.js";
import { ContourInspector } from "../../inspectors/contour-section.js";
import { GarlandControls } from "../../inspectors/garland-inspector.js";
import { NeonControls } from "../../inspectors/neon-controls.js";
import { DEFAULT_LIMITS, shapeLimits } from "../../inspectors/param-limits.js";
import { ParticlesControls } from "../../inspectors/particles-inspector.js";
import { WinterControls } from "../../inspectors/winter-inspector.js";
import { overflowZonesOf } from "../canvas/zone-editor.js";
import type { Studio } from "../use-studio.js";

interface Props {
  hover: Studio["setHoveredPart"];
  item: Placement;
  style: Style;
  change: (style: Style, record?: boolean) => void;
}

export function styleScope(
  item: Placement,
  style: Style,
  { selection, select }: Pick<Studio, "selection" | "select">,
): SectionScope | undefined {
  if (item.pointShape || style.kind !== "lights") return;
  const count = zoneCount(style);
  if (!count) return;

  const selected = selection?.edit === "zones" ? selection.zones : [];
  return { count, selected, select: (zone) => select(selectZones(item.id, [zone])) };
}

export function Settings(props: Props & { scope?: SectionScope; canvasSize?: Video }) {
  const { item, style, scope, canvasSize } = props;
  const { kind } = style;
  const overflow = useMemo(
    () =>
      kind === "lights" && !item.pointShape && canvasSize
        ? overflowZonesOf(item, style, canvasSize)
        : undefined,
    [kind, canvasSize, item, style],
  );
  const limits = useMemo(
    () => (canvasSize ? shapeLimits(item, canvasSize, kind) : DEFAULT_LIMITS),
    [canvasSize, item, kind],
  );
  if (isWeather(kind))
    return (
      <ParticlesControls
        weather={style.weather}
        limits={limits}
        onUpdate={(patch: Partial<AtmosphereLayer>, record = true) =>
          props.change({ ...style, weather: { ...style.weather, ...patch } }, record)
        }
      />
    );

  const effect = style.effect;
  const update = (patch: Partial<DecorEffect>, record = true) =>
    props.change({ ...style, effect: { ...effect, ...patch } }, record);

  const neon = effect.neon;
  if (kind === "neon" && neon)
    return (
      <NeonControls
        point={!!item.pointShape}
        hover={props.hover}
        value={neon}
        closed={closedPath(item)}
        onUpdate={(patch, record) => update({ neon: { ...neon, ...patch } }, record)}
      />
    );

  const shared = { effect, side: null, limits, onUpdate: update, onResetSideKey: () => undefined };
  if (kind === "cap" || kind === "icicles")
    return <WinterControls {...shared} point={!!item.pointShape} />;
  if (item.pointShape) return <GarlandControls {...shared} point />;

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
