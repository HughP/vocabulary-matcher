/* Translations: reading .po files, plurals, and whether the files in locale fit the page. */
"use strict";
const test = require("node:test"), assert = require("node:assert"), fs = require("fs"), path = require("path");
const I = require("../src/i18n.js"), { collect, template } = require("../strings.js"), X = require("../src/flex.js"), F = require("../src/formats.js"), C = require("../src/match-core.js");
const at = (n) => path.join(__dirname, "../locale", n), files = fs.readdirSync(at("")).filter((n) => n.endsWith(".po"));
const { _, many } = I, head = (lang, plural) => `msgid ""\nmsgstr ""\n"Language: ${lang}\\n"\n"Plural-Forms: ${plural}\\n"\n\n`;
test("with no translation, the English in the code is shown", () => { I.use(null); assert.equal(_`${"a"} is broader than ${"b"}`, "a is broader than b"); assert.equal(many(1, "match", "matches"), "1 match"); assert.equal(many(1200, "link"), "1,200 links"); });
test("a translation may change the order of names, which are never read as text to fill", () => {
  I.use(head("de", "nplurals=2; plural=(n != 1);") + 'msgid "{1} is broader than {2}"\nmsgstr "Enger als "\n"{1}: {2}"\n\n#, fuzzy\nmsgid "Close"\nmsgstr "Falsch"\n');
  assert.equal(_`${"{2}"} is broader than ${"b$&"}`, "Enger als {2}: b$&"); assert.equal(_("Close"), "Close"); I.use(null);
});
test("plural rules of several languages work, and nothing else is accepted", () => {
  const pl = I.pluralRule("(n==1 ? 0 : n%10>=2 && n%10<=4 && (n%100<10 || n%100>=20) ? 1 : 2)"); assert.deepEqual([1, 2, 5, 12, 22, 112].map(pl), [0, 1, 2, 2, 1, 2]);
  assert.deepEqual([0, 1, 2].map(I.pluralRule("n > 1")), [0, 0, 1]); assert.equal(I.pluralRule("0")(5), 0);
  for (const bad of ["alert(1)", "n +", "n; x", "(n", "n n", ""]) assert.throws(() => I.pluralRule(bad), /plural rule/, bad);
});
test("a broken file says what is wrong", () => {
  assert.throws(() => I.readPo('msgid "a"\nmsgstr "b"\n'), /no heading/); assert.throws(() => I.readPo(head("de", "") + "msgid nothing\n"), /line 6/);
  assert.throws(() => I.use('msgid ""\nmsgstr "Language: \\n"\n'), /which language/); I.use(null);
});
test("the template is up to date with the code", () => assert.equal(fs.readFileSync(at("vocabulary-matcher.pot"), "utf8"), template(), "run: node strings.js"));
for (const n of files) test(`${n} has every text, with its names and numbers`, () => {
  const po = I.readPo(fs.readFileSync(at(n), "utf8")), all = collect(), places = (t) => [...new Set(t.match(/\{\w+\}/g) || [])].sort().join();
  assert.equal(po.language, n.slice(0, -3)); assert.deepEqual(po.entries.map((e) => e.id), [...all.keys()]);
  const wrong = po.entries.filter((e) => !e.to.length || e.to.some((t) => !t || places(t) !== places(e.id))).map((e) => e.id); assert.deepEqual(wrong, []);
});
test("files keep their English words in any language", () => {
  const csv = new TextEncoder().encode("name\nHund\n"), save = () => { const p = require("../src/project.js").create(); require("../src/project.js").addVocabulary(p, F.read("a.csv", csv).vocabularies[0]); return F.WORDS.map((f) => f.write(p, "a", []).text); };
  I.use(null); const before = save(); I.use(fs.readFileSync(at("de.po"), "utf8"));
  try { assert.deepEqual(save(), before); assert.equal(X.called("en"), "English"); assert.equal(X.called("en", null, "de"), "Englisch"); assert.equal(X.called("en", { en: "English" }, "de"), "Englisch"); assert.equal(X.called("zz", { zz: "Upper Example" }, "de"), "Upper Example"); assert.throws(() => F.read("a.csv", new Uint8Array()), /Die Datei ist leer/); } finally { I.use(null); }
});
test("searching finds accents however they are stored", () => {
  const whole = "k\u00e0k\u00f9l\u00f9", apart = whole.normalize("NFD"); assert.notEqual(whole, apart);
  for (const a of [whole, apart, "kakulu", "K\u00c0K"]) for (const b of [whole, apart]) assert.ok(C.finder(a)(b), a + " in " + b);
  assert.ok(!C.finder("k\u00e1")(whole)); assert.ok(C.finder("\u0259")("m\u0254\u0300t\u0254n\u0259\u0300y\u00f9")); assert.ok(!C.finder("e")("\u0259\u0300")); assert.ok(C.finder("\u1ecd")("\u1ecd\u0300")); assert.equal(C.finder("  "), null);
});
