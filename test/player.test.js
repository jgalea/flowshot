import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

test("player emits analytics events through onEvent", async () => {
  const env = await loadPlayer();
  const events = [];
  const demo = {
    title: "Analytics demo",
    chapters: [
      { id: "intro", title: "Intro", start: 0 },
      { id: "finish", title: "Finish", start: 2 }
    ],
    steps: [
      { type: "card", id: "choose", title: "Choose", buttons: [{ text: "Finish", goTo: "#finish" }], chapter: "intro" },
      { id: "middle", image: "shots/01.png", caption: "Middle" },
      { id: "done", image: "shots/02.png", caption: "Done", cta: { text: "Open", url: "https://example.com" }, chapter: "finish" }
    ]
  };

  const player = new env.Flowshot(env.container, demo, {
    onEvent: (type, payload) => events.push({ type, payload })
  });

  assert.deepEqual(events.map((event) => event.type), ["ready", "step_view", "chapter_view"]);
  assert.equal(events[1].payload.index, 0);
  assert.equal(events[1].payload.type, "card");
  assert.equal(events[2].payload.id, "intro");

  findButton(player.dom.card, "Finish").click();
  assert.deepEqual(events.map((event) => event.type), [
    "ready", "step_view", "chapter_view", "branch_click", "step_view", "chapter_view", "complete"
  ]);
  assert.equal(events[3].payload.goTo, "#finish");
  assert.equal(events[3].payload.label, "Finish");
  assert.equal(events[4].payload.index, 2);
  assert.equal(events[4].payload.id, "done");
  assert.equal(events[5].payload.id, "finish");
  assert.equal(events[6].payload.title, "Analytics demo");

  findTag(player.dom.caption, "a").click();
  assert.equal(events.at(-1).type, "cta_click");
  assert.equal(events.at(-1).payload.url, "https://example.com");

  env.window.dispatchEvent({ type: "pagehide" });
  assert.equal(events.at(-1).type, "cta_click");
  assert.equal(events.some((event) => event.type === "dropoff"), false);
});

test("player emits dropoff only before completion", async () => {
  const env = await loadPlayer();
  const events = [];
  new env.Flowshot(env.container, {
    title: "Dropoff demo",
    steps: [{ image: "shots/01.png" }, { image: "shots/02.png" }, { image: "shots/03.png" }]
  }, {
    onEvent: (type, payload) => events.push({ type, payload })
  });

  env.window.dispatchEvent({ type: "pagehide" });
  assert.equal(events.at(-1).type, "dropoff");
  assert.equal(events.at(-1).payload.furthestIndex, 0);
});

test("player analytics can be disabled", async () => {
  const env = await loadPlayer();
  const events = [];
  new env.Flowshot(env.container, { steps: [{ image: "shots/01.png" }] }, {
    analytics: false,
    onEvent: (type) => events.push(type)
  });
  assert.deepEqual(events, []);
});

test("player renders a fallback for invalid demos without throwing", async () => {
  const env = await loadPlayer();
  assert.doesNotThrow(() => new env.Flowshot(env.container, { steps: [{ caption: "Missing image" }] }));
  const fallback = findClass(env.container, "fs-fallback");
  assert.ok(fallback);
  assert.match(collectText(fallback), /demo unavailable/);
  assert.match(collectText(fallback), /image is required/);
});

