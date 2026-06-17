import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { validateFlow, validateDemo, isDemoDocument } from "../cli/schema.js";

test("a minimal valid flow passes", () => {
  const flow = { baseUrl: "examples/sample-app", steps: [{ goto: "index.html", click: "#go", caption: "Go" }] };
  assert.deepEqual(validateFlow(flow), []);
});

test("flow with no steps fails", () => {
  assert.ok(validateFlow({ steps: [] }).length > 0);
});

test("flow step with neither action nor caption fails", () => {
  const errors = validateFlow({ steps: [{}] });
  assert.ok(errors.some((e) => e.includes("nothing to capture")));
});

test("flow card step can pass through without capture action", () => {
  const flow = {
    chapters: [{ id: "intro", title: "Intro", start: 0 }],
    steps: [
      {
        type: "card",
        title: "Choose a path",
        buttons: [{ text: "Start", goTo: "next" }],
        chapter: "intro"
      }
    ]
  };
  assert.deepEqual(validateFlow(flow), []);
});

test("flow fill must have selector and text", () => {
  const errors = validateFlow({ steps: [{ fill: { selector: "#a" } }] });
  assert.ok(errors.some((e) => e.includes("fill")));
});

test("a valid demo passes", () => {
  const demo = { size: { width: 1280, height: 800 }, steps: [{ image: "shots/01.png", hotspot: { x: 10, y: 10, w: 5, h: 5 } }] };
  assert.deepEqual(validateDemo(demo), []);
});

test("demo detection recognizes structured non-image demos", () => {
  assert.equal(isDemoDocument({ steps: [{ type: "card", title: "Welcome" }] }), true);
  assert.equal(isDemoDocument({ steps: [{ type: "video", video: { src: "media/demo.webm" } }] }), true);
  assert.equal(isDemoDocument({
    steps: [{ type: "form", title: "Lead", fields: [{ name: "email", label: "Email", type: "email" }] }]
  }), true);
  assert.equal(isDemoDocument({ steps: [{ goto: "index.html", click: "#go", caption: "Go" }] }), false);
});

test("a structured demo with card, chapters, and branching goTo passes", () => {
  const demo = {
    size: { width: 1280, height: 800 },
    chapters: [
      { id: "intro", title: "Intro", start: 0 },
      { id: "setup", title: "Setup", start: 2 }
    ],
    steps: [
      { type: "card", title: "Welcome", subtitle: "Pick a path", buttons: [{ text: "Setup", goTo: "#setup" }, { text: "Restart", goTo: "restart" }], chapter: "intro" },
      { image: "shots/01.png", caption: "Linear shot", hotspot: null, chapter: "intro" },
      { type: "video", video: { src: "media/clip.webm", poster: "shots/01.png" }, caption: "Video", muted: true, advanceOnEnd: true, chapter: "setup" },
      { type: "form", title: "Lead form", fields: [{ name: "email", label: "Email", type: "email", required: true }], submit: { text: "Send" }, chapter: "setup" },
      { type: "card", title: "Setup", background: "shots/01.png", blur: "light", buttons: [{ text: "External", goTo: "https://example.com" }], chapter: "setup" }
    ]
  };
  assert.deepEqual(validateDemo(demo), []);
});

test("demo form step validates fields and submit action", () => {
  const errors = validateDemo({ steps: [{ type: "form", title: "Lead", fields: [{ name: "email", label: "Email", type: "tel" }], submit: { action: 123 } }] });
  assert.ok(errors.some((e) => e.includes("fields[0].type")));
  assert.ok(errors.some((e) => e.includes("submit.action")));
});

test("demo validates optional stable step ids", () => {
  assert.deepEqual(validateDemo({ steps: [{ id: "welcome", image: "shots/01.png" }, { id: "setup_path", image: "shots/02.png" }] }), []);
  const errors = validateDemo({ steps: [{ id: "bad id", image: "shots/01.png" }, { id: "dup", image: "shots/02.png" }, { id: "dup", image: "shots/03.png" }] });
  assert.ok(errors.some((e) => e.includes("steps[0].id")));
  assert.ok(errors.some((e) => e.includes("unique")));
});

test("demo validates optional focus styles", () => {
  assert.deepEqual(validateDemo({ steps: [{ image: "shots/01.png", focus: "cursor" }] }), []);
  assert.deepEqual(validateDemo({ steps: [{ image: "shots/01.png", focus: "zoom", zoomLevel: 1.8, focusPoint: { x: 60, y: 40 } }] }), []);
  const errors = validateDemo({ steps: [{ image: "shots/01.png", focus: "wiggle", zoomLevel: 0.5, focusPoint: { x: 120 } }] });
  assert.ok(errors.some((e) => e.includes("focus")));
  assert.ok(errors.some((e) => e.includes("zoomLevel")));
  assert.ok(errors.some((e) => e.includes("focusPoint.x")));
});

test("demo video step requires video.src and boolean playback flags", () => {
  const errors = validateDemo({ steps: [{ type: "video", video: { poster: "shots/01.png" }, autoplay: "yes" }] });
  assert.ok(errors.some((e) => e.includes("video.src")));
  assert.ok(errors.some((e) => e.includes("autoplay")));
});

