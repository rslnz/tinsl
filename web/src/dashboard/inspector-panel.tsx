import type {
  AtmosphereWidget,
  DecorEffect,
  DecorGroup,
  DecorTrack,
  EffectParams,
  EffectType,
  StageSize,
  WidgetKind,
} from "@tinsl/shared";
import styles from "./dashboard-page.module.css";
import { AtmosphereInspector } from "./inspectors/atmosphere-inspector.js";
import { GarlandInspector } from "./inspectors/garland-inspector.js";
import { GroupInspector } from "./inspectors/group-inspector.js";
import { TrackInspector } from "./inspectors/track-inspector.js";
import { VertexInspector } from "./inspectors/vertex-inspector.js";
import { WinterInspector } from "./inspectors/winter-inspector.js";
import type { TrackPatchEntry } from "./stage/handles-overlay.js";
import type { SelectedVertex } from "./stage/stage-geometry.js";
import type { PasteScope } from "./state/editor-store.js";

export interface InspectorPanelProps {
  activeTab: WidgetKind;
  size: StageSize;
  snowWidget: AtmosphereWidget;
  selectedTrack: DecorTrack | undefined;
  selectedTracks: readonly DecorTrack[];
  selectedGroup: DecorGroup | null;
  selectedGroupTracks: readonly DecorTrack[];
  selectedEffect: DecorEffect | undefined;
  selectedEffectCount: number;
  selectedVertex: SelectedVertex | null;
  selectedSide: number | null;
  clipboards: Partial<Record<EffectType, EffectParams>>;
  assetPreviews: Record<string, string>;
  onSelectVertex: (vertex: SelectedVertex | null) => void;
  onSelectSide: (side: number | null) => void;
  onUpdateTrack: (trackId: string, patch: Partial<DecorTrack>, record?: boolean) => void;
  onBatchUpdateTracks: (updates: readonly TrackPatchEntry[], record?: boolean) => void;
  onRenameGroup: (groupId: string, name: string) => void;
  onSelectGroupLines: (groupId: string) => void;
  onAddPresetToGroup: (groupId: string, preset: "line" | "frame" | "circle") => void;
  onRenameEffect: (trackId: string, effectId: string, name: string) => void;
  onAddEffect: (
    trackId: string,
    kind: "lights" | "tinsel" | "cap" | "icicles",
    trackIds?: readonly string[],
  ) => void;
  onUpdateEffects: (patch: Partial<EffectParams>, record?: boolean) => void;
  onResetSideKey: (key: keyof EffectParams) => void;
  onResetSide: () => void;
  onResetAllSides: () => void;
  onCopyEffect: (effect: DecorEffect) => void;
  onPasteEffect: (scope: PasteScope) => void;
  onUpdateAtmosphere: (patch: Partial<AtmosphereWidget>, record?: boolean) => void;
  onUploadFiles: (files: FileList, target: "effect" | "snow") => void;
}

function appendPoolTokens(
  shapes: readonly string[],
  assets: readonly string[],
  existingOrder: readonly string[] | undefined,
  newTokens: readonly string[],
): string[] {
  const base = existingOrder
    ? [...existingOrder]
    : [...shapes.map((s) => `s:${s}`), ...assets.map((a) => `a:${a}`)];
  return [...base, ...newTokens];
}

function isActiveVertexForTrack(
  track: DecorTrack,
  selectedCount: number,
  vertex: SelectedVertex | null,
): vertex is SelectedVertex {
  return (
    selectedCount === 1 &&
    track.kind === "path" &&
    vertex !== null &&
    vertex.trackId === track.id &&
    Boolean(track.points?.[vertex.index])
  );
}

function renderSnowPanel(
  snowWidget: AtmosphereWidget,
  assetPreviews: Record<string, string>,
  onUpdateAtmosphere: (patch: Partial<AtmosphereWidget>, record?: boolean) => void,
  onUploadFiles: (files: FileList, target: "effect" | "snow") => void,
) {
  const snowShapes = snowWidget.flakeShapes ?? (snowWidget.assets?.length ? [] : ["dot"]);
  return (
    <AtmosphereInspector
      widget={snowWidget}
      assetPreviews={assetPreviews}
      onUpdate={onUpdateAtmosphere}
      onUploadFiles={(files) => onUploadFiles(files, "snow")}
      onAddUrl={(url) =>
        onUpdateAtmosphere(
          {
            assets: [...(snowWidget.assets ?? []), url],
            poolOrder: appendPoolTokens(snowShapes, snowWidget.assets ?? [], snowWidget.poolOrder, [
              `a:${url}`,
            ]),
          },
          true,
        )
      }
      onRemoveAsset={(id) =>
        onUpdateAtmosphere(
          {
            assets: (snowWidget.assets ?? []).filter((a) => a !== id),
            poolOrder: (snowWidget.poolOrder ?? []).filter((t) => t !== `a:${id}`),
          },
          true,
        )
      }
    />
  );
}

