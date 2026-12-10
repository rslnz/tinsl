import { useState } from "react";
import styles from "./side-ring-picker.module.css";

export interface SideRingPickerProps {
  activeMask?: number;
  size?: number;
  onPick: (sideIndex: 0 | 1 | 2 | 3) => void;
}

interface SideSpec {
  index: 0 | 1 | 2 | 3;
  mask: number;
  title: string;
  short: string;
  points: string;
  clipPath: string;
  lx: number;
  ly: number;
}

// Four 45-degree trapezoids forming a 100x100 square with uniform diagonal and center gaps
const SIDES: readonly SideSpec[] = [
  {
    index: 0,
    mask: 1,
    title: "Top",
    short: "T",
    points: "8,3 92,3 65,30 35,30",
    clipPath: "polygon(8% 3%, 92% 3%, 65% 30%, 35% 30%)",
    lx: 50,
    ly: 16.5,
  },
  {
    index: 1,
    mask: 2,
    title: "Right",
    short: "R",
    points: "97,8 97,92 70,65 70,35",
    clipPath: "polygon(97% 8%, 97% 92%, 70% 65%, 70% 35%)",
    lx: 83.5,
    ly: 50,
  },
  {
    index: 2,
    mask: 4,
    title: "Bottom",
    short: "B",
    points: "92,97 8,97 35,70 65,70",
    clipPath: "polygon(92% 97%, 8% 97%, 35% 70%, 65% 70%)",
    lx: 50,
    ly: 83.5,
  },
  {
    index: 3,
    mask: 8,
    title: "Left",
    short: "L",
    points: "3,92 3,8 30,35 30,65",
    clipPath: "polygon(3% 92%, 3% 8%, 30% 35%, 30% 65%)",
    lx: 16.5,
    ly: 50,
  },
];

export function SideRingPicker({ activeMask = 0, size = 76, onPick }: SideRingPickerProps) {
  const [hovered, setHovered] = useState<number | null>(null);

  return (
    <div className={styles.wrap} style={{ width: size, height: size }}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 100 100"
        className={styles.svg}
        aria-hidden="true"
      >
        <rect x="38" y="38" width="24" height="24" rx="4" className={styles.centerDot} />
        {SIDES.map((side) => {
          const active = Boolean(activeMask & side.mask);
          const isHover = hovered === side.index;
          const segCls = [styles.seg, active ? styles.segActive : isHover ? styles.segHover : ""]
            .filter(Boolean)
            .join(" ");
          const lblCls = [
            styles.label,
            active ? styles.labelActive : isHover ? styles.labelHover : "",
          ]
            .filter(Boolean)
            .join(" ");
          return (
            <g key={side.title}>
              <polygon points={side.points} className={segCls} />
              <text x={side.lx} y={side.ly} className={lblCls}>
                {side.short}
              </text>
            </g>
          );
        })}
      </svg>

      {SIDES.map((side) => {
        const active = Boolean(activeMask & side.mask);
        return (
          <button
            key={side.title}
            type="button"
            title={side.title}
            aria-label={side.title}
            aria-pressed={active}
            className={styles.hitBtn}
            style={{ clipPath: side.clipPath }}
            onMouseEnter={() => setHovered(side.index)}
            onMouseLeave={() => setHovered((prev) => (prev === side.index ? null : prev))}
            onFocus={() => setHovered(side.index)}
            onBlur={() => setHovered((prev) => (prev === side.index ? null : prev))}
            onClick={() => onPick(side.index)}
          />
        );
      })}
    </div>
  );
}