test("player runtime validator matches CLI structural demo checks", async () => {
  const env = await loadPlayer();
  new env.Flowshot(env.container, {
    analytics: { beacon: 123, dataLayer: "yes" },
    chapters: [{ id: "intro", title: "Intro", start: 0 }],
    steps: [
      {
        id: "dup",
        type: "video",
        video: { src: "media/demo.webm", tracks: [{ src: "", default: "yes" }], transcript: 42 },
        autoplay: "yes",
        hotspot: { x: 120, y: 0, w: 5, h: 5 },
        chapter: "missing"
      },
      {
        id: "dup",
        type: "form",
        title: "Lead",
        fields: [{ name: "email", label: "Email", type: "tel", required: "yes" }],
        submit: { action: 123 }
      }
    ]
  });
  const fallback = findClass(env.container, "fs-fallback");
  const text = collectText(fallback);
  assert.match(text, /analytics\.beacon/);
  assert.match(text, /id must be unique/);
  assert.match(text, /video\.tracks\[0\]\.src/);
  assert.match(text, /hotspot\.x/);
  assert.match(text, /chapter must match/);
  assert.match(text, /fields\[0\]\.type/);
  assert.match(text, /submit\.action/);
});

test("player dedupes repeated step_view events for the same index", async () => {
  const env = await loadPlayer();
  const events = [];
  const player = new env.Flowshot(env.container, { steps: [{ image: "shots/01.png" }, { image: "shots/02.png" }] }, {
    onEvent: (type, payload) => events.push({ type, payload })
  });
  player.goTo(0);
  player.goTo(0);
  player.goTo(1);
  player.goTo(1);
  assert.deepEqual(events.filter((event) => event.type === "ready").map((event) => event.type), ["ready"]);
  assert.deepEqual(events.filter((event) => event.type === "step_view").map((event) => event.payload.index), [0, 1]);
});

test("player derives stable step ids when omitted", async () => {
  const env = await loadPlayer();
  const events = [];
  const player = new env.Flowshot(env.container, {
    steps: [
      { type: "card", title: "Welcome screen" },
      { image: "shots/01.png", caption: "Paste the feed URL" },
      { image: "shots/02.png" }
    ]
  }, {
    onEvent: (type, payload) => events.push({ type, payload })
  });
  player.goTo(1);
  player.goTo(2);
  assert.deepEqual(events.filter((event) => event.type === "step_view").map((event) => event.payload.id), [
    "welcome-screen",
    "paste-the-feed-url",
    "step-3"
  ]);
});

test("player analytics uses explicit stable step id", async () => {
  const env = await loadPlayer();
  const events = [];
  new env.Flowshot(env.container, {
    steps: [{ id: "feed-source", image: "shots/01.png", caption: "Feed source" }]
  }, {
    onEvent: (type, payload) => events.push({ type, payload })
  });
  assert.equal(events.find((event) => event.type === "step_view").payload.id, "feed-source");
});

test("player allowlists cta url schemes before rendering anchors", async () => {
  const env = await loadPlayer();
  const player = new env.Flowshot(env.container, {
    steps: [
      { image: "shots/01.png", caption: "Unsafe CTA", cta: { text: "Do not run", url: "javascript:alert(1)" } },
      { image: "shots/02.png", caption: "Safe CTA", cta: { text: "Open", url: "https://example.com" } }
    ]
  });
  assert.equal(findTag(player.dom.caption, "a"), null);
  assert.equal(findClass(player.dom.caption, "fs-cta").getAttribute("href"), null);

  player.goTo(1);
  const safe = findTag(player.dom.caption, "a");
  assert.ok(safe);
  assert.equal(safe.getAttribute("href"), "https://example.com");
});

