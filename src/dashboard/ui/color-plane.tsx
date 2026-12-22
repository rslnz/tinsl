import { type PointerEvent, useRef } from "react";
import styles from "./color-editor.module.css";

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

export function ColorPlane({
  color,
  change,
}: {
  color: Hsv;
  change: (color: Hsv, record?: boolean) => void;
}) {
  const sliding = useRef(false);

  function point(e: PointerEvent<HTMLFieldSetElement>, record = false) {
    const rect = e.currentTarget.getBoundingClientRect();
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
          if (!e.isPrimary || e.button !== 0) return;

          e.currentTarget.setPointerCapture(e.pointerId);
          point(e);
        }}
        onPointerUp={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) point(e, true);
        }}
        onPointerCancel={() => change(color, false)}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) point(e);
        }}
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

      <input
        type="range"
        className={styles.hue}
        aria-label="Hue"
        min="0"
        max="359"
        value={Math.round(color.h)}
        onLostPointerCapture={() => {
          sliding.current = false;
        }}
        onPointerDown={(e) => {
          if (!e.isPrimary || e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          sliding.current = true;
        }}
        onPointerUp={(e) => {
          sliding.current = false;
          change({ ...color, h: Number(e.currentTarget.value) }, true);
        }}
        onPointerCancel={() => {
          sliding.current = false;
        }}
        onChange={(e) => change({ ...color, h: Number(e.target.value) }, !sliding.current)}
      />
    </div>
  );
}
