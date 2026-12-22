import { checkDecorations, UnsupportedDecorations } from "../decoration-format.js";
import { isRecord } from "../widget/schema.js";
import { TEXTURE_PROFILES } from "../widget/textures.js";

export function checkProjectFormat(project: unknown) {
  checkDecorations(project);
  if (!isRecord(project) || !isRecord(project.styles)) return;
  for (const style of Object.values(project.styles)) {
    if (!isRecord(style) || style.kind !== "textures" || !isRecord(style.effect)) continue;
    const texture = style.effect.textures;
    if (!isRecord(texture) || typeof texture.profile !== "string") continue;
    if (!TEXTURE_PROFILES.some(({ value }) => value === texture.profile))
      throw new UnsupportedDecorations(
        `Texture material “${texture.profile}” can’t be converted. Open the original in a compatible version of tinsl to replace it.`,
      );
  }
}
