import { useRef, useState } from "react";
import { basePath, widgetOrigin } from "../../shared/routes.js";
import layout from "../studio/studio.module.css";
import { Button } from "../ui/button.js";
import { IconCheck, IconCopy, IconDownload } from "../ui/icons.js";
import { useCopy } from "../ui/use-copy.js";
import s from "./setup.module.css";

export function DockSetupPanel() {
  const url = `${widgetOrigin()}${basePath()}dock/`;
  const [manual, setManual] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const { copied, copy } = useCopy(url, 1600);

  function handleCopy() {
    void copy(
      () => setManual(false),
      () => {
        setManual(true);
        window.requestAnimationFrame(() => input.current?.select());
      },
    );
  }

  return (
    <div className={layout.obsPanel}>
      <strong className={layout.obsPanelTitle}>OBS Dock</strong>
      <ol className={s.steps}>
        <li>
          Open <strong>Docks → Custom Browser Docks</strong>
        </li>
        <li>Paste URL and click Apply</li>
        <li>
          Connect via <strong>Tools → WebSocket Server Settings</strong>
        </li>
      </ol>

      <div className={s.actions}>
        <Button variant={copied ? "selected" : "neutral"} className={s.btn} onClick={handleCopy}>
          {copied ? <IconCheck size={14} /> : <IconCopy size={14} />}
          <span>{copied ? "Copied" : "Copy URL"}</span>
        </Button>
        <a
          className={s.download}
          href={`${basePath()}tinsl-dock.html`}
          download="tinsl-dock.html"
          title="Download offline dock HTML"
        >
          <IconDownload size={14} />
          <span>HTML</span>
        </a>
      </div>

      {manual && (
        <input
          readOnly
          className={s.urlInput}
          value={url}
          aria-label="Dock URL"
          ref={input}
          onFocus={(event) => event.target.select()}
        />
      )}

      <p className={s.note}>Offline: open HTML in a browser and paste its file URL.</p>
    </div>
  );
}
