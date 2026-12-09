import type {
  AtmosphereWidget,
  DecorEffect,
  DecorTrack,
  EffectParams,
  WidgetKind,
} from "@tinsl/shared";
import styles from "./dashboard-page.module.css";
import { AtmosphereInspector } from "./inspectors/atmosphere-inspector.js";
import { GarlandInspector } from "./inspectors/garland-inspector.js";
import { TrackInspector } from "./inspectors/track-inspector.js";
import { WinterInspector } from "./inspectors/winter-inspector.js";
import type { PasteScope } from "./state/editor-store.js";

export interface InspectorPanelProps {
  activeTab: WidgetKind;
  snowWidget: AtmosphereWidget;
  selectedTrack: DecorTrack | undefined;
  selectedEffect: DecorEffect | undefined;
  selectedSide: number | null;
  hasClipboard: boolean;
  assetPreviews: Record<string, string>;
  onSelectSide: (side: number | null) => void;
  onUpdateTrack: (trackId: string, patch: Partial<DecorTrack>, record?: boolean) => void;
  onAddEffect: (trackId: string, kind: "lights" | "tinsel" | "cap" | "icicles") => void;
  onUpdateEffects: (patch: Partial<EffectParams>, record?: boolean) => void;
  onResetSideKey: (key: keyof EffectParams) => void;
  onResetAllSides: () => void;
  onCopyEffect: (effect: DecorEffect) => void;
  onPasteEffect: (scope: PasteScope) => void;
  onUpdateAtmosphere: (patch: Partial<AtmosphereWidget>, record?: boolean) => void;
  onUploadFiles: (files: FileList, target: "effect" | "snow") => void;
}

export function InspectorPanel({
  activeTab,
  snowWidget,
  selectedTrack,
  selectedEffect,
  selectedSide,
  hasClipboard,
  assetPreviews,
  onSelectSide,
  onUpdateTrack,
  onAddEffect,
  onUpdateEffects,
  onResetSideKey,
  onResetAllSides,
  onCopyEffect,
  onPasteEffect,
  onUpdateAtmosphere,
  onUploadFiles,
}: InspectorPanelProps) {
  if (activeTab === "snow") {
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
              poolOrder: [...(snowWidget.poolOrder ?? []), `a:${url}`],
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

  if (selectedTrack && selectedEffect) {
    if (selectedEffect.type === "cap" || selectedEffect.type === "icicles") {
      return (
        <WinterInspector
          effect={selectedEffect}
          isEdgesTrack={selectedTrack.kind === "edges"}
          selectedSide={selectedSide}
          onSelectSide={onSelectSide}
          onUpdate={onUpdateEffects}
          onResetSideKey={onResetSideKey}
          onResetAllSides={onResetAllSides}
        />
      );
    }

    return (
      <GarlandInspector
        effect={selectedEffect}
        isEdgesTrack={selectedTrack.kind === "edges"}
        selectedSide={selectedSide}
        hasClipboard={hasClipboard}
        assetPreviews={assetPreviews}
        onSelectSide={onSelectSide}
        onUpdate={onUpdateEffects}
        onResetSideKey={onResetSideKey}
        onResetAllSides={onResetAllSides}
        onCopy={() => onCopyEffect(selectedEffect)}
        onPaste={onPasteEffect}
        onUploadFiles={(files) => onUploadFiles(files, "effect")}
        onAddUrl={(url) =>
          onUpdateEffects(
            {
              assets: [...(selectedEffect.assets ?? []), url],
              poolOrder: [...(selectedEffect.poolOrder ?? []), `a:${url}`],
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

  if (selectedTrack) {
    return (
      <TrackInspector
        track={selectedTrack}
        onUpdateTrack={(patch, record) => onUpdateTrack(selectedTrack.id, patch, record)}
        onAddEffect={(kind) => onAddEffect(selectedTrack.id, kind)}
      />
    );
  }

  return (
    <div className={styles.emptyInspector}>
      Select an element or add a new Line, Frame, or Circle.
    </div>
  );
}
