import { useRef, useState } from "react";
import { basePath } from "../../shared/routes.js";
import { Button } from "../ui/button.js";
import { IconDownload } from "../ui/icons.js";
import { Modal } from "../ui/modal.js";
import s from "./setup.module.css";

export function DockSetup({ close }: { close: () => void }) {
  const url = new URL(`${basePath()}dock/`, location.origin).href;
  const input = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState("");

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setStatus("Copied");
    } catch {
      input.current?.select();
      setStatus("Copy the selected URL manually.");
    }
  }

  return (
    <Modal title="OBS dock" close={close}>
      <p>
        In OBS, open <strong>Docks → Custom Browser Docks</strong>. Name the dock tinsl, paste this
        URL and click Apply.
      </p>
      <div className={s.row}>
        <input
          readOnly
          value={url}
          aria-label="Dock URL"
          ref={input}
          onFocus={(event) => event.target.select()}
        />
        <Button variant="primary" onClick={copy}>
          Copy URL
        </Button>
      </div>
      {status && <p role="status">{status}</p>}
      <p>
        Connect the dock using{" "}
        <strong>Tools → WebSocket Server Settings → Show Connect Info</strong>. Apply any pending
        changes in Studio first.
      </p>
      <a className={s.download} href={`${basePath()}tinsl-dock.html`} download="tinsl-dock.html">
        <IconDownload size={15} /> Download dock HTML
      </a>
      <p>
        For a local dock, open the file in a browser and use its file URL in OBS. Live overlays
        still load from the tinsl website.
      </p>
    </Modal>
  );
}
