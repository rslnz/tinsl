import type { DecorEffect } from "../../shared/index.js";
import { ICON_SIZE, IconBulb, IconIcicle, IconSnowCap, IconTinsel } from "../ui/icons.js";

export function effectLabel(eff: DecorEffect): string {
  if (eff.name?.trim()) return eff.name;
  if (eff.type === "cap") return "Snow Cap";
  if (eff.type === "icicles") return "Icicles";
  if (eff.type === "tinsel" || eff.kind === "tinsel") return "Tinsel";
  return "Lights";
}

export function EffectIcon({ eff }: { eff: DecorEffect }) {
  if (eff.type === "cap") return <IconSnowCap size={ICON_SIZE.sm} />;
  if (eff.type === "icicles") return <IconIcicle size={ICON_SIZE.sm} />;
  if (eff.type === "tinsel" || eff.kind === "tinsel") return <IconTinsel size={ICON_SIZE.sm} />;
  return <IconBulb size={ICON_SIZE.sm} />;
}
