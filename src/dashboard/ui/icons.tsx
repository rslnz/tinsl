import type { ReactNode } from "react";

export const ICON_SIZE = {
  xs: 12,
  sm: 14,
  md: 16,
} as const;

export interface IconProps {
  size?: number;
  className?: string;
}

function Svg({ size = ICON_SIZE.md, className, children }: IconProps & { children: ReactNode }) {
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
      className={className}
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

export const IconPlus = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 5v14M5 12h14" />
  </Svg>
);

export const IconMinus = (p: IconProps) => (
  <Svg {...p}>
    <path d="M5 12h14" />
  </Svg>
);

export const IconBroadcast = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="1.5" />
    <path d="M8.5 8.5a5 5 0 0 0 0 7m7-7a5 5 0 0 1 0 7m-10-10a9 9 0 0 0 0 13m13-13a9 9 0 0 1 0 13" />
  </Svg>
);

export const IconMenu = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 6h16M4 12h16M4 18h16" />
  </Svg>
);

export const IconClose = (p: IconProps) => (
  <Svg {...p}>
    <path d="M18 6L6 18M6 6l12 12" />
  </Svg>
);

export const IconChevronDown = (p: IconProps) => (
  <Svg {...p}>
    <path d="M6 9l6 6 6-6" />
  </Svg>
);

export const IconChevronRight = (p: IconProps) => (
  <Svg {...p}>
    <path d="M9 6l6 6-6 6" />
  </Svg>
);

export const IconChevronLeft = (p: IconProps) => (
  <Svg {...p}>
    <path d="M15 6l-6 6 6 6" />
  </Svg>
);

export const IconArrowUp = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 19V5M5 12l7-7 7 7" />
  </Svg>
);

export const IconArrowDown = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 5v14M19 12l-7 7-7-7" />
  </Svg>
);

export const IconEye = (p: IconProps) => (
  <Svg {...p}>
    <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z" />
    <circle cx="12" cy="12" r="3" />
  </Svg>
);

export const IconEyeOff = (p: IconProps) => (
  <Svg {...p}>
    <path d="M9.88 9.88a3 3 0 1 0 4.24 4.24" />
    <path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68" />
    <path d="M6.61 6.61A13.53 13.53 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61" />
    <line x1="2" y1="2" x2="22" y2="22" />
  </Svg>
);

export const IconTrash = (p: IconProps) => (
  <Svg {...p}>
    <path d="M3 6h18" />
    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
    <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
  </Svg>
);

export const IconDuplicate = (p: IconProps) => (
  <Svg {...p}>
    <rect x="9" y="9" width="11" height="11" rx="2" />
    <path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1" />
  </Svg>
);

export const IconCopy = (p: IconProps) => (
  <Svg {...p}>
    <rect x="9" y="9" width="11" height="11" rx="2" />
    <path d="M5 15V5a2 2 0 012-2h10" />
  </Svg>
);

export const IconPaste = (p: IconProps) => (
  <Svg {...p}>
    <path d="M9 4h6v3H9z" />
    <path d="M15 5h3a2 2 0 012 2v13a2 2 0 01-2 2H6a2 2 0 01-2-2V7a2 2 0 012-2h3" />
  </Svg>
);

export const IconUndo = (p: IconProps) => (
  <Svg {...p}>
    <path d="M9 14L4 9l5-5" />
    <path d="M4 9h10.5a5.5 5.5 0 010 11H11" />
  </Svg>
);

export const IconRedo = (p: IconProps) => (
  <Svg {...p}>
    <path d="M15 14l5-5-5-5" />
    <path d="M20 9H9.5a5.5 5.5 0 000 11H13" />
  </Svg>
);

export const IconPlay = (p: IconProps) => (
  <Svg {...p}>
    <polygon points="6,4 20,12 6,20" fill="currentColor" stroke="none" />
  </Svg>
);

export const IconPause = (p: IconProps) => (
  <Svg {...p}>
    <rect x="6" y="4" width="4" height="16" rx="1" fill="currentColor" stroke="none" />
    <rect x="14" y="4" width="4" height="16" rx="1" fill="currentColor" stroke="none" />
  </Svg>
);

export const IconSparkles = (p: IconProps) => (
  <Svg {...p}>
    <path d="M10 4l1.6 4.4L16 10l-4.4 1.6L10 16l-1.6-4.4L4 10l4.4-1.6L10 4z" />
    <path d="M18.5 14v5M16 16.5h5" />
  </Svg>
);

