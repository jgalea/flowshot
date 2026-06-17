# flowshot Feature Ideas

This proposal is grounded in the current branch after the visual/E2E QA sweep: a static screenshot/video/card/form player, a JSON schema, a Playwright capture CLI, and a standalone browser editor. It intentionally excludes embed-specific distribution work.

## Prioritized Roadmap

| Rank | Idea | One-line value statement | Build cost | Quick win? | Risk / trap |
|---:|---|---|---:|---:|---|
| 1 | Accessibility pass for player controls | Make demos usable by keyboard and screen-reader users instead of only visually clickable. | M | Yes | Easy to do superficially; needs real focus order, visible focus, ARIA labels, card/menu semantics, form errors, and QA with VoiceOver/NVDA-style flows. |
| 2 | Deep-link to step/chapter via URL hash | Let support, docs, sales, and onboarding link directly to `#step-4` or `#chapter-setup`. | M | Yes | Must avoid breaking existing hash behavior on host pages; iframe player can own its hash, script embeds need an opt-in or prefixed hash scheme. |
| 3 | Export to GIF/MP4 | Produce non-interactive versions for email, social, docs, and Slack where JavaScript demos are not viable. | L | No | This can balloon into a rendering product; keep v1 to deterministic scripted playback with ffmpeg/Playwright screenshots, no timeline editor. |
| 4 | Image optimization pipeline | Generate WebP/AVIF plus responsive `srcset` from captures to reduce demo weight. | M | Yes | Player is dependency-free today; optimization belongs in CLI output, with PNG fallback and schema support for `sources`, not runtime conversion. |
| 5 | Hotspot/cursor/spotlight polish | Add cursor trails, click pulses, dimmed spotlight overlays, and zoom-to-target moments so demos feel closer to Arcade. | M | Yes | Motion can become cheesy or inaccessible; must respect reduced-motion and expose simple presets, not a mini animation suite. |
| 6 | Video captions and transcripts | Make video steps searchable, accessible, and useful without audio. | M | Yes | Native `<track>` is straightforward, but generating captions is scope creep; v1 should accept provided VTT/transcript files only. |
| 7 | Progress persistence | Resume a demo where a visitor left off and avoid making returning users replay the intro. | S | Yes | Persistence needs privacy-safe defaults and a reset affordance; use localStorage only when opted in. |
| 8 | Theming depth beyond presets | Let teams tune typography, radius, button style, caption placement, and card density without editing CSS. | M | Yes | Too many knobs make demos inconsistent; define a small token set and preserve brand presets as the happy path. |
| 9 | Editor parity and guardrails | Make the editor a safe authoring surface for every schema feature, not just touch-up after capture. | M | Yes | The editor already lagged behind schema form support once; add schema-driven validation/readback to avoid future drift. |
| 10 | SEO and no-script fallback package | Generate a readable HTML/text fallback with step titles, captions, transcript snippets, and image alt text. | M | Yes | For marketing pages this matters, but dumping all captions can create duplicate/thin content; make fallback editable and concise. |
| 11 | i18n and RTL support | Support translated UI labels and right-to-left demos for broader product docs and global customers. | M | No | Captured screenshots may still be LTR unless the app is localized; player chrome can support RTL, but demo content localization needs workflow choices. |
| 12 | Better analytics taxonomy | Add stable step IDs, branch path summaries, dwell time, restart rate, and form-abandon events. | M | Yes | Analytics can get invasive fast; keep payloads metadata-only and never include form values or screenshot content. |
| 13 | Branch-map / table-of-contents view | Help users understand non-linear demos and jump among paths without hunting through dots. | M | No | Useful for complex demos, noisy for simple ones; should appear only when branching/chapters cross a complexity threshold. |
| 14 | Capture recipes for product patterns | Provide reusable flow templates for common product moments like onboarding, import, settings, analytics, and moderation. | S | Yes | Templates rot when product UIs change; make them examples and docs, not promised one-click captures. |
| 15 | Visual regression fixtures for authored demos | Keep the current QA approach as a repeatable suite so player/editor changes do not silently break step types. | S | Yes | This is developer-facing, not user-facing; still high leverage because flowshot is mostly static rendering logic. |
| 16 | Offline demo bundle checker | Validate that every referenced image/video/poster/transcript exists and report total bundle weight. | S | Yes | Needs clear relative-path resolution matching the player; false positives would annoy users. |
| 17 | Alt text and semantic media metadata | Add per-step `alt`, `ariaLabel`, and optional long descriptions for screenshots. | S | Yes | Authors may leave it blank or write junk; editor should prompt contextually rather than require noisy fields everywhere. |
| 18 | Guided autoplay mode with pause/replay | Let demos run as narrated walkthroughs at trade shows or in product pages without manual clicking. | M | No | Autoplay currently exists but is basic; robust timing across video/form/branch steps is more than a timer. |
| 19 | Form integrations via webhook presets | Make form steps easier to wire to common endpoints while preserving static hosting. | M | No | This drifts toward CRM/product infrastructure; keep it webhook-only and avoid account/auth coupling in core. |
| 20 | Multi-demo library/index generator | Turn a folder of demos into a browsable catalog for docs, sales, and support teams. | M | No | Useful, but starts competing with docs/site tooling; should stay a static generated index, not a CMS. |

## Highest-Leverage Details

### 1. Accessibility Pass

