# WP RSS Aggregator Demo Screenshot Manifest

These placeholder frames are intentionally labeled and must be replaced with real wp-env captures before publication. Keep the filenames unchanged so `demo.json` continues to work.

## Capture Standards

- Capture at 1280 x 800 or crop to that aspect ratio.
- Use clean demo data only: no customer names, no production domains, no unrelated notices.
- Keep one visible action target per action screenshot.
- Capture the UI state after any prerequisite setup, so each step shows only the next action.
- Preserve enough surrounding context for orientation, but frame action targets tightly enough for zoomed playback.

## Required Shots

### 01-outcome.png

- Step: Outcome-first hook card background.
- Screen: Front-end WordPress page using WP RSS Aggregator output.
- State: A polished "Industry Insights" or similar page with several imported article cards already visible.
- Highlight target: None. This is the value-first outcome backdrop.
- Must show: Content appears current, curated, and AI-improved; avoid admin chrome.

### 03-add-new-source.png

- Step: Click Add New to create the first feed source.
- Screen: WP Admin > RSS Aggregator > Feed Sources list.
- State: Clean list with plausible existing demo sources or empty state.
- Highlight target: The single "Add New" button in the Feed Sources header.
- Must show: RSS Aggregator admin navigation and the Feed Sources context.

### 04-paste-feed-url.png

- Step: Paste the RSS feed URL.
- Screen: Add/Edit Feed Source screen.
- State: Feed source title and RSS URL field visible, with a plausible publisher feed URL entered.
- Highlight target: The single feed URL field.
- Must show: URL field clearly enough that the viewer understands this starts the import.

### 05-validate-feed.png

- Step: Click Validate Feed.
- Screen: Add/Edit Feed Source screen after URL entry.
- State: Validation control visible near the URL/source settings.
- Highlight target: The single "Validate Feed" button or equivalent validation control.
- Must show: No errors except a clean success-ready state.

### 06-select-feed-to-post.png

- Step: Select Feed to Post automation.
- Screen: Feed Source settings panel where Feed to Post is available.
- State: Automation/import mode options visible.
- Highlight target: The single Feed to Post option, tab, toggle, or radio control.
- Must show: It is clear new feed items can become WordPress posts.

### 07-choose-post-rules.png

- Step: Choose post status and category.
- Screen: Feed to Post settings for the source.
- State: Post type, post status, taxonomy/category, and save/update controls visible.
- Highlight target: The single Save/Update control after settings are configured.
- Must show: Post status/category choices already set to plausible editorial values.

### 08-open-ai-settings.png

- Step: Open AI Settings.
- Screen: Source settings or plugin settings area with AI controls available.
- State: AI section entry point visible from the same workflow.
- Highlight target: The single AI Settings tab, menu item, or panel header.
- Must show: AI is part of the Aggregator workflow, not a disconnected external tool.

### 09-enable-ai-summaries.png

- Step: Enable summaries.
- Screen: AI Settings panel.
- State: Summary/rewrite controls visible, with a concise prompt or option labels.
- Highlight target: The single summaries toggle or enable checkbox.
- Must show: AI can summarize or rewrite imported content before display/publishing.

### 10-add-display-block.png

- Step: Add the Aggregator display block.
- Screen: WordPress block editor with the block inserter open.
- State: Search results show the WP RSS Aggregator display/block option.
- Highlight target: The single Aggregator display block result.
- Must show: The block is being added to a real page/post layout.

### 11-preview-live-display.png

- Step: Preview the final display.
- Screen: Front-end WordPress preview of the page containing the Aggregator display.
- State: Imported, AI-improved articles visible in a clean list or card layout.
- Highlight target: None required; the display itself is the payoff.
- Must show: The same outcome promised in step 1, now as the completed workflow.

## Notes For Replacement

- `02` is intentionally not used as a screenshot filename because step 2 is the chapter menu card over the outcome background.
- If the real UI uses different labels than these specs, keep the captions benefit-led and adjust hotspot coordinates in `demo.json`.
- Re-run `node cli/index.js validate examples/aggregator/demo.json` and a headless player smoke after replacing frames.
