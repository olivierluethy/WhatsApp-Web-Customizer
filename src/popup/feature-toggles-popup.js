// feature-toggles-popup.js — Display tab switches (Privacy fine-tuning and
// "Hide activity status"). The Privacy Mode master switch itself is wired in
// popup.js (it also records how long Privacy Mode stayed on).
(function () {
  "use strict";

  const EVENTS = {
    blurNames: "blur_names",
    blurPhotos: "blur_photos",
    blurMessages: "blur_messages",
    blurChatMessages: "blur_chat_messages",
    hideActivity: "hide_activity",
  };
  // Must match DEFAULTS in src/content/features/privacy-blur.js.
  const DEFAULTS = { blurNames: true, blurPhotos: true, blurMessages: true, blurChatMessages: false, hideActivity: false };
  const KEYS = Object.keys(EVENTS);
  const BLUR_KEYS = KEYS.filter((k) => k.startsWith("blur"));

  function track(event, props) {
    try {
      window.track && window.track(event, props || {});
    } catch (e) {}
  }

  function syncPrivacyDetails(on) {
    const box = document.getElementById("privacy-details");
    if (!box) return;
    box.classList.toggle("is-disabled", !on);
    BLUR_KEYS.forEach((k) => {
      const el = document.getElementById(k);
      if (el) el.disabled = !on;
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    chrome.storage.local.get([...KEYS, "privacyMode"], (s) => {
      KEYS.forEach((k) => {
        const el = document.getElementById(k);
        if (!el) return;
        el.checked = typeof s[k] === "boolean" ? s[k] : DEFAULTS[k];
        el.addEventListener("change", () => {
          chrome.storage.local.set({ [k]: el.checked });
          track(EVENTS[k] + "_toggled", { enabled: el.checked });
        });
      });
      syncPrivacyDetails(!!s.privacyMode);
    });
    const master = document.getElementById("privacyMode");
    if (master) master.addEventListener("change", () => syncPrivacyDetails(master.checked));
  });
})();
