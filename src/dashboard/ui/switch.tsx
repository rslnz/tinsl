import styles from "./switch.module.css";

export interface SwitchProps {
  id?: string;
  checked: boolean;
  mixed?: boolean;
  label: string;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}

export function Switch({ id, checked, label, mixed, disabled = false, onChange }: SwitchProps) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={mixed ? `${label} (mixed)` : label}
      data-mixed={mixed || undefined}
      disabled={disabled}
      className={`${styles.switch} ${checked ? styles.on : ""}`}
      onClick={() => onChange(mixed || !checked)}
    >
      <span className={styles.thumb} />
    </button>
  );
}
