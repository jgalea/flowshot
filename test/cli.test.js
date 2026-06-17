import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const CLI = fileURLToPath(new URL("../cli/index.js", import.meta.url));

test("flowshot share emits static OG and Twitter metadata", async () => {
  const dir = await mkdtemp(join(tmpdir(), "flowshot-share-"));
  const demoPath = join(dir, "demo.json");
  const outPath = join(dir, "share.html");
  await writeFile(demoPath, JSON.stringify({
    title: "Share Demo",
    description: "Preview the walkthrough.",
    poster: "shots/share.png",
    steps: [{ image: "shots/01.png" }]
  }));

  await execFileAsync(process.execPath, [
    CLI,
    "share",
    demoPath,
    "--out",
    outPath,
    "--base",
    "https://example.com/demos/share/"
  ]);
  const html = await readFile(outPath, "utf8");

  assert.match(html, /<meta property="og:title" content="Share Demo">/);
  assert.match(html, /<meta property="og:description" content="Preview the walkthrough\.">/);
  assert.match(html, /<meta property="og:image" content="https:\/\/example\.com\/demos\/share\/shots\/share\.png">/);
  assert.match(html, /<meta property="og:image:width" content="1200">/);
  assert.match(html, /<meta property="og:image:height" content="630">/);
  assert.match(html, /<meta property="og:image:alt" content="Share Demo">/);
  assert.match(html, /<meta property="og:url" content="https:\/\/example\.com\/demos\/share\/share\.html">/);
  assert.match(html, /<meta property="og:type" content="website">/);
  assert.match(html, /<meta property="og:site_name" content="example\.com">/);
  assert.match(html, /<meta name="twitter:card" content="summary_large_image">/);
  assert.match(html, /<meta name="twitter:title" content="Share Demo">/);
  assert.match(html, /<meta name="twitter:description" content="Preview the walkthrough\.">/);
  assert.match(html, /<meta name="twitter:image" content="https:\/\/example\.com\/demos\/share\/shots\/share\.png">/);
  assert.match(html, /data-flowshot="https:\/\/example\.com\/demos\/share\/demo\.json"/);
  assert.ok(html.indexOf('<meta property="og:title"') < html.indexOf("<title>"));
  assert.ok(html.indexOf("<title>") < html.indexOf("<script"));
});
