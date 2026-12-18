import type { ShapeOption } from "../ui/shape-pool-editor.js";

export const BULB_SHAPE_OPTIONS: readonly ShapeOption[] = [
  { id: "classic", label: "Classic Bulb" },
  { id: "round", label: "Globe" },
  { id: "star", label: "Star" },
  { id: "icicle", label: "Icicle" },
  { id: "snowflake", label: "Snowflake" },
  { id: "lantern", label: "Lantern" },
  { id: "stocking", label: "Stocking" },
  { id: "candycane", label: "Candy Cane" },
  { id: "candy", label: "Candy" },
  { id: "tree", label: "Tree" },
  { id: "gingerbread", label: "Gingerbread" },
  { id: "gift", label: "Gift" },
  { id: "bell", label: "Bell" },
  { id: "snowman", label: "Snowman" },
  { id: "mitten", label: "Mitten" },
  { id: "flag", label: "Pennant Flag" },
];

export const FLAKE_SHAPE_OPTIONS: readonly ShapeOption[] = [
  { id: "dot", label: "Snow Dot" },
  { id: "snowflake", label: "Snowflake" },
  { id: "crystal", label: "Ice Crystal" },
  { id: "rain", label: "Raindrop" },
  { id: "confetti", label: "Confetti" },
  { id: "petal", label: "Petal" },
  { id: "leaf", label: "Leaf" },
  { id: "ember", label: "Ember" },
  { id: "dust", label: "Dust Mote" },
  { id: "sand", label: "Sand Grain" },
  { id: "bubble", label: "Bubble" },
  { id: "star", label: "Star" },
  { id: "sparkle", label: "Sparkle" },
  { id: "heart", label: "Heart" },
];

function mergeOptions(
  primary: readonly ShapeOption[],
  secondary: readonly ShapeOption[],
): readonly ShapeOption[] {
  const seen = new Set(primary.map((opt) => opt.id));
  return [...primary, ...secondary.filter((opt) => !seen.has(opt.id))];
}

export const SHARED_BULB_OPTIONS = mergeOptions(BULB_SHAPE_OPTIONS, FLAKE_SHAPE_OPTIONS);
export const SHARED_FLAKE_OPTIONS = mergeOptions(FLAKE_SHAPE_OPTIONS, BULB_SHAPE_OPTIONS);
