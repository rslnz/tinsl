import assert from "node:assert/strict";
import { it } from "node:test";
import { blank, place, screen, styleFor } from "../scene/scene.js";
import { isDecorTrack } from "../widget/schema.js";
import { framedWidget, standaloneFrame } from "../widget/standalone-frame.js";
import {
  copyShape,
  duplicateShape,
  lineGeometry,
  preset,
  widgetPlacement,
} from "./decoration-shape.js";

const size = { width: 1280, height: 720 };
const first = widgetPlacement(place("lights", blank, screen, "a"), []);
const second = widgetPlacement(place("lights", blank, screen, "b"), [first]);
const styles = { a: styleFor("lights"), b: styleFor("lights") };

it("starts each string on an independent line", () => {
  assert.notDeepEqual(first.points, second.points);
});

it("keeps copied geometry independent from the source", () => {
  const duplicate = duplicateShape(first, "b");
  assert.notDeepEqual(duplicate.points, first.points);
  const copy = copyShape(first);
  assert.deepEqual(copy.points, first.points);
  assert.notEqual(copy.points, first.points);
});

it("duplicates a full frame without pushing its top edge out of view", () => {
  const frame = { ...first, ...preset("rectangle", size) };
  assert.deepEqual(duplicateShape(frame, "copy").points, frame.points);
});

it("rotates a line using physical pixels", () => {
  const tall = { width: 500, height: 800 };
  const segment = lineGeometry(first.points ?? [], tall, true);
  assert.ok(segment);
  const vertical = segment.resize(400);
  assert.equal(lineGeometry(vertical, tall)?.length, 400);
  assert.equal(vertical[0]?.[0], vertical[1]?.[0]);
});

it("fits visible paths and translates exported coordinates into the output box", () => {
  const auto = standaloneFrame(size, [first, second], styles, false, true);
  const single = standaloneFrame(size, [first, { ...second, hidden: true }], styles, false, true);
  assert(auto.height > single.height);
  assert(auto.height < size.height);
  const [track] = framedWidget([first], styles, single).layers;
  assert.ok(track && isDecorTrack(track));
  assert.deepEqual(track.points, [
    [0, 0, 1],
    [1, 0, 1],
  ]);
});
