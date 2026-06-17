import { createRequire } from "node:module";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require("/Users/alexander/atlas/aggregator-articles/node_modules/playwright");

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../..");
const outDir = resolve(here, "shots");
const workDir = resolve(here, "qa-playthrough/capture-work");
const demoPath = resolve(here, "demo.json");
const baseUrl = "http://localhost:8899";
const dpr = 3;
const iframeAspectHeight = 638;
const editorHeight = 738;
const neutralSourceId = 2;
const neutralFeedUrl = "https://openai.com/news/rss.xml";

mkdirSync(outDir, { recursive: true });
mkdirSync(workDir, { recursive: true });

const forbiddenTerms = [
  "Guardian",
  "Trump",
  "Musk",
  "Palantir",
  "datacenter pollution",
  "PRC-linked",
  "Industrial policy",
  "Confidential submission",
  "Oracle cloud commitment",
  "Supporting Europe",
];

function round(value) {
  return Math.round(value * 10) / 10;
}

function pct(box, clip) {
  return {
    x: round(((box.x - clip.x) / clip.width) * 100),
    y: round(((box.y - clip.y) / clip.height) * 100),
    w: round((box.width / clip.width) * 100),
    h: round((box.height / clip.height) * 100),
  };
}

function insetHotspot(hotspot) {
  return {
    x: Math.max(0.2, hotspot.x),
    y: Math.max(0.2, hotspot.y),
    w: Math.min(hotspot.w, 99.6 - Math.max(0.2, hotspot.x)),
    h: Math.min(hotspot.h, 99.6 - Math.max(0.2, hotspot.y)),
  };
}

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

async function cleanFrame(frame) {
  await frame.locator("body").evaluate((_body, terms) => {
    let style = document.getElementById("flowshot-capture-clean");
    if (!style) {
      style = document.createElement("style");
      style.id = "flowshot-capture-clean";
      style.textContent = [
        "*::-webkit-scrollbar{width:0!important;height:0!important;display:none!important}",
        "html,body,*{scrollbar-width:none!important}",
        "*{caret-color:transparent!important}",
        "[class*='grid-cols']{display:flex!important;flex-direction:column!important;gap:0!important}",
        "[class*='grid-cols']>div{min-height:0!important;border-width:0!important;border-bottom:1px solid #e0e0e0!important;border-radius:0!important}",
        "[class*='grid-cols']>div>div:first-child{display:none!important}",
        "[class*='grid-cols'] article{padding:14px 18px!important;gap:4px!important;min-height:0!important}",
        "[class*='grid-cols'] header{height:auto!important}",
      ].join("\n");
      document.documentElement.appendChild(style);
    }

    document.querySelectorAll("tr, [role='row'], button, a").forEach((el) => {
      const text = el.textContent?.replace(/\s+/g, " ").trim() || "";
      if (terms.some((term) => text.includes(term))) {
        const rect = el.getBoundingClientRect();
        const isRootLike = rect.width > 900 && rect.height > 300;
        if (!isRootLike && rect.width > 40 && rect.height > 12 && text !== "Add a new source") {
          el.style.display = "none";
        }
      }
    });

    document.querySelectorAll("div").forEach((el) => {
      const text = el.textContent?.replace(/\s+/g, " ").trim() || "";
      const rect = el.getBoundingClientRect();
      if (text.includes("Guardian AI") && !text.includes("OpenAI Product Updates") && rect.height < 220) {
        el.style.display = "none";
      }
      if (terms.some((term) => text.includes(term)) && rect.x > 560 && rect.height < 90 && rect.width > 180) {
        el.style.display = "none";
      }
    });

    document.querySelectorAll("a, header, article, div").forEach((el) => {
      const text = el.textContent?.replace(/\s+/g, " ").trim() || "";
      if (!terms.some((term) => text.includes(term))) return;
      let row = el;
      for (let i = 0; i < 5 && row?.parentElement; i += 1) {
        const rect = row.getBoundingClientRect();
        if (rect.x > 340 && rect.width > 180 && rect.height > 24 && rect.height < 280) {
          row.style.display = "none";
          break;
        }
        row = row.parentElement;
      }
    });

    document.querySelectorAll("div, span, p").forEach((el) => {
      if (el.childElementCount === 0 && el.textContent?.trim() === "2 sources") {
        el.textContent = "1 source";
      }
    });

    document.activeElement?.blur();
    window.scrollTo(0, 0);
  }, forbiddenTerms);
}

