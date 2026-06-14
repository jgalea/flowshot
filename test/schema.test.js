import { test } from "node:test";
import assert from "node:assert/strict";
import { validateFlow, validateDemo } from "../cli/schema.js";

test("a minimal valid flow passes", () => {
  const flow = { baseUrl: "examples/sample-app", steps: [{ goto: "index.html", click: "#go", caption: "Go" }] };
  assert.deepEqual(validateFlow(flow), []);
});

test("flow with no steps fails", () => {
  assert.ok(validateFlow({ steps: [] }).length > 0);
});

test("flow step with neither action nor caption fails", () => {
  const errors = validateFlow({ steps: [{}] });
  assert.ok(errors.some((e) => e.includes("nothing to capture")));
});

test("flow fill must have selector and text", () => {
  const errors = validateFlow({ steps: [{ fill: { selector: "#a" } }] });
  assert.ok(errors.some((e) => e.includes("fill")));
});

test("a valid demo passes", () => {
  const demo = { size: { width: 1280, height: 800 }, steps: [{ image: "shots/01.png", hotspot: { x: 10, y: 10, w: 5, h: 5 } }] };
  assert.deepEqual(validateDemo(demo), []);
});

test("demo step missing image fails", () => {
  const errors = validateDemo({ steps: [{ caption: "x" }] });
  assert.ok(errors.some((e) => e.includes("image")));
});

test("demo hotspot out of range fails", () => {
  const errors = validateDemo({ steps: [{ image: "a.png", hotspot: { x: 150, y: 0, w: 5, h: 5 } }] });
  assert.ok(errors.some((e) => e.includes("hotspot.x")));
});
