import type { ReactNode } from "react";
import { ICON_SIZE } from "./icons.js";

const BULB_PATHS: Record<string, ReactNode> = {
  classic: (
    <>
      <rect x="9.5" y="3" width="5" height="3.5" rx="0.8" />
      <ellipse cx="12" cy="14" rx="4.5" ry="7" />
    </>
  ),
  round: (
    <>
      <rect x="9.5" y="3" width="5" height="3.5" rx="0.8" />
      <circle cx="12" cy="14" r="6.5" />
    </>
  ),
  star: (
    <polygon points="12,3 14.7,9 21,9.6 16.2,13.8 17.6,20 12,16.7 6.4,20 7.8,13.8 3,9.6 9.3,9" />
  ),
  icicle: (
    <>
      <rect x="9.5" y="2.5" width="5" height="3" rx="0.6" />
      <polygon points="12,5.5 16,10 12,21.5 8,10" />
    </>
  ),
  snowflake: (
    <>
      <path d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9" />
      <circle cx="12" cy="12" r="2" fill="currentColor" stroke="none" />
    </>
  ),
  lantern: (
    <>
      <path d="M9 4h6M7 7h10M7 19h10" />
      <rect x="7" y="7" width="10" height="12" rx="3" />
    </>
  ),
  stocking: <path d="M9 4h8v10c0 3-2 5-5 5H8a3 3 0 010-6h1V4z" />,
  candycane: <path d="M8 9a4 4 0 018 0v11" strokeWidth={3} />,
  candy: (
    <>
      <ellipse cx="12" cy="12" rx="5" ry="4" />
      <path d="M7 12L3 8v8l4-4zM17 12l4-4v8l-4-4z" />
    </>
  ),
  tree: (
    <>
      <polygon points="12,3 17,10 14,10 19,17 5,17 10,10 7,10" />
      <path d="M12 17v4" />
    </>
  ),
  gingerbread: (
    <>
      <circle cx="12" cy="6.5" r="2.8" />
      <path d="M6 11h12M9 11v4l-2 5M15 11v4l2 5" />
    </>
  ),
  gift: (
    <>
      <rect x="5" y="8" width="14" height="12" rx="1.5" />
      <path d="M12 8v12M5 14h14M12 8c-2-3-5-3-4 0M12 8c2-3 5-3 4 0" />
    </>
  ),
  bell: (
    <>
      <path d="M12 4c3 0 4 4 6 12H6c2-8 3-12 6-12z" />
      <circle cx="12" cy="19" r="1.5" />
    </>
  ),
  snowman: (
    <>
      <circle cx="12" cy="16" r="4.5" />
      <circle cx="12" cy="9" r="3" />
      <path d="M8.5 6h7M10 6V3.5h4V6" />
    </>
  ),
  mitten: (
    <>
      <rect x="6" y="7" width="9" height="13" rx="4" />
      <path d="M15 12l3-2v4l-3 1" />
    </>
  ),
  flag: <polygon points="5,4 19,4 12,20" />,
};

export function BulbShapeIcon({ shape, size = ICON_SIZE.md }: { shape: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {BULB_PATHS[shape] ?? BULB_PATHS.classic}
    </svg>
  );
}
