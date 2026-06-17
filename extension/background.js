importScripts("capture-utils.js");

var utils = globalThis.FlowshotCaptureUtils;
var SESSION_KEY = "flowshotCaptureSession";
var MIN_CAPTURE_INTERVAL_MS = 700;
var captureQueue = Promise.resolve();
var lastCaptureAt = 0;

chrome.runtime.onMessage.addListener(function (message, sender, sendResponse) {
  if (!message || !message.type) return;
  if (message.type === "FLOWSHOT_START") {
    startCapture().then(sendResponse);
    return true;
  }
  if (message.type === "FLOWSHOT_SET_ENABLED") {
    setEnabled(!!message.enabled).then(sendResponse);
    return true;
  }
  if (message.type === "FLOWSHOT_STATUS") {
    getStatus().then(sendResponse);
    return true;
  }
  if (message.type === "FLOWSHOT_STOP_EXPORT") {
    stopAndExport().then(sendResponse);
    return true;
  }
  if (message.type === "FLOWSHOT_RECORD_CLICK") {
    captureQueue = captureQueue.then(function () {
      return recordClick(sender.tab, message.payload || {});
    }).then(sendResponse, function (error) {
      sendResponse({ ok: false, error: error && error.message ? error.message : String(error) });
    });
    return true;
  }
});

async function startCapture() {
  var tab = await activeTab();
  if (!tab || !tab.id || !tab.windowId) return { ok: false, error: "No active tab available." };
  var session = {
    active: true,
    captureEnabled: true,
    tabId: tab.id,
    windowId: tab.windowId,
    title: tab.title || "Captured flowshot",
    url: tab.url || "",
    startedAt: new Date().toISOString(),
    size: null,
    steps: []
  };
  await saveSession(session);
  await setTabCapture(tab.id, true);
  return statusFromSession(session);
}

async function setEnabled(enabled) {
  var session = await loadSession();
  if (!session || !session.active) return { ok: false, error: "No active capture session." };
  session.captureEnabled = enabled;
  await saveSession(session);
  await setTabCapture(session.tabId, enabled);
  return statusFromSession(session);
}

async function getStatus() {
  return statusFromSession(await loadSession());
}

async function stopAndExport() {
  await captureQueue.catch(function () {});
  var session = await loadSession();
  if (!session || !session.active) return { ok: false, error: "No active capture session." };
  if (!Array.isArray(session.steps) || !session.steps.length) return { ok: false, error: "Capture at least one click before exporting." };
  session.active = false;
  session.captureEnabled = false;
  await saveSession(session);
  await setTabCapture(session.tabId, false);
  var demo = utils.assembleDemo({
    title: session.title || "Captured flowshot",
    size: session.size,
    steps: session.steps || []
  });
  return {
    ok: true,
    count: demo.steps.length,
    filename: filenameForDemo(demo.title),
    json: JSON.stringify(demo, null, 2) + "\n"
  };
}

async function recordClick(tab, payload) {
  var session = await loadSession();
  if (!session || !session.active || !session.captureEnabled) return { ok: false, skipped: true };
  if (!tab || tab.id !== session.tabId) return { ok: false, skipped: true, error: "Click came from a different tab." };

  await throttleCapture();
  var image = await captureVisibleTab(session.windowId);
  var viewport = payload.viewport || {};
  var step = {
    image: image,
    hotspot: utils.rectToHotspot(payload.rect, viewport, 0),
    caption: utils.extractCaption(payload.captionData)
  };
  session.size = positiveSize(viewport) || session.size;
  session.title = session.title || payload.title || "Captured flowshot";
  session.steps = Array.isArray(session.steps) ? session.steps : [];
  session.steps.push(step);
  await saveSession(session);
  return { ok: true, count: session.steps.length };
}

function activeTab() {
  return chrome.tabs.query({ active: true, currentWindow: true }).then(function (tabs) { return tabs[0]; });
}

async function setTabCapture(tabId, enabled) {
  if (!tabId) return;
  try {
    await chrome.tabs.sendMessage(tabId, { type: "FLOWSHOT_SET_CAPTURE", enabled: enabled });
  } catch (_error) {
    try {
      await chrome.scripting.executeScript({ target: { tabId: tabId }, files: ["capture-utils.js", "content.js"] });
      await chrome.tabs.sendMessage(tabId, { type: "FLOWSHOT_SET_CAPTURE", enabled: enabled });
    } catch (_ignored) {}
  }
}

function captureVisibleTab(windowId) {
  return new Promise(function (resolve, reject) {
    chrome.tabs.captureVisibleTab(windowId, { format: "png" }, function (dataUrl) {
      var err = chrome.runtime.lastError;
      if (err) reject(new Error(err.message));
      else if (!dataUrl) reject(new Error("captureVisibleTab returned no image."));
      else resolve(dataUrl);
    });
  });
}

async function throttleCapture() {
  var elapsed = Date.now() - lastCaptureAt;
  if (elapsed < MIN_CAPTURE_INTERVAL_MS) await delay(MIN_CAPTURE_INTERVAL_MS - elapsed);
  lastCaptureAt = Date.now();
}

function delay(ms) {
  return new Promise(function (resolve) { setTimeout(resolve, ms); });
}

function loadSession() {
  return chrome.storage.session.get(SESSION_KEY).then(function (data) {
    return data && data[SESSION_KEY] ? data[SESSION_KEY] : null;
  });
}

function saveSession(session) {
  var data = {};
  data[SESSION_KEY] = session;
  return chrome.storage.session.set(data);
}

function statusFromSession(session) {
  if (!session) return { ok: true, active: false, enabled: false, count: 0 };
  return {
    ok: true,
    active: !!session.active,
    enabled: !!session.captureEnabled,
    count: Array.isArray(session.steps) ? session.steps.length : 0,
    title: session.title || ""
  };
}

function positiveSize(viewport) {
  var width = Number(viewport && viewport.width);
  var height = Number(viewport && viewport.height);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return null;
  return { width: Math.round(width), height: Math.round(height) };
}

function filenameForDemo(title) {
  var slug = String(title || "flowshot-capture").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "flowshot-capture";
  return slug + ".flowshot.json";
}
