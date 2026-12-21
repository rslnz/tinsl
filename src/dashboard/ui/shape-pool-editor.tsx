import type { ReactNode } from "react";
import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { type ColorOrderMode, isUrlRef } from "../../shared/index.js";
import { MAX_POOL_ITEMS } from "../../shared/widget/schema.js";
import { projectImages } from "../state/image-library.js";
import { storeImages } from "../state/project-images.js";
import { AddImageUrlModal } from "./add-image-url-modal.js";
import palette from "./color-editor.module.css";
import { ICON_SIZE, IconPlus } from "./icons.js";
import { OrderToggle, SequenceArrow } from "./order-toggle.js";
import { PoolPicker } from "./pool-picker.js";
import { Popover } from "./popover.js";
import sectionStyles from "./section-header.module.css";
import { ShapePoolRow } from "./shape-pool-row.js";
import { usePoolReorder } from "./use-pool-reorder.js";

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
  orderNote?: ReactNode;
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

function useImageFiles(accept: (ids: string[], target?: string) => void) {
  const input = useRef<HTMLInputElement>(null);
  const target = useRef<string | undefined>(undefined);
  const [error, fail] = useState("");
  const [loading, setLoading] = useState(false);
  const latest = useRef<typeof accept | null>(accept);

  useLayoutEffect(() => {
    latest.current = accept;

    return () => {
      latest.current = null;
    };
  });

  function open(token?: string) {
    if (!input.current || loading) return;

    fail("");
    target.current = token;
    input.current.multiple = !token;
    input.current.click();
  }

  async function load(files: File[], remaining: number) {
    if (!files.length) return;

    if (files.length > (target.current ? 1 : remaining)) {
      fail("Too many images");
      return;
    }

    setLoading(true);

    try {
      const ids = await storeImages(files, projectImages);
      latest.current?.(ids, target.current);
    } catch {
      fail("Can’t load image");
    } finally {
      setLoading(false);
    }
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
    const order = [...tokens];
    const [token] = order.splice(from, 1);
    if (!token) return;

    order.splice(to, 0, token);
    onReorderPool?.(order);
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
              trigger={<IconPlus size={ICON_SIZE.sm} />}
              triggerIcon
              triggerClassName={palette.addSwatch}
              triggerLabel="Add shape or image"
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
  const { labelNote, onChangeMode, orderNote, shapeMode = "seq" } = props;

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
            <OrderToggle
              value={shapeMode}
              label="Shape order"
              note={orderNote}
              onChange={onChangeMode}
            />
          )}
        </div>
      </div>

      <Slots props={props} pool={pool} />
    </div>
  );
}
