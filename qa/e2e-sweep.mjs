import { createServer } from "node:http";
import { readFile, writeFile, mkdir, rm } from "node:fs/promises";
import { createReadStream } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { validateDemo } from "../cli/schema.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SHOTS = path.join(ROOT, "qa", "shots");
const REPORT = path.join(ROOT, "qa", "REPORT.md");
const EDITOR_EXPORT = path.join(ROOT, "qa", "editor-export-demo.json");
const VIEWPORTS = [1280, 820, 560, 390, 320];
const cases = [];
const consoleSummaries = [];
const overflowResults = [];
let analyticsEvents = [];
let clsMeasurement = null;

const fixedDefects = [
  ["D01", "editor/index.html", "Editor authored/exported form steps as card steps with stale form metadata; exports now use native type=form and the inline validator mirrors cli/schema.js."],
  ["D02", "cli/schema.js, player/flowshot.js, editor/index.html, test/schema.test.js", "Branch goTo validation accepted missing numeric/chapter targets; validators now reject inert branch buttons and the behavior is unit-tested."]
];

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function shotName(name) {
  return name.replace(/[^a-z0-9_.-]+/gi, "-").replace(/^-+|-+$/g, "").toLowerCase() + ".png";
}

function localUrl(server, targetPath) {
  return `http://127.0.0.1:${server.port}${targetPath}`;
}

async function startServer() {
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url || "/", "http://127.0.0.1");
      let filePath = path.normalize(decodeURIComponent(url.pathname));
      if (filePath === "/" || filePath.endsWith("/")) filePath = path.join(filePath, "index.html");
      const abs = path.join(ROOT, filePath);
      if (!abs.startsWith(ROOT)) {
        res.writeHead(403);
        res.end("Forbidden");
        return;
      }
      const type = contentType(abs);
      res.writeHead(200, { "content-type": type });
      createReadStream(abs).on("error", () => {
        if (!res.headersSent) res.writeHead(404);
        res.end("Not found");
      }).pipe(res);
    } catch (error) {
      res.writeHead(500);
      res.end(error.message);
    }
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return {
    port: server.address().port,
    close: () => new Promise((resolve) => server.close(resolve))
  };
}

function contentType(abs) {
  if (abs.endsWith(".html")) return "text/html; charset=utf-8";
  if (abs.endsWith(".js") || abs.endsWith(".mjs")) return "text/javascript; charset=utf-8";
  if (abs.endsWith(".json")) return "application/json; charset=utf-8";
  if (abs.endsWith(".png")) return "image/png";
  if (abs.endsWith(".webm")) return "video/webm";
  return "application/octet-stream";
}

async function newPage(browser, width = 1280, height = 900) {
  const page = await browser.newPage({ viewport: { width, height }, acceptDownloads: true });
  const capture = { errors: [], warnings: [], pageErrors: [] };
  page.on("console", (msg) => {
    if (msg.type() === "error") capture.errors.push(msg.text());
    if (msg.type() === "warning") capture.warnings.push(msg.text());
  });
  page.on("pageerror", (error) => capture.pageErrors.push(error.message));
  return { page, capture };
}

async function waitForFlowshot(page) {
  await page.waitForSelector(".fs-root, .fs-fallback", { state: "attached", timeout: 7000 });
  await page.waitForLoadState("networkidle").catch(() => {});
}

async function screenshot(page, name) {
  const file = shotName(name);
  await page.screenshot({ path: path.join(SHOTS, file), fullPage: true });
  return file;
}

async function runCase(id, description, fn) {
  try {
    const result = await fn();
    cases.push({ id, description, status: "PASS", screenshot: result.screenshot || "", evidence: result.evidence || "" });
  } catch (error) {
    cases.push({ id, description, status: "FAIL", screenshot: "", evidence: error.stack || error.message });
  }
}

async function closePage(page, label, capture) {
  consoleSummaries.push({
    label,
    errors: capture.errors.length + capture.pageErrors.length,
    warnings: capture.warnings.length,
    detail: [...capture.errors, ...capture.pageErrors].join(" | ")
  });
  await page.close();
}

async function goStructured(page, server, width = 1280) {
  await page.setViewportSize({ width, height: 900 });
  await page.goto(localUrl(server, "/examples/structured/index.html"));
  await waitForFlowshot(page);
}

async function clickNext(page) {
  await page.locator(".fs-next").click();
  await page.waitForTimeout(80);
}