test("player personalizes text from URL params, defaults, and fallbacks without HTML injection", async () => {
  const unsafe = "<img src=x onerror=alert(1)>";
  const env = await loadPlayer({ search: "?company=URLCo&name=" + encodeURIComponent(unsafe) });
  const events = [];
  const player = new env.Flowshot(env.container, {
    title: "Demo for {{company}}",
    variables: { company: "DefaultCo", role: "Admin" },
    steps: [
      {
        type: "card",
        title: "Hi {{name}}",
        subtitle: "Company {{company}}, role {{role}}, missing {{missing|Fallback text}}.",
        buttons: [{ text: "Open {{company}}", goTo: 1 }]
      },
      {
        image: "shots/01.png",
        caption: "Welcome, {{name}} at {{company}}.",
        cta: { text: "Visit {{missing|site}}", url: "https://example.com" }
      }
    ]
  }, {
    onEvent: (type, payload) => events.push({ type, payload })
  });

  assert.match(player.dom.root.getAttribute("aria-label"), /URLCo/);
  assert.match(collectText(player.dom.card), /Hi <img src=x onerror=alert\(1\)>/);
  assert.match(collectText(player.dom.card), /Company URLCo, role Admin, missing Fallback text/);
  assert.equal(findTag(player.dom.card, "img"), null);
  assert.deepEqual(Array.from(events[0].payload.variables.fromUrl), ["company", "name"]);
  assert.equal(JSON.stringify(events[0].payload).includes(unsafe), false);
  assert.equal(JSON.stringify(events[0].payload).includes("URLCo"), false);

  findButton(player.dom.card, "Open URLCo").click();
  assert.match(collectText(player.dom.caption), /Welcome, <img src=x onerror=alert\(1\)> at URLCo/);
  assert.equal(findTag(player.dom.caption, "img"), null);
  assert.equal(findTag(player.dom.caption, "a").textContent, "Visit site");
});

test("player disables invalid branch buttons without blanking the demo", async () => {
  const env = await loadPlayer();
  const events = [];
  const player = new env.Flowshot(env.container, {
    title: "Branch demo",
    steps: [
      {
        type: "card",
        title: "Choose",
        buttons: [
          { text: "Broken branch", goTo: "#missing" },
          { text: "Working branch", goTo: 1 }
        ]
      },
      { id: "done", image: "shots/01.png", caption: "Done" }
    ]
  }, {
    onEvent: (type, payload) => events.push({ type, payload })
  });

  assert.equal(findClass(env.container, "fs-fallback"), null);
  const broken = findButton(player.dom.card, "Broken branch");
  assert.equal(broken.hasAttribute("disabled"), true);
  broken.click();
  assert.equal(player.index, 0);
  assert.equal(events.some((event) => event.type === "branch_click" && event.payload.label === "Broken branch"), false);

  findButton(player.dom.card, "Working branch").click();
  assert.equal(player.index, 1);
  assert.match(collectText(player.dom.caption), /Done/);
});

test("player form step validates and emits lead_submit field names only", async () => {
  const env = await loadPlayer();
  const events = [];
  const player = new env.Flowshot(env.container, {
    steps: [{
      type: "form",
      title: "Lead form",
      fields: [
        { name: "name", label: "Name", type: "text", required: true },
        { name: "email", label: "Email", type: "email", required: true }
      ],
      submit: { text: "Send" }
    }]
  }, {
    onEvent: (type, payload) => events.push({ type, payload })
  });
  const form = findTag(player.dom.card, "form");
  form.dispatchEvent({ type: "submit", preventDefault() {} });
  assert.match(collectText(form), /Please complete: Name, Email/);
  assert.equal(findAll(form, (node) => node.tagName === "INPUT" && node.getAttribute("aria-invalid") === "true").length, 2);
  assert.equal(events.some((event) => event.type === "lead_submit"), false);

  const inputs = findAll(form, (node) => node.tagName === "INPUT");
  inputs[0].value = "Alex";
  inputs[1].value = "alex@example.com";
  form.dispatchEvent({ type: "submit", preventDefault() {} });
  const lead = events.find((event) => event.type === "lead_submit");
  assert.deepEqual(Array.from(lead.payload.fields), ["name", "email"]);
  assert.equal(Object.hasOwn(lead.payload, "email"), false);
  assert.equal(Object.hasOwn(lead.payload, "name"), false);
});

