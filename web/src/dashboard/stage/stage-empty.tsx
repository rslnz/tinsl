import { ICON_SIZE, IconCircle, IconFrame, IconLine } from "../ui/icons.js";
import styles from "./stage.module.css";

export interface StageEmptyProps {
  onAddTrack: (preset: "line" | "frame" | "circle") => void;
}

export function StageEmpty({ onAddTrack }: StageEmptyProps) {
  return (
    <div className={styles.emptyOverlay}>
      <span className={styles.emptyTitle}>Add an element to start decorating</span>
      <div className={styles.emptyBtns}>
        <button type="button" className={styles.emptyBtn} onClick={() => onAddTrack("line")}>
          <IconLine size={ICON_SIZE.sm} />
          <span>Line</span>
        </button>
        <button type="button" className={styles.emptyBtn} onClick={() => onAddTrack("frame")}>
          <IconFrame size={ICON_SIZE.sm} />
          <span>Frame</span>
        </button>
        <button type="button" className={styles.emptyBtn} onClick={() => onAddTrack("circle")}>
          <IconCircle size={ICON_SIZE.sm} />
          <span>Circle</span>
        </button>
      </div>
    </div>
  );
}
