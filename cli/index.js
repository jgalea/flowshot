#!/usr/bin/env node
import { parseArgs } from "node:util";
import { readFile } from "node:fs/promises";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { createServer } from "node:http";
import { join, dirname, basename, resolve, extname } from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";
import { validateFlow, validateDemo } from "./schema.js";

const PKG_PLAYER = join(dirname(fileURLToPath(import.meta.url)), "..", "player");

const HELP = `flowshot — interactive demos from screenshots

Usage:
  flowshot capture <flow.json> [options]   Capture a flow into demo.json + screenshots
  flowshot validate <file.json>            Validate a flow or demo document
  flowshot preview <demo.json>             Serve and open a demo in the browser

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
`;

async function main() {
  const cmd = process.argv[2];
  const rest = process.argv.slice(3);

  if (!cmd || cmd === "-h" || cmd === "--help") { process.stdout.write(HELP); return; }

  if (cmd === "capture") return cmdCapture(rest);
  if (cmd === "validate") return cmdValidate(rest);
  if (cmd === "preview") return cmdPreview(rest);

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
  const isDemo = Array.isArray(doc.steps) && (
    doc.generator === "flowshot" ||
    doc.size != null ||
    doc.steps.some((s) => typeof s.image === "string")
  );
  const errors = isDemo ? validateDemo(doc) : validateFlow(doc);
  const kind = isDemo ? "demo" : "flow";
  if (errors.length) {
    process.stderr.write(`Invalid ${kind} file:\n  - ${errors.join("\n  - ")}\n`);
    process.exitCode = 1;
  } else {
    process.stdout.write(`Valid ${kind} file (${doc.steps.length} steps).\n`);
  }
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

main().catch((e) => { process.stderr.write((e && e.message ? e.message : String(e)) + "\n"); process.exitCode = 1; });