test("player announces current step and labels dots from step content", async () => {
  const env = await loadPlayer();
  const player = new env.Flowshot(env.container, {
    chapters: [{ id: "intro", title: "Intro", start: 0 }],
    steps: [
      { type: "card", title: "Choose a path", chapter: "intro" },
      { image: "shots/01.png", caption: "Paste the source URL", chapter: "intro" }
    ]
  });
  assert.match(player.dom.live.textContent, /Step 1 of 2/);
  assert.match(player.dom.live.textContent, /Choose a path/);
  assert.match(player.dom.live.textContent, /Chapter Intro/);
  assert.equal(player.dom.dots.children[1].getAttribute("aria-label"), "Go to step 2: Paste the source URL");
  player.goTo(1);
  assert.equal(player.dom.dots.children[1].getAttribute("aria-current"), "step");
});

test("player chapter menu exposes menu semantics and keyboard navigation", async () => {
  const env = await loadPlayer();
  const player = new env.Flowshot(env.container, {
    chapters: [
      { id: "intro", title: "Intro", start: 0 },
      { id: "setup", title: "Setup", start: 1 }
    ],
    steps: [
      { image: "shots/01.png", chapter: "intro" },
      { image: "shots/02.png", chapter: "setup" }
    ]
  });
  player._toggleChapterMenu();
  assert.equal(player.dom.chapterBtn.getAttribute("aria-expanded"), "true");
  assert.equal(player.dom.chapterMenu.getAttribute("role"), "menu");
  assert.equal(player.dom.chapterMenu.children[0].getAttribute("role"), "menuitem");
  assert.equal(env.document.activeElement, player.dom.chapterMenu.children[0]);
  player.dom.chapterMenu.dispatchEvent({ type: "keydown", key: "ArrowDown", preventDefault() {} });
  assert.equal(env.document.activeElement, player.dom.chapterMenu.children[1]);
  player.dom.chapterMenu.dispatchEvent({ type: "keydown", key: "Escape", preventDefault() {} });
  assert.equal(player.dom.chapterMenu.hasAttribute("hidden"), true);
  assert.equal(env.document.activeElement, player.dom.chapterBtn);
});

test("player applies brand theme presets and explicit accent overrides", async () => {
  const env = await loadPlayer();
  const player = new env.Flowshot(env.container, {
    theme: { preset: "aggregator", accent: "#111111" },
    steps: [{ image: "shots/01.png" }]
  });
  assert.equal(player.dom.root.style.getPropertyValue("--fs-accent"), "#111111");
  assert.equal(player.dom.root.style.getPropertyValue("--fs-accent-2"), "#E8836B");
  assert.equal(player.dom.root.style.getPropertyValue("--fs-surface"), "#FAF6F3");
  assert.equal(player.dom.root.style.getPropertyValue("--fs-text"), "#2D3B35");
  assert.equal(player.dom.root.style.getPropertyValue("--fs-radius"), "10px");
});

test("player includes UTM/referrer attribution and optional dataLayer events", async () => {
  const env = await loadPlayer({
    search: "?utm_source=google&utm_medium=cpc&utm_campaign=launch&ignored=1",
    referrer: "https://example.com/blog"
  });
  const events = [];
  new env.Flowshot(env.container, {
    title: "Attributed demo",
    analytics: { dataLayer: true },
    steps: [{ image: "shots/01.png" }]
  }, {
    onEvent: (type, payload) => events.push({ type, payload })
  });
  assert.equal(events[0].type, "ready");
  assert.deepEqual({ ...events[0].payload.attribution }, {
    utm_source: "google",
    utm_medium: "cpc",
    utm_campaign: "launch",
    referrer: "https://example.com/blog"
  });
  assert.equal(env.window.dataLayer[0].event, "flowshot_ready");
  assert.equal(env.window.dataLayer[0].flowshot.payload.attribution.utm_source, "google");
});