async function focusSettingsPanel(frame) {
  await cleanFrame(frame);
  await frame.locator("body").evaluate(() => {
    let style = document.getElementById("flowshot-focused-settings");
    if (!style) {
      style = document.createElement("style");
      style.id = "flowshot-focused-settings";
      style.textContent = [
        "body > div > div > div > div:nth-child(2){flex-direction:row!important;justify-content:flex-start!important;background:#fff!important;overflow:hidden!important}",
        "body > div > div > div > div:nth-child(2) > div:first-child{display:none!important}",
        "body > div > div > div > div:nth-child(2) > div:nth-child(2){flex:0 0 1020px!important;width:1020px!important;max-width:1020px!important;margin:0!important;border-left:1px solid #e3e7e5!important;border-right:1px solid #e3e7e5!important;background:#fff!important}",
        "body > div > div > div > div:nth-child(2) > div:nth-child(2) > div{width:100%!important;max-width:100%!important}",
        "body > div > div > div > div:nth-child(2) > div:nth-child(2) [class*='p-8']{padding-left:48px!important;padding-right:48px!important}",
        "body > div > div > div > div:nth-child(2) > div:nth-child(2) [class*='grid']{grid-template-columns:repeat(2,minmax(0,1fr))!important}",
        "body > div > div > div > div:nth-child(2) > div:nth-child(2) [class*='flex-col'][class*='gap-2'], body > div > div > div > div:nth-child(2) > div:nth-child(2) label{width:100%!important;max-width:100%!important}",
        "body > div > div > div > div:nth-child(2) > div:nth-child(2) input, body > div > div > div > div:nth-child(2) > div:nth-child(2) textarea{max-width:100%!important}",
        "body > div > div > div > div:nth-child(2) > div:nth-child(2) button{max-width:100%!important}",
      ].join("\n");
      document.documentElement.appendChild(style);
    }
    document.activeElement?.blur();
    window.scrollTo(0, 0);
  });
}

async function removeSettingsFocus(frame) {
  await frame.locator("body").evaluate(() => {
    document.getElementById("flowshot-focused-settings")?.remove();
    document.activeElement?.blur();
    window.scrollTo(0, 0);
  });
  await cleanFrame(frame);
}

async function scrollSettingsPanel(frame, top) {
  await frame.locator("body").evaluate((scrollTop) => {
    const candidates = Array.from(document.querySelectorAll("div")).filter((el) => {
      const style = getComputedStyle(el);
      return (el.className?.toString().includes("overflow-y-auto") || /auto|scroll/.test(style.overflowY)) && el.scrollHeight > el.clientHeight + 40;
    });
    candidates.forEach((pane) => {
      pane.scrollTop = scrollTop;
      pane.scrollTo?.({ top: scrollTop });
    });
    document.activeElement?.blur();
  }, top);
}

async function shiftSettingsBody(frame, pixels) {
  await frame.locator("body").evaluate((offset) => {
    Array.from(document.querySelectorAll("div")).forEach((pane) => {
      if (!pane.className?.toString().includes("relative flex-1 overflow-y-auto")) return;
      pane.style.transform = `translateY(-${offset}px)`;
      pane.style.transformOrigin = "top left";
      pane.style.marginTop = `-${offset}px`;
    });
    document.activeElement?.blur();
  }, pixels);
}

async function resetSettingsBodyShift(frame) {
  await frame.locator("body").evaluate(() => {
    Array.from(document.querySelectorAll("div")).forEach((el) => {
      if (el.className?.toString().includes("relative flex-1 overflow-y-auto")) {
        el.style.transform = "";
        el.style.marginTop = "";
      }
    });
    document.activeElement?.blur();
  });
}

async function frameClip(frame, yOffset = 0, height = iframeAspectHeight) {
  await cleanFrame(frame);
  const rootBox = await frame.locator("body > div").first().boundingBox();
  return {
    x: rootBox.x,
    y: rootBox.y + yOffset,
    width: 1020,
    height,
  };
}

