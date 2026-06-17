#!/usr/bin/env node
import { parseArgs } from "node:util";
import { readFile } from "node:fs/promises";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { createServer } from "node:http";
import { join, dirname, basename, resolve, extname } from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";
import { validateFlow, validateDemo, isDemoDocument } from "./schema.js";

const PKG_PLAYER = join(dirname(fileURLToPath(import.meta.url)), "..", "player");

const HELP = `flowshot — interactive demos from screenshots

Usage:
  flowshot capture <flow.json> [options]   Capture a flow into demo.json + screenshots
  flowshot validate <file.json>            Validate a flow or demo document
  flowshot preview <demo.json>             Serve and open a demo in the browser
  flowshot share <demo.json> [options]     Emit a static share page with OG/Twitter meta

Capture options:
  --out <dir>      Output directory (default: demo)
  --base <url>     Base URL for relative goto/baseUrl
  --headed         Run the browser headed (watch it work)
  --scale <n>      Device scale factor for crisp screenshots (default: 2)
  --settle <ms>    Pause after each action before screenshotting (default: 350)
  --pad <px>       Padding around each hotspot (default: 6)

Preview options:
  --port <n>       Port (default: 8080)
  --no-open        Do not open the browser automatically

Share options:
  --out <file>      Output HTML file (default: share.html)
  --base <url>      Public base URL used to absolutize demo and poster URLs
`;

async function main() {
  const cmd = process.argv[2];
  const rest = process.argv.slice(3);

  if (!cmd || cmd === "-h" || cmd === "--help") { process.stdout.write(HELP); return; }

  if (cmd === "capture") return cmdCapture(rest);
  if (cmd === "validate") return cmdValidate(rest);
  if (cmd === "preview") return cmdPreview(rest);
  if (cmd === "share") return cmdShare(rest);

  process.stderr.write(`Unknown command: ${cmd}\n\n${HELP}`);
  process.exitCode = 1;
}

async function cmdCapture(argv) {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      out: { type: "string" }, base: { type: "string" }, headed: { type: "boolean" },
      scale: { type: "string" }, settle: { type: "string" }, pad: { type: "string" }
    }
  });
  const flowPath = positionals[0];
  if (!flowPath) { process.stderr.write("capture: missing <flow.json>\n"); process.exitCode = 1; return; }

  const flow = JSON.parse(await readFile(flowPath, "utf8"));
  const { capture } = await import("./capture.js");
  const baseUrl = values.base || flow.baseUrl || (flow.baseUrl == null ? dirname(resolve(flowPath)) : "");

  const result = await capture(flow, {
    outDir: values.out || "demo",
    baseUrl,
    headed: values.headed,
    scale: values.scale ? Number(values.scale) : undefined,
    settle: values.settle ? Number(values.settle) : undefined,
    pad: values.pad ? Number(values.pad) : undefined,
    onProgress: (n, total, step) => process.stdout.write(`  [${n}/${total}] ${step.caption || step.click || step.goto || ""}\n`)
  });
  process.stdout.write(`\nWrote ${result.demo.steps.length} steps to ${join(result.outDir, "demo.json")}\n`);
}

async function cmdValidate(argv) {
  const file = argv[0];
  if (!file) { process.stderr.write("validate: missing <file.json>\n"); process.exitCode = 1; return; }
  const doc = JSON.parse(await readFile(file, "utf8"));
  const isDemo = isDemoDocument(doc);
  const errors = isDemo ? validateDemo(doc) : validateFlow(doc);
  const kind = isDemo ? "demo" : "flow";
  if (errors.length) {
    process.stderr.write(`Invalid ${kind} file:\n  - ${errors.join("\n  - ")}\n`);
    process.exitCode = 1;
  } else {
    process.stdout.write(`Valid ${kind} file (${doc.steps.length} steps).\n`);
  }
}

async function cmdShare(argv) {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      out: { type: "string" },
      base: { type: "string" }
    }
  });
  const demoPath = positionals[0];
  if (!demoPath) { process.stderr.write("share: missing <demo.json>\n"); process.exitCode = 1; return; }
  const demo = JSON.parse(await readFile(demoPath, "utf8"));
  const errors = validateDemo(demo);
  if (errors.length) {
    process.stderr.write(`Invalid demo file:\n  - ${errors.join("\n  - ")}\n`);
    process.exitCode = 1;
    return;
  }
  const out = resolve(values.out || "share.html");
  const demoUrl = publicUrl(values.base, demoPath, basename(demoPath));
  const posterSource = demo.poster || firstShareImage(demo);
  const posterUrl = posterSource ? publicUrl(values.base, demoPath, posterSource) : "";
  const shareUrl = publicUrl(values.base, out, basename(out));
  const title = demo.title || "flowshot demo";
  const description = demo.description || title;
  const siteName = demo.siteName || hostName(shareUrl) || "flowshot";
  const imageAlt = demo.posterAlt || title;
  const html = renderSharePage({ title, description, posterUrl, imageAlt, shareUrl, siteName, demoUrl });
  await import("node:fs/promises").then(({ writeFile }) => writeFile(out, html));
  process.stdout.write(`Wrote ${out}\n`);
}