async function clickDot(page, index) {
  await page.locator(".fs-dot").nth(index).click();
  await page.waitForTimeout(120);
}

async function assertWithinStage(page, selector, label) {
  const box = await page.locator(selector).first().evaluate((node) => {
    const stage = node.closest(".fs-stage").getBoundingClientRect();
    const rect = node.getBoundingClientRect();
    return {
      left: rect.left - stage.left,
      right: stage.right - rect.right,
      top: rect.top - stage.top,
      bottom: stage.bottom - rect.bottom,
      width: rect.width,
      height: rect.height
    };
  });
  assert(box.width > 0 && box.height > 0, `${label} has no rendered size`);
  assert(box.left >= -1 && box.right >= -1 && box.top >= -1 && box.bottom >= -1, `${label} is clipped outside the stage: ${JSON.stringify(box)}`);
}

async function assertNoHorizontalOverflow(page, width, label) {
  const result = await page.evaluate(() => ({
    body: document.body.scrollWidth,
    doc: document.documentElement.scrollWidth,
    inner: window.innerWidth
  }));
  const scrollWidth = Math.max(result.body, result.doc);
  overflowResults.push({ label, width, scrollWidth });
  assert(scrollWidth <= width, `${label} overflow at ${width}: scrollWidth=${scrollWidth}`);
}

