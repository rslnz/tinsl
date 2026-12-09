import type { ReactNode } from "react";
import { ICON_SIZE } from "./icons.js";

const BULB_PATHS: Record<string, ReactNode> = {
  classic: (
    <>
      <path d="M10 3h4v3h-4z" />
      <path d="M12 6c3.2 0 5 3.2 5 7s-2.2 8-5 8-5-4.2-5-8 1.8-7 5-7z" />
    </>
  ),
  round: (
    <>
      <path d="M10 3h4v3h-4z" />
      <circle cx="12" cy="13.5" r="7" />
    </>
  ),
  star: (
    <polygon points="12,3 14.7,9 21,9.6 16.2,13.8 17.6,20 12,16.7 6.4,20 7.8,13.8 3,9.6 9.3,9" />
  ),
  icicle: (
    <>
      <path d="M9.5 3h5v2.5h-5z" />
      <path d="M9.5 5.5L12 21l2.5-15.5" />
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
      <path d="M10 3h4M12 3v3" />
      <rect x="7" y="6" width="10" height="13" rx="2.5" />
      <path d="M9 21h6" />
    </>
  ),
  stocking: (
    <>
      <path d="M9 4h7v9c0 3.2-2.2 5.5-6 5.5a3 3 0 0 1 0-6H9V4z" />
      <path d="M9 8h7" />
    </>
  ),
  candycane: <path d="M8.5 8.5a3.5 3.5 0 0 1 7 0V20" strokeWidth={2.6} />,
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
      <circle cx="12" cy="6" r="2.6" />
      <path d="M6 11h12M9.5 11v4.5L7.5 20M14.5 11v4.5l2 4.5M9.5 15.5h5" />
    </>
  ),
  gift: (
    <>
      <rect x="5" y="9" width="14" height="11" rx="1.5" />
      <path d="M12 9v11M5 14h14" />
      <path d="M12 9c-1-3.5-4.5-3.5-4.5-1S10 9 12 9c2 0 4.5 1.5 4.5-1S13 5.5 12 9" />
    </>
  ),
  bell: (
    <>
      <path d="M18 16H6c1.5-2 2-4.5 2-7a4 4 0 0 1 8 0c0 2.5.5 5 2 7z" />
      <path d="M10 19a2 2 0 0 0 4 0" />
    </>
  ),
  snowman: (
    <>
      <circle cx="12" cy="16.5" r="4.5" />
      <circle cx="12" cy="9.2" r="2.8" />
      <path d="M9 6.4h6M10 6.4V4h4v2.4" />
    </>
  ),
  mitten: <path d="M7 10a4.5 4.5 0 0 1 9 0v3l2-1.4a1.6 1.6 0 0 1 2 2.4L16 18v2H7V10z" />,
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
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ flexShrink: 0 }}
      aria-hidden="true"
    >
      {BULB_PATHS[shape] ?? BULB_PATHS.classic}
    </svg>
  );
}
