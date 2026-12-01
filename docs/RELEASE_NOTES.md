# Release Notes

## 1.3.0 — Usage-data cleanup and translations (es, pt-BR, id)

**Why:** the November 2026 PostHog export (~2,200 users who loaded WhatsApp
Web, 30 days) showed several features with very low retained use, two
avoidable error sources, and that 40% of users run a non-English browser
(Spanish 16%, Portuguese 8%, Indonesian 6%).

- **Translations** (`feat`): the extension is now available in Spanish,
  Brazilian Portuguese and Indonesian, picked automatically from the browser
  language (English fallback). Popup, theme/font/image managers, options page,
  welcome text, first-run hint and review prompt are translated; the store
  name/description are localised via `_locales`. Source of truth:
  `tools/i18n/translations.json` → `node tools/i18n-build.js`.
- **Removed** (`refactor!`): pin button on chat rows (1.8% active), the extra
  "new conversation" button (3.4% active; WhatsApp has its own), font export
  (6 users), and the two least-kept animated backgrounds (Animated Gradient,
  Lava Lamp).
- **Simplified Privacy** (`feat`): one Privacy Mode switch with an optional
  "Choose what gets blurred" section, replacing a blunt Privacy Mode plus four
  separate blur switches that overlapped. "Hide typing" and "Hide recording"
  are one switch now. A one-time migration in `background.js` keeps every
  user's current behaviour.
- **Fixed background failures** (`fix`): all 353 failed background saves
  (134 users) were network/CORS errors on remotely hosted preset images. The
  Unsplash/picsum presets are now bundled in `assets/images/predefined/`.
- **Theme import** (`fix`): a JSON that isn't a theme now gets one clear
  message instead of two technical errors (647 rejections from one such file);
  themes without a name are imported as "Imported theme"; `{ "themes": [...] }`
  wrappers are accepted.
- **Analytics** (`fix`): no flush attempts while the browser is offline.
- **Community fixes merged** from Prashant-modder: project restructure into
  `src/` + `assets/`, slot images showing through themes, welcome-screen text
  position/hide options, input-line and scrollbar fixes.
- Version bumped 1.2.0 → 1.3.0.

## 1.2.0 — Remove Quick Replies; lead with Privacy

