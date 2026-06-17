<!-- humanize: off -->
# Social Share Card Specification
## FlowShot — OG + Twitter Cards Implementation Guide

**Sources verified June 2026.** Primary sources: ogp.me, X Developer Platform, LinkedIn Post Inspector docs, Slack/Discord developer docs, Apple TN3156, Polypane X overlay analysis (Oct 2023), OGFixer, env.dev/guides/opengraph.

---

## 1. The Canonical Tag Set

Emit every tag below in this order. The ordering matters for Slack (32KB parse limit — tags must appear before other content).

```html
<!-- ─── Core Open Graph (all platforms) ─── -->
<meta property="og:title"       content="…" />         <!-- REQUIRED -->
<meta property="og:description" content="…" />         <!-- REQUIRED* -->
<meta property="og:image"       content="https://…" /> <!-- REQUIRED -->
<meta property="og:url"         content="https://…" /> <!-- REQUIRED -->
<meta property="og:type"        content="website" />   <!-- recommended -->
<meta property="og:site_name"   content="…" />         <!-- recommended -->
<meta property="og:image:width"  content="1200" />     <!-- recommended — prevents layout shift -->
<meta property="og:image:height" content="630" />      <!-- recommended -->
<meta property="og:image:alt"   content="…" />         <!-- recommended for a11y + fallback text -->

<!-- ─── X / Twitter Cards ─── -->
<meta name="twitter:card"        content="summary_large_image" /> <!-- REQUIRED for large card -->
<meta name="twitter:site"        content="@handle" />            <!-- nice-to-have -->
<meta name="twitter:title"       content="…" />                  <!-- nice-to-have (falls back to og:title) -->
<meta name="twitter:description" content="…" />                  <!-- nice-to-have (falls back to og:description) -->
<meta name="twitter:image"       content="https://…" />          <!-- nice-to-have (falls back to og:image) -->
<meta name="twitter:image:alt"   content="…" />                  <!-- recommended -->
```

> **\*og:description** is technically optional per the OGP spec, but every platform displays it and omitting it produces bare-link previews on some clients.

### Priority / Fallback Chain

| What X/Twitter reads | Fallback order |
|---|---|
| Card image | `twitter:image` → `og:image` |
| Card title | `twitter:title` → `og:title` |
| Card description | `twitter:description` → `og:description` |
| Card type | `twitter:card` only — **no OG fallback for this tag** |

LinkedIn, Slack, Discord, Facebook, WhatsApp, iMessage all read only `og:*` tags — they ignore `twitter:*` entirely.

### Which Platforms Read Which Tags

| Platform | og:title | og:desc | og:image | twitter:card | twitter:* |
|---|---|---|---|---|---|
| Facebook | ✅ | ✅ | ✅ | ✗ | ✗ |
| LinkedIn | ✅ | ✅ | ✅ | ✗ | ✗ |
| X/Twitter | ✅ fallback | ✅ fallback | ✅ fallback | ✅ required | ✅ preferred |
| Slack | ✅ | ✅ | ✅ | ✗ | partial (label/data only) |
| Discord | ✅ | ✅ | ✅ | ✗ | ✗ |
| WhatsApp | ✅ | ✅ | ✅ | ✗ | ✗ |
| iMessage | ✅ | ✅ | ✅ | ✗ | ✗ |

---

## 2. Image Specifications

### The One Dimension to Use

**1200 × 630 px** — works on every platform listed above. Generate at this size as your single canonical output.

| Platform | Preferred | Aspect Ratio | Notes |
|---|---|---|---|
| Facebook | 1200 × 630 | 1.91:1 | Standard |
| LinkedIn | 1200 × 627 | 1.91:1 | 3px variance — 1200×630 renders fine |
| X/Twitter large | 1200 × 628–630 | 1.91:1 | Also accepts 1200×675 (16:9) |
| X/Twitter summary | 240 × 240+ | 1:1 | Only if card type = `summary` |
| Slack | 1200 × 630 | 1.91:1 | |
| Discord | 1200 × 630 | 1.91:1 | |
| WhatsApp | 1200 × 630 | 1.91:1 | 300px min for large preview |
| iMessage | 1200 × 630 | 1.91:1 | |

### Format