async function centeredFrameClip(page, frame, targetBox, options = {}) {
  await cleanFrame(frame);
  const viewport = page.viewportSize();
  const rootBox = await frame.locator("body > div").first().boundingBox();
  const width = options.width || 1020;
  const height = options.height || iframeAspectHeight;
  const margin = 24;
  const targetCenterX = targetBox.x + targetBox.width / 2;
  const targetCenterY = targetBox.y + targetBox.height / 2;
  const minX = Math.max(0, rootBox.x);
  const maxX = Math.max(minX, viewport.width - width);
  const minY = Math.max(0, rootBox.y);
  const maxY = Math.max(minY, viewport.height - height);
  let x = targetCenterX - width / 2;
  let y = targetCenterY - height / 2;
  x = Math.max(minX, Math.min(maxX, x));
  y = Math.max(minY, Math.min(maxY, y));
  return { x, y, width, height };
}

async function captureFrame(page, frame, filename, targetLocator, options = {}) {
  await page.waitForTimeout(300);
  if (options.focusSettings) {
    await focusSettingsPanel(frame);
    await page.waitForTimeout(250);
  } else if (options.clearSettingsFocus) {
    await removeSettingsFocus(frame);
    await page.waitForTimeout(250);
  }
  if (typeof options.shiftSettingsY === "number") {
    await shiftSettingsBody(frame, options.shiftSettingsY);
    await page.waitForTimeout(150);
  }
  const targetBox = await targetLocator.boundingBox();
  if (!targetBox) throw new Error(`Target not found for ${filename}`);
  const clip = options.centered
    ? await centeredFrameClip(page, frame, targetBox, options)
    : await frameClip(frame, options.yOffset || 0, options.height || iframeAspectHeight);
  if (typeof options.fixedX === "number") clip.x = options.fixedX;
  if (typeof options.fixedY === "number") clip.y = options.fixedY;
  const hotspot = insetHotspot(pct(targetBox, clip));
  await page.screenshot({ path: resolve(outDir, filename), clip });
  return { filename, clip, targetBox, hotspot };
}

function captureTarget(frame, name) {
  return frame.locator(`[data-flowshot-capture="${name}"]`).first();
}

async function markSourcesCaptureTargets(frame) {
  await cleanFrame(frame);
  await frame.locator("body").evaluate(() => {
    document.querySelectorAll("[data-flowshot-capture]").forEach((el) => {
      el.removeAttribute("data-flowshot-capture");
    });

    const addSource = Array.from(document.querySelectorAll("a, button"))
      .find((el) => /Add a new source/i.test(el.textContent || ""));
    const toolbar = addSource?.closest(".flex.w-full.flex-shrink-0");
    const actionPanel = addSource?.parentElement;
    if (!addSource || !toolbar || !actionPanel) throw new Error("Could not locate the complete add-source action panel for capture.");

    toolbar.style.overflow = "visible";
    toolbar.style.height = "225px";
    toolbar.style.background = "#eef5ff";
    actionPanel.style.boxSizing = "border-box";
    actionPanel.style.width = "360px";
    actionPanel.style.height = "225px";
    actionPanel.style.padding = "84px 32px";
    actionPanel.style.background = "#eef5ff";
    actionPanel.style.border = "1px solid #d8e6f5";
    actionPanel.style.borderRadius = "8px";
    actionPanel.style.overflow = "hidden";
    actionPanel.style.position = "relative";
    actionPanel.style.zIndex = "2";
    addSource.setAttribute("data-flowshot-capture", "add-source-button");
    toolbar.setAttribute("data-flowshot-capture", "sources-toolbar");
    actionPanel.setAttribute("data-flowshot-capture", "sources-action-panel");
  });
}