test("player can start from a deep-linked step id and reports metadata", async () => {
  const env = await loadPlayer();
  const events = [];
  const player = new env.Flowshot(env.container, {
    steps: [
      { id: "intro", image: "shots/01.png" },
      { id: "setup", image: "shots/02.png" }
    ]
  }, {
    initialStep: "setup",
    onEvent: (type, payload) => events.push({ type, payload })
  });
  assert.equal(player.index, 1);
  assert.equal(events[0].payload.deepLink.type, "step");
  assert.equal(events[0].payload.deepLink.id, "setup");
  assert.equal(events[0].payload.deepLink.index, 1);
  assert.equal(events.find((event) => event.type === "step_view").payload.id, "setup");
});

test("player script deep links are opt-in and never hijack host hashes by default", async () => {
  const env = await loadPlayer({ hash: "#flowshot-step-setup" });
  const player = new env.Flowshot(env.container, {
    steps: [
      { id: "intro", image: "shots/01.png" },
      { id: "setup", image: "shots/02.png" }
    ]
  });
  assert.equal(player.index, 0);
  assert.equal(env.window.location.hash, "#flowshot-step-setup");
});

test("player opt-in deep links read and write prefixed hashes", async () => {
  const env = await loadPlayer({ hash: "#flowshot-step-setup" });
  const player = new env.Flowshot(env.container, {
    steps: [
      { id: "intro", image: "shots/01.png" },
      { id: "setup", image: "shots/02.png" }
    ]
  }, {
    deepLink: "flowshot"
  });
  assert.equal(player.index, 1);
  assert.equal(env.window.location.hash, "#flowshot-step-setup");
  player.goTo(0);
  assert.equal(env.window.location.hash, "#flowshot-step-intro");
});

test("player progress persistence is off by default", async () => {
  const env = await loadPlayer();
  const player = new env.Flowshot(env.container, {
    title: "Progress demo",
    steps: [{ id: "intro", image: "shots/01.png" }, { id: "setup", image: "shots/02.png" }]
  }, { base: "demo.json" });
  player.goTo(1);
  assert.equal(env.window.localStorage.length, 0);
});

test("player opt-in progress persistence saves and offers resume without storing form values", async () => {
  const env = await loadPlayer();
  const demo = {
    title: "Progress demo",
    steps: [
      { id: "intro", image: "shots/01.png" },
      {
        id: "lead",
        type: "form",
        title: "Lead",
        fields: [{ name: "email", label: "Email", type: "email", required: true }]
      }
    ]
  };
  const first = new env.Flowshot(env.container, demo, { base: "demo.json", persistProgress: true });
  first.goTo(1);
  const stored = env.window.localStorage.getItem(first._persistKey);
  assert.match(stored, /"id":"lead"/);
  assert.equal(stored.includes("alex@example.com"), false);

  const secondContainer = env.document.createElement("div");
  const second = new env.Flowshot(secondContainer, demo, { base: "demo.json", persistProgress: true });
  assert.equal(second.index, 0);
  assert.equal(second.dom.resume.hasAttribute("hidden"), false);
  assert.match(second.dom.resumeText.textContent, /Resume from step 2/);
  second.dom.resumeBtn.click();
  assert.equal(second.index, 1);
  second.dom.restartBtn.click();
  assert.equal(env.window.localStorage.getItem(second._persistKey), null);
});

test("player progress persistence keys include step signature and reject out-of-range restores", async () => {
  const env = await loadPlayer();
  const firstDemo = {
    title: "Same title",
    steps: [
      { id: "first-intro", image: "shots/01.png" },
      { id: "first-done", image: "shots/02.png" }
    ]
  };
  const secondDemo = {
    title: "Same title",
    steps: [
      { id: "second-intro", image: "shots/a.png" },
      { id: "second-middle", image: "shots/b.png" },
      { id: "second-done", image: "shots/c.png" }
    ]
  };

  const first = new env.Flowshot(env.container, firstDemo, { base: "inline", persistProgress: true });
  first.goTo(1);
  assert.ok(env.window.localStorage.getItem(first._persistKey));

  const secondContainer = env.document.createElement("div");
  const second = new env.Flowshot(secondContainer, secondDemo, { base: "inline", persistProgress: true });
  assert.notEqual(second._persistKey, first._persistKey);
  assert.equal(second.dom.resume.hasAttribute("hidden"), true);

  env.window.localStorage.setItem(second._persistKey, JSON.stringify({ index: 99, id: "second-done" }));
  const thirdContainer = env.document.createElement("div");
  const third = new env.Flowshot(thirdContainer, secondDemo, { base: "inline", persistProgress: true });
  assert.equal(third.index, 0);
  assert.equal(third._resumeIndex, null);
  assert.equal(third.dom.resume.hasAttribute("hidden"), true);
});