| Format | Support | Recommendation |
|---|---|---|
| **JPEG** | All platforms | Use for photos, gradients, complex imagery |
| **PNG** | All platforms | Use for text-heavy cards, logos, solid backgrounds |
| **WebP** | LinkedIn, Slack, Discord, WhatsApp — NOT Facebook | Avoid as primary format; Facebook still rejects it |
| GIF | Ignored by X and LinkedIn | Do not use |
| SVG | Unsupported everywhere | Do not use |

**Verdict: PNG for generated text/brand cards. JPEG for photo backgrounds. Never WebP as the sole format.**

### File Size

- **Hard ceiling:** 5 MB (X, LinkedIn, Facebook, Slack)
- **WhatsApp hard ceiling:** 600 KB — this is the binding constraint for cross-platform compatibility
- **Target:** under 500 KB (fast unfurl load; avoids the 5-second crawler timeout on Discord)
- **Ideal:** under 300 KB (Snap API guidance for generated cards)

### Safe Zone for Text / Logos in the Image

X's October 2023 update overlays the domain in the **bottom-left corner** of `summary_large_image` cards. The overlay is approximately 20px tall, 12px from the edge. Scale that to a standard 1200×630 card:

- **Bottom 120px (roughly 19%) of the image should be clear of important content.**
- Keep all critical text and logos in the central **1200 × 540 px** region.
- Horizontal safe margin: 40–60px from left/right edges to avoid platform-side rounding or crop.

**Text legibility at thumbnail sizes:** Cards are often rendered at ~400px wide. Use 60px+ (in the source 1200px image) for primary headline text. Test at 33% scale.

### Retina / Hi-DPI

Platforms that serve on retina displays (most mobile) do not require a 2× image — they scale the 1200×630 down. You do not need to generate a 2400×1260 asset. The 1200px source is already plenty.

---

## 3. Text / Character Limits

These are rendering limits — content beyond these lengths is truncated with ellipsis.

| Tag | Facebook | X/Twitter | LinkedIn | Slack | Discord |
|---|---|---|---|---|---|
| `og:title` | ~130 chars | ~70 chars (mobile ≈ 55) | ~100 chars | ~80 chars | ~80 chars |
| `og:description` | ~250 chars | ~200 chars | ~120 chars | ~150 chars | ~150 chars |

**Working rule:** Write title to 60 characters max and description to 120 characters max. Both will survive across all platforms without truncation.

### What Makes a Compelling Card Title / Description

- **Title:** Name the outcome or the tool, not the category. "Import RSS Feeds into WordPress in 3 Steps" beats "RSS Feed Tutorial."
- **Description:** Specifics beat generics. "Aggregates 50+ sources into one feed, auto-published to posts" beats "Powerful feed management."
- **Both** should work if the image text is skipped — some previews (especially iMessage collapsed state) show only title + domain.

---

## 4. X / Twitter Specifics in 2026

### What `summary_large_image` Renders

As of mid-2026:

- **Image:** full-width crop of the og:image/twitter:image, 1.91:1 ratio
- **Domain:** overlaid bottom-left of the image in a pill badge (changed Oct 2023, persists today)
- **Title:** shown below the image in the card body
- **Description:** shown below the title — **description still renders** on `summary_large_image`
- **@handle:** twitter:site handle shown as small attribution text — but X "does not expose this attribution reliably" per current docs; treat as unreliable

### Key Gotchas

1. **`twitter:card` is not optional.** Without it, X may default to `summary` (small thumbnail) or show no card at all, even if og:image is set. Always emit `twitter:card = summary_large_image` explicitly.

2. **Domain overlay covers bottom-left.** Anything important placed in the bottom ~19% of your image (bottom 120px on 630px tall card) may be obscured. This broke the BBC's bottom-left logo placement in 2023 and is still in effect.

3. **Cards not showing for new accounts.** X has an undocumented reputation threshold. New accounts or accounts with low engagement sometimes see cards suppressed in the timeline — the image loads in the expanded tweet view but not inline. No documented workaround. This is an X-side policy, not a tag problem.

4. **Stale cache.** X cache duration is officially undocumented. Stale previews can persist "for days." There is no self-serve cache invalidation tool (the old cards-dev.twitter.com Card Validator was deprecated in 2022 and has not been replaced officially). Use third-party validators (see section 5).

5. **Twitter Card Validator is gone.** Deprecated when Twitter became X in 2022. There is no official replacement. Use opengraph.xyz or socialrails.com/free-tools/x-tools/card-validator for preview testing.

6. **Image must be publicly accessible over HTTPS.** No redirects > 1 hop. No auth walls. X's crawler (Twitterbot) needs a clean HEAD + GET in under 5 seconds.