async function markSourceEditCaptureTargets(frame) {
  await cleanFrame(frame);
  await frame.locator("body").evaluate(() => {
    document.querySelectorAll("[data-flowshot-capture]").forEach((el) => {
      el.removeAttribute("data-flowshot-capture");
    });

    const sourceInput = document.querySelector('input[placeholder="https://"]');
    const panel = document.querySelector("#wpra-page-sidebar > div");
    if (!sourceInput || !panel) throw new Error("Could not locate the source-edit settings form panel.");

    const sourceGroup = sourceInput.closest(".flex.flex-col.gap-2");
    const topDetailsSection = sourceGroup?.closest(".flex.flex-shrink-0.flex-col.gap-8");
    const validateIcon = sourceGroup?.querySelector("svg.text-alert-green");

    const labels = Array.from(document.querySelectorAll("label, span, div"));
    const curateLabel = labels.find((el) => (el.textContent || "").trim() === "Curate posts");
    const curateRow = curateLabel?.closest("div");
    const curateCheckbox = topDetailsSection?.querySelector('input[type="checkbox"]');

    const postButton = Array.from(document.querySelectorAll("button"))
      .find((button) => (button.textContent || "").trim() === "Post");
    const postTypeGroup = postButton?.closest(".flex.flex-col.gap-2");
    const postRulesSection = postTypeGroup?.closest(".flex.flex-col.gap-4");

    const required = { sourceGroup, topDetailsSection, validateIcon, curateRow, curateCheckbox, postButton, postRulesSection };
    for (const [name, el] of Object.entries(required)) {
      if (!el) throw new Error(`Could not locate ${name} inside the source-edit settings form panel.`);
    }

    const sidebar = document.querySelector("#wpra-page-sidebar");
    [sidebar, panel].forEach((el) => {
      if (!el) return;
      el.style.width = "530px";
      el.style.minWidth = "530px";
      el.style.maxWidth = "530px";
    });
    [topDetailsSection, postRulesSection].forEach((section) => {
      section.style.overflow = "visible";
      section.style.maxHeight = "none";
      section.style.height = "auto";
      section.style.boxSizing = "border-box";
    });
    topDetailsSection.style.width = "506px";
    postRulesSection.style.width = "530px";

    panel.setAttribute("data-flowshot-capture", "settings-panel");
    topDetailsSection.setAttribute("data-flowshot-capture", "details-section");
    sourceGroup.setAttribute("data-flowshot-capture", "source-link-group");
    sourceInput.setAttribute("data-flowshot-capture", "source-link-input");
    validateIcon.setAttribute("data-flowshot-capture", "validate-icon");
    curateRow.setAttribute("data-flowshot-capture", "curate-row");
    curateCheckbox.setAttribute("data-flowshot-capture", "curate-checkbox");
    postRulesSection.setAttribute("data-flowshot-capture", "post-rules-section");
    postButton.setAttribute("data-flowshot-capture", "post-type-button");
  });
}

async function captureElement(page, frame, filename, captureLocator, targetLocator, options = {}) {
  await page.waitForTimeout(250);
  await cleanFrame(frame);
  await captureLocator.scrollIntoViewIfNeeded();
  await targetLocator.scrollIntoViewIfNeeded();
  await page.waitForTimeout(100);

  const captureBox = await captureLocator.boundingBox();
  const targetBox = await targetLocator.boundingBox();
  if (!captureBox) throw new Error(`Capture element not found for ${filename}`);
  if (!targetBox) throw new Error(`Target element not found for ${filename}`);

  const hotspot = insetHotspot(pct(targetBox, captureBox));
  await captureLocator.screenshot({
    path: resolve(outDir, filename),
    animations: "disabled",
    caret: "hide",
  });
  return {
    filename,
    mode: "element",
    element: options.element || null,
    target: options.target || null,
    captureBox,
    targetBox,
    hotspot,
  };
}

async function captureValidationStep(page, frame) {
  await focusSettingsPanel(frame);
  await page.waitForTimeout(250);
  const inputBox = await frame.getByPlaceholder("https://").boundingBox();
  if (!inputBox) throw new Error("Source link input not found for validation step");
  const clip = await frameClip(frame, 0);
  const targetBox = {
    x: inputBox.x + inputBox.width - 36,
    y: inputBox.y + 8,
    width: 24,
    height: 24,
  };
  const hotspot = insetHotspot(pct(targetBox, clip));
  await page.screenshot({ path: resolve(outDir, "05-validate-feed.png"), clip });
  return { filename: "05-validate-feed.png", clip, targetBox, hotspot };
}

