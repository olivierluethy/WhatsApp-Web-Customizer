// dynamic-features.js — "Hide activity status" on WhatsApp Web.
//
// 1.3.0: the former "typing…" and "recording audio…" switches (each ~3% of
// active users) are merged into one `hideActivity` switch. The pin button and
// the extra "new conversation" button (1.8% / 3.4% active, WhatsApp has its own
// new-chat button) were removed; background.js migrates the old storage keys.
(function () {
  "use strict";

  const KEY = "hideActivity";
  const TYPING = /^(\S+\s+)?(is\s+)?typing[.…]*$/i;
  const RECORDING = /^(\S+\s+)?(is\s+)?recording(\s+audio)?[.…]*$/i;

  let enabled = false;
  let hidden = new Set();
  let observer = null;
  let scheduled = false;

  function track(event, props) {
    try {
      window.track && window.track(event, props || {});
    } catch (e) {}
  }

  function apply() {
    const next = new Set();
    if (enabled) {
      document.querySelectorAll('#main header span, #pane-side [role="row"] span').forEach((el) => {
        const text = (el.textContent || "").trim();
        if (text && (TYPING.test(text) || RECORDING.test(text))) {
          el.style.visibility = "hidden";
          next.add(el);
        }
      });
    }
    hidden.forEach((el) => {
      if (!next.has(el)) el.style.visibility = "";
    });
    hidden = next;
  }

  function schedule() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      apply();
    });
  }

  function setEnabled(value) {
    enabled = !!value;
    if (enabled && !observer) {
      observer = new MutationObserver(schedule);
      observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    } else if (!enabled && observer) {
      observer.disconnect();
      observer = null;
    }
    apply();
  }

  chrome.storage.local.get([KEY], (s) => {
    setEnabled(s[KEY]);
    if (s[KEY]) track("hide_activity_active", {});
  });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes[KEY]) setEnabled(changes[KEY].newValue);
  });
})();
