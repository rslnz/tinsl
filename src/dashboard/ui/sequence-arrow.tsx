import styles from "./color-editor.module.css";

export function SequenceArrow() {
  return (
    <span className={styles.seqArrow} aria-hidden="true">
      ›
    </span>
  );
}
