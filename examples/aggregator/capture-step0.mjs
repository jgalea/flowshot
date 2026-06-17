import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require("/Users/alexander/atlas/aggregator-articles/node_modules/playwright");

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const outDir = resolve(root, "examples/aggregator/shots");
const outPath = resolve(outDir, "01-outcome.png");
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

async function ensureHookPage(page) {
  const slug = "flowshot-industry-insights";
  const content = [
    '<!-- wp:group {"className":"flowshot-hook-page"} -->',
    '<div class="wp-block-group flowshot-hook-page">',
    '<!-- wp:heading {"level":1} -->',
    "<h1>Industry insights, updated automatically</h1>",
    "<!-- /wp:heading -->",
    "<!-- wp:paragraph -->",
    "<p>Fresh AI and product updates curated from a trusted source.</p>",
    "<!-- /wp:paragraph -->",
    '<!-- wp:wpra-shortcode/wpra-shortcode {"source":"2","limit":4,"pagination":false} /-->',
    "</div>",
    "<!-- /wp:group -->",
  ].join("\n");

  await page.goto(`${baseUrl}/wp-admin/`, { waitUntil: "domcontentloaded" });
  const existing = await wpRequest(page, `/wp-json/wp/v2/pages?slug=${slug}&status=any&context=edit`);
  const payload = {
    title: "Industry Insights",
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
  const hookPage = await ensureHookPage(page);

  await page.goto(hookPage.link, { waitUntil: "networkidle" });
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
        background: #eef5f1 !important;
      }

      body {
        color: #23342e !important;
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

      .flowshot-hook-page {
        box-sizing: border-box !important;
        width: 1020px !important;
        min-height: 606px !important;
        margin: 50px auto !important;
        padding: 38px 50px 42px !important;
        border: 1px solid #d5e3dd !important;
        border-radius: 8px !important;
        background: #fbfaf7 !important;
        box-shadow: 0 28px 70px rgba(28, 52, 45, 0.16) !important;
      }

      .flowshot-hook-page h1 {
        max-width: 760px !important;
        margin: 0 0 8px !important;
        color: #203a32 !important;
        font-size: 36px !important;
        line-height: 1.1 !important;
        letter-spacing: 0 !important;
        font-weight: 760 !important;
      }

      .flowshot-hook-page > p {
        margin: 0 0 26px !important;
        max-width: 620px !important;
        color: #48635a !important;
        font-size: 18px !important;
        line-height: 1.45 !important;
      }

      .wpra-display,
      .wp-rss-aggregator {
        margin: 0 !important;
        padding: 0 !important;
      }

      .rss-aggregator {
        display: grid !important;
        grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
        gap: 16px !important;
        margin: 0 !important;
        padding: 0 !important;
        list-style: none !important;
      }

      .wpra-item {
        position: relative !important;
        box-sizing: border-box !important;
        min-height: 146px !important;
        margin: 0 !important;
        padding: 22px 22px 20px !important;
        border: 1px solid #dce8e2 !important;
        border-left: 4px solid #2f7367 !important;
        border-radius: 8px !important;
        background: #ffffff !important;
        box-shadow: 0 10px 24px rgba(34, 67, 58, 0.08) !important;
      }

      .wpra-item > a {
        display: block !important;
        color: #203a32 !important;
        font-size: 20px !important;
        line-height: 1.22 !important;
        font-weight: 720 !important;
        letter-spacing: 0 !important;
        text-decoration: none !important;
      }

      .wprss-feed-meta {
        display: flex !important;
        align-items: center !important;
        gap: 10px !important;
        margin-top: 14px !important;
        color: #6b7f76 !important;
        font-size: 13px !important;
        line-height: 1.2 !important;
        text-transform: none !important;
      }

      .wprss-feed-meta a {
        color: #2f7367 !important;
        font-weight: 680 !important;
        text-decoration: none !important;
      }

      .feed-author {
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
    titles: Array.from(document.querySelectorAll(".wpra-display .wpra-item > a")).map((a) =>
      a.textContent.trim()
    ),
  }));

  await browser.close();
  console.log(JSON.stringify({ outPath, hookPage: hookPage.link, dimensions }, null, 2));
}

capture().catch((error) => {
  console.error(error);
  process.exit(1);
});