async function main() {
  await rm(SHOTS, { recursive: true, force: true });
  await mkdir(SHOTS, { recursive: true });
  const server = await startServer();
  const browser = await chromium.launch({ headless: true });

  try {
    await runCase("A1", "Shot step hotspot and caption are visible inside stage bounds", async () => {
      const { page, capture } = await newPage(browser);
      await goStructured(page, server);
      await clickDot(page, 2);
      await page.waitForSelector(".fs-hotspot");
      assert(await page.locator(".fs-hotspot").isVisible(), "hotspot is not visible");
      assert(await page.locator(".fs-caption").isVisible(), "caption is not visible");
      await assertWithinStage(page, ".fs-caption", "shot caption");
      const file = await screenshot(page, "A1-shot-hotspot-caption");
      await closePage(page, "structured shot step", capture);
      return { screenshot: file, evidence: "Hotspot visible; caption bounds checked against .fs-stage." };
    });

    await runCase("A2", "Card step title/subtitle render with blurred background", async () => {
      const { page, capture } = await newPage(browser);
      await goStructured(page, server);
      await page.waitForSelector(".fs-card-title");
      assert(await page.getByText("Add your first feed").isVisible(), "card title missing");
      assert(await page.getByText("A structured demo can mix title cards").isVisible(), "card subtitle missing");
      const blur = await page.locator(".fs-img").evaluate((img) => img.className);
      assert(String(blur).includes("is-blur-medium"), `expected blurred background, got ${blur}`);
      const file = await screenshot(page, "A2-card-blurred-background");
      await closePage(page, "structured card step", capture);
      return { screenshot: file, evidence: "Title/subtitle visible; background image has is-blur-medium class." };
    });

    await runCase("A3", "Branching card buttons land on correct target chapter/step", async () => {
      const { page, capture } = await newPage(browser);
      await goStructured(page, server);
      await clickNext(page);
      assert(await page.getByRole("button", { name: "Set up a feed" }).isVisible(), "setup branch button missing");
      assert(await page.getByRole("button", { name: "Skip to finish" }).isVisible(), "finish branch button missing");
      const chooser = await screenshot(page, "A3-branch-chooser-card");
      await page.getByRole("button", { name: "Set up a feed" }).click();
      await page.waitForTimeout(100);
      assert(await page.locator(".fs-count").textContent() === "3 / 7", "setup branch did not land on step 3");
      const setup = await screenshot(page, "A3-branch-setup-target");
      await goStructured(page, server);
      await clickNext(page);
      await page.getByRole("button", { name: "Skip to finish" }).click();
      await page.waitForTimeout(100);
      assert(await page.locator(".fs-count").textContent() === "7 / 7", "finish branch did not land on final step");
      const finish = await screenshot(page, "A3-branch-finish-target");
      await closePage(page, "structured branch card", capture);
      return { screenshot: `${chooser}, ${setup}, ${finish}`, evidence: "Setup branch landed on 3 / 7; finish branch landed on 7 / 7." };
    });

    await runCase("A4", "Chapter menu opens, lists all chapters, and jumps to starts", async () => {
      const { page, capture } = await newPage(browser);
      await goStructured(page, server);
      await page.locator(".fs-menu-btn").click();
      const labels = await page.locator(".fs-menu button").allTextContents();
      assert(JSON.stringify(labels) === JSON.stringify(["Intro", "Setup path", "Finish"]), `chapter labels mismatch: ${labels.join(", ")}`);
      const menu = await screenshot(page, "A4-chapter-menu-open");
      await page.getByRole("button", { name: "Finish" }).click();
      await page.waitForTimeout(100);
      assert(await page.locator(".fs-count").textContent() === "7 / 7", "Finish chapter jump failed");
      const finish = await screenshot(page, "A4-chapter-finish-jump");
      await closePage(page, "structured chapter menu", capture);
      return { screenshot: `${menu}, ${finish}`, evidence: "Menu labels matched fixture; Finish jump landed on 7 / 7." };
    });

    await runCase("A5", "Video step renders native video with poster, muted state, and caption overlay", async () => {
      const { page, capture } = await newPage(browser);
      await goStructured(page, server);
      await clickDot(page, 4);
      await page.waitForSelector("video.fs-video");
      const state = await page.locator("video.fs-video").evaluate((video) => ({
        display: getComputedStyle(video).display,
        poster: video.getAttribute("poster") || "",
        muted: video.muted,
        controls: video.controls
      }));
      assert(state.display !== "none", "video is hidden");
      assert(state.poster.includes("shots/02.png"), `video poster missing: ${state.poster}`);
      assert(state.muted === true, "video is not muted");
      assert(await page.locator(".fs-caption").isVisible(), "video caption missing");
      await assertWithinStage(page, ".fs-caption", "video caption");
      const file = await screenshot(page, "A5-video-step");
      await closePage(page, "structured video step", capture);
      return { screenshot: file, evidence: `video display=${state.display}; poster=${state.poster}; muted=${state.muted}.` };
    });

    await runCase("A6", "Form step blocks empty required submit and shows thank-you on valid submit", async () => {
      const { page, capture } = await newPage(browser);
      await goStructured(page, server);
      await clickDot(page, 5);
      await page.waitForSelector("form.fs-form");
      await page.locator("form.fs-form button[type=submit]").click();
      await page.waitForTimeout(100);
      const invalidCount = await page.locator("form.fs-form input:invalid").count();
      assert(invalidCount >= 2, `expected native required blocking, got ${invalidCount} invalid fields`);
      const blocked = await screenshot(page, "A6-form-empty-submit-blocked");
      await page.locator("input[name=name]").fill("Alex");
      await page.locator("input[name=email]").fill("alex@example.com");
      await page.locator("form.fs-form button[type=submit]").click();
      await page.getByText("Thanks. We received your details.").waitFor();
      const thanks = await screenshot(page, "A6-form-valid-thank-you");
      await closePage(page, "structured form step", capture);
      return { screenshot: `${blocked}, ${thanks}`, evidence: "Empty submit stayed invalid; valid submit rendered thank-you state." };
    });

    for (const preset of ["aggregator", "spotlight"]) {
      await runCase(`B-${preset}`, `${preset} brand preset applies accent/surface/text colors and chooser card renders`, async () => {
        const { page, capture } = await newPage(browser, 820, 860);
        await page.goto(localUrl(server, `/examples/structured/${preset}.html`));
        await waitForFlowshot(page);
        await clickNext(page);
        const vars = await page.locator(".embed .fs-root").evaluate((root) => {
          const cs = getComputedStyle(root);
          return {
            accent: cs.getPropertyValue("--fs-accent").trim(),
            surface: cs.getPropertyValue("--fs-surface").trim(),
            text: cs.getPropertyValue("--fs-text").trim()
          };
        });
        const expected = preset === "aggregator"
          ? { accent: "#3D6B5E", surface: "#FAF6F3", text: "#2D3B35" }
          : { accent: "#E2126A", surface: "#fff", text: "#2D344B" };
        assert(vars.accent === expected.accent, `${preset} accent mismatch: ${vars.accent}`);
        assert(vars.surface.toLowerCase() === expected.surface.toLowerCase(), `${preset} surface mismatch: ${vars.surface}`);
        assert(vars.text === expected.text, `${preset} text mismatch: ${vars.text}`);
        const file = await screenshot(page, `B-${preset}-chooser-card`);
        await closePage(page, `${preset} preset`, capture);
        return { screenshot: file, evidence: JSON.stringify(vars) };
      });
    }

    for (const width of VIEWPORTS) {
      await runCase(`C-structured-${width}`, `Structured demo has no horizontal overflow at ${width}px`, async () => {
        const { page, capture } = await newPage(browser, width, 900);
        await goStructured(page, server, width);
        await assertNoHorizontalOverflow(page, width, "structured");
        if (width <= 390) {
          await clickNext(page);
          await assertWithinStage(page, ".fs-card-btn", `branch button at ${width}`);
          await clickDot(page, 2);
          await assertWithinStage(page, ".fs-caption", `shot caption at ${width}`);
        }
        const file = await screenshot(page, `C-structured-${width}`);
        await closePage(page, `structured responsive ${width}`, capture);
        return { screenshot: file, evidence: `scrollWidth <= ${width}` };
      });

      await runCase(`C-aggregator-${width}`, `Aggregator preset embed has no horizontal overflow at ${width}px`, async () => {
        const { page, capture } = await newPage(browser, width, 900);
        await page.goto(localUrl(server, "/examples/structured/aggregator.html"));
        await waitForFlowshot(page);
        await assertNoHorizontalOverflow(page, width, "aggregator");
        const file = await screenshot(page, `C-aggregator-${width}`);
        await closePage(page, `aggregator responsive ${width}`, capture);
        return { screenshot: file, evidence: `scrollWidth <= ${width}` };
      });
    }

    await runCase("D1", "Stage reserves height before image load to avoid layout jump", async () => {
      const image = await readFile(path.join(ROOT, "examples/structured/shots/01.png"));
      const { page, capture } = await newPage(browser, 820, 860);
      await page.route("**/shots/01.png", async (route) => {
        await sleep(700);
        await route.fulfill({ status: 200, contentType: "image/png", body: image });
      });
      await page.goto(localUrl(server, "/examples/structured/index.html"));
      await page.waitForSelector(".fs-stage");
      const before = await page.locator(".fs-stage").boundingBox();
      const imageLoadedBefore = await page.locator(".fs-img").evaluate((img) => img.complete && img.naturalWidth > 0);
      await page.waitForFunction(() => {
        const img = document.querySelector(".fs-img");
        return img && img.complete && img.naturalWidth > 0;
      });
      const after = await page.locator(".fs-stage").boundingBox();
      const delta = Math.abs(after.height - before.height);
      clsMeasurement = { beforeHeight: before.height, afterHeight: after.height, delta, imageLoadedBefore };
      assert(imageLoadedBefore === false, "image loaded before pre-load measurement");
      assert(delta <= 1, `stage height shifted by ${delta}px`);
      const file = await screenshot(page, "D1-stage-height-reserved");
      await closePage(page, "CLS stage reservation", capture);
      return { screenshot: file, evidence: `before=${before.height}px after=${after.height}px delta=${delta}px` };
    });

    await runCase("D2", "Malformed demo renders styled fallback without uncaught error", async () => {
      const { page, capture } = await newPage(browser, 820, 600);
      await page.goto(localUrl(server, "/player/player.html?demo=../qa/fixtures/malformed-demo.json"));
      await page.waitForSelector(".fs-fallback");
      assert(await page.getByText("flowshot demo unavailable").isVisible(), "fallback title missing");
      assert(capture.pageErrors.length === 0, `uncaught page errors: ${capture.pageErrors.join(" | ")}`);
      const file = await screenshot(page, "D2-malformed-demo-fallback");
      await closePage(page, "malformed demo fallback", capture);
      return { screenshot: file, evidence: `console warnings=${capture.warnings.length}, errors=${capture.errors.length + capture.pageErrors.length}` };
    });

    await runCase("D3", "Analytics sequence is correct and resize does not double-fire step_view", async () => {
      const { page, capture } = await newPage(browser, 960, 820);
      await page.goto(localUrl(server, "/qa/fixtures/analytics.html"));
      await page.waitForFunction(() => window.__player || window.__bootError);
      const bootError = await page.evaluate(() => window.__bootError || "");
      assert(!bootError, bootError);
      await page.setViewportSize({ width: 820, height: 820 });
      await page.waitForTimeout(120);
      let events = await page.evaluate(() => window.__events);
      assert(events.filter((event) => event.type === "step_view" && event.payload.index === 0).length === 1, "resize double-fired step_view for index 0");
      await clickNext(page);
      await page.getByRole("button", { name: "Set up a feed" }).click();
      await page.waitForTimeout(80);
      await clickNext(page);
      await clickNext(page);
      await clickNext(page);
      await page.locator("input[name=name]").fill("Alex");
      await page.locator("input[name=email]").fill("alex@example.com");
      await page.locator("form.fs-form button[type=submit]").click();
      await page.getByText("Thanks. We received your details.").waitFor();
      await clickNext(page);
      events = await page.evaluate(() => window.__events);
      analyticsEvents = events;
      const actual = events.map((event) => event.type);
      const expected = ["ready", "step_view", "chapter_view", "step_view", "branch_click", "step_view", "chapter_view", "step_view", "step_view", "step_view", "lead_submit", "step_view", "chapter_view", "complete"];
      assert(JSON.stringify(actual) === JSON.stringify(expected), `analytics sequence mismatch:\nactual=${actual.join(",")}\nexpected=${expected.join(",")}`);
      const file = await screenshot(page, "D3-analytics-final-state");
      await closePage(page, "analytics fixture", capture);
      return { screenshot: file, evidence: actual.join(" -> ") };
    });

    for (const example of [
      ["/examples/demo/index.html", "linear demo"],
      ["/examples/structured/index.html", "structured demo"],
      ["/examples/structured/aggregator.html", "aggregator example"],
      ["/examples/structured/spotlight.html", "spotlight example"]
    ]) {
      await runCase(`D4-${example[1].replace(/\s+/g, "-")}`, `Console hygiene: zero console errors during ${example[1]} playthrough`, async () => {
        const { page, capture } = await newPage(browser, 960, 860);
        await page.goto(localUrl(server, example[0]));
        await waitForFlowshot(page);
        if (example[1] === "linear demo") {
          for (let i = 0; i < 3; i++) await clickNext(page);
        } else {
          await clickNext(page);
          await page.getByRole("button", { name: "Set up a feed" }).first().click();
          for (let i = 0; i < 4; i++) await clickNext(page);
        }
        await page.waitForTimeout(150);
        assert(capture.errors.length + capture.pageErrors.length === 0, `console/page errors: ${[...capture.errors, ...capture.pageErrors].join(" | ")}`);
        const file = await screenshot(page, `D4-console-${example[1]}`);
        await closePage(page, `console ${example[1]}`, capture);
        return { screenshot: file, evidence: "0 console errors/page errors" };
      });
    }

    await runCase("D5", "Adversarial invalid branch target falls back instead of rendering inert buttons", async () => {
      const { page, capture } = await newPage(browser, 820, 700);
      await page.goto(localUrl(server, "/examples/structured/index.html"));
      await page.evaluate(() => {
        const bad = {
          chapters: [{ id: "intro", title: "Intro", start: 0 }],
          steps: [{ type: "card", title: "Bad branch", buttons: [{ text: "Missing", goTo: "#missing" }] }]
        };
        document.body.innerHTML = '<div id="bad"></div>';
        new window.Flowshot(document.getElementById("bad"), bad);
      });
      await page.waitForSelector(".fs-fallback");
      const file = await screenshot(page, "D5-invalid-branch-fallback");
      await closePage(page, "invalid branch target", capture);
      return { screenshot: file, evidence: "Runtime validation rejected #missing branch target." };
    });

    await runCase("E1", "Editor builds mixed demo, exports JSON, and cli/schema.js validates it", async () => {
      const { page, capture } = await newPage(browser, 1280, 920);
      await page.goto(localUrl(server, "/editor/index.html"));
      await page.waitForFunction(() => window.__flowshotEditor);
      const demo = {
        title: "QA exported mixed demo",
        theme: { preset: "aggregator" },
        size: { width: 1280, height: 800 },
        chapters: [
          { id: "intro", title: "Intro", start: 0 },
          { id: "finish", title: "Finish", start: 4 }
        ],
        steps: [
          { image: "../examples/structured/shots/01.png", caption: "Shot", hotspot: { x: 20, y: 20, w: 18, h: 10 }, chapter: "intro" },
          { type: "card", title: "Choose", subtitle: "Pick a path", background: "../examples/structured/shots/01.png", blur: "light", buttons: [{ text: "Video", goTo: 2 }, { text: "Finish", goTo: "#finish" }], chapter: "intro" },
          { type: "video", video: { src: "../examples/structured/media/flowshot-demo.webm", poster: "../examples/structured/shots/02.png" }, caption: "Video", muted: true, controls: true, chapter: "intro" },
          { type: "form", title: "Lead form", subtitle: "Native form export", fields: [{ name: "email", label: "Email", type: "email", required: true }], submit: { text: "Send" }, chapter: "intro" },
          { type: "card", title: "Done", buttons: [{ text: "Restart", goTo: "restart" }], chapter: "finish" }
        ]
      };
      await page.evaluate((input) => {
        window.__flowshotEditor.load(input, "");
        window.__flowshotEditor.setCurrent(1);
      }, demo);
      await page.waitForTimeout(250);
      assert(await page.locator("#export").isEnabled(), "export button is disabled");
      const file = await screenshot(page, "E1-editor-card-editing");
      const downloadPromise = page.waitForEvent("download");
      await page.locator("#export").click();
      const download = await downloadPromise;
      await download.saveAs(EDITOR_EXPORT);
      const exported = JSON.parse(await readFile(EDITOR_EXPORT, "utf8"));
      const errors = validateDemo(exported);
      assert(errors.length === 0, `exported JSON failed cli/schema.js: ${errors.join("; ")}`);
      assert(exported.steps.some((step) => step.type === "form"), "export is missing native type=form step");
      await closePage(page, "editor export", capture);
      return { screenshot: file, evidence: `Export saved to qa/editor-export-demo.json; validateDemo returned [].` };
    });
  } finally {
    await browser.close();
    await server.close();
  }

  await writeReport();
  const failures = cases.filter((item) => item.status === "FAIL");
  if (failures.length) {
    console.error(`${failures.length} QA case(s) failed. See qa/REPORT.md.`);
    process.exitCode = 1;
  } else {
    console.log(`QA sweep passed: ${cases.length} cases. Report: qa/REPORT.md`);
  }
}

