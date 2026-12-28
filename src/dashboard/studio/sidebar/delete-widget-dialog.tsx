import { useState } from "react";
import { Button } from "../../ui/button.js";
import { IconTrash } from "../../ui/icons.js";
import { Actions, Modal } from "../../ui/modal.js";

interface Props {
  name: string;
  remove: () => Promise<boolean | "changed">;
  close: () => void;
}

export function DeleteWidgetDialog({ name, remove, close }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, fail] = useState("");

  async function submit() {
    setBusy(true);
    const result = await remove().catch(() => false);
    if (result === true) return;

    fail(
      result === "changed"
        ? "This widget changed in another tab. Reload before deleting."
        : "Couldn’t delete this widget. Check browser storage and try again.",
    );
    setBusy(false);
  }

  return (
    <Modal title="Delete widget" close={close} busy={busy}>
      <p>
        Permanently delete <strong>{name}</strong> from this browser?
      </p>
      {error && <p role="alert">{error}</p>}
      <Actions cancel={close}>
        <Button data-confirm-danger onClick={submit}>
          <IconTrash size={15} /> Delete
        </Button>
      </Actions>
    </Modal>
  );
}
