// Lightweight, dependency-free validation for flow files (capture input) and
// demo documents (player output). Each validator returns an array of error
// strings; an empty array means valid.

const ACTION_KEYS = ["goto", "click", "hover", "fill", "press", "waitFor"];
const STEP_TYPES = ["shot", "card", "video", "form"];
const BLURS = ["none", "light", "medium", "heavy"];
const FOCUS_STYLES = ["hotspot", "cursor", "zoom", "spotlight"];

export function isDemoDocument(doc) {
  if (!doc || typeof doc !== "object" || !Array.isArray(doc.steps)) return false;
  if (doc.generator === "flowshot" || doc.size != null || doc.theme != null || doc.analytics != null || doc.chapters != null) return true;
  return doc.steps.some((step) => {
    if (!step || typeof step !== "object") return false;
    if (typeof step.image === "string" || step.hotspot != null) return true;
    if (step.type === "video" || step.type === "form") return true;
    if (step.type === "card") return !ACTION_KEYS.some((key) => step[key] != null);
    return false;
  });
}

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
  validateStepIds(flow, errors);
  validateChapters(flow, flow.steps.length, errors);
  flow.steps.forEach((step, i) => {
    const at = `steps[${i}]`;
    if (!step || typeof step !== "object") { errors.push(`${at} must be an object`); return; }
    validateStepType(step, at, errors);
    validateFocusOptions(step, at, errors);
    if (step.type === "card") {
      validateCardStep(step, at, errors, flow);
      validateChapterRef(flow, step, at, errors);
      return;
    }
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
    validateChapterRef(flow, step, at, errors);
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
  validateStepIds(demo, errors);
  if (demo.size && (!isPosInt(demo.size.width) || !isPosInt(demo.size.height))) {
    errors.push("size must have positive integer width and height");
  }
  if (demo.description != null && typeof demo.description !== "string") errors.push("description must be a string");
  if (demo.poster != null && typeof demo.poster !== "string") errors.push("poster must be a string");
  if (demo.analytics != null) {
    if (typeof demo.analytics !== "object") errors.push("analytics must be an object");
    else {
      if (demo.analytics.beacon != null && typeof demo.analytics.beacon !== "string") errors.push("analytics.beacon must be a string");
      if (demo.analytics.dataLayer != null && typeof demo.analytics.dataLayer !== "boolean") errors.push("analytics.dataLayer must be a boolean");
    }
  }
  if (demo.variables != null) {
    if (!demo.variables || typeof demo.variables !== "object" || Array.isArray(demo.variables)) {
      errors.push("variables must be an object");
    } else {
      Object.entries(demo.variables).forEach(([key, value]) => {
        if (typeof value !== "string" && typeof value !== "number" && typeof value !== "boolean") {
          errors.push(`variables.${key} must be a string, number, or boolean`);
        }
      });
    }
  }
  validateChapters(demo, demo.steps.length, errors);
  demo.steps.forEach((step, i) => {
    const at = `steps[${i}]`;
    if (!step || typeof step !== "object") { errors.push(`${at} must be an object`); return; }
    validateStepType(step, at, errors);
    validateFocusOptions(step, at, errors);
    if (step.type === "card") {
      validateCardStep(step, at, errors, demo);
      validateAnnotations(step, at, errors);
      validateChapterRef(demo, step, at, errors);
      return;
    }
    if (step.type === "video") {
      validateVideoStep(step, at, errors);
      validateMediaOverlays(step, at, errors);
      validateAnnotations(step, at, errors);
      validateChapterRef(demo, step, at, errors);
      return;
    }
    if (step.type === "form") {
      validateFormStep(step, at, errors);
      validateAnnotations(step, at, errors);
      validateChapterRef(demo, step, at, errors);
      return;
    }
    if (typeof step.image !== "string" || !step.image) errors.push(`${at}.image is required`);
    validateMediaOverlays(step, at, errors);
    validateAnnotations(step, at, errors);
    validateChapterRef(demo, step, at, errors);
  });
  return errors;
}

function validateStepType(step, at, errors) {
  if (step.type != null && !STEP_TYPES.includes(step.type)) {
    errors.push(`${at}.type must be "shot", "card", "video", or "form"`);
  }
  if (step.id != null && (typeof step.id !== "string" || !validId(step.id))) {
    errors.push(`${at}.id must be a non-empty slug using letters, numbers, underscores, or hyphens`);
  }
  if (step.focus != null && !FOCUS_STYLES.includes(step.focus)) {
    errors.push(`${at}.focus must be one of: ${FOCUS_STYLES.join(", ")}`);
  }
}

function validateStepIds(doc, errors) {
  const seen = new Set();
  doc.steps.forEach((step, i) => {
    if (!step || typeof step !== "object" || step.id == null || typeof step.id !== "string") return;
    if (seen.has(step.id)) errors.push(`steps[${i}].id must be unique`);
    else seen.add(step.id);
  });
}

function validateCardStep(step, at, errors, doc) {
  if (typeof step.title !== "string" || !step.title) errors.push(`${at}.title is required for card steps`);
  if (step.subtitle != null && typeof step.subtitle !== "string") errors.push(`${at}.subtitle must be a string`);
  if (step.background != null && (typeof step.background !== "string" || !step.background)) errors.push(`${at}.background must be a non-empty string`);
  if (step.logo != null && (typeof step.logo !== "string" || !step.logo)) errors.push(`${at}.logo must be a non-empty string`);
  if (step.logoAlt != null && typeof step.logoAlt !== "string") errors.push(`${at}.logoAlt must be a string`);
  if (step.blur != null && !BLURS.includes(step.blur)) errors.push(`${at}.blur must be one of: ${BLURS.join(", ")}`);
  if (step.buttons != null) {
    if (!Array.isArray(step.buttons)) {
      errors.push(`${at}.buttons must be an array`);
      return;
    }
    step.buttons.forEach((button, i) => {
      const btnAt = `${at}.buttons[${i}]`;
      if (!button || typeof button !== "object") { errors.push(`${btnAt} must be an object`); return; }
      if (typeof button.text !== "string" || !button.text) errors.push(`${btnAt}.text is required`);
      const targetError = validateGoToTarget(button.goTo, doc);
      if (targetError) errors.push(`${btnAt}.goTo ${targetError}`);
    });
  }
}

function validateVideoStep(step, at, errors) {
  if (!step.video || typeof step.video !== "object") {
    errors.push(`${at}.video must be { src, poster }`);
  } else {
    if (typeof step.video.src !== "string" || !step.video.src) errors.push(`${at}.video.src is required`);
    if (step.video.poster != null && typeof step.video.poster !== "string") errors.push(`${at}.video.poster must be a string`);
    if (step.video.transcript != null && typeof step.video.transcript !== "string") errors.push(`${at}.video.transcript must be a string`);
    if (step.video.tracks != null) {
      if (!Array.isArray(step.video.tracks)) {
        errors.push(`${at}.video.tracks must be an array`);
      } else {
        step.video.tracks.forEach((track, i) => {
          const trackAt = `${at}.video.tracks[${i}]`;
          if (!track || typeof track !== "object") { errors.push(`${trackAt} must be an object`); return; }
          if (typeof track.src !== "string" || !track.src) errors.push(`${trackAt}.src is required`);
          if (typeof track.srclang !== "string" || !track.srclang) errors.push(`${trackAt}.srclang is required`);
          if (typeof track.label !== "string" || !track.label) errors.push(`${trackAt}.label is required`);
          if (track.default != null && typeof track.default !== "boolean") errors.push(`${trackAt}.default must be a boolean`);
        });
      }
    }
  }
  ["autoplay", "muted", "loop", "controls", "advanceOnEnd"].forEach((key) => {
    if (step[key] != null && typeof step[key] !== "boolean") errors.push(`${at}.${key} must be a boolean`);
  });
}

function validateFormStep(step, at, errors) {
  if (typeof step.title !== "string" || !step.title) errors.push(`${at}.title is required for form steps`);
  if (step.subtitle != null && typeof step.subtitle !== "string") errors.push(`${at}.subtitle must be a string`);
  if (!Array.isArray(step.fields) || step.fields.length === 0) {
    errors.push(`${at}.fields must be a non-empty array`);
  } else {
    step.fields.forEach((field, i) => {
      const fieldAt = `${at}.fields[${i}]`;
      if (!field || typeof field !== "object") { errors.push(`${fieldAt} must be an object`); return; }
      if (typeof field.name !== "string" || !field.name) errors.push(`${fieldAt}.name is required`);
      if (typeof field.label !== "string" || !field.label) errors.push(`${fieldAt}.label is required`);
      if (field.type !== "text" && field.type !== "email") errors.push(`${fieldAt}.type must be "text" or "email"`);
      if (field.required != null && typeof field.required !== "boolean") errors.push(`${fieldAt}.required must be a boolean`);
    });
  }
  if (step.submit != null) {
    if (typeof step.submit !== "object") {
      errors.push(`${at}.submit must be { text, action }`);
    } else {
      if (step.submit.text != null && typeof step.submit.text !== "string") errors.push(`${at}.submit.text must be a string`);
      if (step.submit.action != null && typeof step.submit.action !== "string") errors.push(`${at}.submit.action must be a string`);
    }
  }
}

function validateMediaOverlays(step, at, errors) {
  if (step.hotspot != null) {
    const h = step.hotspot;
    ["x", "y", "w", "h"].forEach((k) => {
      if (typeof h[k] !== "number" || h[k] < 0 || h[k] > 100) errors.push(`${at}.hotspot.${k} must be a number in [0,100]`);
    });
  }
  if (step.cta != null && (typeof step.cta !== "object" || typeof step.cta.url !== "string")) {
    errors.push(`${at}.cta must be { text, url }`);
  }
}

function validateFocusOptions(step, at, errors) {
  if (step.zoomLevel != null && (typeof step.zoomLevel !== "number" || !Number.isFinite(step.zoomLevel) || step.zoomLevel < 1)) {
    errors.push(`${at}.zoomLevel must be a number >= 1`);
  }
  if (step.focusPoint != null) {
    if (!step.focusPoint || typeof step.focusPoint !== "object") {
      errors.push(`${at}.focusPoint must be { x, y }`);
      return;
    }
    ["x", "y"].forEach((k) => {
      if (typeof step.focusPoint[k] !== "number" || step.focusPoint[k] < 0 || step.focusPoint[k] > 100) {
        errors.push(`${at}.focusPoint.${k} must be a number in [0,100]`);
      }
    });
  }
}

function validateAnnotations(step, at, errors) {
  if (step.annotations == null) return;
  if (!Array.isArray(step.annotations)) {
    errors.push(`${at}.annotations must be an array`);
    return;
  }
  step.annotations.forEach((annotation, i) => {
    const annAt = `${at}.annotations[${i}]`;
    if (!annotation || typeof annotation !== "object") { errors.push(`${annAt} must be an object`); return; }
    if (annotation.type !== "box" && annotation.type !== "arrow" && annotation.type !== "label") {
      errors.push(`${annAt}.type must be "box", "arrow", or "label"`);
    }
    ["x", "y", "w", "h"].forEach((k) => {
      if (typeof annotation[k] !== "number" || annotation[k] < 0 || annotation[k] > 100) errors.push(`${annAt}.${k} must be a number in [0,100]`);
    });
    if (annotation.text != null && typeof annotation.text !== "string") errors.push(`${annAt}.text must be a string`);
    if (annotation.color != null && typeof annotation.color !== "string") errors.push(`${annAt}.color must be a string`);
  });
}

function validateChapters(doc, stepCount, errors) {
  if (doc.chapters == null) return;
  if (!Array.isArray(doc.chapters)) {
    errors.push("chapters must be an array");
    return;
  }
  const seen = new Set();
  doc.chapters.forEach((chapter, i) => {
    const at = `chapters[${i}]`;
    if (!chapter || typeof chapter !== "object") { errors.push(`${at} must be an object`); return; }
    if (typeof chapter.id !== "string" || !validId(chapter.id)) errors.push(`${at}.id must be a non-empty slug using letters, numbers, underscores, or hyphens`);
    else if (seen.has(chapter.id)) errors.push(`${at}.id must be unique`);
    else seen.add(chapter.id);
    if (typeof chapter.title !== "string" || !chapter.title) errors.push(`${at}.title is required`);
    if (!isIntInRange(chapter.start, 0, stepCount - 1)) errors.push(`${at}.start must be an in-range step index`);
  });
}

function validateChapterRef(doc, step, at, errors) {
  if (step.chapter == null) return;
  if (typeof step.chapter !== "string" || !step.chapter) {
    errors.push(`${at}.chapter must be a string`);
    return;
  }
  if (Array.isArray(doc.chapters) && !doc.chapters.some((chapter) => chapter && chapter.id === step.chapter)) {
    errors.push(`${at}.chapter must match a chapter id`);
  }
}

function validateGoToTarget(goTo, doc) {
  if (isNonNegInt(goTo)) {
    return Array.isArray(doc.steps) && goTo < doc.steps.length ? "" : "must reference an existing step";
  }
  if (typeof goTo !== "string") return "must be a step index, #chapterId, next, prev, restart, or http(s) URL";
  if (goTo === "next" || goTo === "prev" || goTo === "restart") return "";
  if (/^https?:\/\//i.test(goTo)) return "";
  if (/^#[A-Za-z0-9_-]+$/.test(goTo)) {
    const id = goTo.slice(1);
    return Array.isArray(doc.chapters) && doc.chapters.some((chapter) => chapter && chapter.id === id)
      ? ""
      : "must reference an existing chapter";
  }
  return "must be a step index, #chapterId, next, prev, restart, or http(s) URL";
}

function isPosInt(n) {
  return typeof n === "number" && Number.isFinite(n) && n > 0 && Math.floor(n) === n;
}

function isNonNegInt(n) {
  return typeof n === "number" && Number.isFinite(n) && n >= 0 && Math.floor(n) === n;
}

function isIntInRange(n, min, max) {
  return typeof n === "number" && Number.isFinite(n) && Math.floor(n) === n && n >= min && n <= max;
}

function validId(id) {
  return /^[A-Za-z0-9_-]+$/.test(id);
}
