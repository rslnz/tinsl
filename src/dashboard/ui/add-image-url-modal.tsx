import { type FormEvent, useEffect, useRef, useState } from "react";
import { Button } from "./button.js";
import styles from "./form.module.css";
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
        <label className={styles.label}>
          Image URL
          <input
            ref={inputRef}
            type="url"
            name="url"
            className={styles.field}
            placeholder="https://example.com/image.png"
            autoComplete="off"
            spellCheck={false}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? "image-url-error" : undefined}
            value={url}
            onChange={(e) => {
              setUrl(e.target.value);
              if (error) setError(null);
            }}
          />
        </label>
        {error && (
          <p id="image-url-error" className={styles.error} role="alert">
            {error}
          </p>
        )}
        <div className={`${styles.actions} ${styles.endActions}`}>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" disabled={checking || url.trim().length === 0}>
            {checking ? "Checking…" : "Add"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
