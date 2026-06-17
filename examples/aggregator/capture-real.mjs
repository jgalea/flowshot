import { createRequire } from "node:module";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { execFile } from "node:child_process";

const require = createRequire(import.meta.url);
const { chromium } = require("/Users/alexander/atlas/aggregator-articles/node_modules/playwright");
const run = promisify(execFile);

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const outDir = resolve(root, "examples/aggregator/shots");
const workDir = resolve(root, "examples/aggregator/qa-playthrough/capture-work");
mkdirSync(outDir, { recursive: true });
mkdirSync(workDir, { recursive: true });

const baseUrl = "http://localhost:8899";
const feedUrl = "https://www.theguardian.com/technology/artificialintelligenceai/rss";
const captureHeight = 638;
const adminSize = { width: 1280, height: 800 };
const measurements = {};

async function resize(raw, dest) {
  await run("sips", ["-z", String(adminSize.height), String(adminSize.width), raw, "--out", dest]);
}

async function login(page) {
  await page.goto(`${baseUrl}/wp-login.php`, { waitUntil: "domcontentloaded" });
  await page.fill("#user_login", "admin");
  await page.fill("#user_pass", "password");
  await Promise.all([
    page.waitForURL(/wp-admin/, { timeout: 15000 }),
    page.click("#wp-submit")
  ]);
}

async function cleanFrame(frame) {
  await frame.locator("body").evaluate(() => {
    let style = document.getElementById("flowshot-capture-clean");
    if (!style) {
      style = document.createElement("style");
      style.id = "flowshot-capture-clean";
      style.textContent = [
        "*::-webkit-scrollbar{width:0!important;height:0!important;display:none!important}",
        "html,body,*{scrollbar-width:none!important}",
        "html,body{overflow:hidden!important}"
      ].join("\n");
      document.documentElement.appendChild(style);
    }
    document.activeElement?.blur();
    document.querySelectorAll("input").forEach((input) => { input.scrollLeft = 0; });
  });
}

async function adminClip(page, frame) {
  await cleanFrame(frame);
  const rootBox = await frame.locator("body > div").first().boundingBox();
  return {
    x: rootBox.x,
    y: rootBox.y,
    width: rootBox.width,
    height: Math.min(captureHeight, rootBox.height)
  };
}

async function measure(name, locator, clip) {
  const box = await locator.boundingBox();
  const pct = {
    x: round(((box.x - clip.x) / clip.width) * 100),
    y: round(((box.y - clip.y) / clip.height) * 100),
    w: round((box.width / clip.width) * 100),
    h: round((box.height / clip.height) * 100)
  };
  measurements[name] = pct;
  return pct;
}

function round(value) {
  return Math.round(value * 10) / 10;
}

async function captureAdmin(page, frame, filename, hotspotName, hotspotLocator) {
  const clip = await adminClip(page, frame);
  if (hotspotName && hotspotLocator) await measure(hotspotName, hotspotLocator, clip);
  const raw = resolve(workDir, `${filename}.raw.png`);
  const dest = resolve(outDir, filename);
  await page.screenshot({ path: raw, clip });
  await resize(raw, dest);
}

async function capturePage(page, filename, clip, hotspotName, hotspotLocator) {
  if (hotspotName && hotspotLocator) await measure(hotspotName, hotspotLocator, clip);
  const raw = resolve(workDir, `${filename}.raw.png`);
  const dest = resolve(outDir, filename);
  await page.screenshot({ path: raw, clip });
  await resize(raw, dest);
}

async function latestAiDraftId(page) {
  const result = await page.evaluate(async () => {
    const nonce = window.wpApiSettings?.nonce || window.wp?.apiFetch?.nonceMiddleware?.nonce;
    const headers = nonce ? { "X-WP-Nonce": nonce } : {};
    const response = await fetch("/wp-json/wp/v2/posts?context=edit&per_page=20&status=draft", { headers });
    const posts = await response.json();
    const hit = posts.find((post) => {
      const raw = post.content?.raw || "";
      return raw.includes("wpra-ai-summary") && raw.includes("wpra-ai-tldr");
    });
    return hit?.id || null;
  });
  if (!result) throw new Error("No draft post with real WP RSS Aggregator AI summary/TL;DR was found.");
  return result;
}

