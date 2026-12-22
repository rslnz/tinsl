import type { ReactNode } from "react";
import { ICON_SIZE } from "./icons.js";

const FLAKE_PATHS: Record<string, ReactNode> = {
  dot: <circle cx="12" cy="12" r="5" fill="currentColor" stroke="none" />,
  snowflake: (
    <>
      <path d="M12 3v18M3 12h18" />
      <path d="M8.5 4.5L12 8l3.5-3.5M8.5 19.5L12 16l3.5 3.5M4.5 8.5L8 12l-3.5 3.5M19.5 8.5L16 12l3.5 3.5" />
    </>
  ),
  fog: <path d="M3 6h13M7 10h14M3 14h15M8 18h13" />,
  blizzard: (
    <>
      <path d="M3 8h10.5a2.5 2.5 0 1 0 0-5M3 14h14.5a2.5 2.5 0 1 1 0 5" />
      <circle cx="5.5" cy="19" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="11" cy="19" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="19.5" cy="8.5" r="1.4" fill="currentColor" stroke="none" />
    </>
  ),
  crystal: (
    <>
      <polygon points="12,3 19.5,7.5 19.5,16.5 12,21 4.5,16.5 4.5,7.5" />
      <path d="M12 3v18M4.5 7.5l15 9M19.5 7.5l-15 9" />
    </>
  ),
  rain: <path d="M12 3l5 5a7.07 7.07 0 1 1-10 0z" />,
  confetti: (
    <>
      <rect
        x="4"
        y="5"
        width="7"
        height="3.5"
        rx="1"
        transform="rotate(-30 7.5 6.75)"
        fill="currentColor"
        stroke="none"
      />
      <rect
        x="13"
        y="14.5"
        width="7"
        height="3.5"
        rx="1"
        transform="rotate(25 16.5 16.25)"
        fill="currentColor"
        stroke="none"
      />
      <polygon points="17.5,4 20,7 17.5,10 15,7" fill="currentColor" stroke="none" />
      <circle cx="7" cy="16.5" r="2.2" fill="currentColor" stroke="none" />
      <circle cx="12" cy="11.5" r="1.4" fill="currentColor" stroke="none" />
    </>
  ),
  petal: <path d="M12 20.5C6.5 16.5 5.5 8.5 9.5 4.5L12 7.5l2.5-3c4 4 3 12-2.5 16z" />,
  leaf: (
    <>
      <path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z" />
      <path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12" />
    </>
  ),
  ember: (
    <path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.07-2.14-.22-4.05 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.15.43-2.29 1-3a2.5 2.5 0 0 0 2.5 2.5z" />
  ),
  dust: (
    <>
      <circle cx="7" cy="8" r="2.2" fill="currentColor" stroke="none" />
      <circle cx="16.5" cy="7" r="1.6" fill="currentColor" stroke="none" />
      <circle cx="15" cy="15.5" r="2.5" fill="currentColor" stroke="none" />
      <circle cx="7.5" cy="16.5" r="1.5" fill="currentColor" stroke="none" />
      <circle cx="12" cy="11.5" r="1.2" fill="currentColor" stroke="none" />
    </>
  ),
  sand: (
    <>
      <circle cx="7" cy="7.5" r="1.8" fill="currentColor" stroke="none" />
      <circle cx="13" cy="10" r="2" fill="currentColor" stroke="none" />
      <circle cx="18" cy="13.5" r="1.7" fill="currentColor" stroke="none" />
      <circle cx="6.5" cy="14.5" r="1.6" fill="currentColor" stroke="none" />
      <circle cx="12" cy="17" r="1.9" fill="currentColor" stroke="none" />
    </>
  ),
  sandstorm: <path d="M3 5h18M5 10h14M8 15h9M10 20h4" />,
  bubble: (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="M8.5 9.5a3.5 3.5 0 0 1 3-2" />
    </>
  ),
  star: (
    <polygon points="12,3 14.7,9 21,9.6 16.2,13.8 17.6,20 12,16.7 6.4,20 7.8,13.8 3,9.6 9.3,9" />
  ),
  sparkle: <polygon points="12,3 14.5,9.5 21,12 14.5,14.5 12,21 9.5,14.5 3,12 9.5,9.5" />,
  heart: (
    <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
  ),
};

export function FlakeShapeIcon({ shape, size = ICON_SIZE.md }: { shape: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ flexShrink: 0 }}
      aria-hidden="true"
    >
      {FLAKE_PATHS[shape] ?? FLAKE_PATHS.dot}
    </svg>
  );
}
