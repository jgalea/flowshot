import { chromium } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";
import { join, isAbsolute, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { boxToHotspot } from "./geometry.js";
import { validateFlow } from "./schema.js";

// Resolve a flow `goto`/baseUrl into a navigable URL. Supports http(s) URLs and
// local file paths (turned into file:// URLs).
function toUrl(target, baseUrl) {
  if (/^[a-z]+:\/\//i.test(target)) return target;
  if (baseUrl && /^[a-z]+:\/\//i.test(baseUrl)) return new URL(target, baseUrl).href;
  const abs = isAbsolute(target) ? target : resolve(baseUrl || ".", target);
  return pathToFileURL(abs).href;
}

function pad(n) {
  return String(n).padStart(2, "0");
}

export async function capture(flow, options = {}) {
  const errors = validateFlow(flow);
  if (errors.length) throw new Error("Invalid flow file:\n  - " + errors.join("\n  - "));

  const outDir = options.outDir || "demo";
  const shotsDir = join(outDir, "shots");
  await mkdir(shotsDir, { recursive: true });

  const viewport = flow.viewport || { width: 1280, height: 800 };
  const settle = options.settle != null ? options.settle : 350;
  const pad6 = options.pad != null ? options.pad : 6;
  const timeout = options.timeout || 15000;
  const baseUrl = options.baseUrl || flow.baseUrl || "";

  const browser = await chromium.launch({ headless: !options.headed });
  const context = await browser.newContext({ viewport, deviceScaleFactor: options.scale || 2 });
  const page = await context.newPage();
  page.setDefaultTimeout(timeout);

  const demoSteps = [];
  try {
    for (let i = 0; i < flow.steps.length; i++) {
      const step = flow.steps[i];
      if (options.onProgress) options.onProgress(i + 1, flow.steps.length, step);

      if (step.type === "card") {
        const cardStep = {
          type: "card",
          title: step.title
        };
        if (step.subtitle != null) cardStep.subtitle = step.subtitle;
        if (step.background != null) cardStep.background = step.background;
        if (step.blur != null) cardStep.blur = step.blur;
        if (step.buttons != null) cardStep.buttons = step.buttons;
        if (step.chapter != null) cardStep.chapter = step.chapter;
        demoSteps.push(cardStep);
        continue;
      }

      if (step.goto != null) {
        await page.goto(toUrl(step.goto, baseUrl), { waitUntil: "load", timeout }).catch((e) => {
          throw new Error(`steps[${i}].goto failed: ${e.message}`);
        });
      }
      if (step.waitFor) await page.locator(step.waitFor).first().waitFor({ timeout }).catch(() => {});
      if (step.hover) {
        const hl = page.locator(step.hover).first();
        await hl.scrollIntoViewIfNeeded().catch(() => {});
        await hl.hover().catch(() => {});
      }
      if (step.fill) {
        const fl = page.locator(step.fill.selector).first();
        await fl.scrollIntoViewIfNeeded().catch(() => {});
        await fl.fill(step.fill.text);
      }
      await page.waitForTimeout(settle);

      const targetSel = step.click || step.hover || (step.fill && step.fill.selector) || null;
      let box = null;
      if (targetSel) {
        const t = page.locator(targetSel).first();
        await t.scrollIntoViewIfNeeded().catch(() => {});
        box = await t.boundingBox().catch(() => null);
      }

      const file = `${pad(i + 1)}.png`;
      await page.screenshot({ path: join(shotsDir, file) });

      const hotspot = box ? boxToHotspot(box, viewport, pad6) : null;
      if (targetSel && !hotspot) {
        process.stderr.write(`  warning: steps[${i}] target "${targetSel}" not visible, no hotspot\n`);
      }
      demoSteps.push({
        image: `shots/${file}`,
        caption: step.caption || "",
        hotspot: hotspot,
        cta: step.cta || null,
        chapter: step.chapter || undefined
      });

      if (step.click) {
        await page.locator(step.click).first().click().catch((e) => {
          throw new Error(`steps[${i}].click failed: ${e.message}`);
        });
      } else if (step.press) {
        await page.keyboard.press(step.press);
      }
      await page.waitForLoadState("load", { timeout }).catch(() => {});
      await page.waitForTimeout(settle);
    }
  } finally {
    await browser.close();
  }

  const demo = {
    title: flow.title || "",
    theme: flow.theme || { accent: "#2563eb" },
    size: { width: viewport.width, height: viewport.height },
    generator: "flowshot",
    steps: demoSteps
  };
  if (Array.isArray(flow.chapters)) demo.chapters = flow.chapters;
  await writeFile(join(outDir, "demo.json"), JSON.stringify(demo, null, 2) + "\n");
  return { demo, outDir };
}
