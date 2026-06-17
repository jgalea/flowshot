import { createRequire } from "node:module";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require("/Users/alexander/atlas/aggregator-articles/node_modules/playwright");

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const outDir = resolve(root, "examples/aggregator/shots");
const workDir = resolve(root, "examples/aggregator/qa-playthrough/capture-work");
const outPath = resolve(outDir, "09-enable-ai-summaries.png");
const metricsPath = resolve(workDir, "09-enable-ai-summaries.metrics.json");
const baseUrl = "http://localhost:8899";

mkdirSync(outDir, { recursive: true });
mkdirSync(workDir, { recursive: true });

async function login(page) {
  await page.goto(`${baseUrl}/wp-login.php`, { waitUntil: "domcontentloaded" });
  if ((await page.locator("#user_login").count()) === 0) return;

  await page.fill("#user_login", "admin");
  await page.fill("#user_pass", "password");
  await Promise.all([
    page.waitForURL(/wp-admin/, { timeout: 15000 }),
    page.click("#wp-submit"),
  ]);
}

function pct(box, clip) {
  return {
    x: Math.round(((box.x - clip.x) / clip.width) * 1000) / 10,
    y: Math.round(((box.y - clip.y) / clip.height) * 1000) / 10,
    w: Math.round((box.width / clip.width) * 1000) / 10,
    h: Math.round((box.height / clip.height) * 1000) / 10,
  };
}

async function capture() {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({
    viewport: { width: 1180, height: 1200 },
    deviceScaleFactor: 3,
  });
  page.on("dialog", (dialog) => dialog.accept());

  await login(page);
  await page.goto(`${baseUrl}/wp-admin/admin.php?page=wprss-aggregator&id=2&subPage=source-edit`, {
    waitUntil: "networkidle",
  });

  const frame = page.frameLocator("#wpra-admin-ui-frame");
  await frame.locator("body").waitFor({ state: "visible", timeout: 15000 });
  await page.waitForTimeout(1000);
  await frame.getByRole("button", { name: /^Advanced$/ }).click();
  await page.waitForTimeout(600);
  await frame.getByRole("button", { name: /^AI Summaries$/ }).first().click();
  await page.waitForTimeout(1000);
  await frame.getByRole("button", { name: /^Close$/ }).click({ timeout: 1500 }).catch(() => {});
  await page.waitForTimeout(300);

  await frame.locator("body").evaluate(() => {
    const badTerms = [
      "Supporting Europe",
      "PRC-linked",
      "Industrial policy",
      "Confidential submission",
      "Oracle cloud commitment",
    ];

    let style = document.getElementById("flowshot-capture-clean");
    if (!style) {
      style = document.createElement("style");
      style.id = "flowshot-capture-clean";
      style.textContent = [
        "*::-webkit-scrollbar{width:0!important;height:0!important;display:none!important}",
        "html,body,*{scrollbar-width:none!important}",
        "*{caret-color:transparent!important}",
      ].join("\n");
      document.documentElement.appendChild(style);
    }

    document.querySelectorAll("button").forEach((button) => {
      const text = button.textContent?.replace(/\s+/g, " ").trim() || "";
      if (badTerms.some((term) => text.includes(term))) {
        button.style.display = "none";
      }
    });

    document.activeElement?.blur();
    window.scrollTo(0, 0);
  });

  const rootBox = await frame.locator("body > div").first().boundingBox();
  const target = frame.locator("input[type='checkbox']").first();
  const targetBox = await target.boundingBox();
  const clip = {
    x: rootBox.x,
    y: rootBox.y + 158,
    width: 620,
    height: 388,
  };
  const hotspot = pct(targetBox, clip);

  await page.screenshot({ path: outPath, clip });

  const visibleText = await frame.locator("body").evaluate(() => document.body.innerText);
  const metrics = {
    outPath,
    deviceScaleFactor: await page.evaluate(() => window.devicePixelRatio),
    logicalClip: clip,
    pixelSize: {
      width: Math.round(clip.width * 3),
      height: Math.round(clip.height * 3),
    },
    targetBox,
    hotspot,
    sourceTitle: "OpenAI Product Updates",
    forbiddenTermsVisible: [
      "Trump",
      "Musk",
      "Palantir",
      "PRC-linked",
      "Industrial policy",
      "Confidential submission",
      "Oracle cloud commitment",
    ].filter((term) => visibleText.includes(term)),
  };
  writeFileSync(metricsPath, `${JSON.stringify(metrics, null, 2)}\n`);
  console.log(JSON.stringify(metrics, null, 2));

  await browser.close();
}

capture().catch((error) => {
  console.error(error);
  process.exit(1);
});