**Why:** only 2.6% of users (19/730) ever created/edited/deleted a quick reply,
and the 225 `quick_replies_preview_seen` events were passive impressions, not
intent. It was also the heaviest content-script surface (reply-bubble injection
plus a MutationObserver on WhatsApp's composer), so removing it is the single
biggest performance win.

- **Removed Quick Replies completely** (`refactor!`): the popup tab + panel,
  the reply-bubble content script and its MutationObserver/reconcile loop, all
  `.qr-*` styles, the UI-scope allowlist entries, and every Quick Replies
  PostHog event (`quick_replies_preview_seen`, `quick_replies_enabled_toggled`,
  `quick_reply_added/_edited/_deleted/_first_added`, `quick_reply_bubbles_shown/
  _session`, `quick_reply_inserted`) plus the `qr_count` property snapshots.
  A one-time `background.js` cleanup clears `quickReplies`, `quickRepliesEnabled`,
  `qr_enabled_migrated` and `qr_first_added_at` on install/update so existing
  users are left no dead data in `chrome.storage`.
- **Renamed to lead with Privacy** (`feat`): the extension name and store copy
  dropped "Quick Reply Bubbles" in favour of "… Themes, Fonts, Backgrounds &
  Privacy", mapping to the well-used blur/hide features and to high-volume
  Search Console queries ("read without showing blue ticks", "blur names").
  The description now mentions "font size" for the searched term "how to
  increase font size in whatsapp web". Version bumped 1.1.18 → 1.2.0.
- **Discoverability** (`feat`): the Font size control is promoted to a labelled,
  accented block at the top of the Typography panel (was buried under the font
  grid); the "Animated" backgrounds subtab gets a persistent subtle accent so it
  stays noticeable after the capped hint retires. The hint itself is unchanged.
- **Display toggles** (`feat`): all kept; the lowest-reach one (`hide_recording`,
  3.3%) moved under an "Advanced" divider to de-clutter the privacy list.
- **Analytics reliability (Task 5):** verified already in place — `analytics.js`
  has exponential backoff + jitter, a circuit breaker, a per-event retry cap
  (`MAX_ATTEMPTS`), and a bounded 200-event queue, with self-telemetry on a
  separate pipe so failures can't self-amplify. No rebuild needed; watch
  `analytics_flush_failed` in the next PostHog pull.

## First-run activation: analytics reliability, onboarding, preview redesign, background fixes

**Goal:** cut first-run churn. PostHog showed a ~12-minute median time-to-uninstall —
an activation problem, not a retention one. Four fixes, analytics first so the rest
is measurable.

### Task 1 — Analytics flush hardening (`5594d39`)

The resilient pipeline (storage-backed queue, `chrome.alarms`, exponential backoff
+ jitter, circuit breaker, per-event retry cap) already existed. This closed the
remaining gaps:

- Drain flushed events by `$insert_id` so a queue-cap trim mid-flight can't drop
  unsent events (the old blind head-slice could).
- Emit a single aggregated `analytics_events_dropped{reason:"queue_overflow"}` on
  cap overflow instead of silently discarding the oldest events.
- Make the circuit-breaker threshold runtime-configurable via
  `chrome.storage.local.analytics_config.circuitThreshold` (default 5).

### Task 4 — First-run theme picker (`8fffe94`)

A one-time "Pick your look" overlay on the first popup open after a fresh install
(4 strong Edelstein presets, one tap applies live). Gated on a dedicated
`onboarding_pending` flag — separate from the in-page hint's `first_run_pending`
so the two first-run surfaces can't race over one flag. New funnel events:
`onboarding_shown`, `onboarding_theme_selected`, `onboarding_dismissed`.

### Task 2 — Preview → apply redesign (`61a6c01`)

Root cause of the preview→apply cliff was hover-preview plus a `mouseleave`
discard, which logged a discard on every mouse-out (hence the 0-second median).
New model:

- Click / Enter / Space = persistent select-to-preview (not instant apply).
- A shared sticky Apply bar (`preview-bar.js`) commits or reverts every pending
  preview and survives popup tab switches.
- `theme_preview_discarded` / `font_preview_discarded` re-instrumented with a
  `trigger`: `explicit_cancel` | `replaced_by_other` | `applied_elsewhere`.
  Popup close reverts the live preview but is no longer logged as a discard.
- `themes.js` was de-minified so the rewrite is reviewable; all other behaviour
  (subtabs, custom-theme migration, reset semantics, manager buttons) preserved.

### Task 3 — Background slot failures (`f300b56`)

- Oversized images are downscaled + re-encoded (cap 1920px / ~2MB) before storing.
  Strictly best-effort: SVG/small/non-image inputs pass through, the re-encode is
  adopted only if genuinely smaller, and any decode/canvas error returns the
  original — so it can only help, never add a failure.
- `background_slot_set_failed` now carries `file_size_bytes` (previously only on
  success); `background_slot_set` gains `optimized` / `original_size_bytes`.
- Note: the manifest has `unlimitedStorage`, so a pure quota failure is unlikely —
  the added failure-side size telemetry is there to confirm the real cause (likely
  `cors_or_network` from URL image adds) in the next data pull.

### Verification

80 harness assertions against the real code with mocked `chrome`/DOM, all green
(analytics 15, onboarding 21, preview redesign 34, image optimize 10). Browser-level
checks — network kill / service-worker suspend, live preview UX, oversized upload,
fresh-install picker — remain to be run manually.

### What to watch in the next PostHog pull

- `analytics_flush_failed` → near zero
- `onboarding_shown → onboarding_theme_selected` funnel visible and populated
- preview → apply conversion climbing from 38%, with a clean `trigger` breakdown
- `background_slot_set_failed` → near zero, every remaining one carrying a specific
  `reason` and size
- median time-to-uninstall rising above ~12 minutes
