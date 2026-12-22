import { useMemo } from "react";
import type { Video } from "../../../shared/geometry/obs-geometry.js";
import type { AtmosphereLayer, DecorEffect } from "../../../shared/index.js";
import {
  closedPath,
  isWeather,
  type Placement,
  type Style,
  supportsZones,
} from "../../../shared/scene/scene.js";
import { type Lighting, toggleLightingMotion } from "../../../shared/widget/lighting.js";
import { type SectionScope, selectZones, zoneCount } from "../../frame-selection.js";
import { AtmosphereControls } from "../../inspectors/atmosphere-inspector.js";
import { ContourInspector } from "../../inspectors/contour-section.js";
import type { CutoutListProps } from "../../inspectors/cutout-list.js";
import { GarlandControls } from "../../inspectors/garland-inspector.js";
import { LightingControls } from "../../inspectors/lighting-controls.js";
import { NeonControls } from "../../inspectors/neon-controls.js";
import { DEFAULT_LIMITS, shapeLimits } from "../../inspectors/param-limits.js";
import { TextureControls } from "../../inspectors/texture-controls.js";
import { WinterControls } from "../../inspectors/winter-inspector.js";
import { overflowZonesOf } from "../canvas/zone-editor.js";
import type { Studio } from "../use-studio.js";

interface Props {
  hover: Studio["setHoveredPart"];
  discard: Studio["discardPreview"];
  cutouts: CutoutListProps;
  item: Placement;
  style: Style;
  change: (style: Style, record?: boolean) => void;
}

export function styleScope(
  item: Placement,
  style: Style,
  { selection, select }: Pick<Studio, "selection" | "select">,
): SectionScope | undefined {
  if (item.pointShape || !supportsZones(style)) return;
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
      <AtmosphereControls
        key={item.id}
        cutouts={props.cutouts}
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
  const textures = effect.textures;
  if (kind === "textures" && textures)
    return (
      <TextureControls
        key={item.id}
        cutouts={props.cutouts}
        value={textures}
        onUpdate={(patch, record) => update({ textures: { ...textures, ...patch } }, record)}
      />
    );
  if (kind === "lighting")
    return (
      <ScopedLighting
        discard={props.discard}
        item={item}
        effect={effect}
        scope={scope}
        update={update}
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

function ScopedLighting({
  item,
  effect,
  scope,
  update,
  discard,
}: {
  item: Placement;
  effect: DecorEffect;
  scope?: SectionScope;
  update: (patch: Partial<DecorEffect>, record?: boolean) => void;
  discard: () => void;
}) {
  const base = effect.lighting;
  if (!base) return null;
  const selected = scope?.selected ?? [];
  const values = selected.map((i) => ({ ...base, ...effect.segmentOverrides?.[i]?.lighting }));
  const value = values[0] ?? base;
  const mixed = (field: keyof Lighting) => values.some((v) => v[field] !== value[field]);
  const count = scope?.count ?? 0;
  const hidden = Array.from(
    { length: count },
    (_, i) => effect.segmentOverrides?.[i]?.visible === false,
  ).filter(Boolean).length;
  const closed = closedPath(item);

  function change(patch: (current: Lighting) => Partial<Lighting>, record = true) {
    if (!selected.length) {
      update({ lighting: { ...value, ...patch(value) } }, record);
      return;
    }

    const segmentOverrides = { ...effect.segmentOverrides };
    selected.forEach((index, i) => {
      const delta = patch(values[i] ?? value);
      if (!Object.keys(delta).length) return;
      const previous = segmentOverrides[index];
      segmentOverrides[index] = {
        ...previous,
        lighting: { ...previous?.lighting, ...delta },
      };
    });
    update({ segmentOverrides }, record);
  }

  return (
    <LightingControls
      point={!!item.pointShape}
      value={value}
      closed={closed}
      freeEnds={
        !closed ||
        (selected.length > 0 && selected.length < count) ||
        (hidden > 0 && hidden < count)
      }
      mixed={mixed}
      discard={discard}
      mixedEnabled={values.some((v) => (v.motion === "off") !== (value.motion === "off"))}
      toggle={(on) =>
        change((current) =>
          on && current.motion !== "off" ? {} : toggleLightingMotion(current, on),
        )
      }
      onUpdate={(patch, record) => change(() => patch, record)}
    />
  );
}
