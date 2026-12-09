import { ICON_SIZE, IconLine } from "../ui/icons.js";
import styles from "./stage.module.css";

export interface StageEmptyProps {
  onAddTrack: (preset: "line" | "frame" | "circle") => void;
}

export function StageEmpty({ onAddTrack }: StageEmptyProps) {
  return (
    <div className={styles.emptyOverlay}>
      <span className={styles.emptyTitle}>Add a line to start decorating</span>
      <div className={styles.emptyBtns}>
        <button type="button" className={styles.emptyBtn} onClick={() => onAddTrack("line")}>
          <IconLine size={ICON_SIZE.sm} />
          <span>Add Line</span>
        </button>
      </div>
    </div>
  );
}
