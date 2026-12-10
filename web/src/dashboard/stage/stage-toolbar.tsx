import { useRef } from "react";
import { IconButton } from "../ui/icon-button.js";
import {
  ICON_SIZE,
  IconClean,
  IconGrid,
  IconImage,
  IconMoon,
  IconPause,
  IconPlay,
  IconRedo,
  IconUndo,
} from "../ui/icons.js";
import type { StageBgMode } from "./stage.js";
import styles from "./stage.module.css";

export interface ToolbarHistory {
  canUndo: boolean;
  canRedo: boolean;
  step: (direction: "undo" | "redo") => void;
}

function HistoryControls({ canUndo, canRedo, step }: ToolbarHistory) {
  return (
    <fieldset
      className={`${styles.toolGroup} ${styles.toolbarHistory}`}
      aria-label="Widget history"
    >
      <IconButton title="Undo (Cmd/Ctrl+Z)" disabled={!canUndo} onClick={() => step("undo")}>
        <IconUndo size={ICON_SIZE.sm} />
      </IconButton>
      <IconButton title="Redo (Cmd/Ctrl+Shift+Z)" disabled={!canRedo} onClick={() => step("redo")}>
        <IconRedo size={ICON_SIZE.sm} />
      </IconButton>
    </fieldset>
  );
}

export interface StageToolbarProps {
  zoomPct: number;
  paused: boolean;
  history: ToolbarHistory;
  cleanPreview: boolean;
  bgMode: StageBgMode;
  bgImageUrl: string | null;
  onTogglePaused: () => void;
  onToggleClean: () => void;
  onChangeBgMode: (mode: StageBgMode) => void;
  onUploadBgImage: (file: File) => void;
}

export function StageToolbar({
  zoomPct,
  paused,
  history,
  cleanPreview,
  bgMode,
  bgImageUrl,
  onTogglePaused,
  onToggleClean,
  onChangeBgMode,
  onUploadBgImage,
}: StageToolbarProps) {
  const bgFileRef = useRef<HTMLInputElement | null>(null);
  return (
    <div className={styles.toolbar}>
      <HistoryControls {...history} />
      <span className={styles.toolDivider} aria-hidden="true" />

      <div className={styles.toolGroup}>
        <input
          ref={bgFileRef}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onUploadBgImage(file);
            e.target.value = "";
          }}
        />
        <IconButton
          title="Transparency grid"
          active={bgMode === "grid"}
          onClick={() => onChangeBgMode("grid")}
        >
          <IconGrid size={ICON_SIZE.sm} />
        </IconButton>
        <IconButton
          title="Dark background"
          active={bgMode === "dark"}
          onClick={() => onChangeBgMode("dark")}
        >
          <IconMoon size={ICON_SIZE.sm} />
        </IconButton>
        <IconButton
          title="OBS screenshot background"
          active={bgMode === "image"}
          onClick={() => {
            if (bgImageUrl && bgMode !== "image") onChangeBgMode("image");
            else bgFileRef.current?.click();
          }}
        >
          <IconImage size={ICON_SIZE.sm} />
        </IconButton>
      </div>

      <span className={styles.toolDivider} aria-hidden="true" />

      <div className={styles.toolGroup}>
        <IconButton title={paused ? "Play (Space)" : "Pause (Space)"} onClick={onTogglePaused}>
          {paused ? <IconPlay size={ICON_SIZE.sm} /> : <IconPause size={ICON_SIZE.sm} />}
        </IconButton>
        <IconButton
          title="Clean preview (hide handles)"
          active={cleanPreview}
          onClick={onToggleClean}
        >
          <IconClean size={ICON_SIZE.sm} />
        </IconButton>
      </div>
      <span className={styles.toolDivider} aria-hidden="true" />
      <span className={styles.zoomBadge}>{zoomPct}%</span>
    </div>
  );
}