test("player applies optional cursor zoom and spotlight focus styles", async () => {
  const env = await loadPlayer();
  const player = new env.Flowshot(env.container, {
    steps: [
      { image: "shots/01.png", focus: "cursor", hotspot: { x: 10, y: 20, w: 20, h: 10 } },
      { image: "shots/02.png", focus: "zoom", zoomLevel: 1.9, focusPoint: { x: 70, y: 30 }, hotspot: { x: 30, y: 40, w: 10, h: 10 } },
      { type: "card", title: "Dense screen", focus: "spotlight" }
    ]
  });
  assert.equal(player.dom.cursor.style.display, "block");
  assert.equal(player.dom.root.style.getPropertyValue("--fs-focus-x"), "20%");
  assert.equal(player.dom.root.style.getPropertyValue("--fs-focus-y"), "25%");
  player.goTo(1);
  assert.equal(player.dom.root.style.getPropertyValue("--fs-zoom"), "1.9");
  assert.equal(player.dom.root.style.getPropertyValue("--fs-focus-x"), "70%");
  assert.equal(player.dom.root.style.getPropertyValue("--fs-focus-y"), "30%");
  assert.doesNotMatch(player.dom.img.className, /is-focus-zoom/);
  assert.equal(player.dom.cursor.style.display, "none");
  player.goTo(2);
  assert.equal(player.dom.spotlight.style.display, "block");
  assert.equal(player.dom.root.style.getPropertyValue("--fs-zoom"), "1");
});

test("player renders annotation primitives in percent coordinates beside hotspots", async () => {
  const env = await loadPlayer();
  const player = new env.Flowshot(env.container, {
    steps: [{
      image: "shots/01.png",
      hotspot: { x: 60, y: 20, w: 10, h: 8 },
      annotations: [
        { type: "box", x: 12, y: 15, w: 22, h: 18, text: "Target", color: "#ff0055" },
        { type: "label", x: 40, y: 30, w: 20, h: 8, text: "Look here" },
        { type: "arrow", x: 35, y: 40, w: 18, h: 14 }
      ]
    }]
  });

  assert.equal(player.dom.hotspot.style.left, "60%");
  const box = findClass(player.dom.annotations, "fs-ann-box");
  const label = findClass(player.dom.annotations, "fs-ann-label");
  const arrow = findClass(player.dom.annotations, "fs-ann-arrow");
  assert.equal(box.style.left, "12%");
  assert.equal(box.style.top, "15%");
  assert.equal(box.style.width, "22%");
  assert.equal(box.style.height, "18%");
  assert.equal(box.style.getPropertyValue("--fs-ann-color"), "#ff0055");
  assert.equal(label.textContent, "Look here");
  assert.ok(findTag(arrow, "svg"));
});

