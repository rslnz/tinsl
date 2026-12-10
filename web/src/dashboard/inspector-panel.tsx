import type {
  AtmosphereWidget,
  DecorEffect,
  DecorTrack,
  EffectParams,
  EffectType,
  StageSize,
  WidgetKind,
} from "@tinsl/shared";
import styles from "./dashboard-page.module.css";
import { AtmosphereInspector } from "./inspectors/atmosphere-inspector.js";
import { TrackInspector } from "./inspectors/track-inspector.js";
import { VertexInspector } from "./inspectors/vertex-inspector.js";
import type { TrackPatchEntry } from "./stage/handles-overlay.js";
import type { SelectedVertex } from "./stage/stage-geometry.js";
import type { PasteScope } from "./state/editor-store.js";

export interface InspectorPanelProps {
  activeTab: WidgetKind;
  size: StageSize;
  snowWidget: AtmosphereWidget;
  selectedTrack: DecorTrack | undefined;
  selectedTracks: readonly DecorTrack[];
  selectedVertex: SelectedVertex | null;
  clipboards: Partial<Record<EffectType, EffectParams>>;
  assetPreviews: Record<string, string>;
  onSelectVertex: (vertex: SelectedVertex | null) => void;
  onUpdateTrack: (trackId: string, patch: Partial<DecorTrack>, record?: boolean) => void;
  onBatchUpdateTracks: (updates: readonly TrackPatchEntry[], record?: boolean) => void;
  onRenameEffect: (trackId: string, effectId: string, name: string) => void;
  onAddEffect: (
    trackId: string,
    kind: "lights" | "tinsel" | "cap" | "icicles",
    trackIds?: readonly string[],
  ) => void;
  onUpdateEffects: (
    patch: Partial<EffectParams>,
    record?: boolean,
    effectIds?: readonly string[],
  ) => void;
  onToggleEffectsVisible: (effectIds: readonly string[]) => void;
  onMoveEffectOrder: (trackId: string, effectId: string, direction: "up" | "down") => void;
  onDuplicateEffect: (trackId: string, effectId: string) => void;
  onDeleteEffects: (effectIds: readonly string[]) => void;
  onCopyEffect: (effect: DecorEffect) => void;
  onPasteEffect: (scope: PasteScope, effectIds?: readonly string[]) => void;
  onUpdateAtmosphere: (patch: Partial<AtmosphereWidget>, record?: boolean) => void;
  onUploadFiles: (
    files: FileList,
    target: "effect" | "snow",
    effectIds?: readonly string[],
  ) => void;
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
  selectedVertex,
  clipboards,
  assetPreviews,
  onSelectVertex,
  onUpdateTrack,
  onBatchUpdateTracks,
  onRenameEffect,
  onAddEffect,
  onUpdateEffects,
  onToggleEffectsVisible,
  onMoveEffectOrder,
  onDuplicateEffect,
  onDeleteEffects,
  onCopyEffect,
  onPasteEffect,
  onUpdateAtmosphere,
  onUploadFiles,
}: InspectorPanelProps) {
  if (activeTab === "snow") {
    return renderSnowPanel(snowWidget, assetPreviews, onUpdateAtmosphere, onUploadFiles);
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
    const primaryId = targetIds[0] ?? "";
    return (
      <TrackInspector
        track={selectedTrack}
        selectedTracks={selectedTracks}
        size={size}
        effectsProps={{
          clipboards,
          assetPreviews,
          onAddEffect: (kind) => onAddEffect(primaryId, kind, targetIds),
          onUpdateEffects: (effectIds, patch, record) => onUpdateEffects(patch, record, effectIds),
          onRenameEffect,
          onToggleEffectsVisible,
          onMoveEffectOrder,
          onDuplicateEffect,
          onDeleteEffects,
          onCopyEffect,
          onPasteEffect: (effectIds, scope) => onPasteEffect(scope, effectIds),
          onUploadEffectFiles: (effectIds, files) => onUploadFiles(files, "effect", effectIds),
        }}
        onUpdateTrack={(patch, record) => onUpdateTrack(selectedTrack.id, patch, record)}
        onBatchUpdateTracks={onBatchUpdateTracks}
      />
    );
  }

  return (
    <div className={styles.emptyInspector}>Select a line or add a new one to start decorating.</div>
  );
}
