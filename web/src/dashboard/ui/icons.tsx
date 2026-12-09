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
      strokeWidth={1.85}
      strokeLinecap="round"
      strokeLinejoin="round"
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
    <path d="M3 3l18 18M10.6 10.6a3 3 0 004.2 4.2M9.9 5.1A10.9 10.9 0 0112 5c6.5 0 10 7 10 7a17 17 0 01-3.1 4.2M6.5 6.5A17 17 0 002 12s3.5 7 10 7a10.4 10.4 0 004.6-1.1" />
  </Svg>
);

export const IconTrash = (p: IconProps) => (
  <Svg {...p}>
    <path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14" />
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
    <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3z" />
    <path d="M19 3v4M17 5h4" />
  </Svg>
);

export const IconCloudSnow = (p: IconProps) => (
  <Svg {...p}>
    <path d="M18 14a4 4 0 00-.6-7.95A6 6 0 006 8.5 3.5 3.5 0 006.5 15H18" />
    <path d="M8 18v.5M12 19v.5M16 18v.5" />
  </Svg>
);

export const IconLine = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="5" cy="17" r="2.2" />
    <circle cx="19" cy="7" r="2.2" />
    <path d="M7 15.5L17 8.5" />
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
    <path d="M9 18h6M10 21h4M12 3a6 6 0 00-3.5 10.9c.7.5 1 1.2 1 2.1h5c0-.9.3-1.6 1-2.1A6 6 0 0012 3z" />
  </Svg>
);

export const IconTinsel = (p: IconProps) => (
  <Svg {...p}>
    <path d="M3 12c3-4 6 4 9 0s6 4 9 0" />
    <path d="M6 8l-1-3M10 15l1 3M14 9l1-3M18 15l1 3" />
  </Svg>
);

export const IconSnowCap = (p: IconProps) => (
  <Svg {...p}>
    <path d="M3 15c1-5 5-7 9-7s8 2 9 7c-2 2-4 0-6 1s-4 2-6 0-4 1-6-1z" />
  </Svg>
);

export const IconIcicle = (p: IconProps) => (
  <Svg {...p}>
    <path d="M3 5h18M6 5l1.5 12L9 5M12 5l1.5 15L15 5M17.5 5L19 11l1.5-6" />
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
    <circle cx="12" cy="12" r="9" />
    <circle cx="9" cy="10" r="1.2" fill="currentColor" stroke="none" />
    <circle cx="14" cy="9" r="1.2" fill="currentColor" stroke="none" />
    <circle cx="16" cy="13" r="1.2" fill="currentColor" stroke="none" />
    <circle cx="10" cy="15" r="1.2" fill="currentColor" stroke="none" />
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
    <circle cx="9" cy="9" r="1" fill="currentColor" />
    <circle cx="15" cy="9" r="1" fill="currentColor" />
    <circle cx="12" cy="12" r="1" fill="currentColor" />
    <circle cx="9" cy="15" r="1" fill="currentColor" />
    <circle cx="15" cy="15" r="1" fill="currentColor" />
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

export const IconDownload = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 4v12M7 11l5 5 5-5M4 20h16" />
  </Svg>
);

export const IconGrid = (p: IconProps) => (
  <Svg {...p}>
    <rect x="3" y="3" width="7" height="7" />
    <rect x="14" y="3" width="7" height="7" />
    <rect x="3" y="14" width="7" height="7" />
    <rect x="14" y="14" width="7" height="7" />
  </Svg>
);

export const IconMoon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M20 14.5A8 8 0 119.5 4a6.5 6.5 0 0010.5 10.5z" />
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
    <path d="M12 12a2 2 0 102-2 4 4 0 00-4 4 6 6 0 006 6 8 8 0 000-16" />
  </Svg>
);

export const IconSize = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 20L20 4M14 4h6v6M10 20H4v-6" />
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
    <path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M8 14h8" />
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
    <path d="M2 12c2.5-5 5-5 7.5 0s5 5 7.5 0 3.5-2.5 5 0" />
  </Svg>
);

export const IconAlert = (p: IconProps) => (
  <Svg {...p}>
    <path d="M10.3 3.9L1.8 18.5A2 2 0 003.5 21.5h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z" />
    <path d="M12 9v4M12 17h.01" />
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
    <circle cx="12" cy="12" r="3" />
    <circle cx="12" cy="12" r="8" strokeDasharray="3 3" />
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
    <path d="M11 19a6 6 0 00-1.8-4.2" />
  </Svg>
);

export const IconWireDouble = (p: IconProps) => (
  <Svg {...p}>
    <path d="M3 7h18M3 17h18" />
  </Svg>
);

export const IconWireBraid = (p: IconProps) => (
  <Svg {...p}>
    <path d="M3 7c3 10 6 10 9 0s6-10 9 0" />
    <path d="M3 17c3-10 6-10 9 0s6 10 9 0" />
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
    <path d="M4 5h16M7 5v11M12 5v11M17 5v11M4 19h16" />
  </Svg>
);

export const IconCheckerboard = (p: IconProps) => (
  <Svg {...p}>
    <rect x="4" y="4" width="6" height="6" fill="currentColor" stroke="none" />
    <rect x="14" y="14" width="6" height="6" fill="currentColor" stroke="none" />
    <rect x="14" y="4" width="6" height="6" />
    <rect x="4" y="14" width="6" height="6" />
  </Svg>
);

export const IconCorner = (p: IconProps) => (
  <Svg {...p}>
    <polyline points="4 18 12 6 20 18" />
    <rect x="9.5" y="3.5" width="5" height="5" fill="currentColor" stroke="none" />
  </Svg>
);

export const IconSmoothCurve = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 18c4-12 12-12 16 0" />
    <circle cx="12" cy="9" r="2.2" fill="currentColor" stroke="none" />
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

export const IconFolder = (p: IconProps) => (
  <Svg {...p}>
    <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z" />
  </Svg>
);

export const IconGroup = (p: IconProps) => (
  <Svg {...p}>
    <rect x="3" y="3" width="18" height="18" rx="2" strokeDasharray="3 2.5" />
    <rect x="7" y="7" width="4.5" height="4.5" rx="0.8" />
    <rect x="12.5" y="12.5" width="4.5" height="4.5" rx="0.8" />
  </Svg>
);

export const IconUngroup = (p: IconProps) => (
  <Svg {...p}>
    <rect x="3" y="3" width="8" height="8" rx="1.2" />
    <rect x="13" y="13" width="8" height="8" rx="1.2" />
    <path d="M14 5h5v5M10 19H5v-5" />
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

export const IconScissors = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="6" cy="6" r="3" />
    <circle cx="6" cy="18" r="3" />
    <path d="M20 4L8.12 15.88M14.47 14.48L20 20M8.12 8.12L12 12" />
  </Svg>
);
