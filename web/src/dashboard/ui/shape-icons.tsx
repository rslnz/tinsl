import type { ReactNode } from "react";

export interface ShapeIconProps {
  shape: string;
  size?: number;
}

function Svg({ size = 16, children }: { size?: number; children: ReactNode }) {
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
      {children}
    </svg>
  );
}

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

const FLAKE_PATHS: Record<string, ReactNode> = {
  dot: <circle cx="12" cy="12" r="5" fill="currentColor" stroke="none" />,
  snowflake: BULB_PATHS.snowflake,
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
  star: BULB_PATHS.star,
  sparkle: <polygon points="12,3 14.5,9.5 21,12 14.5,14.5 12,21 9.5,14.5 3,12 9.5,9.5" />,
  heart: (
    <path d="M12 20C5 14 4 8.5 7.5 6a4.5 4.5 0 014.5 2.5A4.5 4.5 0 0116.5 6C20 8.5 19 14 12 20z" />
  ),
};

export function BulbShapeIcon({ shape, size = 16 }: ShapeIconProps) {
  return <Svg size={size}>{BULB_PATHS[shape] ?? BULB_PATHS.classic}</Svg>;
}

export function FlakeShapeIcon({ shape, size = 16 }: ShapeIconProps) {
  return <Svg size={size}>{FLAKE_PATHS[shape] ?? FLAKE_PATHS.dot}</Svg>;
}
