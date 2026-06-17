(function () {
  "use strict";

  var count = document.getElementById("count");
  var start = document.getElementById("start");
  var stop = document.getElementById("stop");
  var enabled = document.getElementById("enabled");
  var status = document.getElementById("status");
  var poll = null;

  start.addEventListener("click", function () {
    send("FLOWSHOT_START").then(function (res) {
      if (!res.ok) return setStatus(res.error || "Could not start capture.");
      setStatus("Capture is on. Click through the page normally.");
      renderStatus(res);
      startPolling();
    });
  });

  enabled.addEventListener("change", function () {
    send("FLOWSHOT_SET_ENABLED", { enabled: enabled.checked }).then(function (res) {
      if (!res.ok) return setStatus(res.error || "No active capture session.");
      renderStatus(res);
      setStatus(enabled.checked ? "Capture resumed." : "Capture paused.");
    });
  });

  stop.addEventListener("click", function () {
    stop.disabled = true;
    setStatus("Finishing queued captures...");
    send("FLOWSHOT_STOP_EXPORT").then(function (res) {
      if (!res.ok) {
        setStatus(res.error || "Could not export.");
        refresh();
        return;
      }
      downloadJson(res.filename || "flowshot-capture.flowshot.json", res.json);
      setStatus("Downloaded " + (res.count || 0) + " steps.");
      refresh();
    });
  });

  function send(type, payload) {
    payload = payload || {};
    payload.type = type;
    return chrome.runtime.sendMessage(payload).catch(function (error) {
      return { ok: false, error: error && error.message ? error.message : String(error) };
    });
  }

  function refresh() {
    send("FLOWSHOT_STATUS").then(renderStatus);
  }

  function renderStatus(res) {
    res = res || {};
    count.textContent = String(res.count || 0);
    start.disabled = !!res.active;
    stop.disabled = !res.active;
    enabled.disabled = !res.active;
    enabled.checked = res.active ? !!res.enabled : true;
    if (!res.active && !status.textContent) setStatus("Open the app tab, then start capture.");
  }

  function setStatus(text) {
    status.textContent = text || "";
  }

  function startPolling() {
    if (poll) clearInterval(poll);
    poll = setInterval(refresh, 600);
  }

  function downloadJson(filename, json) {
    var blob = new Blob([json || "{}\n"], { type: "application/json" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  refresh();
  startPolling();
})();