export function InspectorPanel({
  activeTab,
  size,
  snowWidget,
  selectedTrack,
  selectedTracks,
  selectedGroup,
  selectedGroupTracks,
  selectedEffect,
  selectedEffectCount,
  selectedVertex,
  selectedSide,
  clipboards,
  assetPreviews,
  onSelectVertex,
  onSelectSide,
  onUpdateTrack,
  onBatchUpdateTracks,
  onRenameGroup,
  onSelectGroupLines,
  onAddPresetToGroup,
  onRenameEffect,
  onAddEffect,
  onUpdateEffects,
  onResetSideKey,
  onResetSide,
  onResetAllSides,
  onCopyEffect,
  onPasteEffect,
  onUpdateAtmosphere,
  onUploadFiles,
}: InspectorPanelProps) {
  if (activeTab === "snow") {
    return renderSnowPanel(snowWidget, assetPreviews, onUpdateAtmosphere, onUploadFiles);
  }

  if (selectedTrack && selectedEffect) {
    const hasClipboard = Boolean(clipboards[selectedEffect.type]);
    if (selectedEffect.type === "cap" || selectedEffect.type === "icicles") {
      return (
        <WinterInspector
          track={selectedTrack}
          effect={selectedEffect}
          selectedEffectCount={selectedEffectCount}
          selectedSide={selectedSide}
          hasClipboard={hasClipboard}
          onSelectSide={onSelectSide}
          onRenameEffect={(name) => onRenameEffect(selectedTrack.id, selectedEffect.id, name)}
          onUpdate={onUpdateEffects}
          onResetSideKey={onResetSideKey}
          onResetSide={onResetSide}
          onResetAllSides={onResetAllSides}
          onCopy={() => onCopyEffect(selectedEffect)}
          onPaste={onPasteEffect}
        />
      );
    }

    const effShapes =
      selectedEffect.bulbShapes ?? (selectedEffect.assets?.length ? [] : ["classic"]);
    return (
      <GarlandInspector
        track={selectedTrack}
        effect={selectedEffect}
        selectedEffectCount={selectedEffectCount}
        selectedSide={selectedSide}
        hasClipboard={hasClipboard}
        assetPreviews={assetPreviews}
        onSelectSide={onSelectSide}
        onRenameEffect={(name) => onRenameEffect(selectedTrack.id, selectedEffect.id, name)}
        onUpdate={onUpdateEffects}
        onResetSideKey={onResetSideKey}
        onResetSide={onResetSide}
        onResetAllSides={onResetAllSides}
        onCopy={() => onCopyEffect(selectedEffect)}
        onPaste={onPasteEffect}
        onUploadFiles={(files) => onUploadFiles(files, "effect")}
        onAddUrl={(url) =>
          onUpdateEffects(
            {
              assets: [...(selectedEffect.assets ?? []), url],
              poolOrder: appendPoolTokens(
                effShapes,
                selectedEffect.assets ?? [],
                selectedEffect.poolOrder,
                [`a:${url}`],
              ),
            },
            true,
          )
        }
        onRemoveAsset={(id) =>
          onUpdateEffects(
            {
              assets: (selectedEffect.assets ?? []).filter((a) => a !== id),
              poolOrder: (selectedEffect.poolOrder ?? []).filter((t) => t !== `a:${id}`),
            },
            true,
          )
        }
      />
    );
  }

  if (selectedGroup) {
    return (
      <GroupInspector
        group={selectedGroup}
        tracks={selectedGroupTracks}
        size={size}
        onRenameGroup={onRenameGroup}
        onSelectGroupLines={onSelectGroupLines}
        onAddPresetToGroup={onAddPresetToGroup}
        onBatchUpdateTracks={onBatchUpdateTracks}
      />
    );
  }

  if (selectedTrack) {
    if (isActiveVertexForTrack(selectedTrack, selectedTracks.length, selectedVertex)) {
      return (
        <VertexInspector
          track={selectedTrack}
          vertexIndex={selectedVertex.index}
          size={size}
          onUpdateTrack={(patch, record) => onUpdateTrack(selectedTrack.id, patch, record)}
          onSelectVertex={onSelectVertex}
        />
      );
    }

    const targetIds = selectedTracks.map((t) => t.id);
    return (
      <TrackInspector
        track={selectedTrack}
        selectedTracks={selectedTracks}
        size={size}
        onUpdateTrack={(patch, record) => onUpdateTrack(selectedTrack.id, patch, record)}
        onBatchUpdateTracks={onBatchUpdateTracks}
        onAddEffect={(kind) => onAddEffect(selectedTrack.id, kind, targetIds)}
      />
    );
  }

  return (
    <div className={styles.emptyInspector}>
      Select an element or add a new Line, Frame, or Circle.
    </div>
  );
}
