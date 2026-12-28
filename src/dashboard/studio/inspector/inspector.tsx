import { useEffect, useRef, useState } from "react";
import {
  closedPath,
  decorationName,
  needsArea,
  type Placement,
  pathOf,
  type Style,
  supportsZones,
  usesParticleInsets,
} from "../../../shared/scene/scene.js";
import { intervals } from "../../../shared/zones/dividers.js";
import { isPointEditing } from "../../frame-selection.js";
import { CutoutList } from "../../inspectors/cutout-list.js";
import { type InspectorTab, loadInspectorTab, saveInspectorTab } from "../../state/ui-prefs.js";
import { IconChevronLeft, IconSettings } from "../../ui/icons.js";
import { SeedCard } from "../../ui/seed-control.js";
import { useSheet } from "../../ui/use-sheet.js";
import { cutoutList } from "../cutout-editor.js";
import { DecorationNameInput } from "../decoration-name.js";
import s from "../studio.module.css";
import { TabBar } from "../tab-bar.js";
import type { Studio } from "../use-studio.js";
import { PointsPanel } from "./contour-panel.js";
import { ContourTransform } from "./contour-tools.js";
import type { CornersControl } from "./corner-tools.js";
import { CutoutEditorFields, CutoutPointsCard } from "./cutout-panel.js";
import css from "./inspector.module.css";
import { PlacementPanel } from "./panels.js";
import { PointPanel } from "./point-panel.js";
import { Settings, styleScope } from "./settings.js";
import { ShapeCoordinates, ShapeUnits } from "./shape-units.js";
import { SegmentsCard } from "./zone-panel.js";
import { ZoneScopeBar } from "./zone-scope.js";

interface Props {
  studio: Studio;
  corners: CornersControl;
  onBack: () => void;
}

function InspectorTitle({
  studio,
  item,
}: {
  studio: Pick<Studio, "project" | "patch">;
  item: Placement;
}) {
  const [renaming, setRenaming] = useState(false);
  const name = decorationName(item, studio.project);

  if (renaming) {
    return (
      <h2>
        <DecorationNameInput
          studio={studio}
          item={item}
          className={css.titleInput}
          close={() => setRenaming(false)}
        />
      </h2>
    );
  }

  return (
    <h2>
      <button
        type="button"
        className={css.titleRename}
        title="Click to rename"
        onClick={() => setRenaming(true)}
      >
        <span>{name}</span>
      </button>
    </h2>
  );
}

function ShapeTab({
  studio,
  item,
  style,
  corners,
  compact,
  hasGeometry,
  hasSegments,
  hasCutouts,
  editingCutout,
}: {
  studio: Studio;
  item: Placement;
  style: Style;
  corners: CornersControl;
  compact: boolean;
  hasGeometry: boolean;
  hasSegments: boolean;
  hasCutouts: boolean;
  editingCutout: boolean;
}) {
  if (item.pointShape) return <PointPanel studio={studio} item={item} point={item.pointShape} />;
  const shaped = item.points?.length
    ? item
    : { ...item, points: pathOf(item), closed: closedPath(item) };

  return (
    <>
      {hasGeometry && (
        <>
          <ContourTransform studio={studio} item={shaped} size={studio.canvasSize} />
          {Boolean(item.points?.length) && <PointsPanel corners={corners} />}
        </>
      )}
      {hasSegments && supportsZones(style) && <SegmentsCard studio={studio} />}
      {hasCutouts && (
        <>
          <CutoutList
            {...cutoutList(studio, item)}
            editingId={studio.cutout?.editing ? studio.cutout.id : undefined}
            draft={Boolean(studio.cutout?.draft)}
            defaultOpen={!hasGeometry}
            forceOpen={editingCutout}
            onOpenChange={(open) => {
              if (!open && studio.cutout) studio.showCutout(null);
            }}
          >
            {editingCutout && (compact || !hasGeometry) && <ShapeUnits />}
            {editingCutout && <CutoutEditorFields studio={studio} />}
            {compact && editingCutout && <CutoutPointsCard studio={studio} />}
          </CutoutList>
          {!compact && editingCutout && <CutoutPointsCard studio={studio} />}
        </>
      )}
    </>
  );
}

