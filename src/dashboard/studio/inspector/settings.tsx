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
import { toggleLightingMotion } from "../../../shared/widget/lighting.js";
import { lineColors } from "../../../shared/widget/neon.js";
import { type SectionScope, selectZones, zoneCount } from "../../frame-selection.js";
import { AtmosphereControls } from "../../inspectors/atmosphere-inspector.js";
import { ContourInspector } from "../../inspectors/contour-section.js";
import type { CutoutListProps } from "../../inspectors/cutout-list.js";
import { mixedFields } from "../../inspectors/effect-value.js";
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

  const fields = { item, effect, scope, update };
  if (kind === "neon" || kind === "lighting")
    return <ScopedLight {...fields} kind={kind} hover={props.hover} discard={props.discard} />;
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
  const shared = { effect, side: null, limits, onUpdate: update, onResetSideKey: () => undefined };
  const winter = kind === "cap" || kind === "icicles";
  if (item.pointShape)
    return winter ? <WinterControls {...shared} point /> : <GarlandControls {...shared} point />;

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
      {winter ? (
        <WinterControls {...shared} />
      ) : (
        <GarlandControls
          {...shared}
          contourSectionCount={style.kind === "lights" ? (scope?.count ?? 0) : undefined}
          closed={closed}
        />
      )}
    </ContourInspector>
  );
}

type LightKind = "lighting" | "neon";
type LightProps = Pick<Props, "item" | "hover" | "discard"> & {
  kind: LightKind;
  effect: DecorEffect;
  scope?: SectionScope;
  update: (patch: Partial<DecorEffect>, record?: boolean) => void;
};

function lightFields<K extends LightKind>(key: K, { effect, scope, update }: LightProps) {
  const base = effect[key];
  if (!base) return;
  const selected = scope?.selected ?? [];
  const values: NonNullable<DecorEffect[K]>[] = selected.map((index) => ({
    ...base,
    ...effect.segmentOverrides?.[index]?.[key],
  }));
  const value: NonNullable<DecorEffect[K]> = values[0] ?? base;
  const mixed = mixedFields(values);
  function change(
    patch: (current: NonNullable<DecorEffect[K]>) => Partial<NonNullable<DecorEffect[K]>>,
    record = true,
  ) {
    if (!selected.length) {
      update({ [key]: { ...value, ...patch(value) } }, record);
      return;
    }

    const segmentOverrides = { ...effect.segmentOverrides };
    selected.forEach((index, i) => {
      const delta = patch(values[i] ?? value);
      if (!Object.keys(delta).length) return;
      const previous = segmentOverrides[index];
      segmentOverrides[index] = { ...previous, [key]: { ...previous?.[key], ...delta } };
    });
    update({ segmentOverrides }, record);
  }

  const onUpdate = (patch: Partial<NonNullable<DecorEffect[K]>>, record = true) =>
    change(() => patch, record);
  return { value, mixed, values, change, onUpdate, selected };
}

function ScopedLight(props: LightProps) {
  const { item, kind, effect, scope, hover, discard } = props;
  const closed = closedPath(item);
  const point = !!item.pointShape;
  if (kind === "neon") {
    const fields = lightFields("neon", props);
    return fields ? (
      <NeonControls
        point={point}
        closed={closed}
        section={!!fields.selected.length}
        hover={hover}
        value={fields.value}
        mixed={mixedFields(
          fields.values.map((value) => ({ ...value, lineColors: lineColors(value) })),
        )}
        onUpdate={fields.onUpdate}
      />
    ) : null;
  }

  const fields = lightFields("lighting", props);
  if (!fields) return null;
  const { value, values, mixed, change, onUpdate, selected } = fields;
  const count = scope?.count ?? 0;
  const hidden = Array.from(
    { length: count },
    (_, i) => effect.segmentOverrides?.[i]?.visible === false,
  ).filter(Boolean).length;

  return (
    <LightingControls
      point={point}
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
      onUpdate={onUpdate}
    />
  );
}