test("player zoom transforms the shared stage inner so overlays stay tethered", async () => {
  const env = await loadPlayer();
  const player = new env.Flowshot(env.container, {
    steps: [{
      image: "shots/01.png",
      focus: "zoom",
      zoomLevel: 2,
      hotspot: { x: 50, y: 45, w: 10, h: 10 },
      annotations: [{ type: "box", x: 50, y: 45, w: 10, h: 10 }]
    }]
  });

  assert.equal(player.dom.img.parentNode, player.dom.stageInner);
  assert.equal(player.dom.hotspot.parentNode, player.dom.stageInner);
  assert.equal(player.dom.annotations.parentNode, player.dom.stageInner);
  assert.equal(player.dom.caption.parentNode, player.dom.stage);
  assert.equal(player.dom.root.style.getPropertyValue("--fs-zoom"), "2");
  assert.equal(player.dom.root.style.getPropertyValue("--fs-focus-x"), "55%");
  assert.equal(findClass(player.dom.annotations, "fs-ann-box").style.left, "50%");
});

test("player re-places captions on viewport changes and removes listeners on destroy", async () => {
  const env = await loadPlayer();
  const player = new env.Flowshot(env.container, {
    steps: [{ image: "shots/01.png", caption: "Caption", hotspot: { x: 95, y: 10, w: 4, h: 4 } }]
  });
  let placements = 0;
  player._placeCaption = () => { placements += 1; };

  env.window.dispatchEvent({ type: "resize" });
  await wait(100);
  assert.equal(placements, 1);

  player.destroy();
  env.window.dispatchEvent({ type: "orientationchange" });
  await wait(100);
  assert.equal(placements, 1);
});

test("player renders video caption tracks and transcript panel", async () => {
  const env = await loadPlayer();
  const player = new env.Flowshot(env.container, {
    steps: [{
      type: "video",
      video: {
        src: "media/demo.webm",
        tracks: [{ src: "captions/en.vtt", srclang: "en", label: "English", default: true }],
        transcript: "This short video shows the import finishing."
      },
      muted: true,
      controls: true
    }]
  }, { base: "http://example.test/demo/demo.json" });
  const track = findTag(player.dom.video, "track");
  assert.ok(track);
  assert.equal(track.getAttribute("kind"), "captions");
  assert.equal(track.getAttribute("src"), "http://example.test/demo/captions/en.vtt");
  assert.equal(track.getAttribute("srclang"), "en");
  assert.equal(track.getAttribute("label"), "English");
  assert.equal(track.hasAttribute("default"), true);
  assert.equal(player.dom.transcript.hasAttribute("hidden"), false);
  assert.match(player.dom.transcriptBody.textContent, /import finishing/);
});