function inspectorMeta(studio: Pick<Studio, "layout" | "line">, item: Placement, style: Style) {
  const hasSegments = Boolean(!item.pointShape && supportsZones(style));
  const segmentCount = style.dividers ? intervals(style.dividers).length : 0;

  const hasGeometry = Boolean(
    !studio.line &&
      !usesParticleInsets(item, style.kind) &&
      (item.pointShape || !studio.layout || item.points?.length),
  );
  const hasCutouts = needsArea(style.kind);
  const hasShapeTab = hasGeometry || hasSegments || hasCutouts;

  const tabs: Array<{ id: InspectorTab; label: string }> = [
    { id: "style", label: "Style" },
    ...(hasShapeTab ? [{ id: "shape" as const, label: "Shape" }] : []),
  ];

  return { hasSegments, segmentCount, hasGeometry, hasCutouts, hasShapeTab, tabs };
}

function InspectorHeading({
  compact,
  studio,
  item,
  onBack,
}: {
  compact: boolean;
  studio: Pick<Studio, "layout" | "project" | "patch">;
  item: Placement;
  onBack: () => void;
}) {
  if (compact) {
    return (
      <h2>
        <button
          type="button"
          className={css.returnLink}
          title="Back to decorations"
          onClick={onBack}
        >
          <IconChevronLeft size={16} />
          <span>{decorationName(item, studio.project)}</span>
        </button>
      </h2>
    );
  }

  const label = studio.layout ? "Back to decorations" : "Back to sources";
  return (
    <div className={css.titleRow}>
      <button
        type="button"
        className={css.backBtn}
        title={label}
        aria-label={label}
        onClick={onBack}
      >
        <IconChevronLeft size={16} />
      </button>
      <InspectorTitle studio={studio} item={item} />
    </div>
  );
}

function useSelectedCutout(
  { cutout, showCutout }: Pick<Studio, "cutout" | "showCutout">,
  item: Placement,
  enabled: boolean,
) {
  const editingCutout = Boolean(cutout?.editing);
  const firstCutoutId = item.cutouts?.[0]?.id;
  const autoSelectedFor = useRef<string | null>(null);

  useEffect(() => {
    if (!enabled) {
      autoSelectedFor.current = null;
      return;
    }

    if (autoSelectedFor.current === item.id) return;
    autoSelectedFor.current = item.id;
    if (!editingCutout && firstCutoutId) {
      showCutout({ id: firstCutoutId, owner: item.id, editing: true });
    }
  }, [enabled, editingCutout, firstCutoutId, item.id, showCutout]);
}

function useInspectorTabs(
  {
    studio,
    item,
    corners,
    compact,
  }: Pick<Props, "studio" | "corners"> & { item: Placement; compact: boolean },
  { hasGeometry, hasCutouts, segmentCount, hasShapeTab, tabs }: ReturnType<typeof inspectorMeta>,
) {
  const editingZone = studio.selection?.edit === "zones" && studio.selection.zones.length > 0;
  const editingCutout = Boolean(studio.cutout?.editing);
  const inShape = studio.selection?.edit === "contour";
  const inEmptyZones = studio.selection?.edit === "zones" && !segmentCount;
  const forceShape = hasShapeTab && (editingCutout || inShape || inEmptyZones);

  const [tab, setTab] = useState<InspectorTab>(() => {
    if (forceShape) return "shape";
    return editingZone ? "style" : loadInspectorTab();
  });

  const activeTab: InspectorTab = tabs.some((entry) => entry.id === tab) ? tab : "style";
  const container = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!forceShape) return;
    setTab("shape");
    saveInspectorTab("shape");
    if (container.current) container.current.scrollTop = 0;
  }, [forceShape]);

  useSelectedCutout(studio, item, activeTab === "shape" && !hasGeometry && hasCutouts);

  function selectTab(next: InspectorTab) {
    setTab(next);
    saveInspectorTab(next);

    if (container.current) container.current.scrollTop = 0;
    if (next !== "shape") {
      if (studio.cutout) studio.showCutout(null);
      if (inShape || inEmptyZones) studio.select(null);
      return;
    }

    if (
      !compact &&
      hasGeometry &&
      !isPointEditing(studio.selection) &&
      !editingZone &&
      item.points?.length
    ) {
      corners.focus(0);
    }
  }

  return { container, selectTab, activeTab, editingZone, editingCutout };
}

