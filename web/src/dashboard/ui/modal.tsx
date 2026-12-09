import type { ReactNode } from "react";
import { IconButton } from "./icon-button.js";
import { ICON_SIZE, IconClose } from "./icons.js";
import styles from "./modal.module.css";

export interface ModalProps {
  title: string;
  onClose: () => void;
  children: ReactNode;
}

export function Modal({ title, onClose, children }: ModalProps) {
  return (
    <div className={styles.backdrop}>
      <div role="dialog" aria-modal="true" aria-label={title} className={styles.dialog}>
        <div className={styles.header}>
          <h2 className={styles.title}>{title}</h2>
          <IconButton title="Close (Esc)" onClick={onClose}>
            <IconClose size={ICON_SIZE.sm} />
          </IconButton>
        </div>
        {children}
      </div>
    </div>
  );
}
