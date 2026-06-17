(function () {
  "use strict";

  var utils = globalThis.FlowshotCaptureUtils;
  var captureEnabled = false;
  var replaying = false;
  var badge = null;

  chrome.runtime.onMessage.addListener(function (message, _sender, sendResponse) {
    if (!message || message.type !== "FLOWSHOT_SET_CAPTURE") return;
    captureEnabled = !!message.enabled;
    renderBadge();
    sendResponse({ ok: true, enabled: captureEnabled });
  });

  document.addEventListener("click", function (event) {
    if (!captureEnabled || replaying || event.defaultPrevented) return;
    if (!chrome.runtime || !chrome.runtime.id) return;

    var actionTarget = closestActionTarget(event.target);
    var rect = safeRect(actionTarget);
    var payload = {
      rect: rect,
      viewport: { width: window.innerWidth, height: window.innerHeight },
      captionData: describeElement(actionTarget),
      url: location.href,
      title: document.title || location.hostname || "Captured flowshot"
    };

    event.preventDefault();
    event.stopImmediatePropagation();

    setBadgeVisible(false);
    chrome.runtime.sendMessage({ type: "FLOWSHOT_RECORD_CLICK", payload: payload }, function () {
      replayClick(actionTarget);
      setBadgeVisible(true);
    });
  }, true);

  function closestActionTarget(target) {
    if (!target || target.nodeType !== 1) return document.body;
    return target.closest("a,button,input,select,textarea,label,summary,[role='button'],[role='link'],[onclick]") || target;
  }

  function safeRect(element) {
    var rect = element && element.getBoundingClientRect ? element.getBoundingClientRect() : { left: 0, top: 0, width: 0, height: 0 };
    return {
      left: rect.left,
      top: rect.top,
      width: rect.width,
      height: rect.height
    };
  }

  function describeElement(element) {
    var labelledBy = "";
    var labelledById = element && element.getAttribute ? element.getAttribute("aria-labelledby") : "";
    if (labelledById) {
      labelledBy = labelledById.split(/\s+/).map(function (id) {
        var node = document.getElementById(id);
        return node ? node.textContent : "";
      }).join(" ");
    }
    return {
      tagName: element && element.tagName ? element.tagName : "",
      role: element && element.getAttribute ? element.getAttribute("role") || "" : "",
      type: element && element.getAttribute ? element.getAttribute("type") || "" : "",
      ariaLabel: element && element.getAttribute ? element.getAttribute("aria-label") || "" : "",
      ariaLabelledBy: labelledBy,
      title: element && element.getAttribute ? element.getAttribute("title") || "" : "",
      labels: collectLabels(element),
      innerText: element && typeof element.innerText === "string" ? element.innerText : "",
      textContent: element && typeof element.textContent === "string" ? element.textContent : ""
    };
  }

  function collectLabels(element) {
    var labels = [];
    if (!element) return labels;
    if (element.labels) {
      for (var i = 0; i < element.labels.length; i++) labels.push(element.labels[i].textContent || "");
    }
    if (!labels.length && element.id) {
      var explicit = document.querySelector("label[for='" + cssEscape(element.id) + "']");
      if (explicit) labels.push(explicit.textContent || "");
    }
    var parent = element.closest ? element.closest("label") : null;
    if (parent) labels.push(parent.textContent || "");
    return labels;
  }

  function cssEscape(value) {
    if (window.CSS && CSS.escape) return CSS.escape(value);
    return String(value).replace(/['\\]/g, "\\$&");
  }

  function replayClick(element) {
    replaying = true;
    try {
      if (element && typeof element.click === "function") element.click();
    } finally {
      setTimeout(function () { replaying = false; }, 0);
    }
  }

  function renderBadge() {
    if (!captureEnabled) {
      if (badge) badge.remove();
      badge = null;
      return;
    }
    if (badge) return;
    badge = document.createElement("div");
    badge.textContent = "flowshot capture";
    badge.style.cssText = [
      "position:fixed",
      "z-index:2147483647",
      "right:12px",
      "bottom:12px",
      "padding:7px 10px",
      "border-radius:8px",
      "background:#111827",
      "color:#fff",
      "font:700 12px -apple-system,BlinkMacSystemFont,Segoe UI,sans-serif",
      "box-shadow:0 8px 24px rgba(15,23,42,.28)",
      "pointer-events:none"
    ].join(";");
    document.documentElement.appendChild(badge);
  }

  function setBadgeVisible(visible) {
    if (badge) badge.style.display = visible && captureEnabled ? "block" : "none";
  }
})();