async function writeReport() {
  const now = new Date().toISOString();
  const rows = cases.map((item) => `| ${item.id} | ${item.status} | ${escapePipe(item.description)} | ${escapePipe(item.screenshot || "-")} | ${escapePipe(item.evidence || "-")} |`).join("\n");
  const analytics = analyticsEvents.length
    ? "```json\n" + JSON.stringify(analyticsEvents, null, 2) + "\n```"
    : "_No analytics events captured._";
  const consoleRows = consoleSummaries.map((item) => `| ${escapePipe(item.label)} | ${item.errors} | ${item.warnings} | ${escapePipe(item.detail || "-")} |`).join("\n");
  const overflowRows = overflowResults.map((item) => `| ${item.label} | ${item.width} | ${item.scrollWidth} | ${item.scrollWidth <= item.width ? "PASS" : "FAIL"} |`).join("\n");
  const defects = fixedDefects.map(([id, file, text]) => `- ${id} (${file}): ${text}`).join("\n");
  const cls = clsMeasurement
    ? `Measured by delaying \`shots/01.png\` by 700ms, reading \`.fs-stage\` height before image completion and after image load. Before: ${clsMeasurement.beforeHeight}px. After: ${clsMeasurement.afterHeight}px. Delta: ${clsMeasurement.delta}px. Image loaded before first measurement: ${clsMeasurement.imageLoadedBefore}.`
    : "_No CLS measurement captured._";
  const body = `# flowshot QA Report

Generated: ${now}

Command: \`node qa/e2e-sweep.mjs\`

## PASS/FAIL Matrix

| Case | Status | Check | Screenshot(s) | Evidence |
|---|---:|---|---|---|
${rows}

## Analytics Event List

${analytics}

## Console Error Counts

| Surface | Console/page errors | Warnings | Error detail |
|---|---:|---:|---|
${consoleRows}

## Responsive Overflow Results

| Surface | Viewport width | scrollWidth | Status |
|---|---:|---:|---:|
${overflowRows}

## Performance / CLS Measurement

${cls}

## DEFECTS FOUND

${defects}

## Final State

- Screenshots are saved in \`qa/shots/\`.
- Editor export artifact is saved at \`qa/editor-export-demo.json\`.
- Final QA command result: ${cases.every((item) => item.status === "PASS") ? "PASS" : "FAIL"}.
`;
  await writeFile(REPORT, body);
}

function escapePipe(value) {
  return String(value).replace(/\|/g, "\\|").replace(/\n/g, "<br>");
}

main().catch(async (error) => {
  console.error(error.stack || error.message);
  process.exit(1);
});
