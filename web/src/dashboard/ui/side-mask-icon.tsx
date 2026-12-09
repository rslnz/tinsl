export function SideMaskIcon({ mask }: { mask: number }) {
  const dim = "rgba(255,255,255,0.25)";
  return (
    <svg width={16} height={14} viewBox="0 0 18 14" fill="none" aria-hidden="true">
      <line
        x1="2"
        y1="2"
        x2="16"
        y2="2"
        stroke={mask & 1 ? "currentColor" : dim}
        strokeWidth={mask & 1 ? 2.4 : 1.3}
        strokeLinecap="round"
      />
      <line
        x1="16"
        y1="2"
        x2="16"
        y2="12"
        stroke={mask & 2 ? "currentColor" : dim}
        strokeWidth={mask & 2 ? 2.4 : 1.3}
        strokeLinecap="round"
      />
      <line
        x1="2"
        y1="12"
        x2="16"
        y2="12"
        stroke={mask & 4 ? "currentColor" : dim}
        strokeWidth={mask & 4 ? 2.4 : 1.3}
        strokeLinecap="round"
      />
      <line
        x1="2"
        y1="2"
        x2="2"
        y2="12"
        stroke={mask & 8 ? "currentColor" : dim}
        strokeWidth={mask & 8 ? 2.4 : 1.3}
        strokeLinecap="round"
      />
    </svg>
  );
}
