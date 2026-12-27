import { type CSSProperties, useMemo, useRef, useState } from "react";
import type { Video } from "../../../shared/geometry/obs-geometry.js";
import {
  H,
  isItemHidden,
  type Placement,
  type Project,
  sourceKey,
  sourceName,
  W,
} from "../../../shared/scene/scene.js";
import { exportItems, visibleByLevel } from "../../../shared/scene/widget.js";
import type { FramePads } from "../../../shared/widget/schema.js";
import { framedWidget } from "../../../shared/widget/standalone-frame.js";
import { Button } from "../../ui/button.js";
import { IconButton } from "../../ui/icon-button.js";
import { ICON_SIZE, IconCheck, IconCopy, IconDownload } from "../../ui/icons.js";
import { Modal } from "../../ui/modal.js";
import { Select } from "../../ui/select.js";
import { useCopy } from "../../ui/use-copy.js";
import { Layers } from "../canvas/player.js";
import { useScenes } from "../scene-context.js";
import { layerName } from "../sidebar/placement.js";
import s from "./export.module.css";
import { downloadLabel, useWidgetExport } from "./use-widget-export.js";

const ZERO_PADS: FramePads = [0, 0, 0, 0];
const SCENE_SIZE: Video = { width: W, height: H };

function useExportSelection(
  items: Placement[],
  hiddenScenes: Project["hiddenScenes"],
  hiddenSources: Project["hiddenSources"],
) {
  const [key, pick] = useState("");
  const [level, choose] = useState<number>();

  const visible = useMemo(
    () => exportItems(items.filter((item) => !isItemHidden(item, { hiddenScenes, hiddenSources }))),
    [items, hiddenScenes, hiddenSources],
  );

  const sources = new Map(visible.map((p) => [sourceKey(p.target), p.target]));
  const source = sources.get(key) ?? (sources.size === 1 ? visible[0]?.target : undefined);
  const selected = useMemo(() => exportItems(visible, source), [visible, source]);
  const batches = useMemo(() => visibleByLevel(selected), [selected]);

  const activeLevel = level !== undefined && batches.has(level) ? level : undefined;
  const file = useMemo(
    () => (activeLevel === undefined ? selected : (batches.get(activeLevel) ?? [])),
    [activeLevel, selected, batches],
  );

  return { key, pick, choose, sources, source, batches, activeLevel, file };
}

export function Export({
  video,
  scene,
  items,
  styles,
  hiddenScenes,
  hiddenSources,
  close,
}: Project & {
  video?: Video;
  scene: number;
  close: () => void;
}) {
  const { scenes } = useScenes();
  const { key, pick, choose, sources, source, batches, activeLevel, file } = useExportSelection(
    items,
    hiddenScenes,
    hiddenSources,
  );
  const config = useMemo(() => framedWidget(file, styles, undefined, video), [file, styles, video]);
  const exp = useWidgetExport({ config, pads: ZERO_PADS, size: SCENE_SIZE });

  const sceneSources = scenes[scene]?.sources ?? [];

  async function save() {
    const parts = [
      scenes[scene]?.name,
      source && sourceName(source, scene),
      activeLevel !== undefined && layerName(sceneSources, activeLevel),
    ];
    if (await exp.download(parts.filter(Boolean).join("-"))) close();
  }

  const ratio = video && video.width / video.height;

  return (
    <Modal
      title="Export"
      close={close}
      busy={exp.busy}
      failure={exp.error ? "Could not prepare the HTML file. Try again." : undefined}
    >
      <div className={s.field}>
        <span>Source</span>
        {sources.size > 1 ? (
          <Select
            label="Source"
            className={s.select}
            disabled={exp.busy}
            value={key}
            options={[
              { value: "", label: "All decorations" },
              ...Array.from(sources, ([id, src]) => ({
                value: id,
                label: sourceName(src, scene),
              })),
            ]}
            onChange={(next) => {
              pick(next);
              choose(undefined);
              exp.clearError();
            }}
          />
        ) : (
          <strong>{source && sourceName(source, scene)}</strong>
        )}
      </div>

      {batches.size > 1 && (
        <div className={s.field}>
          <span>OBS layer</span>
          <Select
            label="OBS layer"
            className={s.select}
            disabled={exp.busy}
            value={activeLevel === undefined ? "" : String(activeLevel)}
            options={[
              { value: "", label: "One overlay" },
              ...Array.from(batches.keys())
                .reverse()
                .map((n) => ({ value: String(n), label: layerName(sceneSources, n) })),
            ]}
            onChange={(next) => {
              exp.clearError();
              choose(next === "" ? undefined : Number(next));
            }}
          />
        </div>
      )}

      <div
        className={s.preview}
        style={ratio ? ({ "--scene-ratio": ratio } as CSSProperties) : undefined}
      >
        <Layers items={file} styles={styles} size={video} />
      </div>

      <div className={s.caption}>
        <span>Decorations only</span>
        <span className={s.outputSize}>Fits browser source</span>
      </div>

      <ExportFooter exp={exp} disabled={exp.busy || !file.length} onDownload={save} />
    </Modal>
  );
}

