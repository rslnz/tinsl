import type { DecorTrack } from "../../shared/index.js";
import { ICON_SIZE, IconCircle, IconFrame, IconLine } from "../ui/icons.js";

export function TrackIcon({ track }: { track: DecorTrack }) {
  if (track.kind === "edges") return <IconFrame size={ICON_SIZE.sm} />;
  if (track.closed && track.smooth) return <IconCircle size={ICON_SIZE.sm} />;
  return <IconLine size={ICON_SIZE.sm} />;
}