export const IconCloudSnow = (p: IconProps) => (
  <Svg {...p}>
    <path d="M17.5 15a3.5 3.5 0 0 0 .5-6.96A5.5 5.5 0 0 0 7.2 7.2 4 4 0 0 0 6.5 15h11z" />
    <circle cx="8" cy="19" r="1.25" fill="currentColor" stroke="none" />
    <circle cx="12" cy="20.5" r="1.25" fill="currentColor" stroke="none" />
    <circle cx="16" cy="19" r="1.25" fill="currentColor" stroke="none" />
  </Svg>
);

export const IconLine = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="5" cy="17" r="2.2" />
    <circle cx="19" cy="7" r="2.2" />
    <path d="M7 15.5L17 8.5" />
  </Svg>
);

export const IconExpand = (p: IconProps) => (
  <Svg {...p}>
    <path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5M8 8h8v8H8z" />
  </Svg>
);

export const IconFrame = (p: IconProps) => (
  <Svg {...p}>
    <rect x="4" y="5" width="16" height="14" rx="1" />
  </Svg>
);

export const IconCircle = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="8" />
  </Svg>
);

export const IconBulb = (p: IconProps) => (
  <Svg {...p}>
    <path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5" />
    <path d="M9 18h6" />
    <path d="M10 22h4" />
  </Svg>
);

export const IconTinsel = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 20L20 4" />
    <path d="M8 11v5h5M12 7v5h5M16 4v4h4" />
  </Svg>
);

export const IconSnowCap = (p: IconProps) => (
  <Svg {...p}>
    <path d="M3 15c0-4.5 4-8 9-8s9 3.5 9 8c-1.5 1.5-3.5 1.5-5 0-1.5 1.5-3.5 2-4 2s-2.5-.5-4-2c-1.5 1.5-3.5 1.5-5 0z" />
  </Svg>
);

export const IconIcicle = (p: IconProps) => (
  <Svg {...p}>
    <path d="M3 5h18" />
    <path d="M4.5 5L6.5 16L8.5 5" />
    <path d="M10 5L12 20L14 5" />
    <path d="M15.5 5L17.5 13L19.5 5" />
  </Svg>
);

export const IconWire = (p: IconProps) => (
  <Svg {...p}>
    <path d="M3 8c4 9 14 9 18 0" />
  </Svg>
);

export const IconCurtain = (p: IconProps) => (
  <Svg {...p}>
    <path d="M3 5h18M6 5v11M12 5v14M18 5v9" />
  </Svg>
);

export const IconPalette = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 22a1 1 0 0 1 0-20 10 9 0 0 1 10 9 5 5 0 0 1-5 5h-2.25a1.75 1.75 0 0 0-1.4 2.8l.3.4a1.75 1.75 0 0 1-1.4 2.8z" />
    <circle cx="13.5" cy="6.5" r="1.1" fill="currentColor" stroke="none" />
    <circle cx="17.5" cy="10.5" r="1.1" fill="currentColor" stroke="none" />
    <circle cx="8.5" cy="7.5" r="1.1" fill="currentColor" stroke="none" />
    <circle cx="6.5" cy="12.5" r="1.1" fill="currentColor" stroke="none" />
  </Svg>
);

export const IconShuffle = (p: IconProps) => (
  <Svg {...p}>
    <path d="M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5" />
  </Svg>
);

export const IconDice = (p: IconProps) => (
  <Svg {...p}>
    <rect x="4" y="4" width="16" height="16" rx="3" />
    <circle cx="8.5" cy="8.5" r="1.35" fill="currentColor" stroke="none" />
    <circle cx="15.5" cy="8.5" r="1.35" fill="currentColor" stroke="none" />
    <circle cx="12" cy="12" r="1.35" fill="currentColor" stroke="none" />
    <circle cx="8.5" cy="15.5" r="1.35" fill="currentColor" stroke="none" />
    <circle cx="15.5" cy="15.5" r="1.35" fill="currentColor" stroke="none" />
  </Svg>
);

export const IconUpload = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 16V4M7 9l5-5 5 5M4 20h16" />
  </Svg>
);

export const IconLink = (p: IconProps) => (
  <Svg {...p}>
    <path d="M10 13a5 5 0 007.5.5l2-2a5 5 0 00-7-7l-1.5 1.5" />
    <path d="M14 11a5 5 0 00-7.5-.5l-2 2a5 5 0 007 7l1.5-1.5" />
  </Svg>
);

export const IconArchive = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 8h16v12H4zM3 4h18v4H3zM9 12h6" />
  </Svg>
);

export const IconDownload = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 4v12M7 11l5 5 5-5M4 20h16" />
  </Svg>
);

