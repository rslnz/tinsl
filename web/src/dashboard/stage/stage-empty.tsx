import { AddElementMenu, type ElementKind } from "../elements/add-element-menu.js";
import { EmptyState } from "../ui/empty-state.js";
import styles from "./stage.module.css";

export function StageEmpty({ onAddElement }: { onAddElement: (kind: ElementKind) => void }) {
  return (
    <div className={styles.emptyOverlay}>
      <EmptyState message="Add an element to start editing">
        <AddElementMenu onAdd={onAddElement} />
      </EmptyState>
    </div>
  );
}
