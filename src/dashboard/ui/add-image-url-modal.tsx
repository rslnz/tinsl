import { useEffect, useRef, useState } from "react";
import { isUrlRef } from "../../shared/widget/codec.js";
import { Button } from "./button.js";
import styles from "./form.module.css";
import { Actions, Modal } from "./modal.js";
import s from "./modal.module.css";

interface Props {
  onAdd: (url: string) => void;
  onClose: () => void;
}

export function AddImageUrlModal({ onAdd, onClose }: Props) {
  const field = useRef<HTMLInputElement>(null);
  const pending = useRef<HTMLImageElement | null>(null);
  const [url, set] = useState("");
  const [checking, wait] = useState(false);
  const [error, fail] = useState("");

  useEffect(() => {
    field.current?.focus();

    return () => {
      pending.current = null;
    };
  }, []);

  function cancel() {
    pending.current = null;
    onClose();
  }

  async function add() {
    const value = url.trim();

    if (!isUrlRef(value) || !URL.canParse(value)) {
      fail("Invalid URL");
      field.current?.focus();
      return;
    }

    const image = new Image();
    pending.current = image;
    wait(true);
    fail("");

    try {
      image.src = value;

      await image.decode();

      if (pending.current !== image) return;

      onAdd(value);
      onClose();
    } catch {
      if (pending.current !== image) return;

      wait(false);
      fail("Can’t load image");
      field.current?.focus();
    }
  }

  return (
    <Modal title="Add image" close={cancel}>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();

          if (!checking) void add();
        }}
      >
        <label className={styles.label}>
          <span className={s.fieldLabel}>
            Image URL
            {error && (
              <span role="alert" id="image-url-error">
                {error}
              </span>
            )}
          </span>
          <input
            ref={field}
            className={styles.field}
            name="url"
            type="url"
            autoComplete="off"
            placeholder="https://example.com/image.png"
            aria-label="Image URL"
            aria-invalid={!!error}
            aria-describedby={error ? "image-url-error" : undefined}
            readOnly={checking}
            value={url}
            onChange={(e) => {
              set(e.target.value);
              fail("");
            }}
          />
        </label>

        <Actions cancel={cancel}>
          <Button type="submit" variant="primary" disabled={checking || !url.trim()}>
            {checking ? "Checking…" : "Add"}
          </Button>
        </Actions>
      </form>
    </Modal>
  );
}
