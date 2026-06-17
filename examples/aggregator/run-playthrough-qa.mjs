import { createRequire } from "node:module";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require("/Users/alexander/atlas/aggregator-articles/node_modules/playwright");

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../..");
const demoPath = resolve(here, "demo.json");
const outDir = resolve(here, "qa-playthrough");
mkdirSync(outDir, { recursive: true });

const demo = JSON.parse(readFileSync(demoPath, "utf8"));
const url = "http://localhost:4173/player/player.html?fit=0&demo=../examples/aggregator/demo.json";
const results = [];

function words(text) {
  return String(text || "").trim().split(/\s+/).filter(Boolean).length;
}

function slug(text) {
  return String(text || "").replace(/[^a-z0-9_-]+/gi, "-").replace(/^-+|-+$/g, "").toLowerCase();
}

async function currentState(page) {
  return page.evaluate(() => {
    const stage = document.querySelector(".fs-stage")?.getBoundingClientRect();
    const hotspot = document.querySelector(".fs-hotspot");
    const hotspotStyle = hotspot ? getComputedStyle(hotspot) : null;
    const hotspotBox = hotspot && hotspotStyle.display !== "none" ? hotspot.getBoundingClientRect() : null;
    const caption = document.querySelector(".fs-caption");
    const captionStyle = caption ? getComputedStyle(caption) : null;
    const captionBox = caption && captionStyle.display !== "none" ? caption.getBoundingClientRect() : null;
    const img = document.querySelector(".fs-img");
    const card = document.querySelector(".fs-card:not([hidden])");
    const logo = document.querySelector(".fs-card-logo");
    const root = document.querySelector(".fs-root");
    const focusX = root ? root.style.getPropertyValue("--fs-focus-x") : "";
    const focusY = root ? root.style.getPropertyValue("--fs-focus-y") : "";
    const zoom = root ? root.style.getPropertyValue("--fs-zoom") : "";
    return {
      count: document.querySelector(".fs-count")?.textContent || "",
      stage: stage && { x: stage.x, y: stage.y, width: stage.width, height: stage.height },
      hotspot: hotspotBox && { x: hotspotBox.x, y: hotspotBox.y, width: hotspotBox.width, height: hotspotBox.height },
      caption: captionBox && { x: captionBox.x, y: captionBox.y, width: captionBox.width, height: captionBox.height, text: caption.textContent.trim().replace(/\s+/g, " ") },
      image: img && { src: img.currentSrc || img.src, complete: img.complete, naturalWidth: img.naturalWidth, naturalHeight: img.naturalHeight, display: getComputedStyle(img).display },
      cardVisible: !!card,
      logo: logo && { src: logo.currentSrc || logo.src, naturalWidth: logo.naturalWidth, naturalHeight: logo.naturalHeight, visible: getComputedStyle(logo).display !== "none" },
      focusX,
      focusY,
      zoom
    };
  });
}

function inside(inner, outer) {
  if (!inner || !outer) return false;
  return inner.x >= outer.x - 1 &&
    inner.y >= outer.y - 1 &&
    inner.x + inner.width <= outer.x + outer.width + 1 &&
    inner.y + inner.height <= outer.y + outer.height + 1;
}

async function screenshotStep(page, index, step) {
  await page.waitForTimeout(650);
  await page.waitForFunction(() => {
    const img = document.querySelector(".fs-img");
    return !img || getComputedStyle(img).display === "none" || (img.complete && img.naturalWidth > 0);
  });
  const file = `step-${String(index + 1).padStart(2, "0")}-${slug(step.id || step.title || "step")}.png`;
  await page.screenshot({ path: resolve(outDir, file), fullPage: true });
  const state = await currentState(page);
  const checks = [];

  if (step.type === "card") {
    checks.push(state.cardVisible ? "card visible" : "card missing");
    if (step.background) checks.push(state.image?.naturalWidth > 0 ? "background loaded" : "background missing");
    if (step.logo) checks.push(state.logo?.naturalWidth > 0 && state.logo.visible ? "logo loaded" : "logo missing");
  } else {
    checks.push(state.image?.naturalWidth > 0 ? "real screenshot loaded" : "image missing");
    if (step.caption) {
      checks.push(state.caption?.text?.includes(step.caption) ? "caption matches" : "caption mismatch");
      checks.push(words(step.caption) <= 30 ? "caption <=30 words" : "caption too long");
      checks.push(inside(state.caption, state.stage) ? "caption inside stage" : "caption clipped");
    }
    if (step.hotspot) {
      checks.push(state.hotspot ? "hotspot visible" : "hotspot missing");
      checks.push(inside(state.hotspot, state.stage) ? "hotspot inside stage" : "hotspot clipped");
      const expectedX = step.hotspot.x + step.hotspot.w / 2;
      const expectedY = step.hotspot.y + step.hotspot.h / 2;
      const focusX = parseFloat(state.focusX);
      const focusY = parseFloat(state.focusY);
      checks.push(Math.abs(focusX - expectedX) <= 0.2 && Math.abs(focusY - expectedY) <= 0.2 ? "zoom centers target" : `zoom off (${state.focusX}, ${state.focusY})`);
      checks.push(Number(state.zoom || 1) >= 1 ? "zoom applied" : "zoom missing");
    }
  }

  const pass = checks.every((check) => !/missing|mismatch|too long|clipped|off/.test(check));
  results.push({ index: index + 1, id: step.id, status: pass ? "PASS" : "FAIL", screenshot: file, checks });
}

async function advance(page, index, step) {
  if (index === demo.steps.length - 1) return;
  if (step.type === "card") {
    if (step.id === "outcome-hook") {
      await page.getByRole("button", { name: "Show me how" }).click();
      return;
    }
    if (step.id === "chapter-menu") {
      await page.getByRole("button", { name: "Full workflow" }).click();
      return;
    }
    await page.getByRole("button", { name: "Replay demo" }).click();
    return;
  }
  if (step.hotspot) {
    await page.locator(".fs-hotspot").click();
  } else {
    await page.locator(".fs-next").click();
  }
}

function writeReport() {
  const lines = [
    "# WP RSS Aggregator Demo QA",
    "",
    `Player URL: ${url}`,
    `Viewport: 756 x 700, fit=0`,
    "",
    "| Step | ID | Status | Screenshot | Notes |",
    "|---:|---|---|---|---|"
  ];
  for (const result of results) {
    lines.push(`| ${result.index} | ${result.id} | ${result.status} | ${result.screenshot} | ${result.checks.join("; ")} |`);
  }
  lines.push("");
  lines.push(results.every((r) => r.status === "PASS") ? "Final result: PASS - every step passed the player playthrough gate." : "Final result: FAIL - one or more steps need fixes.");
  writeFileSync(resolve(here, "QA.md"), `${lines.join("\n")}\n`);
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 756, height: 700 } });
  await page.goto(url, { waitUntil: "networkidle" });
  await page.waitForSelector(".fs-root", { timeout: 15000 });

  for (let i = 0; i < demo.steps.length; i++) {
    await screenshotStep(page, i, demo.steps[i]);
    await advance(page, i, demo.steps[i]);
  }
  await browser.close();
  writeReport();
  console.log(JSON.stringify(results, null, 2));
  if (!results.every((r) => r.status === "PASS")) process.exit(1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