export const IconGrid = (p: IconProps) => (
  <Svg {...p}>
    <rect x="3" y="3" width="18" height="18" rx="2" />
    <path
      fill="currentColor"
      stroke="none"
      d="M4 4h4v4H4zm8 0h4v4h-4zM8 8h4v4H8zm8 0h4v4h-4zM4 12h4v4H4zm8 0h4v4h-4zM8 16h4v4H8zm8 0h4v4h-4z"
    />
  </Svg>
);

export const IconMoon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
  </Svg>
);

export const IconImage = (p: IconProps) => (
  <Svg {...p}>
    <rect x="3" y="4" width="18" height="16" rx="2" />
    <circle cx="8.5" cy="9.5" r="1.5" />
    <path d="M21 15l-5-5L5 20" />
  </Svg>
);

export const IconClean = (p: IconProps) => (
  <Svg {...p}>
    <path d="M8 3H5a2 2 0 00-2 2v3M21 8V5a2 2 0 00-2-2h-3M3 16v3a2 2 0 002 2h3M16 21h3a2 2 0 002-2v-3" />
  </Svg>
);

export const IconWind = (p: IconProps) => (
  <Svg {...p}>
    <path d="M3 9h11a3 3 0 100-6M3 14h15a3 3 0 110 6M3 18h8" />
  </Svg>
);

export const IconSwirl = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 12c0-1.1.9-2 2-2s2 .9 2 2a4 4 0 0 1-4 4 5.5 5.5 0 0 1-5.5-5.5A7.5 7.5 0 0 1 14 3a8 8 0 0 1 7 8" />
  </Svg>
);

export const IconSize = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 20L20 4M14 4h6v6M10 20H4v-6" />
  </Svg>
);

export const IconTransform = (p: IconProps) => (
  <Svg {...p}>
    <rect x="3" y="3" width="4" height="4" rx="0.5" />
    <rect x="17" y="3" width="4" height="4" rx="0.5" />
    <rect x="3" y="17" width="4" height="4" rx="0.5" />
    <rect x="17" y="17" width="4" height="4" rx="0.5" />
    <path d="M7 5h10M7 19h10M5 7v10M19 7v10" />
  </Svg>
);

export const IconRotateCcw = (p: IconProps) => (
  <Svg {...p}>
    <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
    <path d="M3 3v5h5" />
  </Svg>
);

export const IconRotateCw = (p: IconProps) => (
  <Svg {...p}>
    <path d="M21 12a9 9 0 1 1-3-6.7L21 8" />
    <path d="M21 3v5h-5" />
  </Svg>
);

export const IconFlipH = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 3v18M8 7l-5 5 5 5V7zM16 7l5 5-5 5V7z" />
  </Svg>
);

export const IconFlipV = (p: IconProps) => (
  <Svg {...p}>
    <path d="M3 12h18M7 8l5-5 5 5H7zM7 16l5 5 5-5H7z" />
  </Svg>
);

export const IconWidth = (p: IconProps) => (
  <Svg {...p}>
    <path d="M7 8l-4 4 4 4M17 8l4 4-4 4M3 12h18" />
  </Svg>
);

export const IconHeight = (p: IconProps) => (
  <Svg {...p}>
    <path d="M8 7l4-4 4 4M8 17l4 4 4-4M12 3v18" />
  </Svg>
);

export const IconCount = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="5" cy="12" r="2" />
    <circle cx="12" cy="12" r="2" />
    <circle cx="19" cy="12" r="2" />
  </Svg>
);

export const IconSpeed = (p: IconProps) => (
  <Svg {...p}>
    <path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z" />
  </Svg>
);

export const IconOpacity = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 3l6 9a6 6 0 11-12 0l6-9z" />
  </Svg>
);

export const IconKeyboard = (p: IconProps) => (
  <Svg {...p}>
    <rect x="2" y="5" width="20" height="14" rx="2" />
    <path d="M6 9h2M11 9h2M16 9h2M7 14h10" />
  </Svg>
);

export const IconReset = (p: IconProps) => (
  <Svg {...p}>
    <path d="M3 12a9 9 0 103-6.7L3 8" />
    <path d="M3 3v5h5" />
  </Svg>
);

export const IconLayers = (p: IconProps) => (
  <Svg {...p}>
    <polygon points="12,3 21,8 12,13 3,8" />
    <path d="M3 13l9 5 9-5M3 17l9 5 9-5" />
  </Svg>
);

export const IconWave = (p: IconProps) => (
  <Svg {...p}>
    <path d="M3 12c2.5-6 6.5-6 9 0s6.5 6 9 0" />
  </Svg>
);

