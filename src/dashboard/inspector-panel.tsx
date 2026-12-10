import type {
  AtmosphereWidget,
  DecorEffect,
  DecorTrack,
  EffectParams,
  EffectType,
  StageSize,
} from "../shared/index.js";
import { AtmosphereInspector } from "./inspectors/atmosphere-inspector.js";
import { TrackInspector } from "./inspectors/track-inspector.js";
import type { TrackPatchEntry } from "./stage/handles-overlay.js";
import type { SelectedVertex } from "./stage/stage-geometry.js";
import type { PasteScope } from "./state/editor-store.js";
import type { AssetTarget } from "./state/widget-assets.js";
import { EmptyState } from "./ui/empty-state.js";

export interface InspectorPanelProps {
  size: StageSize;
  atmosphere?: AtmosphereWidget;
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
  onUpdateAtmosphere: (id: string, patch: Partial<AtmosphereWidget>, record?: boolean) => void;
  onUploadFiles: (files: FileList, target: AssetTarget) => void;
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

function renderSnowPanel(
  snowWidget: AtmosphereWidget,
  assetPreviews: Record<string, string>,
  onUpdateAtmosphere: (patch: Partial<AtmosphereWidget>, record?: boolean) => void,
  onUploadFiles: InspectorPanelProps["onUploadFiles"],
) {
  const snowShapes = snowWidget.flakeShapes ?? (snowWidget.assets?.length ? [] : ["dot"]);
  return (
    <AtmosphereInspector
      key={snowWidget.id}
      widget={snowWidget}
      assetPreviews={assetPreviews}
      onUpdate={onUpdateAtmosphere}
      onUploadFiles={(files) => onUploadFiles(files, { atmosphereId: snowWidget.id })}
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
  size,
  atmosphere,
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
  if (atmosphere) {
    return renderSnowPanel(
      atmosphere,
      assetPreviews,
      (patch, record) => onUpdateAtmosphere(atmosphere.id, patch, record),
      onUploadFiles,
    );
  }

  if (selectedTrack) {
    const targetIds = selectedTracks.map((t) => t.id);
    const primaryId = selectedTrack.id;
    return (
      <TrackInspector
        track={selectedTrack}
        selectedTracks={selectedTracks}
        selectedVertex={selectedVertex}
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
          onUploadEffectFiles: (effectIds, files) => onUploadFiles(files, { effectIds }),
        }}
        onSelectVertex={onSelectVertex}
        onUpdateTrack={(patch, record) => onUpdateTrack(selectedTrack.id, patch, record)}
        onBatchUpdateTracks={onBatchUpdateTracks}
      />
    );
  }

  return <EmptyState message="Select an element to edit its settings." />;
}
