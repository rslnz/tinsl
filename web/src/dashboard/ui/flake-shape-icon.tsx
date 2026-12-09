import type { ReactNode } from "react";
import { ICON_SIZE } from "./icons.js";

const FLAKE_PATHS: Record<string, ReactNode> = {
  dot: <circle cx="12" cy="12" r="5" fill="currentColor" stroke="none" />,
  snowflake: (
    <>
      <path d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9" />
      <circle cx="12" cy="12" r="2" fill="currentColor" stroke="none" />
    </>
  ),
  crystal: (
    <>
      <path d="M12 3v18M4.5 7.5l15 9M19.5 7.5l-15 9" />
      <polygon
        points="12,8 15.5,10 15.5,14 12,16 8.5,14 8.5,10"
        fill="currentColor"
        stroke="none"
      />
    </>
  ),
  rain: <path d="M12 3c3 6 4 10 0 18-4-8-3-12 0-18z" />,
  confetti: <rect x="5" y="8" width="14" height="8" rx="1.5" transform="rotate(-15 12 12)" />,
  petal: <path d="M12 20C6 15 6 6 10.5 4.5L12 7l1.5-2.5C18 6 18 15 12 20z" />,
  leaf: (
    <>
      <path d="M12 3c5 4 5 14 0 18-5-4-5-14 0-18z" />
      <path d="M12 6v12" />
    </>
  ),
  ember: (
    <>
      <circle cx="12" cy="12" r="4" fill="currentColor" stroke="none" />
      <circle cx="12" cy="12" r="8" strokeDasharray="2 3" />
    </>
  ),
  dust: (
    <>
      <circle cx="8" cy="10" r="2" fill="currentColor" stroke="none" />
      <circle cx="16" cy="8" r="1.5" fill="currentColor" stroke="none" />
      <circle cx="14" cy="16" r="2.5" fill="currentColor" stroke="none" />
    </>
  ),
  sand: (
    <>
      <ellipse cx="10" cy="11" rx="3" ry="1.8" fill="currentColor" stroke="none" />
      <ellipse cx="16" cy="14" rx="2.5" ry="1.4" fill="currentColor" stroke="none" />
    </>
  ),
  bubble: (
    <>
      <circle cx="12" cy="12" r="7.5" />
      <path d="M9 9.5a2.5 2.5 0 012.5-2" />
    </>
  ),
  star: (
    <polygon points="12,3 14.7,9 21,9.6 16.2,13.8 17.6,20 12,16.7 6.4,20 7.8,13.8 3,9.6 9.3,9" />
  ),
  sparkle: <polygon points="12,3 14.5,9.5 21,12 14.5,14.5 12,21 9.5,14.5 3,12 9.5,9.5" />,
  heart: (
    <path d="M12 20C5 14 4 8.5 7.5 6a4.5 4.5 0 014.5 2.5A4.5 4.5 0 0116.5 6C20 8.5 19 14 12 20z" />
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
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {FLAKE_PATHS[shape] ?? FLAKE_PATHS.dot}
    </svg>
  );
}
