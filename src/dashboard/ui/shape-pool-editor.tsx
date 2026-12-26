import type { ReactNode } from "react";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { type ColorOrderMode, isUrlRef } from "../../shared/index.js";
import { MAX_POOL_ITEMS } from "../../shared/widget/schema.js";
import { storeImages } from "../state/project-images.js";
import { AddImageUrlModal } from "./add-image-url-modal.js";
import { Button } from "./button.js";
import palette from "./color-editor.module.css";
import { ICON_SIZE, IconPlus } from "./icons.js";
import { OrderToggle, SequenceArrow } from "./order-toggle.js";
import { PoolPicker } from "./pool-picker.js";
import { Popover } from "./popover.js";
import sectionStyles from "./section-header.module.css";
import { ShapePoolRow } from "./shape-pool-row.js";
import { reorderArray, usePoolReorder } from "./use-pool-reorder.js";

function resolveOrderedTokens(
  shapes: readonly string[],
  assets: readonly string[],
  poolOrder?: readonly string[],
): string[] {
  const valid = [...shapes.map((s) => `s:${s}`), ...assets.map((a) => `a:${a}`)];
  const validSet = new Set(valid);
  const out: string[] = [];

  if (Array.isArray(poolOrder)) {
    for (const tok of poolOrder) {
      if (validSet.has(tok) && !out.includes(tok)) out.push(tok);
    }
  }

  for (const tok of valid) {
    if (!out.includes(tok)) out.push(tok);
  }

  return out;
}

function replacePoolToken(tokens: readonly string[], previous: string, next: string) {
  return tokens.map((token) => (token === previous ? next : token === next ? previous : token));
}

function splitPool(order: string[]) {
  return {
    shapes: order.filter((token) => token.startsWith("s:")).map((token) => token.slice(2)),
    assets: order.filter((token) => token.startsWith("a:")).map((token) => token.slice(2)),
    poolOrder: order,
  };
}

export interface ShapeOption {
  id: string;
  label: string;
}

export interface ShapePoolEditorProps {
  single?: boolean;
  kind: "bulb" | "flake";
  options: readonly ShapeOption[];
  selectedShapes: readonly string[];
  assets: readonly string[];
  poolOrder?: readonly string[];
  shapeMode?: ColorOrderMode;

  labelNote?: ReactNode;
  onChangeShapes: (shapes: string[], poolOrder: string[], assets?: string[]) => void;
  onReorderPool?: (poolOrder: string[]) => void;
  onChangeMode?: (mode: ColorOrderMode) => void;
}

function assetLabel(id: string, assets: readonly string[]): string {
  if (isUrlRef(id)) {
    const seg = id.split("?")[0]?.split("/").filter(Boolean) ?? [];
    return seg[seg.length - 1] || "Image";
  }

  return `Image ${assets.indexOf(id) + 1}`;
}

async function storeFilesSafely(files: File[]): Promise<string[] | null> {
  try {
    return await storeImages(files);
  } catch {
    return null;
  }
}

function useImageFiles(accept: (ids: string[], target?: string) => void) {
  const input = useRef<HTMLInputElement>(null);
  const target = useRef<string | undefined>(undefined);
  const mounted = useRef(true);
  const onAccept = useEffectEvent(accept);
  const [error, fail] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  function open(token?: string) {
    if (!input.current || loading) return;

    fail("");
    target.current = token;
    input.current.multiple = !token;
    input.current.click();
  }

  async function load(files: File[], remaining: number) {
    if (!files.length) return;
    const limit = target.current ? 1 : remaining;
    if (files.length > limit) return fail("Too many images");

    setLoading(true);
    const ids = await storeFilesSafely(files);
    if (!mounted.current) return;
    setLoading(false);
    if (ids) onAccept(ids, target.current);
    else fail("Can’t load image");
  }

  return { input, open, load, error, loading };
}

function poolActions(props: ShapePoolEditorProps, all: string[], remaining: number) {
  const { selectedShapes, onChangeShapes, assets, poolOrder } = props;

  const toggleShape = (id: string) => {
    const exists = selectedShapes.includes(id);
    if (exists ? all.length <= 1 : remaining === 0) return;

    const nextShapes = exists ? selectedShapes.filter((s) => s !== id) : [...selectedShapes, id];
    onChangeShapes(nextShapes, resolveOrderedTokens(nextShapes, assets, poolOrder));
  };

  function writePool(order: string[]) {
    const { shapes, assets } = splitPool(order);
    onChangeShapes(shapes, order, assets);
  }

  function replace(previous: string, next: string) {
    if (all.includes(previous)) writePool(replacePoolToken(all, previous, next));
  }

  function addImages(ids: string[], previous?: string) {
    const next = ids.map((id) => `a:${id}`);
    if (previous) {
      if (next[0]) replace(previous, next[0]);
      return;
    }

    if (remaining) writePool([...new Set([...all, ...next])].slice(0, all.length + remaining));
  }

  return { toggleShape, writePool, replace, addImages };
}