Current player strengths: it already uses real buttons, native forms, a native video element, `aria-live` on cards, and reduced-motion handling for hotspot animation/video autoplay.

Gaps worth addressing:

- Make the root announce the current step, total count, and chapter in a polite live region.
- Give dot buttons meaningful labels based on step title/caption, not just "Go to step N".
- Make chapter menu semantics closer to a menu/listbox pattern, with Escape, arrow navigation, and focus return.
- Replace native form blocking ambiguity with explicit status text tied to invalid fields.
- Ensure caption CTAs, branch buttons, and Back/Next order make sense by keyboard.
- Add reduced-motion coverage for future cursor/zoom/spotlight effects.

Brand angle:

- WP RSS Aggregator demos may appear in docs and support contexts where accessibility matters for procurement and public docs.
- Spotlight demos are visual by nature, so keyboard and screen-reader fallbacks are especially important to avoid "Instagram demo equals inaccessible demo."

### 2. Deep-Linking

Recommended v1:

- Support `?step=3`, `?chapter=setup`, and iframe-local `#step-3` in `player/player.html`.
- For script embeds, add an opt-in option like `{ deepLink: "flowshot" }` that reads/writes `#flowshot-step-3` to avoid hijacking the host page.
- Emit analytics metadata when a session starts from a deep link.
- Editor should preview/copy a deep link for the selected step or chapter.

Why it matters:

- WP RSS Aggregator: link directly to "AI feed filtering", "feed source setup", or "template output" in support/docs.
- Spotlight: link directly to "connect Instagram", "moderation", "layout selection", or "embed feed" moments.

Trap:

- Branching means step indexes are less stable than chapter IDs. Encourage stable `id` fields on steps and chapters before promoting external links.

### 3. GIF/MP4 Export

Recommended v1:

- CLI command: `flowshot export-video demo.json --out demo.mp4 --format mp4|gif --width 1280`.
- Use Playwright to render the player at fixed size, step through a deterministic path, capture frames, and pipe to ffmpeg.
- For branches, export the default linear path first; later support `--path setup,finish` or named paths.
- Include captions and cursor/hotspot animation in the render.

Brand angle:

- WP RSS Aggregator can share "RSS to AI summary" clips in launch posts and newsletters.
- Spotlight can share short Instagram-feed customization clips on social and marketplace pages.

Trap:

- "Export every branch beautifully" is scope creep. Start with one deterministic path and document what it does.

### 4. Image Optimization

Recommended v1:

- CLI capture writes original PNG plus optimized WebP.
- Schema allows `image` as current string or future object: `{ "src": "shots/01.png", "webp": "shots/01.webp", "width": 1280, "height": 800 }`.
- Player renders `<picture>` or `srcset` where available, with PNG fallback.
- Add `flowshot optimize demo.json` for existing demos.

Trap:

- If optimization mutates file names unpredictably, users will hate it. Keep paths deterministic and report before/after bundle size.

### 5. Cursor, Zoom, and Spotlight Polish

Recommended v1:

- Add optional per-step `focus` style: `"hotspot"`, `"cursor"`, `"zoom"`, `"spotlight"`.
- Render a synthetic cursor moving toward the hotspot only when motion is allowed.
- Add spotlight dimming around the hotspot for dense screenshots.
- Let the editor toggle these per step.

Trap:

- Arcade-style polish is valuable, but the line between polished and noisy is thin. Presets should be restrained and brand-aware.

### 6. Video Captions / Transcripts

Recommended v1:

- Extend schema: `video.tracks: [{ "src": "captions/en.vtt", "srclang": "en", "label": "English", "default": true }]`.
- Optional `transcript` string/path for fallback and SEO output.
- Editor fields for caption file and transcript.
- QA should verify `<track>` presence and transcript fallback.

Trap:

- Automatic transcription is tempting but not core. Accept files first; generation can be a plugin or separate CLI later.

### 7. Progress Persistence

Recommended v1:

- Option: `persistProgress: true` or `data-persist-progress`.
- Storage key uses demo URL/title hash so different demos do not collide.
- Resume banner: "Resume from step 4" plus "Restart".
- Do not persist form field values.

Trap:

- Silent resume can confuse users landing from a campaign or support link. Ask before resuming unless the embed opts into automatic resume.

## Scope-Creep Watchlist

These ideas are useful, but should be treated carefully:

- AI voiceover generation: attractive for demos, but moves flowshot toward hosted-tool territory and requires provider/account decisions.
- Full timeline editor: valuable for GIF/MP4 export, but much larger than the current simple editor.
- DOM-captured editable text: hosted tools do this, but flowshot's core model is static screenshots; changing this would alter the product identity.
- Built-in CRM integrations: form steps should stay webhook-first unless a separate integration layer exists.
- Multi-user cloud library: directly conflicts with the self-hosted, static-output positioning.
- Per-product analytics dashboard: useful, but probably belongs outside core; emit clean events and let users connect their analytics stack.

## Suggested Implementation Order

1. Accessibility pass, stable step IDs, and better editor/schema guardrails.
2. Deep-linking and progress persistence.
3. Image optimization and offline bundle checker.
4. Cursor/spotlight polish with reduced-motion protections.
5. Video captions/transcripts and SEO/no-script fallback generation.
6. GIF/MP4 export once the visual language is stable.

This order improves the current product without pulling it away from its core promise: static, owned, self-hosted interactive demos that feel good enough for marketing and reliable enough for docs/support.
