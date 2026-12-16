import { type ReactNode, useEffect, useRef } from "react";
import { Help } from "../studio/obs/help.js";
import { Button } from "./button.js";
import { IconClose } from "./icons.js";
import s from "./modal.module.css";

export function outsideDialog(
  dialog: HTMLDialogElement,
  event: { clientX: number; clientY: number },
) {
  const { left, right, top, bottom } = dialog.getBoundingClientRect();

  return (
    event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom
  );
}

export function Modal({
  title,
  children,
  close,
  busy = false,
  failure,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
  busy?: boolean;
  failure?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const backdropDown = useRef(false);

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();

    return () => dialog?.close();
  }, []);

  return (
    <dialog
      className={s.dialog}
      aria-label={title}
      ref={ref}
      aria-busy={busy}
      onPointerDown={(e) => {
        backdropDown.current =
          e.button === 0 &&
          e.target === e.currentTarget &&
          !e.currentTarget.querySelector("[data-popover-menu]") &&
          outsideDialog(e.currentTarget, e);
      }}
      onPointerUp={(e) => {
        const outside =
          backdropDown.current &&
          e.button === 0 &&
          e.target === e.currentTarget &&
          outsideDialog(e.currentTarget, e);
        backdropDown.current = false;
        if (outside && !busy) close();
      }}
      onCancel={(e) => {
        e.preventDefault();

        if (!busy) close();
      }}
    >
      <header className={s.title}>
        <h2>{title}</h2>
        {failure && (
          <span role="alert" className={s.failure}>
            Failed<Help label="Error details">{failure}</Help>
          </span>
        )}

        <Button quiet iconOnly disabled={busy} aria-label="Close" onClick={close}>
          <IconClose size={16} />
        </Button>
      </header>

      <div className={s.content} inert={busy}>
        {children}
      </div>
    </dialog>
  );
}

export function Actions({ cancel, children }: { cancel?: () => void; children: ReactNode }) {
  return (
    <div className={s.actions}>
      {cancel && (
        <Button quiet onClick={cancel}>
          Cancel
        </Button>
      )}
      {children}
    </div>
  );
}
