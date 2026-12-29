/* The page's words in other languages, from gettext .po files.
   The English text in the code is the key:
     _("Close")  or  _`${a} is broader than ${b}`   whose key is "{1} is broader than {2}"
     many(3, "match", "matches")                    whose key is "{n} match"
     N_("Proposed")                                 only marks a text that is translated later, with _(variable)
   A text with no translation stays in English. */
(function (root) {
  "use strict";
  let table = Object.create(null), form = (n) => (n === 1 ? 0 : 1), now = "en";
  const fill = (text, values) => text.replace(/\{(\d+)\}/g, (all, i) => (i <= values.length ? String(values[i - 1]) : all));
  const keyOf = (strings) => strings.reduce((a, s, i) => `${a}{${i}}${s}`);
  const find = (key) => (table[key] && table[key][0]) || key;
  const _ = (text, ...values) => (Array.isArray(text) ? fill(find(keyOf(text)), values) : find(text));
  const N_ = (text) => text;
  function many(n, one, more) {
    const had = table[`{n} ${one}`], text = (had && had[form(n)]) || `{n} ${n === 1 ? one : more || one + "s"}`;
    return text.replace("{n}", () => n.toLocaleString(now));
  }
  /* The rule for plurals, such as "n != 1", is worked out here and never run as code, because a file may come from anyone. */
  function pluralRule(text) {
    const marks = text.match(/\d+|n|\|\||&&|[=!<>]=|[<>%*/+\-?:()!]|\S/g) || [];
    let at = 0;
    const bad = () => { throw new Error(_`The plural rule of the translation cannot be read: ${text}`); };
    const LEVELS = [["||"], ["&&"], ["==", "!="], ["<", ">", "<=", ">="], ["+", "-"], ["*", "/", "%"]];
    const DO = { "||": (a, b) => +(a || b), "&&": (a, b) => +(a && b), "==": (a, b) => +(a === b), "!=": (a, b) => +(a !== b), "<": (a, b) => +(a < b), ">": (a, b) => +(a > b), "<=": (a, b) => +(a <= b), ">=": (a, b) => +(a >= b), "+": (a, b) => a + b, "-": (a, b) => a - b, "*": (a, b) => a * b, "/": (a, b) => Math.trunc(a / b), "%": (a, b) => a % b };
    function atom() {
      const m = marks[at++];
      if (m === "n") return (n) => n;
      if (/^\d+$/.test(m)) return () => +m;
      if (m === "!") { const a = atom(); return (n) => +!a(n); }
      if (m === "(") { const a = choice(); if (marks[at++] !== ")") bad(); return a; }
      return bad();
    }
    function level(i) {
      if (i === LEVELS.length) return atom();
      let a = level(i + 1);
      while (LEVELS[i].includes(marks[at])) { const act = DO[marks[at++]], left = a, right = level(i + 1); a = (n) => act(left(n), right(n)); }
      return a;
    }
    function choice() {
      const test = level(0);
      if (marks[at] !== "?") return test;
      at++;
      const yes = choice(); if (marks[at++] !== ":") bad();
      const no = choice();
      return (n) => (test(n) ? yes(n) : no(n));
    }
    if (marks.length > 400) bad();
    const rule = choice();
    if (at !== marks.length) bad();
    return rule;
  }
  /* Reads a .po file. Entries marked fuzzy are guesses, so they are left out, as gettext does. */
  function readPo(text) {
    const entries = [], quoted = /^"((?:[^"\\]|\\.)*)"$/, plain = (s) => s.replace(/\\(.)/g, (_all, c) => ({ n: "\n", t: "\t", r: "\r" }[c] || c));
    let e = null, part = null;
    const fresh = () => { e = { id: null, more: null, to: [], fuzzy: false, notes: [] }; part = null; };
    const done = () => { if (e && e.id !== null) entries.push(e); fresh(); };
    fresh();
    String(text).replace(/^\uFEFF/, "").split(/\r?\n/).forEach((raw, n) => {
      const line = raw.trim(), broken = () => { throw new Error(_`The translation file is broken in line ${n + 1}.`); };
      if (!line) return done();
      if (line[0] === "#") { if (e.id !== null) done(); if (/^#,.*\bfuzzy\b/.test(line)) e.fuzzy = true; else if (!line.startsWith("#~")) e.notes.push(line); return; }
      const m = /^(msgctxt|msgid_plural|msgid|msgstr)(?:\[(\d)\])?\s+(".*")$/.exec(line), body = quoted.exec(m ? m[3] : line);
      if (!body) broken();
      if (m) {
        if (m[1] === "msgid") { if (e.id !== null) done(); e.id = ""; part = "id"; } else if (m[1] === "msgid_plural") { e.more = ""; part = "more"; } else if (m[1] === "msgstr") { part = +(m[2] || 0); e.to[part] = ""; } else part = "context";
      }
      if (part === null || (e.id === null && part !== "context")) broken();
      if (typeof part === "number") e.to[part] += plain(body[1]); else if (part !== "context") e[part] += plain(body[1]);
    });
    done();
    const head = entries.find((x) => x.id === "" && x.to[0]);
    if (!head) throw new Error(_("This is not a .po file: it has no heading."));
    const of = (name) => (new RegExp(`^${name}:[ \\t]*(.*)$`, "mi").exec(head.to[0]) || [])[1] || "";
    return { language: of("Language").trim().replace(/_/g, "-"), plural: (/plural\s*=\s*([^;]+)/.exec(of("Plural-Forms")) || [])[1] || "n != 1", entries: entries.filter((x) => x.id !== ""), head: head.to[0] };
  }
  /* Turns to a language. With no file it is English. */
  function use(po) {
    if (!po) { table = Object.create(null); form = (n) => (n === 1 ? 0 : 1); now = "en"; return; }
    const got = typeof po === "string" ? readPo(po) : po, rule = pluralRule(got.plural.trim());
    try { (1).toLocaleString(got.language); if (!got.language) throw new Error(); } catch (x) { throw new Error(_("The translation file does not say which language it is.")); }
    table = Object.create(null); form = rule; now = got.language;
    for (const x of got.entries) if (!x.fuzzy && x.to.some(Boolean)) table[x.id] = x.to;
  }
  const api = { _, N_, many, use, readPo, pluralRule, locale: () => now, inTongue: (code) => { let name = ""; try { name = new Intl.DisplayNames([code], { type: "language" }).of(code) || ""; } catch (x) { /* an unknown code */ } return name ? name[0].toLocaleUpperCase(code) + name.slice(1) : code; } };
  if (typeof module !== "undefined") module.exports = api; else root.MatcherWords = api;
})(typeof self !== "undefined" ? self : this);
