/* Collects the texts to translate from the page and its modules. Run: node strings.js
   It writes locale/vocabulary-matcher.pot, and brings every .po file there up to date: translations are kept,
   new texts are added empty, and texts no longer used are dropped. */
"use strict";
const fs = require("fs"), path = require("path"), { readPo } = require("./src/i18n.js");
const at = (...p) => path.join(__dirname, ...p), SOURCES = ["page.html", "i18n.js", "rdf.js", "project.js", "formats.js", "flex.js", "match-core.js"];
const plain = (t) => t.replace(/\\u([0-9a-fA-F]{4})/g, (_a, h) => String.fromCharCode(parseInt(h, 16))).replace(/\\([^])/g, (_a, c) => ({ n: "\n", t: "\t" }[c] || c));
/* From an opening quote to just past its end. For a template, also the code between its texts. */
function quoted(code, from) {
  const q = code[from], texts = [""], values = [];
  let i = from + 1;
  for (; code[i] !== q; i++) {
    if (i >= code.length) throw new Error("A text does not end: " + code.slice(from, from + 90));
    if (code[i] === "\\") { texts[texts.length - 1] += code[i] + code[++i]; continue; }
    if (q === "`" && code[i] === "$" && code[i + 1] === "{") { const end = balanced(code, i + 1); values.push(code.slice(i + 2, end)); texts.push(""); i = end; continue; }
    texts[texts.length - 1] += code[i];
  }
  return { end: i + 1, texts: texts.map(plain), values };
}
/* The place of the bracket that closes the one at from. */
function balanced(code, from) {
  let depth = 0;
  for (let i = from; i < code.length; i++) {
    if ("\"'`".includes(code[i])) { i = quoted(code, i).end - 1; continue; }
    if ("({[".includes(code[i])) depth++; else if (")}]".includes(code[i]) && --depth === 0) return i;
  }
  throw new Error("A bracket does not close");
}
function collect() {
  const found = new Map();
  const put = (id, file, more, note) => { const x = found.get(id) || { more: undefined, files: new Set(), notes: new Set() }; if (more !== undefined) { if (x.more !== undefined && x.more !== more) throw new Error(`Two plurals of "${id}"`); x.more = more; } x.files.add(file); if (note) x.notes.add(note); found.set(id, x); };
  for (const file of SOURCES) {
    let code = fs.readFileSync(at("src", file), "utf8");
    if (file === "page.html") {
      const body = code.slice(code.indexOf("<body>"), code.indexOf("<dialog")).replace(/<(\w+)[^>]* lang="[^"]*"[^>]*>[^<]*<\/\1>/g, "").replace(/<span id="built">[^<]*<\/span>/, "");
      for (const m of body.matchAll(/ (?:title|aria-label|placeholder)="([^"]+)"|>([^<]+)</g)) { const t = (m[1] || m[2]).trim(); if (/[a-z]{2}/i.test(t)) put(t, file); }
      code = code.slice(code.indexOf("<!-- SCRIPTS -->"));
    } else code = code.replace(/^\/\*[^]*?\*\//, "").replace(/^ *\/\*[^]*?\*\/$/gm, "");
    for (const m of code.matchAll(/(?<![\w$.])(?:N?_(?:\(\s*(?=["'])|(?=`))|(?<!function )many\()/g)) {
      const from = m.index + m[0].length;
      if (!m[0].startsWith("many")) { const { texts, values } = quoted(code, from); put(texts.reduce((a, t, i) => `${a}{${i}}${t}`), file, undefined, values.map((v, i) => `{${i + 1}} = ${v.replace(/\s+/g, " ").slice(0, 90)}`).join("; ")); continue; }
      const inside = code.slice(from, balanced(code, from - 1)); let depth = 0, i = 0;
      for (; i < inside.length && !(inside[i] === "," && !depth); i++) { if ("\"'`".includes(inside[i])) i = quoted(inside, i).end - 1; else if ("([{".includes(inside[i])) depth++; else if (")]}".includes(inside[i])) depth--; }
      const words = []; for (; i < inside.length && words.length < 2; i++) if ("\"'".includes(inside[i])) { const w = quoted(inside, i); words.push(w.texts[0]); i = w.end - 1; }
      if (words.length) put(`{n} ${words[0]}`, file, `{n} ${words[1] || words[0] + "s"}`, "{n} = a number");
    }
  }
  return found;
}
const q = (t) => (t.includes("\n") && t.length > 1 ? '""\n' : "") + t.split(/(?<=\n)/).map((x) => JSON.stringify(x)).join("\n");
function write(found, head, old) {
  let count = 2; const m = /nplurals\s*=\s*(\d+)/.exec(head); if (m) count = +m[1];
  const parts = [`msgid ""\nmsgstr ${q(head)}`];
  for (const [id, x] of found) {
    const had = old && old.get(id), lines = [...[...x.notes].map((n) => `#. ${n}`), `#: ${[...x.files].map((f) => "src/" + f).join(" ")}`];
    if (had && had.fuzzy) lines.push("#, fuzzy");
    lines.push(`msgid ${q(id)}`);
    if (x.more === undefined) lines.push(`msgstr ${q((had && had.to[0]) || "")}`); else { lines.push(`msgid_plural ${q(x.more)}`); for (let i = 0; i < count; i++) lines.push(`msgstr[${i}] ${q((had && had.to[i]) || "")}`); }
    parts.push(lines.join("\n"));
  }
  return parts.join("\n\n") + "\n";
}
const HEAD = "Project-Id-Version: Vocabulary Matcher\nLanguage: \nMIME-Version: 1.0\nContent-Type: text/plain; charset=UTF-8\nContent-Transfer-Encoding: 8bit\nPlural-Forms: nplurals=2; plural=(n != 1);\n";
const NOTE = "# The texts of Vocabulary Matcher. Copyright 2026 Hugh Paterson III. MIT License.\n# {1}, {2}, and {n} stand for names and numbers: keep them, in any order.\n# To add a language, copy this file to its code, such as fr.po, set Language and Plural-Forms, and fill in each msgstr.\n";
const template = () => NOTE + write(collect(), HEAD);
if (require.main === module) {
  const found = collect(); fs.mkdirSync(at("locale"), { recursive: true });
  fs.writeFileSync(at("locale", "vocabulary-matcher.pot"), template()); console.log(`locale/vocabulary-matcher.pot: ${found.size} texts`);
  for (const n of fs.readdirSync(at("locale")).filter((x) => x.endsWith(".po"))) {
    const text = fs.readFileSync(at("locale", n), "utf8"), po = readPo(text), old = new Map(po.entries.map((e) => [e.id, e])), top = (/^(?:#.*\n)+/.exec(text) || [""])[0];
    fs.writeFileSync(at("locale", n), top + write(found, po.head, old));
    console.log(`locale/${n}: ${[...found.keys()].filter((k) => !old.has(k) || !old.get(k).to.some(Boolean)).length} still to translate, ${[...old.keys()].filter((k) => !found.has(k)).length} dropped`);
  }
}
module.exports = { collect, template };