function usePool(props: ShapePoolEditorProps) {
  const { selectedShapes, assets, options, shapeMode = "seq", poolOrder, onReorderPool } = props;

  const [urlTarget, setUrlTarget] = useState<string | null>(null);

  const all = resolveOrderedTokens(selectedShapes, assets, poolOrder);
  const tokens = props.single ? all.slice(0, 1) : all;

  const reorder = usePoolReorder(shapeMode === "seq" && !!onReorderPool, (from, to) => {
    onReorderPool?.(reorderArray(tokens, from, to));
  });

  const remaining = Math.max(0, (props.single ? 1 : MAX_POOL_ITEMS) - tokens.length);
  const labelMap = new Map(options.map((o) => [o.id, o.label]));

  const nameOf = (token: string) =>
    token.startsWith("a:")
      ? assetLabel(token.slice(2), assets)
      : (labelMap.get(token.slice(2)) ?? token.slice(2));

  const actions = poolActions(props, all, remaining);

  const files = useImageFiles(actions.addImages);

  return { tokens, remaining, reorder, nameOf, files, urlTarget, setUrlTarget, ...actions };
}

type Pool = ReturnType<typeof usePool>;

function picker(props: ShapePoolEditorProps, pool: Pool, close: () => void, token?: string) {
  const { kind, options, selectedShapes } = props;
  const { tokens, writePool, toggleShape, files, setUrlTarget } = pool;

  return (
    <PoolPicker
      kind={kind}
      options={options}
      selectedShapes={props.single ? splitPool(tokens).shapes : selectedShapes}
      replacing={!!token}
      canRemove={tokens.length > 1}
      onRemove={() => {
        if (token) writePool(tokens.filter((t) => t !== token));

        close();
      }}
      toggleShape={(id) => {
        if (!token) return toggleShape(id);

        pool.replace(token, `s:${id}`);
        close();
      }}
      onFile={
        files.loading
          ? undefined
          : () => {
              close();
              files.open(token);
            }
      }
      onUrl={() => {
        close();
        setUrlTarget(token ?? "");
      }}
    />
  );
}

function Slots({ props, pool }: { props: ShapePoolEditorProps; pool: Pool }) {
  const { tokens, remaining, reorder, nameOf } = pool;
  const { shapeMode = "seq", onReorderPool, kind } = props;

  return (
    <div className={palette.poolStack}>
      <ul className={palette.swatches} aria-label="Shapes & images" {...reorder}>
        {tokens.map((tok, index) => {
          return (
            <ShapePoolRow
              key={tok}
              kind={kind}
              token={tok}
              name={nameOf(tok)}
              arrow={shapeMode === "seq" && index % 7 !== 0 && <SequenceArrow />}
              draggable={Boolean(onReorderPool && tokens.length > 1 && shapeMode === "seq")}
              index={index}
            >
              {(close) => picker(props, pool, close, tok)}
            </ShapePoolRow>
          );
        })}
        {remaining > 0 && (
          <li className={palette.swatchSlot}>
            {shapeMode === "seq" && tokens.length % 7 !== 0 && <SequenceArrow />}

            <Popover
              title="Add shape or image"
              trigger={(trigger) => (
                <Button
                  {...trigger}
                  iconOnly
                  className={palette.addSwatch}
                  aria-label="Add shape or image"
                  title="Add shape or image"
                >
                  <IconPlus size={ICON_SIZE.sm} />
                </Button>
              )}
            >
              {(close) => picker(props, pool, close)}
            </Popover>
          </li>
        )}
      </ul>
    </div>
  );
}

// The dialog and pending image loads must outlive the switch between inline and screen controls.
export function useShapePool(props: ShapePoolEditorProps) {
  const pool = usePool(props);
  const { urlTarget, setUrlTarget, addImages } = pool;

  return {
    editor: <ShapePoolEditor props={props} pool={pool} />,
    dialog:
      urlTarget !== null &&
      createPortal(
        <AddImageUrlModal
          onAdd={(url) => addImages([url], urlTarget)}
          onClose={() => setUrlTarget(null)}
        />,
        document.body,
      ),
  };
}

function ShapePoolEditor({ props, pool }: { props: ShapePoolEditorProps; pool: Pool }) {
  const { files, tokens, remaining } = pool;
  const { labelNote, onChangeMode, shapeMode = "seq" } = props;

  return (
    <div className={sectionStyles.stack}>
      <input
        type="file"
        hidden
        ref={files.input}
        accept="image/*"
        onChange={(e) => {
          const list = Array.from(e.currentTarget.files ?? []);
          e.currentTarget.value = "";

          void files.load(list, remaining);
        }}
      />

      <div className={sectionStyles.row}>
        <span className={`${sectionStyles.label} ${sectionStyles.labelWithNote}`}>
          Shapes &amp; images{labelNote}
        </span>
        <div className={sectionStyles.actions}>
          {files.error ? (
            <span role="alert" className={palette.fileError}>
              {files.error}
            </span>
          ) : files.loading ? (
            <small>Loading…</small>
          ) : null}
          {onChangeMode && tokens.length > 1 && (
            <OrderToggle value={shapeMode} title="Shuffle shapes" onChange={onChangeMode} />
          )}
        </div>
      </div>

      <Slots props={props} pool={pool} />
    </div>
  );
}
