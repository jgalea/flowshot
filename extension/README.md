# flowshot Capture extension

Manifest V3 Chrome extension for capturing click-through demos as one portable `.flowshot.json` file.

## Install unpacked

1. Open `chrome://extensions`.
2. Enable Developer mode.
3. Click Load unpacked.
4. Select this `extension/` directory.

## Usage

1. Open the app you want to capture in a normal tab.
2. Click the flowshot Capture extension icon.
3. Click Start capture.
4. Click through the app normally. Each click captures the visible tab screenshot plus the clicked element's bounding box as a normalized hotspot.
5. Use Capture clicks to pause/resume recording without ending the session.
6. Click Stop & export to download one `.flowshot.json` file with screenshots inlined as `data:image/png` URLs.
7. Open the export in `player/player.html?demo=...` or load it in the editor for caption/hotspot cleanup.

## Notes

- The content script briefly holds each click, asks the service worker to call `chrome.tabs.captureVisibleTab`, then replays the click. This keeps the screenshot aligned with the element the user clicked before the page changes.
- Hotspots are stored as `x`, `y`, `w`, and `h` percentages of the captured viewport, matching the player overlay coordinate space.
- Captions are privacy-safe placeholders from accessible labels, label text, titles, or visible element text. Password field values and form input values are not read.
- Rapid clicks are queued and throttled to avoid `captureVisibleTab` rate limits.

## Local checks

Run from the repo root:

```sh
node extension/test-utils.mjs
node extension/validate-sample.mjs
```

The first command unit-tests rect-to-hotspot conversion, caption extraction, and demo assembly. The second validates `extension/sample.flowshot.json` against the real `cli/schema.js` `validateDemo`.

## Manual browser test checklist

Because Chrome extension capture APIs require an installed extension and real user gestures, verify these manually:

1. Load the unpacked extension with no manifest errors.
2. Start capture on a simple multi-page app.
3. Click at least three controls, including a navigation link or button.
4. Stop & export and confirm the downloaded file has one `data:image/png...` image per step.
5. Run `node -e "import('./cli/schema.js').then(async ({validateDemo}) => { const fs = await import('node:fs/promises'); const demo = JSON.parse(await fs.readFile('PATH_TO_EXPORT.flowshot.json', 'utf8')); console.log(validateDemo(demo)); })"` from the repo root and confirm it prints `[]`.
6. Serve or place the export where `player/player.html?demo=PATH_TO_EXPORT.flowshot.json` can fetch it, then confirm screenshots and hotspots play in order.
