import { useEffect, useRef, useState } from "react";
import {
  closedPath,
  decorationName,
  isWeather,
  type Placement,
  pathOf,
  type Style,
} from "../../../shared/scene/scene.js";
import { isPointEditing } from "../../frame-selection.js";
import { AdvancedCard } from "../../inspectors/garland-inspector.js";
import { type InspectorTab, loadInspectorTab, saveInspectorTab } from "../../state/ui-prefs.js";
import { IconChevronLeft, IconSettings } from "../../ui/icons.js";
import { useSheet } from "../../ui/use-sheet.js";
import s from "../studio.module.css";
import type { Studio } from "../use-studio.js";
import { PointsPanel } from "./contour-panel.js";
import { ContourTransform } from "./contour-tools.js";
import type { CornersControl } from "./corner-tools.js";
import css from "./inspector.module.css";
import { PlacementPanel } from "./panels.js";
import { Settings, styleScope } from "./settings.js";
import { ZoneRangeCard, ZoneScopeBar } from "./zone-panel.js";

interface Props {
  studio: Studio;
  corners: CornersControl;
  onBack: () => void;
}

interface DecorationProps {
  studio: Studio;
  item: Placement;
  style: Style;
}

function selectTitle(input: HTMLInputElement | null) {
  input?.focus();
  input?.select();
}

function InspectorTitle({ studio, item }: { studio: Studio; item: Placement }) {
  const [renaming, setRenaming] = useState(false);
  const name = decorationName(item, studio.project);

  function commit(raw: string) {
    const trimmed = raw.trim();
    const next = trimmed || undefined;
    if (next !== item.name) studio.patch(item, { name: next });
    setRenaming(false);
  }

  if (renaming) {
    return (
      <h2>
        <input
          ref={selectTitle}
          className={css.titleInput}
          aria-label="Decoration name"
          defaultValue={name}
          maxLength={48}
          onBlur={(e) => commit(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return;
            if (e.key === "Escape") {
              e.preventDefault();
              setRenaming(false);
            } else if (e.key === "Enter") {
              e.preventDefault();
              e.currentTarget.blur();
            }
          }}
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

function ShapeTab({ studio, item, corners }: DecorationProps & { corners: CornersControl }) {
  const shaped = item.points?.length
    ? item
    : { ...item, points: pathOf(item), closed: closedPath(item) };

  return (
    <>
      <ContourTransform studio={studio} item={shaped} size={studio.canvasSize} />
      <PointsPanel studio={studio} corners={corners} item={shaped} />
    </>
  );
}

function InspectorTabs({
  activeTab,
  selectTab,
}: {
  activeTab: InspectorTab;
  selectTab: (next: InspectorTab) => void;
}) {
  return (
    <div
      className={css.tabs}
      role="tablist"
      aria-label="Decoration sections"
      onKeyDown={(e) => {
        if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
        e.preventDefault();
        const next: InspectorTab = activeTab === "style" ? "shape" : "style";
        selectTab(next);
        const tabs = e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]');
        tabs[next === "style" ? 0 : 1]?.focus();
      }}
    >
      <button
        type="button"
        role="tab"
        tabIndex={activeTab === "style" ? 0 : -1}
        className={css.tab}
        aria-selected={activeTab === "style"}
        onClick={() => selectTab("style")}
      >
        Style
      </button>
      <button
        type="button"
        role="tab"
        tabIndex={activeTab === "shape" ? 0 : -1}
        className={css.tab}
        aria-selected={activeTab === "shape"}
        onClick={() => selectTab("shape")}
      >
        Shape
      </button>
    </div>
  );
}

function DecorationInspector({ studio, item, style, corners, onBack }: DecorationProps & Props) {
  const compact = useSheet();
  const editingZone = studio.selection?.edit === "zones" && studio.selection.zones.length > 0;
  const hasShapeTab = Boolean(
    !studio.line && !isWeather(style.kind) && (!studio.layout || item.points?.length),
  );
  const pointMode = isPointEditing(studio.selection);
  const [tab, setTab] = useState<InspectorTab>(() => {
    if (pointMode && hasShapeTab) return "shape";
    if (editingZone) return "style";
    return loadInspectorTab();
  });
  const activeTab = hasShapeTab ? tab : "style";
  const container = useRef<HTMLElement>(null);
  const prevPointMode = useRef(pointMode);
  const showAdvanced = !editingZone && (style.kind === "lights" || style.kind === "tinsel");

  useEffect(() => {
    if (pointMode && hasShapeTab) {
      setTab("shape");
      saveInspectorTab("shape");
      if (container.current) container.current.scrollTop = 0;
    } else if (editingZone || (prevPointMode.current && !pointMode)) {
      setTab("style");
      saveInspectorTab("style");
      if (container.current) container.current.scrollTop = 0;
    }

    prevPointMode.current = pointMode;
  }, [pointMode, editingZone, hasShapeTab]);

  function selectTab(next: InspectorTab) {
    setTab(next);
    saveInspectorTab(next);
    if (container.current) container.current.scrollTop = 0;
    if (next === "style" && studio.selection?.edit === "contour") studio.select(null);
    if (next === "shape" && !pointMode && item.points?.length) corners.focus(0);
  }

  return (
    <aside className={s.right} aria-label="Inspector" ref={container}>
      {!compact && (
        <button type="button" className={`${s.back} ${s.compactBack}`} onClick={onBack}>
          <IconChevronLeft size={14} />
          {studio.layout ? "Decorations" : "Sources"}
        </button>
      )}

      <div className={css.heading} data-compact={compact}>
        {compact ? (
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
        ) : (
          <InspectorTitle studio={studio} item={item} />
        )}

        {hasShapeTab && <InspectorTabs activeTab={activeTab} selectTab={selectTab} />}

        {activeTab === "style" && <ZoneScopeBar studio={studio} />}
      </div>

      <div className={s.inspector}>
        {activeTab === "shape" ? (
          <ShapeTab studio={studio} item={item} style={style} corners={corners} />
        ) : (
          <>
            {!hasShapeTab && !studio.layout && (
              <PlacementPanel
                line={false}
                item={item}
                style={style}
                patch={(delta, record) => studio.patch(item, delta, record)}
              />
            )}

            <ZoneRangeCard studio={studio} compact={compact} />

            <Settings
              scope={styleScope(item, style, studio)}
              canvasSize={studio.canvasSize}
              item={item}
              style={style}
              change={studio.change}
            />

            {showAdvanced && (
              <AdvancedCard
                effect={style.effect}
                side={null}
                onUpdate={(patch, record = true) =>
                  studio.change({ ...style, effect: { ...style.effect, ...patch } }, record)
                }
                onResetSideKey={() => undefined}
              />
            )}
          </>
        )}
      </div>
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

  return (
    <aside className={`${s.right} ${s.emptyInspector}`} aria-label="Inspector">
      <IconSettings size={20} />
      <span>Select a decoration to edit</span>
    </aside>
  );
}
