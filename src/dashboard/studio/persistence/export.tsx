import { type CSSProperties, useMemo, useState } from "react";
import type { Video } from "../../../shared/geometry/obs-geometry.js";
import {
  H,
  type Project,
  type Source,
  sourceKey,
  sourceName,
  W,
} from "../../../shared/scene/scene.js";
import { exportItems, visibleByLevel } from "../../../shared/scene/widget.js";
import { collectWidgetUrls } from "../../../shared/widget/codec.js";
import type { WidgetConfig } from "../../../shared/widget/schema.js";
import {
  framedWidget,
  type StandaloneFrame,
  standaloneFrame,
} from "../../../shared/widget/standalone-frame.js";
import { Button } from "../../ui/button.js";
import { Help } from "../../ui/help.js";
import { IconDownload } from "../../ui/icons.js";
import { Actions, Modal } from "../../ui/modal.js";
import { Select } from "../../ui/select.js";
import { Switch } from "../../ui/switch.js";
import { Layers } from "../canvas/player.js";
import { useScenes } from "../scene-context.js";
import { layerName } from "../sidebar/placement.js";
import s from "./export.module.css";

type Standalone = {
  name: string;
  size: Video;
  crop: boolean;
  auto?: boolean;
  shape?: string;
};

async function downloadDecorations(
  scenes: import("../../../shared/scene/scene.js").Scene[],
  scene: number,
  standalone: Standalone | undefined,
  config: WidgetConfig,
  size?: StandaloneFrame,
  source?: Source,
  level?: number,
) {
  if (!config.layers.length) return;

  const { downloadWidgetHtml } = await import("../../export-html.js");

  const parts = [
    standalone?.name,
    scenes[scene]?.name ?? (size && `${size.width}x${size.height}`),
    !standalone && source && sourceName(source, scene),
    level !== undefined && layerName(scenes[scene]?.sources ?? [], level),
  ];

  await downloadWidgetHtml(config, size?.pads ?? [0, 0, 0, 0], parts.filter(Boolean).join("-"), {
    width: size?.width ?? W,
    height: size?.height ?? H,
  });
}

function downloadLabel(busy: boolean, error: boolean) {
  if (busy) return "Preparing…";

  return error ? "Try again" : "Download HTML";
}

export function Export({
  video,
  standalone,
  onCrop,
  scene,
  items,
  styles,
  close,
}: Project & {
  video?: Video;
  standalone?: Standalone;
  onCrop?: (crop: boolean) => void;
  scene: number;
  close: () => void;
}) {
  const { scenes } = useScenes();

  const [key, pick] = useState("");
  const [level, choose] = useState<number>();

  const [error, fail] = useState(false);
  const [busy, setBusy] = useState(false);

  const visible = useMemo(() => exportItems(items), [items]);

  const sources = new Map(visible.map((p) => [sourceKey(p.target), p.target]));
  const source = sources.get(key) ?? (sources.size === 1 ? visible[0]?.target : undefined);

  const selected = useMemo(() => exportItems(visible, source), [visible, source]);

  const batches = visibleByLevel(selected);
  const file = level === undefined ? selected : (batches.get(level) ?? []);

  const size =
    standalone && standaloneFrame(standalone.size, file, styles, standalone.crop, standalone.auto);

  const config = framedWidget(file, styles, size, video);

  async function save() {
    setBusy(true);

    try {
      await downloadDecorations(scenes, scene, standalone, config, size, source, level);
      close();
    } catch {
      fail(true);
      setBusy(false);
    }
  }

  return (
    <Modal
      title={standalone ? `Export ${standalone.name}` : "Export HTML"}
      close={close}
      busy={busy}
      failure={error ? "Could not prepare the HTML file. Try again." : undefined}
    >
      {!standalone && (
        <div className={s.field}>
          <span>Source</span>
          {sources.size > 1 ? (
            <Select
              label="Source"
              className={s.select}
              disabled={busy}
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
                fail(false);
              }}
            />
          ) : (
            <strong>{source && sourceName(source, scene)}</strong>
          )}
        </div>
      )}

      {batches.size > 1 && (
        <div className={s.field}>
          <span>OBS layer</span>
          <Select
            label="OBS layer"
            className={s.select}
            disabled={busy}
            value={level === undefined ? "" : String(level)}
            options={[
              { value: "", label: "One overlay" },
              ...Array.from(batches.keys())
                .reverse()
                .map((n) => ({
                  value: String(n),
                  label: layerName(scenes[scene]?.sources ?? [], n),
                })),
            ]}
            onChange={(next) => {
              fail(false);
              choose(next === "" ? undefined : Number(next));
            }}
          />
        </div>
      )}

      <ExportPreview
        video={video}
        items={file}
        styles={styles}
        size={size}
        standalone={standalone}
        onCrop={onCrop}
      />
      {collectWidgetUrls(config).length > 0 && (
        <p className={s.obsHint}>
          Linked images need a network connection. Add files for offline use.
        </p>
      )}

      <Actions cancel={close}>
        <Button variant="primary" disabled={busy || !file.length} onClick={save}>
          <IconDownload size={16} />
          {downloadLabel(busy, error)}
        </Button>
      </Actions>
    </Modal>
  );
}

function ExportPreview({
  video,
  items,
  styles,
  size,
  standalone,
  onCrop,
}: Project & {
  video?: Video;
  size?: StandaloneFrame;
  standalone?: Standalone;
  onCrop?: (crop: boolean) => void;
}) {
  const dimensions = size ?? video;
  const ratio = dimensions && dimensions.width / dimensions.height;
  const fixed = standalone && !standalone.auto;
  const showCrop = Boolean(fixed && standalone.shape !== "line" && onCrop);
  const expanded = Boolean(fixed && !standalone.crop && size?.pads.some(Boolean));

  return (
    <>
      <div
        className={s.preview}
        style={ratio ? ({ "--scene-ratio": ratio } as CSSProperties) : undefined}
      >
        <Layers items={items} styles={styles} frame={size} size={video} />
      </div>

      <div className={s.caption}>
        <span>{size ? "Browser Source size" : "Decorations only"}</span>
        <span className={s.outputSize}>
          {size ? `${size.width} × ${size.height}` : "Fits browser source"}
          {expanded && standalone && (
            <Help
              warning
              label="Why the export is larger"
            >{`Includes margin beyond ${standalone.size.width} × ${standalone.size.height} so decorations and glow aren’t cut off.`}</Help>
          )}
        </span>
      </div>

      <p className={s.obsHint}>
        In OBS, add a <strong>Browser Source</strong>, check <strong>Local file</strong>, select the
        downloaded HTML{size ? `, and set ${size.width} × ${size.height}` : ""}.
      </p>

      {showCrop && standalone && onCrop && (
        <div className={s.cropRow}>
          <span>Clip edges</span>
          <Switch
            label="Clip decorations at canvas edges"
            checked={standalone.crop}
            onChange={onCrop}
          />
        </div>
      )}
    </>
  );
}
