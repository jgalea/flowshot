import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require("/Users/alexander/atlas/aggregator-articles/node_modules/playwright");

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const outDir = resolve(root, "examples/aggregator/shots");
const outPath = resolve(outDir, "11-preview-live-display.png");
const baseUrl = "http://localhost:8899";

mkdirSync(outDir, { recursive: true });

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

async function wpRequest(page, path, options = {}) {
  return page.evaluate(async ({ path, options }) => {
    const nonce =
      window.wpApiSettings?.nonce ||
      window.wp?.apiFetch?.nonceMiddleware?.nonce ||
      document.querySelector('meta[name="wp-rest-nonce"]')?.content;

    const headers = {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    };
    if (nonce) headers["X-WP-Nonce"] = nonce;

    const response = await fetch(path, {
      ...options,
      headers,
    });
    const json = await response.json().catch(() => null);
    if (!response.ok) {
      throw new Error(`${response.status} ${response.statusText}: ${JSON.stringify(json)}`);
    }
    return json;
  }, { path, options });
}

async function ensurePayoffPage(page) {
  const slug = "flowshot-live-feed-payoff";
  const content = [
    '<!-- wp:group {"className":"flowshot-payoff-page"} -->',
    '<div class="wp-block-group flowshot-payoff-page">',
    '<!-- wp:group {"className":"flowshot-payoff-header"} -->',
    '<div class="wp-block-group flowshot-payoff-header">',
    '<!-- wp:paragraph {"className":"flowshot-kicker"} -->',
    '<p class="flowshot-kicker">Published display</p>',
    '<!-- /wp:paragraph -->',
    '<!-- wp:heading {"level":1} -->',
    "<h1>Latest AI product updates</h1>",
    "<!-- /wp:heading -->",
    '<!-- wp:paragraph -->',
    "<p>A clean feed display keeps the newest source items ready for readers.</p>",
    "<!-- /wp:paragraph -->",
    "</div>",
    "<!-- /wp:group -->",
    '<!-- wp:wpra-shortcode/wpra-shortcode {"source":"2","limit":8,"pagination":false} /-->',
    "</div>",
    "<!-- /wp:group -->",
  ].join("\n");

  await page.goto(`${baseUrl}/wp-admin/`, { waitUntil: "domcontentloaded" });
  const existing = await wpRequest(page, `/wp-json/wp/v2/pages?slug=${slug}&status=any&context=edit`);
  const payload = {
    title: "Latest AI Product Updates",
    slug,
    status: "publish",
    content,
  };

  if (existing.length > 0) {
    return wpRequest(page, `/wp-json/wp/v2/pages/${existing[0].id}`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  return wpRequest(page, "/wp-json/wp/v2/pages", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

async function capture() {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({
    viewport: { width: 1180, height: 738 },
    deviceScaleFactor: 2,
  });

  await login(page);
  const payoffPage = await ensurePayoffPage(page);

  await page.goto(payoffPage.link, { waitUntil: "networkidle" });
  await page.waitForSelector(".wpra-display .wpra-item", { timeout: 30000 });
  await page.addStyleTag({
    content: `
      #wpadminbar,
      header,
      footer,
      .wp-site-blocks > header,
      .wp-site-blocks > footer,
      .wp-block-template-part,
      .wp-block-post-title {
        display: none !important;
      }

      *::-webkit-scrollbar {
        width: 0 !important;
        height: 0 !important;
        display: none !important;
      }

      html {
        margin-top: 0 !important;
        scrollbar-width: none !important;
      }

      html,
      body {
        width: 1180px !important;
        height: 738px !important;
        overflow: hidden !important;
        background: #f3f7f4 !important;
      }

      body {
        color: #203a32 !important;
        font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif !important;
      }

      .wp-site-blocks,
      main,
      article,
      .entry-content {
        margin: 0 !important;
        padding: 0 !important;
        max-width: none !important;
      }

      .flowshot-payoff-page {
        box-sizing: border-box !important;
        width: 1020px !important;
        height: 638px !important;
        margin: 50px auto !important;
        padding: 34px 42px 36px !important;
        border: 1px solid #d6e4dd !important;
        border-radius: 8px !important;
        background: #fbfaf7 !important;
        box-shadow: 0 26px 62px rgba(31, 61, 52, 0.14) !important;
      }

      .flowshot-payoff-header {
        margin: 0 !important;
        padding: 0 !important;
      }

      .flowshot-kicker {
        display: inline-flex !important;
        margin: 0 0 10px !important;
        padding: 7px 10px !important;
        border-radius: 999px !important;
        background: #e3f1eb !important;
        color: #2f7367 !important;
        font-size: 13px !important;
        line-height: 1 !important;
        font-weight: 760 !important;
        letter-spacing: 0 !important;
      }

      .flowshot-payoff-header h1 {
        margin: 0 0 6px !important;
        color: #203a32 !important;
        font-size: 34px !important;
        line-height: 1.1 !important;
        letter-spacing: 0 !important;
        font-weight: 780 !important;
      }

      .flowshot-payoff-header > p:not(.flowshot-kicker) {
        margin: 0 0 20px !important;
        color: #536a61 !important;
        font-size: 17px !important;
        line-height: 1.45 !important;
      }

      .wpra-display,
      .wp-rss-aggregator {
        min-width: 0 !important;
        margin: 0 !important;
        padding: 0 !important;
      }

      .rss-aggregator {
        display: flex !important;
        flex-direction: column !important;
        gap: 9px !important;
        margin: 0 !important;
        padding: 0 !important;
        list-style: none !important;
      }

      .wpra-item {
        box-sizing: border-box !important;
        min-height: 59px !important;
        margin: 0 !important;
        padding: 13px 18px 12px !important;
        border: 1px solid #dce8e2 !important;
        border-left: 4px solid #2f7367 !important;
        border-radius: 8px !important;
        background: #ffffff !important;
        box-shadow: 0 8px 18px rgba(34, 67, 58, 0.07) !important;
      }

      .wpra-item > a {
        display: block !important;
        color: #203a32 !important;
        max-width: 710px !important;
        font-size: 17px !important;
        line-height: 1.18 !important;
        font-weight: 720 !important;
        letter-spacing: 0 !important;
        text-decoration: none !important;
      }

      .wprss-feed-meta {
        display: grid !important;
        grid-template-columns: auto 1fr !important;
        align-items: center !important;
        gap: 9px !important;
        margin-top: 6px !important;
        color: #6b7f76 !important;
        font-size: 12px !important;
        line-height: 1.15 !important;
      }

      .wprss-feed-meta a {
        color: #2f7367 !important;
        font-weight: 700 !important;
        text-decoration: none !important;
      }

      .feed-author,
      .wpra-item:nth-child(5),
      .wpra-item:nth-child(n+7) {
        display: none !important;
      }

      .wprss-feed-meta span::after {
        content: "" !important;
      }
    `,
  });
  await page.evaluate(() => {
    document.activeElement?.blur();
    window.scrollTo(0, 0);
  });

  await page.screenshot({ path: outPath, fullPage: false });

  const dimensions = await page.evaluate(() => ({
    logicalViewport: {
      width: window.innerWidth,
      height: window.innerHeight,
      devicePixelRatio: window.devicePixelRatio,
    },
    itemCount: document.querySelectorAll(".wpra-display .wpra-item").length,
    visibleTitles: Array.from(document.querySelectorAll(".wpra-display .wpra-item"))
      .filter((item) => getComputedStyle(item).display !== "none")
      .map((item) => item.querySelector("a")?.textContent.trim())
      .filter(Boolean),
  }));

  await browser.close();
  console.log(JSON.stringify({ outPath, payoffPage: payoffPage.link, dimensions }, null, 2));
}

capture().catch((error) => {
  console.error(error);
  process.exit(1);
});
