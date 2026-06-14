import { test } from "node:test";
import assert from "node:assert/strict";
import { boxToHotspot, clamp } from "../cli/geometry.js";

const VP = { width: 1000, height: 800 };

test("clamp bounds a value", () => {
  assert.equal(clamp(5, 0, 10), 5);
  assert.equal(clamp(-3, 0, 10), 0);
  assert.equal(clamp(99, 0, 10), 10);
});

test("boxToHotspot converts pixels to percentages with padding", () => {
  const h = boxToHotspot({ x: 100, y: 80, width: 200, height: 40 }, VP, 0);
  assert.deepEqual(h, { x: 10, y: 10, w: 20, h: 5 });
});

test("boxToHotspot applies padding outward", () => {
  const h = boxToHotspot({ x: 100, y: 100, width: 100, height: 100 }, VP, 10);
  // x: (100-10)/1000 = 9%, w: (100+20)/1000 = 12%
  assert.equal(h.x, 9);
  assert.equal(h.w, 12);
});

test("boxToHotspot clamps to viewport and never exceeds 100", () => {
  const h = boxToHotspot({ x: 980, y: 780, width: 80, height: 80 }, VP, 0);
  assert.ok(h.x + h.w <= 100, "x+w within bounds");
  assert.ok(h.y + h.h <= 100, "y+h within bounds");
});

test("boxToHotspot returns null for missing inputs", () => {
  assert.equal(boxToHotspot(null, VP), null);
  assert.equal(boxToHotspot({ x: 0, y: 0, width: 10, height: 10 }, { width: 0, height: 0 }), null);
});
