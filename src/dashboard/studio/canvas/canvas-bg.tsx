import { type RefObject, useEffect, useEffectEvent, useRef, useState } from "react";
import { deleteAssetBlob, getAssetBlob, restoreAssetBlobs } from "../../state/asset-store.js";
import { type CanvasBg, loadCanvasBg, saveCanvasBg } from "../../state/ui-prefs.js";
import { IconImage, IconTrash, IconUpload } from "../../ui/icons.js";
import { useOutsideDismiss } from "../../ui/use-outside-dismiss.js";
import s from "./canvas-bg.module.css";

export type { CanvasBg };

const CANVAS_BG_IMAGE_ID = "tinsl:canvas-bg-image";

const CANVAS_BGS: ReadonlyArray<{ id: Exclude<CanvasBg, "image">; label: string }> = [
  { id: "light", label: "Light background" },
  { id: "dark", label: "Dark background" },
  { id: "checker", label: "Transparent background" },
];

export function useCanvasBg() {
  const [mode, setMode] = useState<CanvasBg>(loadCanvasBg);
  const [imageUrl, setImageUrl] = useState<string>();
  const urlRef = useRef<string>(undefined);
  const generation = useRef(0);
  const fallbackBg = useRef<Exclude<CanvasBg, "image">>(mode === "image" ? "checker" : mode);

  function replaceUrl(next?: string) {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = next;
    setImageUrl(next);
  }

  const applyInitialBlob = useEffectEvent((blob: Blob | null, gen: number) => {
    if (generation.current !== gen) return;
    if (!blob) {
      setMode((current) => (current === "image" ? "checker" : current));
      if (loadCanvasBg() === "image") saveCanvasBg("checker");
      return;
    }

    replaceUrl(URL.createObjectURL(blob));
  });

  useEffect(() => {
    let active = true;
    const gen = generation.current;

    void getAssetBlob(CANVAS_BG_IMAGE_ID)
      .then((blob) => {
        if (active) applyInitialBlob(blob, gen);
      })
      .catch(() => {
        // Ignore storage read errors.
      });

    return () => {
      active = false;
      if (urlRef.current) {
        URL.revokeObjectURL(urlRef.current);
        urlRef.current = undefined;
      }
    };
  }, []);

  function update(next: CanvasBg) {
    if (next !== "image") fallbackBg.current = next;
    setMode(next);
    saveCanvasBg(next);
  }

  function upload(file: File) {
    if (!file.type.startsWith("image/")) return;
    generation.current += 1;
    replaceUrl(URL.createObjectURL(file));
    update("image");
    void restoreAssetBlobs(new Map([[CANVAS_BG_IMAGE_ID, file]])).catch(() => {
      // Keep the in-memory background even if IndexedDB is unavailable.
    });
  }

  function remove() {
    generation.current += 1;
    replaceUrl(undefined);
    if (mode === "image") update(fallbackBg.current);
    void deleteAssetBlob(CANVAS_BG_IMAGE_ID).catch(() => {
      // Ignore storage errors so the background is still cleared in memory.
    });
  }

  return {
    mode: mode === "image" && !imageUrl ? "checker" : mode,
    imageUrl,
    setMode: update,
    upload,
    remove,
  };
}

function SwatchButton({
  kind,
  label,
  active,
  imageUrl,
  onClick,
}: {
  kind: CanvasBg;
  label: string;
  active: boolean;
  imageUrl?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={s.bgSwatch}
      data-kind={kind}
      style={kind === "image" && imageUrl ? { backgroundImage: `url(${imageUrl})` } : undefined}
      aria-label={label}
      aria-pressed={active}
      title={label}
      onClick={onClick}
    />
  );
}

function CanvasBgMenu({
  value,
  imageUrl,
  uploadRef,
  onChange,
  onPickFile,
  onRemove,
}: {
  value: CanvasBg;
  imageUrl?: string;
  uploadRef: RefObject<HTMLButtonElement | null>;
  onChange: (next: CanvasBg) => void;
  onPickFile: () => void;
  onRemove: () => void;
}) {
  return (
    <span
      className={s.bgPopMenu}
      data-popover-menu=""
      role="toolbar"
      aria-label="Canvas background"
    >
      {imageUrl && (
        <button
          type="button"
          className={s.bgRemove}
          aria-label="Remove background image"
          title="Remove background image"
          onClick={(e) => {
            onRemove();
            if (e.detail === 0) uploadRef.current?.focus();
          }}
        >
          <IconTrash size={13} />
        </button>
      )}
      <button
        ref={uploadRef}
        type="button"
        className={s.bgUpload}
        aria-label={imageUrl ? "Change background image" : "Upload background image"}
        title={imageUrl ? "Change background image" : "Upload background image"}
        onClick={onPickFile}
      >
        {imageUrl ? <IconUpload size={13} /> : <IconImage size={13} />}
      </button>
      {imageUrl && (
        <SwatchButton
          kind="image"
          label="Image background"
          active={value === "image"}
          imageUrl={imageUrl}
          onClick={() => onChange("image")}
        />
      )}
      {CANVAS_BGS.map((bgOption) => (
        <SwatchButton
          key={bgOption.id}
          kind={bgOption.id}
          label={bgOption.label}
          active={value === bgOption.id}
          onClick={() => onChange(bgOption.id)}
        />
      ))}
    </span>
  );
}

export function CanvasBgControl({
  value,
  imageUrl,
  onChange,
  onUpload,
  onRemove,
}: {
  value: CanvasBg;
  imageUrl?: string;
  onChange: (next: CanvasBg) => void;
  onUpload: (file: File) => void;
  onRemove: () => void;
}) {
  const [openMode, setOpenMode] = useState<"hover" | "click" | null>(null);
  const open = openMode !== null;
  const wrapRef = useRef<HTMLFieldSetElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const uploadRef = useRef<HTMLButtonElement>(null);

  useOutsideDismiss(open, [wrapRef], () => setOpenMode(null), {
    captureEscape: true,
    onEscape: () => {
      const shouldRestore =
        document.activeElement instanceof Node && wrapRef.current?.contains(document.activeElement);
      setOpenMode(null);
      if (shouldRestore) triggerRef.current?.focus();
    },
  });

  return (
    <fieldset
      ref={wrapRef}
      aria-label="Canvas background"
      className={s.bgPop}
      onMouseEnter={() => setOpenMode((cur) => cur ?? "hover")}
      onMouseLeave={() => setOpenMode((cur) => (cur === "hover" ? null : cur))}
      onBlur={(e) => {
        if (e.relatedTarget instanceof Node && wrapRef.current?.contains(e.relatedTarget)) return;
        setOpenMode(null);
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        className={s.bgTrigger}
        aria-label="Canvas background"
        aria-expanded={open}
        title="Canvas background"
        onClick={() => setOpenMode((cur) => (cur === "click" ? null : "click"))}
      >
        <span
          className={s.bgSwatch}
          data-kind={value}
          style={
            value === "image" && imageUrl ? { backgroundImage: `url(${imageUrl})` } : undefined
          }
          aria-hidden="true"
        />
      </button>
      {open && (
        <CanvasBgMenu
          value={value}
          imageUrl={imageUrl}
          uploadRef={uploadRef}
          onChange={onChange}
          onPickFile={() => inputRef.current?.click()}
          onRemove={onRemove}
        />
      )}
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className={s.fileInput}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) onUpload(file);
        }}
      />
    </fieldset>
  );
}