async function gotoSourceEdit(page, frame) {
  await page.goto(`${baseUrl}/wp-admin/admin.php?page=wprss-aggregator&id=${neutralSourceId}&subPage=source-edit`, {
    waitUntil: "networkidle",
  });
  await frame.locator("body").waitFor({ state: "visible", timeout: 15000 });
  await page.waitForTimeout(900);
  await frame.getByPlaceholder("https://").fill(neutralFeedUrl).catch(() => {});
  await frame.getByText("Predicting model behavior before release by simulating deployment").first().waitFor({ timeout: 20000 }).catch(() => {});
  await frame.locator("body").evaluate(() => {
    const buttons = Array.from(document.querySelectorAll("button"));
    const listButton = buttons
      .map((button) => ({ button, rect: button.getBoundingClientRect() }))
      .filter(({ rect }) => rect.x > 900 && rect.y > 80 && rect.y < 150)
      .sort((a, b) => b.rect.x - a.rect.x)[0]?.button;
    listButton?.click();
  });
  await page.waitForTimeout(600);
}

async function maybeCloseSinglePostModal(frame) {
  await frame.getByRole("button", { name: /^Close$/ }).click({ timeout: 1000 }).catch(() => {});
}

async function captureStep12(page) {
  const outPath = resolve(outDir, "12-cta.png");
  await page.setViewportSize({ width: 1180, height: 738 });
  await page.goto(`${baseUrl}/flowshot-industry-insights/`, { waitUntil: "networkidle" });
  await page.waitForSelector(".wpra-display .wpra-item", { timeout: 30000 });
  await page.addStyleTag({
    content: `
      #wpadminbar, header, footer, .wp-site-blocks > header, .wp-site-blocks > footer,
      .wp-block-template-part, .wp-block-post-title{display:none!important}
      *::-webkit-scrollbar{width:0!important;height:0!important;display:none!important}
      html{margin-top:0!important;scrollbar-width:none!important}
      html,body{width:1180px!important;height:738px!important;overflow:hidden!important;background:#eef5f1!important}
      body{font-family:Inter,ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif!important;color:#23342e!important}
      .wp-site-blocks,main,article,.entry-content{margin:0!important;padding:0!important;max-width:none!important}
      .flowshot-hook-page{box-sizing:border-box!important;width:1020px!important;min-height:606px!important;margin:50px auto!important;padding:38px 50px 42px!important;border:1px solid #d5e3dd!important;border-radius:8px!important;background:#fbfaf7!important;box-shadow:0 28px 70px rgba(28,52,45,.16)!important}
      .flowshot-hook-page h1{max-width:760px!important;margin:0 0 8px!important;color:#203a32!important;font-size:36px!important;line-height:1.1!important;letter-spacing:0!important;font-weight:760!important}
      .flowshot-hook-page>p{margin:0 0 26px!important;max-width:620px!important;color:#48635a!important;font-size:18px!important;line-height:1.45!important}
      .wpra-display,.wp-rss-aggregator{margin:0!important;padding:0!important}
      .rss-aggregator{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:16px!important;margin:0!important;padding:0!important;list-style:none!important}
      .wpra-item{box-sizing:border-box!important;min-height:146px!important;margin:0!important;padding:22px 22px 20px!important;border:1px solid #dce8e2!important;border-left:4px solid #2f7367!important;border-radius:8px!important;background:#fff!important;box-shadow:0 10px 24px rgba(34,67,58,.08)!important}
      .wpra-item>a{display:block!important;color:#203a32!important;font-size:20px!important;line-height:1.22!important;font-weight:720!important;letter-spacing:0!important;text-decoration:none!important}
      .wprss-feed-meta{display:flex!important;align-items:center!important;gap:10px!important;margin-top:14px!important;color:#6b7f76!important;font-size:13px!important;line-height:1.2!important}
      .wprss-feed-meta a{color:#2f7367!important;font-weight:680!important;text-decoration:none!important}
      .feed-author{display:none!important}
      .wprss-feed-meta span::after{content:""!important}
    `,
  });
  await page.evaluate(() => {
    document.activeElement?.blur();
    window.scrollTo(0, 0);
  });
  await page.screenshot({ path: outPath, fullPage: false });
  return { filename: "12-cta.png" };
}