7. **JavaScript-rendered meta tags are invisible.** X's Twitterbot does not execute JavaScript. OG tags must be in the server-rendered HTML source.

---

## 5. Caching and Validation

### Cache Duration by Platform

| Platform | Cache | Force Refresh |
|---|---|---|
| Facebook | 24–72 hours | Facebook Sharing Debugger → "Scrape Again" |
| LinkedIn | ~7 days | LinkedIn Post Inspector → Inspect bumps cache; may still delay 7 days |
| X/Twitter | Undisclosed (days) | No official tool; try appending `?v=2` to URL |
| Slack | ~30 minutes | User-side: re-paste URL; global: Slack respects cache-control headers |
| Discord | 24+ hours (short vs others) | Append `?v=2` query param; Discord respects cache headers |
| WhatsApp | Short (minutes–hours) | Generally self-heals quickly |
| iMessage | Per-session | Clears when conversation reloaded |
| Telegram | Aggressive | Append `?v=2` to URL |

### Cache-Busting Strategy for Generated Images

Do **not** put timestamps in the image URL itself (breaks permanent link sharing). Instead:

1. Version image filenames: `share-card-v2.png` instead of `share-card.png?t=123`
2. Or use a stable URL and change the filename when the image changes
3. For URL cache-busting on the page: add `?v=2` to the page URL, run it through the debugger, then redirect back

### Current Validator Tools (2026)

| Tool | URL | Platforms Previewed |
|---|---|---|
| **Facebook Sharing Debugger** | developers.facebook.com/tools/debug | Facebook; also reliable for general OG parsing |
| **LinkedIn Post Inspector** | linkedin.com/post-inspector | LinkedIn |
| **opengraph.xyz** | opengraph.xyz | Facebook, X, LinkedIn, Discord, Slack (multi-preview) |
| **SocialRails X Validator** | socialrails.com/free-tools/x-tools/card-validator | X/Twitter card preview |
| **opengraphplus.com** | opengraphplus.com | Slack, LinkedIn, Discord per-platform |
| **tryunfurl.com** | tryunfurl.com | Multi-platform bulk check |

> Twitter's original Card Validator (cards-dev.twitter.com) is gone. Do not document or link it.

### Crawler User-Agents to Allowlist

If your app is behind auth, rate-limiting, or has aggressive bot-blocking:

| Crawler | User-Agent string |
|---|---|
| Facebook | `facebookexternalhit/1.1` |
| LinkedIn | `LinkedInBot/1.0` |
| X/Twitter | `Twitterbot/1.0` |
| Slack | `Slackbot-LinkExpanding 1.0` |
| Discord | `Discordbot/2.0` |
| WhatsApp | `WhatsApp/2.X` |
| iMessage | `Applebot` |

---

## 6. Generated OG Images — Design Spec

### What Looks Professional

A strong generated share card typically has:

1. **Brand color background** (solid or subtle gradient — avoid busy patterns that compete with text)
2. **Primary headline** — large (60px+ source size), bold, left-aligned or centered, max 40 characters, top or center of safe zone
3. **Supporting label or tagline** — smaller, secondary color
4. **Logo** — top-left or bottom-right, within safe zone margins (avoid bottom-left: X domain overlay lives there)
5. **Optionally:** category badge, decorative abstract shape, screenshot thumbnail

### Avoid These Amateur Mistakes

| Mistake | Why it hurts |
|---|---|
| Text too small (under 30px at 1200px) | Unreadable at thumbnail scale (~400px rendered) |
| Important content in bottom-left | X domain overlay will cover it |
| Full-bleed edge-to-edge text | Gets clipped by platform rounding/crop |
| Generic stock photos with no brand | Zero brand recognition when scrolling |
| Overloaded copy (5+ lines) | Cards are glanced at in < 2 seconds; one message only |
| Using WebP as sole format | Facebook will not display it |
| File size > 500 KB | WhatsApp may refuse; Discord unfurl timeout risk |
| Relative image URL (`/img/card.png`) | All platforms require absolute HTTPS URL |
| HTTP (non-TLS) image URL | Ignored or blocked by all major platforms |
| JavaScript-injected meta tags | Crawler bots do not execute JS |

### Baked-In Text vs. Meta Text — Which Approach

For a share-card generator targeting interactive demos (like FlowShot):

