import { type FormEvent, useEffect, useRef, useState } from "react";
import styles from "./add-image-url-modal.module.css";
import { Modal } from "./modal.js";

export interface AddImageUrlModalProps {
  onAdd: (url: string) => void;
  onClose: () => void;
}

function probeImageUrl(url: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve();
    img.onerror = () => reject(new Error("Could not load image from this URL."));
    img.src = url;
  });
}

export function AddImageUrlModal({ onAdd, onClose }: AddImageUrlModalProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [url, setUrl] = useState("");
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = url.trim();
    if (!/^https?:\/\//i.test(trimmed)) {
      setError("Enter a valid http:// or https:// image URL.");
      return;
    }

    setChecking(true);
    setError(null);
    try {
      await probeImageUrl(trimmed);
      onAdd(trimmed);
      onClose();
    } catch {
      setError("Could not load an image from this URL.");
      setChecking(false);
    }
  };

  return (
    <Modal title="Add Image URL" onClose={onClose}>
      <form className={styles.form} onSubmit={(e) => void handleSubmit(e)}>
        <input
          ref={inputRef}
          type="url"
          className={styles.input}
          placeholder="https://example.com/image.png"
          value={url}
          onChange={(e) => {
            setUrl(e.target.value);
            if (error) setError(null);
          }}
        />
        {error ? <div className={styles.error}>{error}</div> : null}
        <div className={styles.actions}>
          <button type="button" className={styles.cancelBtn} onClick={onClose}>
            Cancel
          </button>
          <button
            type="submit"
            className={styles.submitBtn}
            disabled={checking || url.trim().length === 0}
          >
            {checking ? "Checking…" : "Add"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
