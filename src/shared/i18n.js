// i18n.js — automatic UI translation.
//
// Chrome picks the language from the browser's UI language and falls back to
// English (manifest default_locale). Translations live in _locales/*, generated
// from tools/i18n/translations.json by `node tools/i18n-build.js`.
//
// - globalThis.WAC_T(english) returns the translation of an English UI string
//   (or the English text if none exists). Usable from any script, including
//   content scripts on WhatsApp Web.
// - On extension pages (popup, theme/font/image managers, options) the page is
//   translated automatically: visible text and placeholder/title/aria-label
//   attributes are looked up by their English text, including text that
//   scripts insert later (toasts, dialogs, editor labels). Strings with
//   numbers or names inserted at runtime stay English.
(function () {
  "use strict";

  // Must stay identical to keyFor() in tools/i18n-build.js.
  function keyFor(text) {
    let h = 0x811c9dc5;
    for (let i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return "t_" + h.toString(16).padStart(8, "0");
  }

  const norm = (s) => s.replace(/\s+/g, " ").trim();
  const hasI18n = typeof chrome !== "undefined" && chrome.i18n && chrome.i18n.getMessage;
  const uiLang = hasI18n && chrome.i18n.getUILanguage ? chrome.i18n.getUILanguage() : "en";
  const isEnglish = /^en\b/i.test(uiLang);

  function lookup(text) {
    if (isEnglish || !hasI18n) return null;
    const n = norm(text);
    if (!n || !/[A-Za-z]/.test(n)) return null;
    try {
      const m = chrome.i18n.getMessage(keyFor(n));
      return m && m !== n ? m : null;
    } catch (e) {
      return null;
    }
  }

  globalThis.WAC_T = function (english) {
    return lookup(english) || english;
  };

  // Only translate the DOM of our own extension pages — never WhatsApp's page.
  if (isEnglish || !hasI18n || location.protocol !== "chrome-extension:") return;

  document.documentElement.lang = uiLang;

  const ATTRS = ["placeholder", "title", "aria-label"];
  const SKIP = "script, style, textarea, code, pre, [contenteditable], [data-i18n-skip]";
  const done = new WeakMap(); // text node -> translated value we wrote

  function translateTextNode(node) {
    const value = node.nodeValue;
    if (!value || done.get(node) === value) return;
    const parent = node.parentElement;
    if (parent && parent.closest(SKIP)) return;
    const t = lookup(value);
    if (!t) return;
    const lead = value.match(/^\s*/)[0];
    const trail = value.match(/\s*$/)[0];
    const next = lead + t + trail;
    done.set(node, next);
    node.nodeValue = next;
  }

  function translateAttrs(el) {
    if (el.closest && el.closest(SKIP)) return;
    for (const a of ATTRS) {
      const v = el.getAttribute(a);
      if (!v) continue;
      const t = lookup(v);
      if (t) el.setAttribute(a, t);
    }
  }

  function translateTree(root) {
    if (root.nodeType === Node.TEXT_NODE) return translateTextNode(root);
    if (root.nodeType !== Node.ELEMENT_NODE) return;
    translateAttrs(root);
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    let n;
    while ((n = walker.nextNode())) {
      if (n.nodeType === Node.TEXT_NODE) translateTextNode(n);
      else translateAttrs(n);
    }
  }

  function start() {
    translateTree(document.documentElement);
    new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (m.type === "characterData") translateTextNode(m.target);
        else if (m.type === "attributes") translateAttrs(m.target);
        else m.addedNodes.forEach(translateTree);
      }
    }).observe(document.documentElement, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ATTRS,
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
