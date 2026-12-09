import { Modal } from "./ui/modal.js";
import styles from "./url-modal.module.css";

export function UrlModal({ url, onClose }: { url: string; onClose: () => void }) {
  return (
    <Modal title="OBS Browser Source URL" onClose={onClose}>
      <textarea
        readOnly
        className={styles.urlBox}
        value={url}
        onFocus={(e) => e.currentTarget.select()}
      />
    </Modal>
  );
}