- **Bake the key message into the image.** On X, the title + description appear *below* the image — small, easy to scroll past. On iMessage (collapsed) only the image is visible. On LinkedIn mobile the description is often cut. The image is the one thing every platform shows, every time.
- Use `og:title` and `og:description` for the full-sentence copy that appears in card text areas.
- Do not duplicate the headline verbatim between image and meta title — use the image for the emotional hook ("See it in action") and meta text for the factual description ("FlowShot captures interactive product demos in one click").

### Recommended Generation Pipeline for FlowShot

1. **Canvas:** 1200 × 630 px
2. **Background:** brand color or dark neutral (80%+ of X users are in dark mode — test both)
3. **Content area (safe zone):** 60px margin all sides, bottom margin 120px (X overlay protection)
4. **Headline:** 60px bold, max 40 chars (one line preferred, two max)
5. **Sub-label:** 28px regular, secondary brand color
6. **Demo screenshot thumbnail:** right-side inset or center, aspect-preserved
7. **Logo:** top-left corner, 32–40px tall
8. **Output format:** PNG, target under 400 KB
9. **URL:** absolute HTTPS, stable filename (no query strings)

---

## 7. Per-Platform Checklist

### Facebook
- [ ] `og:title` ≤ 60 chars
- [ ] `og:description` ≤ 120 chars
- [ ] `og:image` absolute HTTPS JPEG or PNG, 1200×630
- [ ] `og:url` canonical URL
- [ ] `og:image:width` = 1200, `og:image:height` = 630
- [ ] Validate: developers.facebook.com/tools/debug

### LinkedIn
- [ ] Same `og:*` tags as Facebook — LinkedIn reads nothing else
- [ ] Image ≥ 1200×627 (1.91:1); under 5 MB
- [ ] `article:published_time` and `article:author` for articles (LinkedIn freshness signal)
- [ ] Validate: linkedin.com/post-inspector

### X / Twitter
- [ ] `twitter:card` = `summary_large_image` — mandatory, no OG fallback
- [ ] `twitter:image` set explicitly (do not rely solely on og:image fallback)
- [ ] Image bottom 120px clear of important content (domain overlay)
- [ ] `twitter:image:alt` for accessibility
- [ ] `twitter:site` with @handle
- [ ] Image publicly reachable over HTTPS, no JS required, no auth
- [ ] Validate: opengraph.xyz or socialrails.com card validator

### Slack
- [ ] OG tags in the first 32 KB of HTML — put `<meta>` tags before scripts, stylesheets, or large content
- [ ] Image JPEG/PNG under 5 MB
- [ ] HTTPS image URL
- [ ] Allow Slackbot-LinkExpanding user agent

### Discord
- [ ] Standard `og:*` tags
- [ ] Image served within 5-second timeout
- [ ] JS not required for tag rendering
- [ ] HTTPS image URL

### WhatsApp
- [ ] `og:image` under 600 KB (binding constraint)
- [ ] Image at least 300px wide for large preview (< 300px shows only a thumbnail beside text)
- [ ] JPEG, PNG, or WebP accepted
- [ ] `og:title` and `og:description` present

### iMessage
- [ ] Standard `og:*` tags
- [ ] HTTPS image URL
- [ ] Image under 5 MB
- [ ] Allow Applebot user agent

---

## 8. Minimum Viable Implementation

The shortest tag set that produces a good result across all seven targets:

```html
<meta property="og:title"        content="Your compelling title here — 60 chars max" />
<meta property="og:description"  content="One-sentence description, under 120 chars." />
<meta property="og:image"        content="https://yourdomain.com/share/card.png" />
<meta property="og:image:width"  content="1200" />
<meta property="og:image:height" content="630" />
<meta property="og:image:alt"    content="Alt text for the share image" />
<meta property="og:url"          content="https://yourdomain.com/your-page" />
<meta property="og:type"         content="website" />
<meta property="og:site_name"    content="Your Brand" />
<meta name="twitter:card"        content="summary_large_image" />
```

With this set:
- Facebook, LinkedIn, Slack, Discord, WhatsApp, iMessage: full card from OG tags
- X/Twitter: large card via twitter:card, content from OG fallback

Add `twitter:image`, `twitter:title`, `twitter:description`, `twitter:site` when you want explicit X control independent of OG values (e.g., a shorter headline optimized for X's 70-char truncation).

---

*Last verified: June 2026. X card rendering behavior changes without notice — re-test after any X platform updates.*
