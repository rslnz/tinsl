import { useMemo, useState } from "react";
import type { Project } from "../../../shared/scene/scene.js";
import { clipsLayout, type WidgetLayout } from "../../../shared/widget/layout.js";
import type { StandaloneOutput } from "../../../shared/widget/standalone-frame.js";
import { loadCardOpen, saveCardOpen } from "../../state/ui-prefs.js";
import { Button } from "../../ui/button.js";
import { Help } from "../../ui/help.js";
import { IconCheck, IconChevronRight, IconCopy, IconDownload } from "../../ui/icons.js";
import { useCopy } from "../../ui/use-copy.js";
import { WidgetLayoutFields } from "../sidebar/widget-settings.js";
import s from "./export-bar.module.css";
import { downloadLabel, useWidgetExport } from "./use-widget-export.js";

interface Props {
  name: string;
  layout: WidgetLayout;
  output: StandaloneOutput;
  project: Project;
  configure: (next: WidgetLayout) => void;
}

function OutputActions({
  exp,
  hasItems,
  copied,
  copyFailed,
  onCopy,
  onDownload,
}: {
  exp: ReturnType<typeof useWidgetExport>;
  hasItems: boolean;
  copied: boolean;
  copyFailed: boolean;
  onCopy: () => void;
  onDownload: () => void;
}) {
  if (!hasItems) return <span className={s.empty}>Add a decoration to export for OBS</span>;

  if (!exp.canUseUrl) {
    return (
      <>
        <span className={s.subtitle}>Add HTML as a Local file in OBS</span>
        <div className={s.offline}>
          <span className={s.offlineReason}>
            {exp.hasLocalImages
              ? "Uploaded images require offline HTML"
              : "Too large for URL — use offline HTML"}
          </span>
          <Button variant="neutral" disabled={exp.busy} className={s.btn} onClick={onDownload}>
            <IconDownload size={14} />
            <span>{downloadLabel(exp.busy, exp.error)}</span>
          </Button>
        </div>
      </>
    );
  }

  const copyText = copied ? "Copied" : copyFailed ? "Copy failed" : "Copy URL";

  return (
    <>
      <span className={s.subtitle}>
        {copyFailed ? "Clipboard blocked — use HTML instead" : "Add URL or HTML to OBS"}
      </span>
      <div className={s.actions}>
        <Button
          variant={copied ? "selected" : "neutral"}
          className={s.btn}
          disabled={!exp.directUrl}
          onClick={onCopy}
        >
          {copied ? <IconCheck size={14} /> : <IconCopy size={14} />}
          <span>{copyText}</span>
        </Button>
        <Button
          title="Download offline HTML file (add as Local file in OBS)"
          aria-label="Download offline HTML"
          disabled={exp.busy}
          className={s.btn}
          onClick={onDownload}
        >
          <IconDownload size={14} />
          <span>{downloadLabel(exp.busy, exp.error, true)}</span>
        </Button>
      </div>
    </>
  );
}

export function WidgetExportBar({ name, layout, output, project, configure }: Props) {
  const [settingsOpen, setSettingsOpen] = useState(() =>
    loadCardOpen("sidebar:widget-canvas", false),
  );
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  const { frame, config } = output;
  const exportSize = useMemo(
    () => ({ width: frame.width, height: frame.height }),
    [frame.width, frame.height],
  );
  const exp = useWidgetExport({ config, pads: frame.pads, size: exportSize, debounceMs: 200 });
  const { copied, copy: copyUrl } = useCopy(exp.directUrl, 1600);
  const copyFailed = failedUrl !== null && failedUrl === exp.directUrl;

  const hasItems = config.layers.length > 0;
  const expanded = Boolean(!layout.auto && !clipsLayout(layout) && frame.pads.some(Boolean));
  const sizeLabel = hasItems
    ? `${frame.width} × ${frame.height}`
    : layout.auto
      ? "Auto"
      : `${layout.size.width} × ${layout.size.height}`;

  return (
    <section className={s.bar} aria-label="Browser Source">
      <div className={s.meta}>
        <button
          type="button"
          className={s.toggle}
          aria-expanded={settingsOpen}
          onClick={() => {
            const next = !settingsOpen;
            setSettingsOpen(next);
            saveCardOpen("sidebar:widget-canvas", next);
          }}
        >
          <IconChevronRight className={s.chevron} size={13} />
          <span className={s.title}>Output</span>
        </button>
        <span className={s.size} title="Browser Source width × height in OBS">
          {sizeLabel}
          {expanded && (
            <Help
              warning
              label="Why the Browser Source is larger"
            >{`Includes margin beyond ${layout.size.width} × ${layout.size.height} so decorations and glow aren’t cut off.`}</Help>
          )}
          {exp.hasLinkedImages && (
            <Help warning label="Linked images notice">
              Linked images need a network connection. Upload files for offline HTML.
            </Help>
          )}
        </span>
      </div>

      {settingsOpen && (
        <div className={s.settings}>
          <WidgetLayoutFields layout={layout} project={project} configure={configure} />
        </div>
      )}

      <OutputActions
        exp={exp}
        hasItems={hasItems}
        copied={copied}
        copyFailed={copyFailed}
        onCopy={() => {
          setFailedUrl(null);
          void copyUrl(undefined, () => setFailedUrl(exp.directUrl));
        }}
        onDownload={() => void exp.download(name || `${frame.width}x${frame.height}`)}
      />
    </section>
  );
}