const MIME = {
  ".html": "text/html", ".js": "text/javascript", ".json": "application/json",
  ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml", ".css": "text/css", ".gif": "image/gif"
};

async function cmdPreview(argv) {
  const { values, positionals } = parseArgs({
    args: argv, allowPositionals: true,
    options: { port: { type: "string" }, open: { type: "boolean", default: true } }
  });
  const demoPath = positionals[0];
  if (!demoPath) { process.stderr.write("preview: missing <demo.json>\n"); process.exitCode = 1; return; }

  const root = resolve(dirname(demoPath));
  const demoFile = basename(demoPath);
  const port = values.port ? Number(values.port) : 8080;

  const indexHtml = (await readFile(join(PKG_PLAYER, "player.html"), "utf8"))
    .replace('var demo = params.get("demo");', `var demo = params.get("demo") || ${JSON.stringify(demoFile)};`);

  const server = createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    let pathname = decodeURIComponent(url.pathname);
    try {
      if (pathname === "/" ) { res.writeHead(200, { "content-type": "text/html" }); res.end(indexHtml); return; }
      if (pathname === "/flowshot.js") return serveFile(join(PKG_PLAYER, "flowshot.js"), res);
      const target = join(root, pathname);
      if (!target.startsWith(root)) { res.writeHead(403); res.end("forbidden"); return; }
      await serveFile(target, res);
    } catch (e) {
      res.writeHead(404); res.end("not found");
    }
  });

  server.listen(port, () => {
    const addr = `http://localhost:${port}/`;
    process.stdout.write(`flowshot preview at ${addr} (Ctrl+C to stop)\n`);
    if (values.open) spawn(openCmd(), [addr], { stdio: "ignore", detached: true }).on("error", () => {});
  });
}

async function serveFile(path, res) {
  const s = await stat(path);
  if (!s.isFile()) throw new Error("not a file");
  res.writeHead(200, { "content-type": MIME[extname(path).toLowerCase()] || "application/octet-stream" });
  createReadStream(path).pipe(res);
}

function openCmd() {
  if (process.platform === "darwin") return "open";
  if (process.platform === "win32") return "start";
  return "xdg-open";
}

function publicUrl(base, demoPath, value) {
  if (!value) return "";
  if (/^([a-z]+:)?\/\//i.test(value) || value.charAt(0) === "/") return value;
  if (base) {
    var normalized = base.endsWith("/") ? base : base + "/";
    return new URL(value, normalized).href;
  }
  if (value === basename(demoPath)) return value;
  return value;
}

function firstShareImage(demo) {
  var steps = Array.isArray(demo.steps) ? demo.steps : [];
  for (var i = 0; i < steps.length; i++) {
    var step = steps[i] || {};
    if (typeof step.image === "string" && step.image) return step.image;
    if (typeof step.background === "string" && step.background) return step.background;
    if (step.video && typeof step.video.poster === "string" && step.video.poster) return step.video.poster;
  }
  return "";
}

function hostName(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch (e) {
    return "";
  }
}

function renderSharePage({ title, description, posterUrl, imageAlt, shareUrl, siteName, demoUrl }) {
  const meta = [
    ["property", "og:title", title],
    ["property", "og:description", description],
    ["property", "og:image", posterUrl],
    ["property", "og:url", shareUrl],
    ["property", "og:type", "website"],
    ["property", "og:site_name", siteName],
    ["property", "og:image:width", "1200"],
    ["property", "og:image:height", "630"],
    ["property", "og:image:alt", imageAlt],
    ["name", "twitter:card", "summary_large_image"],
    ["name", "twitter:title", title],
    ["name", "twitter:description", description],
    ["name", "twitter:image", posterUrl],
    ["name", "twitter:image:alt", imageAlt]
  ].filter((item) => item[2] || item[1] === "twitter:card");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
${meta.map(([kind, key, value]) => `<meta ${kind}="${escapeAttr(key)}" content="${escapeAttr(value)}">`).join("\n")}
<title>${escapeHtml(title)}</title>
<style>html,body{margin:0;min-height:100%;background:transparent}body{font-family:system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}#app{width:min(100%,1100px);margin:0 auto}</style>
</head>
<body>
<div id="app" data-flowshot="${escapeAttr(demoUrl)}"></div>
<script src="flowshot.js"></script>
</body>
</html>
`;
}

function escapeHtml(value) {
  return String(value || "").replace(/[&<>]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[ch]);
}

function escapeAttr(value) {
  return escapeHtml(value).replace(/"/g, "&quot;");
}

main().catch((e) => { process.stderr.write((e && e.message ? e.message : String(e)) + "\n"); process.exitCode = 1; });
