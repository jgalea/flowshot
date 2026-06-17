import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import { validateDemo } from "../cli/schema.js";

async function loadUtils() {
  const code = await readFile(new URL("./capture-utils.js", import.meta.url), "utf8");
  const context = { globalThis: {} };
  context.globalThis = context;
  vm.runInNewContext(code, context, { filename: "capture-utils.js" });
  return context.FlowshotCaptureUtils;
}

const utils = await loadUtils();

function plain(value) {
  return JSON.parse(JSON.stringify(value));
}

test("rectToHotspot converts viewport pixels to normalized percentages", () => {
  assert.deepEqual(
    plain(utils.rectToHotspot({ left: 128, top: 72, width: 256, height: 144 }, { width: 1280, height: 720 })),
    { x: 10, y: 10, w: 20, h: 20 }
  );
});

test("rectToHotspot clamps offscreen rects into the captured viewport", () => {
  assert.deepEqual(
    plain(utils.rectToHotspot({ left: -20, top: 700, width: 1400, height: 80 }, { width: 1280, height: 720 })),
    { x: 0, y: 97.22, w: 100, h: 2.78 }
  );
});

test("extractCaption prefers accessible labels and avoids password values", () => {
  assert.equal(utils.extractCaption({ ariaLabel: "Create report", innerText: "Ignored" }), "Create report");
  assert.equal(utils.extractCaption({ tagName: "input", type: "password", labels: ["Account password"], textContent: "secret" }), "Account password");
  assert.equal(utils.extractCaption({ tagName: "input", type: "password", textContent: "secret" }), "Password field");
});

test("assembleDemo emits a validateDemo-compatible portable demo", () => {
  const demo = utils.assembleDemo({
    title: "My captured app",
    size: { width: 1280, height: 720 },
    steps: [{
      image: "data:image/png;base64,abc123",
      hotspot: { x: 10, y: 20, w: 30, h: 10 },
      caption: "Open settings"
    }]
  });
  assert.equal(validateDemo(demo).length, 0);
  assert.equal(demo.theme && typeof demo.theme, "object");
  assert.deepEqual(plain(demo.chapters), []);
});