async function captureAiPreview(page, postId, filename) {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`${baseUrl}/?p=${postId}&preview=true`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".wpra-ai-summary", { timeout: 30000 });
  await page.waitForSelector(".wpra-ai-tldr", { timeout: 30000 });
  await page.addStyleTag({
    content: [
      "#wpadminbar, header, footer, .wp-site-blocks > header, .wp-site-blocks > footer{display:none!important}",
      "html{margin-top:0!important} body{overflow:hidden!important;background:#fbfaf7!important}",
      ".wp-site-blocks{padding-top:0!important} main{margin-top:0!important;padding-top:0!important}",
      "article{max-width:880px!important;margin:34px auto!important;padding:0 32px!important}",
      "h1{font-size:42px!important;line-height:1.08!important;color:#193f3a!important;margin-bottom:18px!important}",
      ".wpra-ai-content{border:1px solid #dfe7e3!important;background:#f8fbf9!important;border-radius:8px!important;padding:18px 20px!important;margin:18px 0!important;font-size:18px!important;line-height:1.55!important}",
      ".wpra-ai-tldr ul{margin:0!important;padding-left:20px!important}",
      ".wp-block-separator{margin:18px 0!important;border-color:#d7ded9!important}",
      ".comments-area,.post-navigation,.wp-block-query,.wp-block-template-part{display:none!important}"
    ].join("\n")
  });
  await page.screenshot({ path: resolve(outDir, filename), clip: { x: 0, y: 0, width: 1280, height: 800 } });
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1180, height: 1200 } });
  page.on("dialog", (dialog) => dialog.accept());
  await login(page);

  await page.goto(`${baseUrl}/wp-admin/admin.php?page=wprss-aggregator&subPage=sources`, { waitUntil: "networkidle" });
  let frame = page.frameLocator("#wpra-admin-ui-frame");
  await frame.locator("body").waitFor({ state: "visible", timeout: 15000 });
  const addSource = frame.locator("a").filter({ hasText: /Add a new source/i }).first();
  await captureAdmin(page, frame, "03-add-new-source.png", "add-new-source", addSource);

  await addSource.click();
  await page.waitForTimeout(900);
  frame = page.frameLocator("#wpra-admin-ui-frame");
  await frame.getByPlaceholder("https://").fill(feedUrl);
  await page.waitForTimeout(3500);
  await frame.locator("button").nth(4).click().catch(() => {});
  await page.waitForTimeout(500);
  await captureAdmin(page, frame, "04-paste-feed-url.png", "paste-feed-url", frame.getByPlaceholder("https://"));
  await captureAdmin(page, frame, "05-validate-feed.png", "validate-feed", frame.getByRole("button", { name: /^Save$/ }).first());
  await captureAdmin(page, frame, "06-select-feed-to-post.png", "select-feed-to-post", frame.locator("input[type='checkbox']").first());
  await frame.locator("input[type='checkbox']").first().check();
  await page.waitForTimeout(500);
  await captureAdmin(page, frame, "07-choose-post-rules.png", "choose-post-rules", frame.getByRole("button", { name: /^Save$/ }).first());

  await frame.getByRole("button", { name: /^Advanced$/ }).click();
  await page.waitForTimeout(900);
  await frame.getByRole("button", { name: /Close/i }).click().catch(() => {});
  await frame.locator("body").evaluate(() => {
    const panes = Array.from(document.querySelectorAll("div")).filter((el) => {
      const rect = el.getBoundingClientRect();
      return rect.x < 350 && el.scrollHeight > el.clientHeight + 20;
    });
    panes[0]?.scrollTo({ top: 420 });
  });
  await page.waitForTimeout(500);
  await captureAdmin(page, frame, "08-open-ai-settings.png", "open-ai-settings", frame.getByRole("button", { name: /^AI Summaries$/ }).first());
  await frame.getByRole("button", { name: /^AI Summaries$/ }).first().click();
  await page.waitForTimeout(600);
  await frame.locator("input[type='checkbox']").first().check();
  await page.waitForTimeout(600);
  await captureAdmin(page, frame, "09-enable-ai-summaries.png", "enable-ai-summaries", frame.locator("input[type='checkbox']").first());

  const postId = await latestAiDraftId(page);
  await captureAiPreview(page, postId, "01-outcome.png");
  await captureAiPreview(page, postId, "11-preview-live-display.png");
  await captureAiPreview(page, postId, "12-cta.png");

  await page.setViewportSize({ width: 1180, height: 1200 });
  await page.goto(`${baseUrl}/wp-admin/post-new.php?post_type=page`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(5000);
  await page.keyboard.press("Escape");
  await page.locator("[role='dialog'] button[aria-label='Close']").first().click({ timeout: 2000 }).catch(() => {});
  await page.waitForTimeout(500);
  await page.evaluate(() => window.wp.data.dispatch("core/edit-post").setIsInserterOpened(true));
  await page.waitForTimeout(800);
  await page.locator("#components-search-control-1").fill("RSS Aggregator");
  await page.addStyleTag({ content: ".components-spinner{display:none!important}" });
  await page.waitForTimeout(1800);
  const blockClip = { x: 0, y: 0, width: 1180, height: 738 };
  await capturePage(page, "10-add-display-block.png", blockClip, "add-display-block", page.getByRole("option", { name: /RSS Aggregator Display/i }).first());

  writeFileSync(resolve(workDir, "capture-measurements.json"), JSON.stringify(measurements, null, 2));
  console.log(JSON.stringify({ postId, measurements }, null, 2));
  await browser.close();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
