import { ICON_SIZE, IconChevronDown, IconChevronRight } from "./icons.js";

export function DisclosureChevron({ open }: { open: boolean }) {
  return open ? <IconChevronDown size={ICON_SIZE.sm} /> : <IconChevronRight size={ICON_SIZE.sm} />;
}