test("demo video step validates caption tracks and transcript", () => {
  assert.deepEqual(validateDemo({
    steps: [{
      type: "video",
      video: {
        src: "media/demo.webm",
        tracks: [{ src: "media/demo.vtt", srclang: "en", label: "English", default: true }],
        transcript: "media/demo-transcript.txt"
      }
    }]
  }), []);
  const errors = validateDemo({ steps: [{ type: "video", video: { src: "media/demo.webm", tracks: [{ src: "", default: "yes" }], transcript: 42 } }] });
  assert.ok(errors.some((e) => e.includes("tracks[0].src")));
  assert.ok(errors.some((e) => e.includes("tracks[0].srclang")));
  assert.ok(errors.some((e) => e.includes("tracks[0].label")));
  assert.ok(errors.some((e) => e.includes("tracks[0].default")));
  assert.ok(errors.some((e) => e.includes("video.transcript")));
});

test("demo card validates required fields and goTo shape", () => {
  const errors = validateDemo({ steps: [{ type: "card", buttons: [{ text: "Bad", goTo: "elsewhere" }], blur: "max" }] });
  assert.ok(errors.some((e) => e.includes("title")));
  assert.ok(errors.some((e) => e.includes("goTo")));
  assert.ok(errors.some((e) => e.includes("blur")));
});

test("demo card rejects missing step and chapter branch targets", () => {
  const errors = validateDemo({
    chapters: [{ id: "intro", title: "Intro", start: 0 }],
    steps: [
      {
        type: "card",
        title: "Choose",
        buttons: [
          { text: "Missing step", goTo: 4 },
          { text: "Missing chapter", goTo: "#missing" }
        ],
        chapter: "intro"
      },
      { image: "shots/01.png" }
    ]
  });
  assert.ok(errors.some((e) => e.includes("existing step")));
  assert.ok(errors.some((e) => e.includes("existing chapter")));
});

test("demo chapter start must be in range", () => {
  const errors = validateDemo({ chapters: [{ id: "late", title: "Late", start: 2 }], steps: [{ image: "shots/01.png" }] });
  assert.ok(errors.some((e) => e.includes("chapters[0].start")));
});

test("demo analytics beacon must be a string", () => {
  const errors = validateDemo({ analytics: { beacon: 123, dataLayer: "yes" }, steps: [{ image: "shots/01.png" }] });
  assert.ok(errors.some((e) => e.includes("analytics.beacon")));
  assert.ok(errors.some((e) => e.includes("analytics.dataLayer")));
});

test("demo share metadata accepts description and poster", () => {
  assert.deepEqual(validateDemo({
    title: "Share demo",
    description: "A useful product walkthrough.",
    poster: "shots/share.png",
    steps: [{ image: "shots/01.png" }]
  }), []);
  const errors = validateDemo({ description: 42, poster: false, steps: [{ image: "shots/01.png" }] });
  assert.ok(errors.some((e) => e.includes("description")));
  assert.ok(errors.some((e) => e.includes("poster")));
});

test("demo variables must be scalar defaults", () => {
  assert.deepEqual(validateDemo({ variables: { company: "Acme", count: 3, enabled: true }, steps: [{ image: "shots/01.png" }] }), []);
  const errors = validateDemo({ variables: { company: { name: "Acme" } }, steps: [{ image: "shots/01.png" }] });
  assert.ok(errors.some((e) => e.includes("variables.company")));
});

test("demo step missing image fails", () => {
  const errors = validateDemo({ steps: [{ caption: "x" }] });
  assert.ok(errors.some((e) => e.includes("image")));
});

test("demo hotspot out of range fails", () => {
  const errors = validateDemo({ steps: [{ image: "a.png", hotspot: { x: 150, y: 0, w: 5, h: 5 } }] });
  assert.ok(errors.some((e) => e.includes("hotspot.x")));
});

test("demo validates annotation primitives", () => {
  assert.deepEqual(validateDemo({
    steps: [{
      image: "a.png",
      annotations: [
        { type: "box", x: 10, y: 20, w: 30, h: 10, text: "Box", color: "#ff0055" },
        { type: "arrow", x: 30, y: 30, w: 20, h: 12 },
        { type: "label", x: 55, y: 40, w: 18, h: 8, text: "Label" }
      ]
    }]
  }), []);
  const errors = validateDemo({ steps: [{ image: "a.png", annotations: [{ type: "circle", x: 101, y: 0, w: 5, h: 5, text: 42 }] }] });
  assert.ok(errors.some((e) => e.includes("annotations[0].type")));
  assert.ok(errors.some((e) => e.includes("annotations[0].x")));
  assert.ok(errors.some((e) => e.includes("annotations[0].text")));
});

test("existing linear example demo still validates", async () => {
  const demo = JSON.parse(await readFile(new URL("../examples/demo/demo.json", import.meta.url), "utf8"));
  assert.deepEqual(validateDemo(demo), []);
});