async function loadPlayer(options = {}) {
  const document = new FakeDocument();
  document.referrer = options.referrer || "";
  const window = new FakeWindow(document, options.search || "", options.hash || "");
  const context = {
    console,
    document,
    window,
    navigator: {},
    module: { exports: {} },
    URL,
    URLSearchParams,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval
  };
  context.global = context;
  vm.createContext(context);
  const source = await readFile(new URL("../player/flowshot.js", import.meta.url), "utf8");
  vm.runInContext(source, context);
  return { Flowshot: context.module.exports, container: document.createElement("div"), document, window };
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function findButton(node, text) {
  return find(node, (child) => child.tagName === "BUTTON" && child.textContent === text);
}

function findTag(node, tag) {
  return find(node, (child) => child.tagName === tag.toUpperCase());
}

function findClass(node, className) {
  return find(node, (child) => (child.className || "").split(/\s+/).includes(className));
}

function collectText(node) {
  return [node.textContent, ...(node.children || []).map(collectText)].join("");
}

function find(node, predicate) {
  if (predicate(node)) return node;
  for (const child of node.children || []) {
    const found = find(child, predicate);
    if (found) return found;
  }
  return null;
}

function findAll(node, predicate, found = []) {
  if (predicate(node)) found.push(node);
  for (const child of node.children || []) findAll(child, predicate, found);
  return found;
}

class FakeWindow {
  constructor(document, search, hash) {
    this.document = document;
    this.listeners = {};
    this.location = { search, hash };
    this.history = {
      replaceState: (_state, _title, url) => {
        if (String(url).startsWith("#")) this.location.hash = String(url);
      }
    };
    this.localStorage = new FakeStorage();
  }
  addEventListener(type, fn) {
    (this.listeners[type] ||= []).push(fn);
  }
  removeEventListener(type, fn) {
    this.listeners[type] = (this.listeners[type] || []).filter((item) => item !== fn);
  }
  dispatchEvent(event) {
    (this.listeners[event.type] || []).forEach((fn) => fn(event));
  }
  matchMedia() {
    return { matches: false };
  }
  open() {}
}

class FakeStorage {
  constructor() {
    this.items = {};
  }
  get length() {
    return Object.keys(this.items).length;
  }
  getItem(key) {
    return Object.prototype.hasOwnProperty.call(this.items, key) ? this.items[key] : null;
  }
  setItem(key, value) {
    this.items[key] = String(value);
  }
  removeItem(key) {
    delete this.items[key];
  }
}

class FakeDocument {
  constructor() {
    this.baseURI = "http://example.test/demo/";
    this.readyState = "loading";
    this.visibilityState = "visible";
    this.listeners = {};
    this.activeElement = null;
    this.head = this.createElement("head");
    this.documentElement = this.createElement("html");
  }
  createElement(tag) {
    return new FakeElement(tag, this);
  }
  createTextNode(text) {
    const node = new FakeElement("#text", this);
    node.textContent = text;
    return node;
  }
  addEventListener(type, fn) {
    (this.listeners[type] ||= []).push(fn);
  }
  removeEventListener(type, fn) {
    this.listeners[type] = (this.listeners[type] || []).filter((item) => item !== fn);
  }
  dispatchEvent(event) {
    (this.listeners[event.type] || []).forEach((fn) => fn(event));
  }
}

class FakeElement {
  constructor(tag, document) {
    this.tagName = tag.toUpperCase();
    this.ownerDocument = document;
    this.children = [];
    this.parentNode = null;
    this.attributes = {};
    this.listeners = {};
    this.style = new FakeStyle();
    this.className = "";
    this.textContent = "";
    this.classList = {
      toggle: (name, force) => {
        const classes = new Set(this.className.split(/\s+/).filter(Boolean));
        if (force) classes.add(name);
        else classes.delete(name);
        this.className = Array.from(classes).join(" ");
      }
    };
  }
  setAttribute(name, value) {
    this.attributes[name] = String(value);
    if (name === "class") this.className = String(value);
  }
  getAttribute(name) {
    return this.attributes[name] ?? null;
  }
  hasAttribute(name) {
    return Object.prototype.hasOwnProperty.call(this.attributes, name);
  }
  removeAttribute(name) {
    delete this.attributes[name];
    if (name === "src") this.src = "";
  }
  appendChild(child) {
    child.parentNode = this;
    this.children.push(child);
    return child;
  }
  addEventListener(type, fn) {
    (this.listeners[type] ||= []).push(fn);
  }
  removeEventListener(type, fn) {
    this.listeners[type] = (this.listeners[type] || []).filter((item) => item !== fn);
  }
  dispatchEvent(event) {
    event.target ||= this;
    (this.listeners[event.type] || []).forEach((fn) => fn(event));
  }
  click() {
    this.dispatchEvent({ type: "click", target: this });
  }
  focus() {
    this.ownerDocument.activeElement = this;
  }
  closest(selector) {
    const tags = selector.split(",").map((item) => item.trim().toUpperCase());
    let node = this;
    while (node) {
      if (tags.includes(node.tagName)) return node;
      node = node.parentNode;
    }
    return null;
  }
  getBoundingClientRect() {
    return { width: 0, left: 0, right: 0 };
  }
  pause() {}
  load() {}
  play() {
    return Promise.resolve();
  }
}

class FakeStyle {
  constructor() {
    this.values = {};
  }
  setProperty(name, value) {
    this.values[name] = value;
  }
  getPropertyValue(name) {
    return this.values[name] || "";
  }
}
