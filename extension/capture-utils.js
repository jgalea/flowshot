(function (root) {
  "use strict";

  var DEFAULT_CAPTION = "Click the highlighted area.";

  function clamp(value, min, max) {
    value = Number(value);
    if (!Number.isFinite(value)) return min;
    return Math.max(min, Math.min(max, value));
  }

  function roundPct(value) {
    return Math.round(value * 100) / 100;
  }

  function rectToHotspot(rect, viewport, padding) {
    rect = rect || {};
    viewport = viewport || {};
    padding = Number(padding || 0);
    var vw = Number(viewport.width);
    var vh = Number(viewport.height);
    if (!Number.isFinite(vw) || !Number.isFinite(vh) || vw <= 0 || vh <= 0) {
      return { x: 0, y: 0, w: 0, h: 0 };
    }
    var left = Number(rect.left != null ? rect.left : rect.x);
    var top = Number(rect.top != null ? rect.top : rect.y);
    var width = Number(rect.width);
    var height = Number(rect.height);
    if (!Number.isFinite(width) && Number.isFinite(rect.right) && Number.isFinite(left)) width = Number(rect.right) - left;
    if (!Number.isFinite(height) && Number.isFinite(rect.bottom) && Number.isFinite(top)) height = Number(rect.bottom) - top;
    if (!Number.isFinite(left)) left = 0;
    if (!Number.isFinite(top)) top = 0;
    if (!Number.isFinite(width)) width = 0;
    if (!Number.isFinite(height)) height = 0;

    var x1 = clamp(left - padding, 0, vw);
    var y1 = clamp(top - padding, 0, vh);
    var x2 = clamp(left + Math.max(0, width) + padding, 0, vw);
    var y2 = clamp(top + Math.max(0, height) + padding, 0, vh);
    if (x2 < x1) x2 = x1;
    if (y2 < y1) y2 = y1;

    return {
      x: roundPct(x1 / vw * 100),
      y: roundPct(y1 / vh * 100),
      w: roundPct((x2 - x1) / vw * 100),
      h: roundPct((y2 - y1) / vh * 100)
    };
  }

  function normalizeText(text) {
    return String(text || "").replace(/\s+/g, " ").trim();
  }

  function trimCaption(text, fallback) {
    text = normalizeText(text);
    if (!text) text = fallback || DEFAULT_CAPTION;
    return text.length > 92 ? text.slice(0, 89).trimEnd() + "..." : text;
  }

  function firstText(values) {
    for (var i = 0; i < values.length; i++) {
      var text = normalizeText(values[i]);
      if (text) return text;
    }
    return "";
  }

  function extractCaption(data) {
    data = data || {};
    var tag = String(data.tagName || "").toLowerCase();
    var isPassword = tag === "input" && String(data.type || "").toLowerCase() === "password";
    var label = firstText(data.labels || []);
    var text = firstText([
      data.ariaLabel,
      data.ariaLabelledBy,
      label,
      data.title,
      isPassword ? "" : data.innerText,
      isPassword ? "" : data.textContent
    ]);
    if (!text && isPassword) return "Password field";
    if (!text && data.role) text = String(data.role);
    if (!text && tag) text = tag;
    return trimCaption(text);
  }

  function assembleDemo(options) {
    options = options || {};
    var rawSteps = Array.isArray(options.steps) ? options.steps : [];
    var steps = rawSteps.map(function (step, index) {
      var next = {
        image: String(step.image || ""),
        hotspot: step.hotspot || null,
        caption: trimCaption(step.caption, "Step " + (index + 1))
      };
      if (step.id) next.id = String(step.id);
      return next;
    });
    var demo = {
      title: trimCaption(options.title, "Captured flowshot"),
      generator: "flowshot-extension",
      theme: {},
      chapters: [],
      steps: steps
    };
    if (options.size && Number(options.size.width) > 0 && Number(options.size.height) > 0) {
      demo.size = {
        width: Math.round(Number(options.size.width)),
        height: Math.round(Number(options.size.height))
      };
    }
    return demo;
  }

  root.FlowshotCaptureUtils = {
    rectToHotspot: rectToHotspot,
    extractCaption: extractCaption,
    assembleDemo: assembleDemo,
    trimCaption: trimCaption
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
