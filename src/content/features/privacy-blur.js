// privacy-blur.js — one Privacy Mode with optional fine-tuning.
//
// 1.3.0: before, there were two overlapping mechanisms — a blunt "Privacy
// Mode" that blurred whole areas (content.js) plus four separate blur switches.
// Each blur switch was tried by ~200 users but only 1.4–3.6% kept it on. Now
// `privacyMode` is the master switch and the four keys only choose WHAT gets
// blurred. Everything reveals on hover.
(function () {
  "use strict";

  const STYLE_ID = "wac-privacy-blur-style";
  // Defaults when the user never touched a sub-option.
  const DEFAULTS = { blurNames: true, blurPhotos: true, blurMessages: true, blurChatMessages: false };
  const KEYS = Object.keys(DEFAULTS);

  const CSS = {
    blurNames: `
      #pane-side [role="row"] span[title],
      #main > header span[title], #main > header span[dir="auto"] {
        filter: blur(6px); transition: filter 0.15s ease;
      }
      #pane-side [role="row"]:hover span[title],
      #main > header:hover span[title], #main > header:hover span[dir="auto"] { filter: none; }
    `,
    blurPhotos: `
      #pane-side [role="row"] img, #main > header img,
      #pane-side [role="row"] [data-icon="default-user"], #main > header [data-icon="default-user"] {
        filter: blur(8px); transition: filter 0.15s ease;
      }
      #pane-side [role="row"]:hover img, #main > header:hover img,
      #pane-side [role="row"]:hover [data-icon="default-user"],
      #main > header:hover [data-icon="default-user"] { filter: none; }
    `,
    blurMessages: `
      #pane-side [role="row"] span[dir]:not([title]) {
        filter: blur(5px); transition: filter 0.15s ease;
      }
      #pane-side [role="row"]:hover span[dir]:not([title]) { filter: none; }
    `,
    blurChatMessages: `
      #main .message-in .copyable-text, #main .message-out .copyable-text {
        filter: blur(5px); transition: filter 0.15s ease;
      }
      #main .message-in:hover .copyable-text, #main .message-out:hover .copyable-text { filter: none; }
    `,
  };
  const EVENTS = {
    blurNames: "blur_names",
    blurPhotos: "blur_photos",
    blurMessages: "blur_messages",
    blurChatMessages: "blur_chat_messages",
  };

  function resolve(s) {
    const out = {};
    KEYS.forEach((k) => (out[k] = typeof s[k] === "boolean" ? s[k] : DEFAULTS[k]));
    return out;
  }

  function apply(s) {
    let style = document.getElementById(STYLE_ID);
    if (!style) {
      style = document.createElement("style");
      style.id = STYLE_ID;
      (document.head || document.documentElement).appendChild(style);
    }
    if (!s.privacyMode) {
      style.textContent = "";
      return;
    }
    const on = resolve(s);
    style.textContent = KEYS.filter((k) => on[k]).map((k) => CSS[k]).join("\n");
  }

  function track(event) {
    try {
      window.track && window.track(event, {});
    } catch (e) {}
  }

  const ALL = ["privacyMode", ...KEYS];
  chrome.storage.local.get(ALL, (s) => {
    apply(s);
    if (s.privacyMode) {
      const on = resolve(s);
      KEYS.forEach((k) => on[k] && track(EVENTS[k] + "_active"));
    }
  });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && ALL.some((k) => k in changes)) chrome.storage.local.get(ALL, apply);
  });
})();
