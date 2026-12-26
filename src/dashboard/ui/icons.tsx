import type { ReactNode } from "react";

export const ICON_SIZE = {
  xs: 12,
  sm: 14,
  md: 16,
} as const;

interface IconProps {
  size?: number;
  className?: string;
}

export function Svg({
  size = ICON_SIZE.md,
  strokeWidth = 2,
  className,
  children,
}: IconProps & { strokeWidth?: number; children: ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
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

export const IconNeon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 16 16 4a2.83 2.83 0 0 1 4 4L8 20a2.83 2.83 0 0 1-4-4Z" />
    <path d="M3 10h2m0-5 2 2m3-4v2m4 14v2m3-4 2 2m0-5h2" />
  </Svg>
);

export const IconTextures = (p: IconProps) => (
  <Svg {...p}>
    <path d="m3 8 9-5 9 5-9 5zM3 12l9 5 9-5M3 16l9 5 9-5" />
  </Svg>
);

export const IconPointShape = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="3" fill="currentColor" stroke="none" />
    <circle cx="12" cy="12" r="9" strokeDasharray="2 3.65" />
  </Svg>
);

export const IconSun = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" />
  </Svg>
);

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

export const IconSparkles = (p: IconProps) => (
  <Svg {...p}>
    <path d="M10 4l1.6 4.4L16 10l-4.4 1.6L10 16l-1.6-4.4L4 10l4.4-1.6L10 4z" />
    <path d="M18.5 14v5M16 16.5h5" />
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

export const IconUnlink = (p: IconProps) => (
  <Svg {...p}>
    <path d="M9 15 7 17a3 3 0 0 1-4-4l3-3m9-1 2-2a3 3 0 0 1 4 4l-3 3M4 4l16 16" />
  </Svg>
);

export const IconDownload = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 4v12M7 11l5 5 5-5M4 20h16" />
  </Svg>
);

export const IconImage = (p: IconProps) => (
  <Svg {...p}>
    <rect x="3" y="4" width="18" height="16" rx="2" />
    <circle cx="8.5" cy="9.5" r="1.5" />
    <path d="M21 15l-5-5L5 20" />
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

export const IconRotateCw = (p: IconProps) => (
  <Svg {...p}>
    <path d="M21 12a9 9 0 1 1-3-6.7L21 8" />
    <path d="M21 3v5h-5" />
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

export const IconCheckerboard = (p: IconProps) => (
  <Svg {...p}>
    <rect x="4" y="4" width="16" height="16" rx="1.5" />
    <rect x="4" y="4" width="8" height="8" fill="currentColor" stroke="none" />
    <rect x="12" y="12" width="8" height="8" fill="currentColor" stroke="none" />
  </Svg>
);

export const IconSmoothCurve = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 18c4-12 12-12 16 0" />
    <circle cx="12" cy="9" r="2.5" fill="currentColor" stroke="none" />
  </Svg>
);

export const IconMore = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="5" r="1.5" fill="currentColor" stroke="none" />
    <circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none" />
    <circle cx="12" cy="19" r="1.5" fill="currentColor" stroke="none" />
  </Svg>
);

export const IconEdit = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z" />
  </Svg>
);

export const IconPower = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 2v10M6 5.6a9 9 0 1 0 12 0" />
  </Svg>
);

export const IconSettings = (p: IconProps) => (
  <Svg {...p}>
    <path d="M3 6h3m4 0h11M3 12h11m4 0h3M3 18h5m4 0h9" />
    <circle cx="8" cy="6" r="2" />
    <circle cx="16" cy="12" r="2" />
    <circle cx="10" cy="18" r="2" />
  </Svg>
);

export const IconVideo = (p: IconProps) => (
  <Svg {...p}>
    <rect x="2" y="5" width="14" height="14" rx="3" />
    <path d="m16 10 6-4v12l-6-4" />
  </Svg>
);

export const IconHelp = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="9.5" />
    <path d="M9 9a3 3 0 1 1 4.4 2.66Q12 12.4 12 14" />
    <circle cx="12" cy="17" r="1" fill="currentColor" stroke="none" />
  </Svg>
);

export const IconCopy = (p: IconProps) => (
  <Svg {...p}>
    <path d="M7 17H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v2" />
    <rect x="8" y="7" width="13" height="14" rx="2" />
    <path d="M12 12h5m-5 4h4" />
  </Svg>
);

export const IconPaste = (p: IconProps) => (
  <Svg {...p}>
    <path d="M8 5H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1h-3" />
    <rect x="8" y="3" width="8" height="4" rx="1" />
    <path d="M8 12h8M8 16h5" />
  </Svg>
);

export const IconWarning = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 3.5 2.8 19a1.2 1.2 0 0 0 1 1.8h16.4a1.2 1.2 0 0 0 1-1.8L12 3.5z" />
    <path d="M12 9.5v4.5" />
    <circle cx="12" cy="17.2" r="0.9" fill="currentColor" stroke="none" />
  </Svg>
);

export const IconFocus = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 9V6a2 2 0 0 1 2-2h3M15 4h3a2 2 0 0 1 2 2v3M20 15v3a2 2 0 0 1-2 2h-3M9 20H6a2 2 0 0 1-2-2v-3" />
    <circle cx="12" cy="12" r="2.5" />
  </Svg>
);

export const IconScissors = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="6" cy="6" r="3" />
    <circle cx="6" cy="18" r="3" />
    <path d="M20 4 8.12 15.88M14.47 14.48 20 20M8.12 8.12 12 12" />
  </Svg>
);

export const IconSegments = (p: IconProps) => (
  <Svg {...p}>
    <path d="M14.6 3.9A8.5 8.5 0 0 1 20.1 9.4" />
    <path d="M20.1 14.6A8.5 8.5 0 0 1 14.6 20.1" />
    <path d="M9.4 20.1A8.5 8.5 0 0 1 3.9 14.6" />
    <path d="M3.9 9.4A8.5 8.5 0 0 1 9.4 3.9" />
  </Svg>
);

export const IconCutout = (p: IconProps) => (
  <Svg {...p}>
    <rect x="3" y="3" width="18" height="18" rx="2.5" />
    <rect x="8.5" y="8.5" width="7" height="7" rx="1" strokeDasharray="2 2" />
  </Svg>
);

export const IconGitHub = (p: IconProps) => (
  <Svg {...p}>
    <path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.4 5.4 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4" />
    <path d="M9 18c-4.51 2-5-2-7-2" />
  </Svg>
);

export const IconFeedback = (p: IconProps) => (
  <Svg {...p}>
    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
  </Svg>
);

export function DisclosureChevron({ open }: { open: boolean }) {
  return open ? <IconChevronDown size={ICON_SIZE.sm} /> : <IconChevronRight size={ICON_SIZE.sm} />;
}
