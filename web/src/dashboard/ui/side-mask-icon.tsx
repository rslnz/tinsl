export function SideMaskIcon({ mask }: { mask: number }) {
  const dim = "rgba(255,255,255,0.22)";
  return (
    <svg
      width={14}
      height={12}
      viewBox="0 0 14 12"
      fill="none"
      style={{ flex: "none" }}
      aria-hidden="true"
    >
      <rect x="2" y="2" width="10" height="8" rx="1" stroke={dim} strokeWidth={1.2} />
      {mask & 1 ? (
        <line
          x1="2"
          y1="2"
          x2="12"
          y2="2"
          stroke="currentColor"
          strokeWidth={2.2}
          strokeLinecap="round"
        />
      ) : null}
      {mask & 2 ? (
        <line
          x1="12"
          y1="2"
          x2="12"
          y2="10"
          stroke="currentColor"
          strokeWidth={2.2}
          strokeLinecap="round"
        />
      ) : null}
      {mask & 4 ? (
        <line
          x1="2"
          y1="10"
          x2="12"
          y2="10"
          stroke="currentColor"
          strokeWidth={2.2}
          strokeLinecap="round"
        />
      ) : null}
      {mask & 8 ? (
        <line
          x1="2"
          y1="2"
          x2="2"
          y2="10"
          stroke="currentColor"
          strokeWidth={2.2}
          strokeLinecap="round"
        />
      ) : null}
    </svg>
  );
}
