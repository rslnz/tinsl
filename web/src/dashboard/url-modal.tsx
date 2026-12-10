import formStyles from "./ui/form.module.css";
import { Modal } from "./ui/modal.js";
import styles from "./url-modal.module.css";

export function UrlModal({ url, onClose }: { url: string; onClose: () => void }) {
  return (
    <Modal title="OBS Browser Source URL" onClose={onClose}>
      <textarea
        readOnly
        className={`${formStyles.field} ${styles.urlBox}`}
        aria-label="Widget URL"
        value={url}
        onFocus={(e) => e.currentTarget.select()}
      />
    </Modal>
  );
}
