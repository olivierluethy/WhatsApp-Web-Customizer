// Run: node tools/i18n-build.js
//
// Generates _locales/<lang>/messages.json from tools/i18n/translations.json.
// Each UI string gets the key "t_" + FNV-1a hash of its whitespace-normalised
// English text — the same hash src/shared/i18n.js computes at runtime, so the
// pages need no per-string ids. Also reports English UI strings found in the
// HTML pages that have no translation yet.
const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const src = JSON.parse(fs.readFileSync(path.join(__dirname, "i18n/translations.json"), "utf8"));
const LANGS = ["en", "es", "pt_BR", "id"];

const norm = (s) => s.replace(/\s+/g, " ").trim();
// Must stay identical to keyFor() in src/shared/i18n.js (UTF-16 code units).
function keyFor(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return "t_" + h.toString(16).padStart(8, "0");
}
// chrome.i18n treats "$" as a placeholder marker; "$$" is a literal dollar.
const esc = (s) => s.replace(/\$/g, "$$$$");

const out = Object.fromEntries(LANGS.map((l) => [l, {}]));
let problems = 0;

for (const [key, tr] of Object.entries(src.manifest)) {
  for (const l of LANGS) {
    if (!tr[l]) { problems++; console.error(`missing ${l} for manifest key ${key}`); continue; }
    out[l][key] = { message: esc(tr[l]) };
  }
}

const seen = new Map();
for (const [english, tr] of Object.entries(src.strings)) {
  const text = norm(english);
  const key = keyFor(text);
  if (seen.has(key) && seen.get(key) !== text) {
    problems++;
    console.error(`hash collision: "${text}" vs "${seen.get(key)}"`);
  }
  seen.set(key, text);
  out.en[key] = { message: esc(text) };
  for (const l of LANGS.slice(1)) {
    if (!tr[l]) { problems++; console.error(`missing ${l}: ${text}`); continue; }
    out[l][key] = { message: esc(tr[l]) };
  }
}

for (const l of LANGS) {
  const dir = path.join(root, "_locales", l);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "messages.json"), JSON.stringify(out[l], null, 2) + "\n");
}

// Coverage report: visible HTML text without a translation (informational).
const IGNORE = /^(https?:|\.\w+$|[.\w-]+\.(com|woff2?|ttf|otf)$|GitHub$|Discord$|WhatsApp Customizer$|[\W\d_]+$)/;
const walk = (d) =>
  fs.readdirSync(path.join(root, d), { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(path.posix.join(d, e.name)) : [path.posix.join(d, e.name)]
  );
const untranslated = new Set();
for (const f of walk("src").filter((f) => f.endsWith(".html"))) {
  const html = fs
    .readFileSync(path.join(root, f), "utf8")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<(script|style)[\s\S]*?<\/\1>/g, "");
  const texts = [
    ...[...html.matchAll(/>([^<>]+)</g)].map((m) => m[1]),
    ...[...html.matchAll(/\b(?:placeholder|title|aria-label)="([^"]+)"/g)].map((m) => m[1]),
  ];
  for (const t of texts) {
    const n = norm(t);
    if (!/[A-Za-z]{2}/.test(n) || IGNORE.test(n)) continue;
    if (!seen.has(keyFor(n))) untranslated.add(`${f}: ${n}`);
  }
}
if (untranslated.size) {
  console.warn(`\n${untranslated.size} HTML string(s) without translation:`);
  untranslated.forEach((s) => console.warn("  " + s));
}

console.log(`\nWrote ${LANGS.length} locales, ${seen.size} strings.` + (problems ? ` ${problems} problem(s).` : ""));
process.exit(problems ? 1 : 0);