async function captureEditorStep(page) {
  await page.setViewportSize({ width: 1180, height: 1200 });
  await page.goto(`${baseUrl}/wp-admin/post-new.php?post_type=page`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(4500);
  await page.keyboard.press("Escape");
  await page.locator("[role='dialog'] button[aria-label='Close']").first().click({ timeout: 1500 }).catch(() => {});
  await page.evaluate(() => window.wp?.data?.dispatch("core/edit-post")?.setIsInserterOpened(true));
  await page.waitForTimeout(900);

  const search = page.locator(".components-search-control__input, input[type='search']").first();
  await search.fill("RSS Aggregator");
  await page.addStyleTag({
    content: [
      "*::-webkit-scrollbar{width:0!important;height:0!important;display:none!important}",
      "html,body,*{scrollbar-width:none!important}",
      ".components-spinner{display:none!important}",
      ".interface-interface-skeleton__sidebar{display:none!important}",
      ".interface-interface-skeleton__content{display:none!important}",
      ".interface-interface-skeleton__body{justify-content:flex-start!important;background:#f6f7f7!important}",
      ".interface-interface-skeleton__secondary-sidebar{flex:0 0 1020px!important;width:1020px!important;max-width:1020px!important;background:#fff!important;box-shadow:16px 0 30px rgba(30,41,59,.05)!important}",
      ".block-editor-block-types-list{display:block!important}",
      ".block-editor-block-types-list__list-item{width:360px!important;max-width:360px!important;margin:34px auto 0!important}",
      ".block-editor-block-types-list__item{width:360px!important;max-width:360px!important;min-height:150px!important;padding:26px 22px!important}",
      ".block-editor-block-types-list__item-title{white-space:normal!important;overflow:visible!important;text-overflow:clip!important;line-height:1.2!important}",
    ].join("\n"),
  });
  await page.waitForTimeout(1300);

  const skeleton = page.locator(".interface-interface-skeleton").first();
  const skeletonBox = await skeleton.boundingBox();
  const clip = { x: skeletonBox.x, y: skeletonBox.y, width: 1020, height: editorHeight };
  const target = page.getByRole("option", { name: /RSS Aggregator Display/i }).first();
  const targetBox = await target.boundingBox();
  const hotspot = insetHotspot(pct(targetBox, clip));
  await page.screenshot({ path: resolve(outDir, "10-add-display-block.png"), clip });
  return { filename: "10-add-display-block.png", clip, targetBox, hotspot };
}

function updateDemo(updates) {
  const demo = JSON.parse(readFileSync(demoPath, "utf8"));
  const byId = Object.fromEntries(demo.steps.map((step) => [step.id, step]));

  if (byId["paste-feed-url"]) {
    byId["paste-feed-url"].caption = "Paste a trusted RSS feed. You can preview fresh source items before saving.";
    delete byId["paste-feed-url"].captionPosition;
  }
  if (byId["choose-post-rules"]) {
    byId["choose-post-rules"].caption = "Set post rules. Imported items enter WordPress as posts for editorial review.";
  }
  if (byId["validate-feed"]) {
    byId["validate-feed"].caption = "Confirm the green check. The source is readable before you import items.";
  }
  if (byId["open-ai-settings"]) {
    byId["open-ai-settings"].caption = "Open Advanced settings. AI controls live inside the same source workflow.";
  }

  const map = {
    "03-add-new-source.png": "add-new-source",
    "04-paste-feed-url.png": "paste-feed-url",
    "05-validate-feed.png": "validate-feed",
    "06-select-feed-to-post.png": "select-feed-to-post",
    "07-choose-post-rules.png": "choose-post-rules",
    "08-open-ai-settings.png": "open-ai-settings",
    "09-enable-ai-summaries.png": "enable-ai-summaries",
    "10-add-display-block.png": "add-display-block",
  };

  for (const update of updates) {
    const id = map[update.filename];
    if (!id || !byId[id]) continue;
    byId[id].hotspot = update.hotspot;
  }

  const zooms = {
    "add-new-source": 1,
    "paste-feed-url": 1,
    "validate-feed": 1,
    "select-feed-to-post": 1,
    "choose-post-rules": 1,
    "open-ai-settings": 1,
    "enable-ai-summaries": 1,
    "add-display-block": 1,
  };
  for (const [id, zoom] of Object.entries(zooms)) {
    if (byId[id]) byId[id].zoomLevel = zoom;
  }

  writeFileSync(demoPath, `${JSON.stringify(demo, null, 2)}\n`);
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({
    viewport: { width: 1700, height: 1200 },
    deviceScaleFactor: dpr,
  });
  page.on("dialog", (dialog) => dialog.accept());

  await login(page);
  const frame = page.frameLocator("#wpra-admin-ui-frame");
  const updates = [];

  await page.goto(`${baseUrl}/wp-admin/admin.php?page=wprss-aggregator&subPage=sources`, { waitUntil: "networkidle" });
  await frame.locator("body").waitFor({ state: "visible", timeout: 15000 });
  await page.waitForTimeout(900);
  await markSourcesCaptureTargets(frame);
  updates.push(await captureElement(
    page,
    frame,
    "03-add-new-source.png",
    captureTarget(frame, "sources-action-panel"),
    captureTarget(frame, "sources-action-panel").locator("a, button").filter({ hasText: /Add a new source/i }).first(),
    { element: "sources-action-panel", target: "add-source-button" },
  ));

  await gotoSourceEdit(page, frame);
  await frame.getByRole("button", { name: /^Details$/ }).click().catch(() => {});
  await page.waitForTimeout(600);
  await resetSettingsBodyShift(frame);
  await markSourceEditCaptureTargets(frame);
  updates.push(await captureElement(
    page,
    frame,
    "04-paste-feed-url.png",
    captureTarget(frame, "details-section"),
    captureTarget(frame, "source-link-input"),
    { element: "details-section", target: "source-link-input" },
  ));
  await markSourceEditCaptureTargets(frame);
  updates.push(await captureElement(
    page,
    frame,
    "05-validate-feed.png",
    captureTarget(frame, "details-section"),
    captureTarget(frame, "validate-icon"),
    { element: "details-section", target: "validate-icon" },
  ));

  const curateCheckbox = frame.locator("input[type='checkbox']").first();
  await curateCheckbox.uncheck().catch(() => {});
  await page.waitForTimeout(300);
  await resetSettingsBodyShift(frame);
  await markSourceEditCaptureTargets(frame);
  updates.push(await captureElement(
    page,
    frame,
    "06-select-feed-to-post.png",
    captureTarget(frame, "details-section"),
    captureTarget(frame, "curate-checkbox"),
    { element: "details-section", target: "curate-checkbox" },
  ));

  await curateCheckbox.check().catch(() => {});
  await page.waitForTimeout(500);
  await markSourceEditCaptureTargets(frame);
  updates.push(await captureElement(
    page,
    frame,
    "07-choose-post-rules.png",
    captureTarget(frame, "post-rules-section"),
    captureTarget(frame, "post-type-button"),
    { element: "post-rules-section", target: "post-type-button" },
  ));

  await frame.getByRole("button", { name: /^Advanced$/ }).click();
  await page.waitForTimeout(800);
  await page.waitForTimeout(500);
  updates.push(await captureFrame(page, frame, "08-open-ai-settings.png", frame.getByRole("button", { name: /^Advanced$/ }).first(), { centered: true, focusSettings: true, fixedX: 160, fixedY: 32 }));

  await frame.getByRole("button", { name: /^AI Summaries$/ }).first().click();
  await page.waitForTimeout(700);
  await maybeCloseSinglePostModal(frame);
  await resetSettingsBodyShift(frame);
  updates.push(await captureFrame(page, frame, "09-enable-ai-summaries.png", frame.locator("input[type='checkbox']").first(), { centered: true, focusSettings: true, fixedX: 160, fixedY: 32 }));

  updates.push(await captureEditorStep(page));
  updates.push(await captureStep12(page));

  updateDemo(updates);
  writeFileSync(resolve(workDir, "action-sweep-metrics.json"), `${JSON.stringify({ dpr, updates }, null, 2)}\n`);
  console.log(JSON.stringify({ dpr, updates }, null, 2));
  await browser.close();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
