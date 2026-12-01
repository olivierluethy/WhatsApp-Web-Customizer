// background.js — MV3 service worker.
//
// Listener registrations (analytics.initAnalytics) MUST be at the top
// level. The SW is reinitialized on event wake-ups; async-registered
// listeners would miss the event that woke them.

importScripts("analytics.js");

self.analytics.initAnalytics();

// Task 4 — first-run discovery. Mark genuine fresh installs (not updates) so the
// first-run surfaces show exactly once. Registered at the top level so the SW
// doesn't miss the install event on a cold wake-up.
//
// Two independent flags for two independent surfaces, so they can't race each
// other by both consuming a single flag:
//   - first_run_pending  → in-page coachmark on WhatsApp Web (first-run-hint.js)
//   - onboarding_pending  → "Pick your look" picker on first popup open
//                           (first-run-theme-picker.js)
chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === "install") {
    // privacy_migrated_130: fresh installs already use the 1.3.0 privacy model,
    // so a later update must not run the one-time privacy migration on them.
    chrome.storage.local.set({ first_run_pending: true, onboarding_pending: true, privacy_migrated_130: true });
  }
});

// Quick Replies removal cleanup (one-time). The feature was removed in 1.2.0.
// Only 2.6% of users ever created/edited/deleted a quick reply, and it was the
// heaviest content-script surface (bubble injection + a composer MutationObserver).
// Delete every key it ever wrote so existing users aren't left with dead data in
// chrome.storage. Runs on install and update; storage.remove is idempotent, so
// re-running on a later update is harmless and needs no migration flag.
chrome.runtime.onInstalled.addListener(async () => {
  try {
    await chrome.storage.local.remove([
      "quickReplies",
      "quickRepliesEnabled",
      "qr_enabled_migrated",
      "qr_first_added_at",
    ]);
  } catch (err) {
    console.warn("[quick-reply] removal cleanup failed:", err && err.message);
  }
});

// 1.3.0 settings migration (usage-data cleanup). Idempotent: every step only
// acts when the old keys are still present, so re-running it is harmless.
//   - "typing…" + "recording…" switches → one `hideActivity` switch
//   - pin button / extra new-chat button removed → drop their keys
//   - Privacy Mode is now the master switch for the blur options:
//       * old blunt Privacy Mode on  → keep it on and blur everything it blurred
//       * any blur option on, Privacy Mode off → turn Privacy Mode on so the
//         user keeps seeing exactly what they configured
//   - two removed animated backgrounds → clear the selection
const REMOVED_ANIMATIONS = ["red_stapler_animated_gradient", "rose_lui_lava_lamp"];
const BLUR_KEYS = ["blurNames", "blurPhotos", "blurMessages", "blurChatMessages"];

async function migrateTo130() {
  const s = await chrome.storage.local.get([
    "hideTyping",
    "hideRecording",
    "pinButton",
    "newChatButton",
    "privacyMode",
    "privacy_migrated_130",
    "animated_background",
    ...BLUR_KEYS,
  ]);
  const set = {};
  const remove = [];

  if ("hideTyping" in s || "hideRecording" in s) {
    if (s.hideTyping || s.hideRecording) set.hideActivity = true;
    remove.push("hideTyping", "hideRecording");
  }
  if ("pinButton" in s) remove.push("pinButton");
  if ("newChatButton" in s) remove.push("newChatButton");

  if (!s.privacy_migrated_130) {
    if (s.privacyMode) {
      BLUR_KEYS.forEach((k) => (set[k] = true));
    } else if (BLUR_KEYS.some((k) => s[k])) {
      set.privacyMode = true;
      set.privacyModeEnabledAt = Date.now();
    }
    set.privacy_migrated_130 = true;
  }

  const anim = s.animated_background;
  if (anim && REMOVED_ANIMATIONS.includes(anim.id)) remove.push("animated_background");

  if (Object.keys(set).length) await chrome.storage.local.set(set);
  if (remove.length) await chrome.storage.local.remove(remove);
}

chrome.runtime.onInstalled.addListener(async (details) => {
  if (details.reason !== "update") return;
  try {
    await migrateTo130();
  } catch (err) {
    console.warn("[migrate 1.3.0] failed:", err && err.message);
  }
});

// The uninstall feedback URL (with the anonymous userId appended) is
// registered by setupUninstallTracking(), which initAnalytics() wires to
// onInstalled (install/update) and onStartup (browser launch). The
// registration persists across service-worker restarts, so there is no need
// to re-set it on every SW wake-up here.