function StyleTab({
  studio,
  item,
  style,
  showPlacement,
  editingZone,
}: {
  studio: Pick<
    Studio,
    "patch" | "canvasSize" | "change" | "setHoveredPart" | "selection" | "select"
  >;
  item: Placement;
  style: Style;
  showPlacement: boolean;
  editingZone: boolean;
}) {
  const showAdvanced = !editingZone && (style.kind === "lights" || style.kind === "tinsel");
  return (
    <>
      {showPlacement && (
        <PlacementPanel item={item} patch={(delta, record) => studio.patch(item, delta, record)} />
      )}

      <Settings
        hover={studio.setHoveredPart}
        scope={styleScope(item, style, studio)}
        canvasSize={studio.canvasSize}
        item={item}
        style={style}
        change={studio.change}
      />

      {showAdvanced && (
        <SeedCard
          seed={style.effect.seed}
          onCommit={(seed) => studio.change({ ...style, effect: { ...style.effect, seed } }, true)}
        />
      )}
    </>
  );
}

function DecorationInspector({
  studio,
  item,
  style,
  corners,
  onBack,
}: Props & { item: Placement; style: Style }) {
  const compact = useSheet();
  const meta = inspectorMeta(studio, item, style);
  const { hasSegments, segmentCount, hasGeometry, hasCutouts, tabs } = meta;
  const { container, selectTab, activeTab, editingZone, editingCutout } = useInspectorTabs(
    { studio, item, corners, compact },
    meta,
  );
  return (
    <aside className={s.right} aria-label="Inspector" ref={container} data-view-scroll="inspector">
      <div className={css.heading} data-compact={compact}>
        <InspectorHeading compact={compact} studio={studio} item={item} onBack={onBack} />
        {tabs.length > 1 && (
          <TabBar
            tabs={tabs}
            active={activeTab}
            label="Decoration sections"
            className={css.tabs}
            onSelect={selectTab}
          />
        )}
        {activeTab === "style" && hasSegments && segmentCount > 0 && (
          <ZoneScopeBar studio={studio} />
        )}
      </div>

      <div className={s.inspector}>
        {activeTab === "shape" ? (
          <ShapeCoordinates studio={studio} item={item}>
            <ShapeTab
              studio={studio}
              item={item}
              style={style}
              corners={corners}
              compact={compact}
              hasGeometry={hasGeometry}
              hasSegments={hasSegments}
              hasCutouts={hasCutouts}
              editingCutout={editingCutout}
            />
          </ShapeCoordinates>
        ) : (
          <StyleTab
            studio={studio}
            item={item}
            style={style}
            editingZone={editingZone}
            showPlacement={!hasGeometry && !hasSegments && !studio.layout && !item.pointShape}
          />
        )}
      </div>
    </aside>
  );
}

export function EmptyInspector({ message }: { message: string }) {
  return (
    <aside className={`${s.right} ${s.emptyInspector}`} aria-label="Inspector">
      <IconSettings size={20} />
      <span>{message}</span>
    </aside>
  );
}

export function Inspector({ studio, corners, onBack }: Props) {
  const { item, style } = studio;
  if (item && style)
    return (
      <DecorationInspector
        studio={studio}
        item={item}
        style={style}
        corners={corners}
        onBack={onBack}
      />
    );

  return <EmptyInspector message="Select a decoration to edit" />;
}
