import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Ban,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Circle,
  CircleQuestionMark,
  ClipboardPaste,
  Copy,
  CopyPlus,
  Dice5,
  Download,
  EllipsisVertical,
  Eye,
  EyeOff,
  Focus,
  Image,
  Keyboard,
  Layers,
  Link,
  type LucideIcon,
  Maximize,
  MessageSquare,
  Minus,
  Palette,
  PenLine,
  Plus,
  Power,
  Radio,
  RectangleHorizontal,
  Redo2,
  RotateCcw,
  RotateCw,
  Scissors,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Trash,
  TriangleAlert,
  Undo2,
  Unlink,
  Upload,
  VectorSquare,
  Video,
  X,
} from "lucide-react";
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

/* @__NO_SIDE_EFFECTS__ */
function icon(Glyph: LucideIcon) {
  return function Icon({ size = ICON_SIZE.md, className }: IconProps) {
    return <Glyph size={size} className={className} style={{ flexShrink: 0 }} aria-hidden="true" />;
  };
}

export const IconSun = icon(Sun);
export const IconPlus = icon(Plus);
export const IconMinus = icon(Minus);
export const IconBroadcast = icon(Radio);
export const IconClose = icon(X);
export const IconChevronDown = icon(ChevronDown);
export const IconChevronRight = icon(ChevronRight);
export const IconChevronLeft = icon(ChevronLeft);
export const IconArrowUp = icon(ArrowUp);
export const IconArrowDown = icon(ArrowDown);
export const IconEye = icon(Eye);
export const IconEyeOff = icon(EyeOff);
export const IconTrash = icon(Trash);
export const IconDuplicate = icon(CopyPlus);
export const IconUndo = icon(Undo2);
export const IconRedo = icon(Redo2);
export const IconSparkles = icon(Sparkles);
export const IconExpand = icon(Maximize);
export const IconFrame = icon(RectangleHorizontal);
export const IconCircle = icon(Circle);
export const IconPalette = icon(Palette);
export const IconShuffle = icon(Shuffle);
export const IconDice = icon(Dice5);
export const IconUpload = icon(Upload);
export const IconLink = icon(Link);
export const IconUnlink = icon(Unlink);
export const IconDownload = icon(Download);
export const IconImage = icon(Image);
export const IconTransform = icon(VectorSquare);
export const IconRotateCw = icon(RotateCw);
export const IconKeyboard = icon(Keyboard);
export const IconReset = icon(RotateCcw);
export const IconLayers = icon(Layers);
export const IconCheck = icon(Check);
export const IconNone = icon(Ban);
export const IconArrowRight = icon(ArrowRight);
export const IconArrowLeft = icon(ArrowLeft);
export const IconMore = icon(EllipsisVertical);
export const IconEdit = icon(PenLine);
export const IconPower = icon(Power);
export const IconSettings = icon(SlidersHorizontal);
export const IconVideo = icon(Video);
export const IconHelp = icon(CircleQuestionMark);
export const IconCopy = icon(Copy);
export const IconPaste = icon(ClipboardPaste);
export const IconWarning = icon(TriangleAlert);
export const IconFocus = icon(Focus);
export const IconScissors = icon(Scissors);
export const IconFeedback = icon(MessageSquare);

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

export const IconWave = (p: IconProps) => (
  <Svg {...p}>
    <path d="M3 12c2.5-6 6.5-6 9 0s6.5 6 9 0" />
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

export const IconZigzag = (p: IconProps) => (
  <Svg {...p}>
    <polyline points="2 15 7 9 12 15 17 9 22 15" />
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

export function DisclosureChevron({ open }: { open: boolean }) {
  return open ? <IconChevronDown size={ICON_SIZE.sm} /> : <IconChevronRight size={ICON_SIZE.sm} />;
}
