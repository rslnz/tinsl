import assert from "node:assert/strict";
import { it } from "node:test";
import {
  colorOffset,
  cyclicPalette,
  defaultNeon,
  ignitionDistance,
  isNeon,
  lineOffset,
  MAX_NEON_LINES,
  neonRadius,
  neonRate,
  neonReach,
  sectionBlend,
} from "./neon.js";
import { toggleMotion } from "./schema.js";

it("widens a transition equally on both sides of the same color boundary", () => {
  for (const width of [10, 60, 100]) {
    assert.equal(sectionBlend(2, 5, true, width).amount, 0.5);
  }

  assert.equal(sectionBlend(1.875, 5, true, 50).amount, 0.25);
  assert.equal(sectionBlend(2.125, 5, true, 50).amount, 0.75);
});

it("only blends the end back into the start on a loop", () => {
  assert.deepEqual(sectionBlend(0, 5, true, 80), { from: 4, to: 0, amount: 0.5 });
  assert.equal(sectionBlend(0, 5, false, 80).from, 0);
  assert.equal(sectionBlend(4.9, 5, false, 80).to, 4);
  assert.equal(sectionBlend(2, 5, true, 0).from, 2);
});

it("accepts saved neon settings and bounds a moving segment to less than one lap", () => {
  const neon = defaultNeon();
  assert.ok(isNeon(neon));
  assert.ok(isNeon({ ...neon, motion: "segment", segmentLength: 22 }));
  assert.ok(!isNeon({ ...neon, motion: "segment", segmentLength: 100 }));
});

it("uses only glow for the halo and export padding", () => {
  const neon = defaultNeon();
  const bright = { ...neon, glow: 100 };
  assert.ok(neonRadius(bright) > neonRadius(neon));
  assert.equal(neonReach(bright) - neonReach(neon), neonRadius(bright) - neonRadius(neon));
  assert.equal(neonRadius({ ...bright, glow: 0 }), 0);
});

it("centers parallel lines and preserves the clear gap when width changes", () => {
  const neon = { ...defaultNeon(), strips: 4, gap: 13, width: 25 };
  assert.equal(lineOffset(neon, 0), -lineOffset(neon, 3));
  assert.equal(lineOffset(neon, 2) - lineOffset(neon, 1) - neon.width, 13);
});

it("accepts a separate color for every supported line", () => {
  const neon = {
    ...defaultNeon(),
    strips: MAX_NEON_LINES,
    lineColors: Array(MAX_NEON_LINES).fill("#aa33ff"),
  };
  assert.ok(isNeon(neon));
  assert.ok(!isNeon({ ...neon, strips: MAX_NEON_LINES + 1 }));
});

it("shifts adjacent lines by one section for a quarter of a four-color palette with animation off", () => {
  const neon = defaultNeon();
  neon.colorMode = "sections";
  assert.equal(colorOffset(neon, 1, 12), 1 / 12);
  assert.equal(colorOffset({ ...neon, colorShift: 0 }, 1, 12), 0);
  assert.equal(colorOffset(neon, 4, 12), 0);
});

it("measures ignition from the chosen point around the seam in either direction", () => {
  const neon = { ...defaultNeon(), start: 75 };
  assert.equal(ignitionDistance(neon, 0, true), 0.25);
  assert.equal(ignitionDistance({ ...neon, reverse: true }, 0, true), 0.75);
  assert.equal(ignitionDistance({ ...neon, reverse: true }, 1, false), 0);
});

it("uses a full lap for moving effects and a separate event rate for flicker", () => {
  const value = defaultNeon();
  value.duration = 4;
  value.frequency = 17;
  value.motion = "chase";
  assert.equal(neonRate(value), 0.25);
  value.motion = "flicker";
  assert.equal(neonRate(value), 17);
  value.motion = "off";
  assert.equal(neonRate(value), 0);
});

it("requires a valid duration and frequency in saved settings", () => {
  const neon = defaultNeon();
  assert.ok(!isNeon({ ...neon, duration: undefined }));
  assert.ok(!isNeon({ ...neon, frequency: 0 }));
});

it("starts with pulse and restores the last chosen motion after saving while off", () => {
  const value = defaultNeon();
  assert.equal(toggleMotion(value, true, "pulse").motion, "pulse");

  value.motion = "chase";
  value.reverse = true;
  value.duration = 4;

  const saved: unknown = JSON.parse(
    JSON.stringify({ ...value, ...toggleMotion(value, false, "pulse") }),
  );
  assert.ok(isNeon(saved));
  assert.equal(saved.motion, "off");

  const restored = { ...saved, ...toggleMotion(saved, true, "pulse") };
  assert.equal(restored.motion, "chase");
  assert.equal(restored.duration, 4);
  assert.equal(restored.reverse, true);
  assert.ok(!isNeon({ ...saved, savedMotion: "off" }));
});

it("uses a common palette cycle for all shifted lines, including zero-phase lines", () => {
  const value = defaultNeon();
  value.colorMode = "gradient";
  assert.equal(cyclicPalette(value, false), false);
  value.strips = 3;
  assert.equal(cyclicPalette(value, false), true);
  value.colorShift = 0;
  assert.equal(cyclicPalette(value, false), false);
  assert.equal(cyclicPalette(value, true), true);
  value.motion = "flow";
  assert.equal(cyclicPalette(value, false), true);
});
