import { Button } from "../ui/button.js";
import { EmptyState } from "../ui/empty-state.js";
import { ICON_SIZE, IconLine } from "../ui/icons.js";
import styles from "./stage.module.css";

export interface StageEmptyProps {
  onAddTrack: (preset: "line") => void;
}

export function StageEmpty({ onAddTrack }: StageEmptyProps) {
  return (
    <div className={styles.emptyOverlay}>
      <EmptyState message="Add a line to start decorating">
        <Button onClick={() => onAddTrack("line")}>
          <IconLine size={ICON_SIZE.sm} />
          <span>Add Line</span>
        </Button>
      </EmptyState>
    </div>
  );
}