export const IconCheck = (p: IconProps) => (
  <Svg {...p}>
    <path d="m5 12 4 4L19 6" />
  </Svg>
);

export const IconAlert = (p: IconProps) => (
  <Svg {...p}>
    <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
    <line x1="12" y1="9" x2="12" y2="13" />
    <circle cx="12" cy="17" r="1" fill="currentColor" stroke="none" />
  </Svg>
);

export const IconArcs = (p: IconProps) => (
  <Svg {...p}>
    <path d="M2 10c2.5 6 7.5 6 10 0 2.5 6 7.5 6 10 0" />
  </Svg>
);

export const IconSteady = (p: IconProps) => (
  <Svg {...p}>
    <line x1="4" y1="12" x2="20" y2="12" />
  </Svg>
);

export const IconAlternate = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="7" cy="12" r="2.5" fill="currentColor" stroke="none" />
    <circle cx="17" cy="12" r="2.5" />
  </Svg>
);

export const IconBreathe = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="3.5" fill="currentColor" stroke="none" />
    <circle cx="12" cy="12" r="8" strokeOpacity={0.45} />
  </Svg>
);

export const IconContrast = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 3a9 9 0 010 18z" fill="currentColor" stroke="none" />
  </Svg>
);

export const IconJitter = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 17l4-6 4 4 4-8 4 5" />
  </Svg>
);

export const IconDuty = (p: IconProps) => (
  <Svg {...p}>
    <path d="M3 16h5V8h8v8h5" />
  </Svg>
);

export const IconAngle = (p: IconProps) => (
  <Svg {...p}>
    <path d="M5 19h14M5 19L17 7" />
    <path d="M12 19a7 7 0 0 0-2.05-4.95" />
  </Svg>
);

export const IconWireDouble = (p: IconProps) => (
  <Svg {...p}>
    <path d="M3 8h18M3 16h18" />
  </Svg>
);

export const IconWireBraid = (p: IconProps) => (
  <Svg {...p}>
    <path d="M3 15c3 0 5-6 9-6s6 6 9 6" />
    <path d="M3 9c3 0 5 6 9 6s6-6 9-6" />
  </Svg>
);

export const IconNone = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="8" />
    <line x1="6.3" y1="6.3" x2="17.7" y2="17.7" />
  </Svg>
);

export const IconZigzag = (p: IconProps) => (
  <Svg {...p}>
    <polyline points="2 15 7 9 12 15 17 9 22 15" />
  </Svg>
);

export const IconArrowRight = (p: IconProps) => (
  <Svg {...p}>
    <path d="M5 12h14M13 6l6 6-6 6" />
  </Svg>
);

export const IconArrowLeft = (p: IconProps) => (
  <Svg {...p}>
    <path d="M19 12H5M11 6l-6 6 6 6" />
  </Svg>
);

export const IconAlignFlat = (p: IconProps) => (
  <Svg {...p}>
    <path d="M3 5c5 4 13 4 18 0" />
    <path d="M6 7v9M12 8.5v7.5M18 7v9" />
    <path d="M4 19h16" />
  </Svg>
);

export const IconCheckerboard = (p: IconProps) => (
  <Svg {...p}>
    <rect x="4" y="4" width="16" height="16" rx="1.5" />
    <rect x="4" y="4" width="8" height="8" fill="currentColor" stroke="none" />
    <rect x="12" y="12" width="8" height="8" fill="currentColor" stroke="none" />
  </Svg>
);

export const IconCorner = (p: IconProps) => (
  <Svg {...p}>
    <polyline points="4 18 12 8 20 18" />
    <rect x="9.5" y="5.5" width="5" height="5" fill="currentColor" stroke="none" />
  </Svg>
);

export const IconSmoothCurve = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 18c4-12 12-12 16 0" />
    <circle cx="12" cy="9" r="2.5" fill="currentColor" stroke="none" />
  </Svg>
);

export const IconTemplates = (p: IconProps) => (
  <Svg {...p}>
    <rect x="3" y="3" width="7" height="7" rx="1" />
    <rect x="14" y="3" width="7" height="7" rx="1" />
    <rect x="3" y="14" width="7" height="7" rx="1" />
    <rect x="14" y="14" width="7" height="7" rx="1" />
  </Svg>
);

export const IconMore = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="5" cy="12" r="1.5" fill="currentColor" stroke="none" />
    <circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none" />
    <circle cx="19" cy="12" r="1.5" fill="currentColor" stroke="none" />
  </Svg>
);

export const IconEdit = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z" />
  </Svg>
);
