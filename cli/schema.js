// Lightweight, dependency-free validation for flow files (capture input) and
// demo documents (player output). Each validator returns an array of error
// strings; an empty array means valid.

const ACTION_KEYS = ["goto", "click", "hover", "fill", "press", "waitFor"];

export function validateFlow(flow) {
  const errors = [];
  if (!flow || typeof flow !== "object") return ["flow must be an object"];
  if (flow.baseUrl != null && typeof flow.baseUrl !== "string") errors.push("baseUrl must be a string");
  if (flow.viewport) {
    if (!isPosInt(flow.viewport.width) || !isPosInt(flow.viewport.height)) {
      errors.push("viewport must have positive integer width and height");
    }
  }
  if (!Array.isArray(flow.steps) || flow.steps.length === 0) {
    errors.push("flow.steps must be a non-empty array");
    return errors;
  }
  flow.steps.forEach((step, i) => {
    const at = `steps[${i}]`;
    if (!step || typeof step !== "object") { errors.push(`${at} must be an object`); return; }
    const hasAction = ACTION_KEYS.some((k) => step[k] != null);
    if (!hasAction && !step.caption && !step.cta) {
      errors.push(`${at} has no action and no caption — nothing to capture`);
    }
    if (step.click != null && typeof step.click !== "string") errors.push(`${at}.click must be a selector string`);
    if (step.hover != null && typeof step.hover !== "string") errors.push(`${at}.hover must be a selector string`);
    if (step.goto != null && typeof step.goto !== "string") errors.push(`${at}.goto must be a string`);
    if (step.fill != null) {
      if (typeof step.fill !== "object" || typeof step.fill.selector !== "string" || typeof step.fill.text !== "string") {
        errors.push(`${at}.fill must be { selector, text }`);
      }
    }
    if (step.cta != null) {
      if (typeof step.cta !== "object" || typeof step.cta.url !== "string") errors.push(`${at}.cta must be { text, url }`);
    }
  });
  return errors;
}

export function validateDemo(demo) {
  const errors = [];
  if (!demo || typeof demo !== "object") return ["demo must be an object"];
  if (!Array.isArray(demo.steps) || demo.steps.length === 0) {
    errors.push("demo.steps must be a non-empty array");
    return errors;
  }
  if (demo.size && (!isPosInt(demo.size.width) || !isPosInt(demo.size.height))) {
    errors.push("size must have positive integer width and height");
  }
  demo.steps.forEach((step, i) => {
    const at = `steps[${i}]`;
    if (typeof step.image !== "string" || !step.image) errors.push(`${at}.image is required`);
    if (step.hotspot != null) {
      const h = step.hotspot;
      ["x", "y", "w", "h"].forEach((k) => {
        if (typeof h[k] !== "number" || h[k] < 0 || h[k] > 100) errors.push(`${at}.hotspot.${k} must be a number in [0,100]`);
      });
    }
    if (step.cta != null && (typeof step.cta !== "object" || typeof step.cta.url !== "string")) {
      errors.push(`${at}.cta must be { text, url }`);
    }
  });
  return errors;
}

function isPosInt(n) {
  return typeof n === "number" && Number.isFinite(n) && n > 0 && Math.floor(n) === n;
}