function ExportFooter({
  exp,
  disabled,
  onDownload,
}: {
  exp: ReturnType<typeof useWidgetExport>;
  disabled: boolean;
  onDownload: () => void;
}) {
  return (
    <>
      {exp.canUseUrl ? (
        <div className={s.urlSection}>
          <UrlCopyRow directUrl={exp.directUrl} disabled={disabled} onDownload={onDownload} />
        </div>
      ) : (
        <div className={s.offlineRow}>
          <div className={s.offlineText}>
            <strong>Offline HTML</strong>
            <span>
              {exp.hasLocalImages
                ? "Uploaded images require an offline HTML file."
                : "Too large for a direct URL — use offline HTML in OBS."}
            </span>
          </div>
          <Button variant="primary" disabled={disabled} onClick={onDownload}>
            <IconDownload size={15} />
            {downloadLabel(exp.busy, exp.error)}
          </Button>
        </div>
      )}

      {exp.directUrl && (
        <p className={s.obsHint}>
          Paste the URL into an OBS <strong>Browser Source</strong>, or download an offline HTML
          file.
        </p>
      )}
      {exp.hasLinkedImages && (
        <p className={s.obsHint}>
          Linked images need a network connection. Add files for offline use.
        </p>
      )}
    </>
  );
}

function UrlCopyRow({
  directUrl,
  disabled,
  onDownload,
}: {
  directUrl: string | null;
  disabled: boolean;
  onDownload: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const selectOnMouseUp = useRef(false);
  const { copied, copy } = useCopy(directUrl, 1500);

  return (
    <div className={s.urlRow}>
      <input
        ref={inputRef}
        type="text"
        readOnly
        aria-label="Browser Source URL"
        className={s.urlInput}
        value={directUrl ?? "Preparing URL…"}
        onMouseDown={(e) => {
          if (document.activeElement !== e.currentTarget) selectOnMouseUp.current = true;
        }}
        onFocus={(e) => e.currentTarget.select()}
        onMouseUp={(e) => {
          if (!selectOnMouseUp.current) return;
          selectOnMouseUp.current = false;
          e.preventDefault();
        }}
        onBlur={() => {
          selectOnMouseUp.current = false;
        }}
      />
      <Button
        variant="primary"
        disabled={!directUrl}
        onClick={() =>
          void copy(undefined, () => {
            inputRef.current?.focus();
            inputRef.current?.select();
          })
        }
      >
        {copied ? <IconCheck size={ICON_SIZE.sm} /> : <IconCopy size={ICON_SIZE.sm} />}
        {copied ? "Copied" : "Copy"}
      </Button>
      <IconButton
        title="Download offline HTML"
        aria-label="Download offline HTML"
        disabled={disabled}
        onClick={onDownload}
      >
        <IconDownload size={16} />
      </IconButton>
    </div>
  );
}
