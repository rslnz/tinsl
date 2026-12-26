import { type PointerEvent, useRef } from "react";
import styles from "./color-editor.module.css";
import { useEditDrag } from "./use-edit-drag.js";

export interface Hsv {
  h: number;
  s: number;
  v: number;
}

export function fromHex(hex: string, fallbackHue = 0): Hsv {
  const channel = (i: number) => Number.parseInt(hex.slice(i, i + 2), 16) / 255;

  const r = channel(1),
    g = channel(3),
    b = channel(5);
  const v = Math.max(r, g, b);
  const delta = v - Math.min(r, g, b);
  if (!delta) return { h: fallbackHue, s: 0, v };

  const sector = v === r ? (g - b) / delta : v === g ? 2 + (b - r) / delta : 4 + (r - g) / delta;

  return { h: (sector * 60 + 360) % 360, s: delta / v, v };
}

export function toHex({ h, s, v }: Hsv): string {
  const channel = (offset: number) => {
    const k = (offset + h / 60) % 6;
    const value = v * (1 - s * Math.max(0, Math.min(k, 4 - k, 1)));

    return Math.round(value * 255)
      .toString(16)
      .padStart(2, "0");
  };

  return `#${channel(5)}${channel(3)}${channel(1)}`;
}

interface MixerProps {
  color: Hsv;
  change: (color: Hsv, record: boolean) => void;
  reset: (color: Hsv) => void;
}

function Hue({ color, change, reset }: MixerProps) {
  // A native range can still emit input after Escape releases pointer capture.
  const cancelled = useRef(false);
  const edit = useEditDrag<{ initial: Hsv; changed: boolean }>((state) => {
    cancelled.current = true;
    reset(state.initial);
  });

  return (
    <input
      type="range"
      className={styles.hue}
      aria-label="Hue"
      min="0"
      max="359"
      value={Math.round(color.h)}
      onPointerDown={(e) => {
        if (edit.begin(e, { initial: color, changed: false })) cancelled.current = false;
      }}
      onPointerUp={(e) => {
        const active = edit.take(e);
        if (!active?.changed) return;
        change({ ...color, h: Number(e.currentTarget.value) }, true);
      }}
      onPointerCancel={edit.cancel}
      onLostPointerCapture={edit.cancel}
      onKeyDown={() => {
        cancelled.current = false;
      }}
      onChange={(e) => {
        if (cancelled.current) return;
        const active = edit.active.current;
        if (active) active.changed = true;
        change({ ...color, h: Number(e.target.value) }, !active);
      }}
    />
  );
}

export function ColorPlane({ color, change, reset }: MixerProps) {
  const edit = useEditDrag<{ pointerId: number; rect: DOMRect; initial: Hsv }>((state) =>
    reset(state.initial),
  );
  const drag = edit.active;

  function point(e: PointerEvent<HTMLFieldSetElement>, record = false) {
    const active = drag.current;
    if (active?.pointerId !== e.pointerId) return;
    const { rect } = active;
    if (!rect.width || !rect.height) return;
    const clamp = (n: number) => Math.max(0, Math.min(1, n));

    change(
      {
        ...color,
        s: clamp((e.clientX - rect.left) / rect.width),
        v: 1 - clamp((e.clientY - rect.top) / rect.height),
      },
      record,
    );
  }

  return (
    <div className={styles.mixer}>
      <fieldset
        className={styles.plane}
        aria-label="Saturation and brightness"
        style={{ backgroundColor: `hsl(${color.h} 100% 50%)` }}
        onPointerDown={(e) => {
          if (
            edit.begin(e, {
              pointerId: e.pointerId,
              rect: e.currentTarget.getBoundingClientRect(),
              initial: color,
            })
          )
            point(e);
        }}
        onPointerUp={(e) => {
          point(e, true);
          edit.take(e);
        }}
        onPointerCancel={edit.cancel}
        onLostPointerCapture={edit.cancel}
        onPointerMove={(e) => point(e)}
      >
        {(["s", "v"] as const).map((key) => (
          <input
            key={key}
            type="range"
            className={styles.channel}
            aria-label={key === "s" ? "Saturation" : "Brightness"}
            min={0}
            max={100}
            value={Math.round(color[key] * 100)}
            onChange={(e) => change({ ...color, [key]: Number(e.target.value) / 100 }, true)}
          />
        ))}
        <span
          className={styles.marker}
          style={{
            left: `${color.s * 100}%`,
            top: `${(1 - color.v) * 100}%`,
            backgroundColor: toHex(color),
          }}
        />
      </fieldset>

      <Hue color={color} change={change} reset={reset} />
    </div>
  );
}
