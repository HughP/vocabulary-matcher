"use strict";
/* The project here is made up. It has the shapes that matter in a real one. */
const test = require("node:test"), assert = require("node:assert"), zlib = require("node:zlib"), X = require("../src/flex.js"), P = require("../src/project.js"), F = require("../src/formats.js");
const rt = (kind, id, body) => `<rt class="${kind}" guid="${id}">\n${body}\n</rt>\n`, au = (o) => Object.entries(o).map(([ws, s]) => `<AUni ws="${ws}">${s}</AUni>`).join("\n");
const to = (field, ...ids) => (ids.length ? `<${field}>\n${ids.map((i) => `<objsur guid="${i}" t="o" />`).join("\n")}\n</${field}>` : "");
const entry = (id, form, senses, more = "") => rt("LexEntry", id, `<HomographNumber val="${/hom="(\d)"/.exec(more)?.[1] || 0}" />\n${more.replace(/hom="\d"/, "")}\n${to("LexemeForm", form)}\n${to("Senses", ...senses)}`);
const form = (id, words, kind = "stem", cls = "MoStemAllomorph") => rt(cls, id, `<Form>\n${au(words)}\n</Form>\n${to("MorphType", kind)}`);
const sense = (id, gloss, more = "") => rt("LexSense", id, `${gloss ? `<Gloss>\n${au(gloss)}\n</Gloss>` : ""}\n${more}`);
const XML = `<?xml version="1.0" encoding="utf-8"?>\n<languageproject version="7000072">\n` + [
  rt("LangProject", "lp", "<CurVernWss>\n<Uni>qaa qaa-x-tone</Uni>\n</CurVernWss>\n<CurAnalysisWss>\n<Uni>fr en</Uni>\n</CurAnalysisWss>"),
  '<rt class="LexSense" guid="empty" />\n', rt("CmPossibility", "skip", "<Name><AUni ws=\"en\">Not read</AUni></Name>"),
  rt("MoMorphType", "stem", ""), rt("MoMorphType", "suffix", "<Prefix>\n<Uni>-</Uni>\n</Prefix>"),
  entry("e1", "f1", ["s1"]), form("f1", { qaa: "ma\u0301 &amp; co", "qaa-x-tone": "ma4" }), sense("s1", { en: "bee/honey", fr: "abeille" }, '<Definition>\n<AStr ws="en">\n<Run ws="en">An insect, </Run>\n<Run ws="en" bold="on">or its honey</Run>\n</AStr>\n</Definition>'),
  entry("e2", "f2", ["s2", "s3"], 'hom="2"'), form("f2", { qaa: "ba" }), sense("s2", { en: "milk" }, to("Senses", "s4")), sense("s3", { en: "breast" }), sense("s4", { en: "sap" }),
  entry("e3", "f3", ["s5"]), form("f3", { qaa: "s" }, "suffix", "MoAffixAllomorph"), sense("s5", { en: "plural" }),
  entry("e4", "f4", ["s6"], '<CitationForm>\n<AUni ws="qaa">kubu</AUni>\n</CitationForm>'), form("f4", { qaa: "kub" }, "suffix"), sense("s6", null),
  entry("e5", "f5", []), form("f5", { qaa: "variant" }),
].join("") + "</languageproject>";
/* A zip file, as FLEx makes one. */
function zip(files, { store } = {}) {
  const parts = [], index = []; let at = 0;
  for (const [name, text] of files) {
    const n = Buffer.from(name), raw = Buffer.from(text), body = store ? raw : zlib.deflateRawSync(raw), h = Buffer.alloc(30), c = Buffer.alloc(46);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(store ? 0 : 8, 8); h.writeUInt16LE(n.length, 26);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(store ? 0 : 8, 10); c.writeUInt32LE(body.length, 20); c.writeUInt32LE(raw.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(at, 42);
    parts.push(h, n, body); index.push(c, n); at += 30 + n.length + body.length;
  }
  const end = Buffer.alloc(22), list = Buffer.concat(index);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(list.length, 12); end.writeUInt32LE(at, 16);
  return new Uint8Array(Buffer.concat([...parts, list, end]));
}
const backup = (xml = XML, how) => zip([["BackupSettings/BackupSettings.xml", "<x/>"], ["My Project.fwdata", xml]], how), bytes = (s) => new TextEncoder().encode(s);
const terms = (i, a, b) => X.list(i, a, b).vocabularies[0].terms;

test("a backup gives its project name and the languages of its headwords and translations, in the project's order", async () => {
  const i = await X.open("My Project 2026-01-01 0900.fwbackup", backup());
  assert.equal(i.project, "My Project"); assert.equal(i.senses.length, 6); assert.equal(i.bare, 1);
  assert.deepEqual(i.headwords, [{ ws: "qaa", count: 6 }, { ws: "qaa-x-tone", count: 1 }]);
  assert.deepEqual(i.translations, [{ ws: "fr", count: 1 }, { ws: "en", count: 5 }]);
});
test("a list can have several gloss languages, and each has its own glosses, names to match by, and links", async () => {
  const i = await X.open("a.fwbackup", backup()), got = X.list(i, "qaa", ["en", "fr"]), p = P.create(), v = P.addVocabulary(p, got.vocabularies[0]), t = p.vocabularies[v].terms;
  assert.deepEqual(P.glossesOf(p, v), ["en", "fr"]); assert.equal(P.glossOf(p, v), "en"); assert.deepEqual(t.s1.glosses, { en: { gloss: "bee/honey", def: "An insect, or its honey" }, fr: { gloss: "abeille" } });
  P.answer(P.layer(p, v, "en"), [v, "s1"], [v, "s2"], "related"); P.answer(P.layer(p, v, "fr"), [v, "s1"], [v, "s3"], "related");
  assert.equal(P.speakIn(p, v, "fr"), true); assert.equal(P.speakIn(p, v, "fr"), false); assert.equal(P.speakIn(p, v, "de"), false);
  assert.deepEqual([t.s1.gloss, t.s1.def, t.s1.q, t.s2.gloss, t.s2.q], ["abeille", undefined, ["abeille"], undefined, ["ba"]]);
  assert.deepEqual(P.namesOf(t.s1), ["abeille", "bee/honey", "bee", "honey"]); assert.equal(P.tongue(t.s1, "bee"), "en"); assert.equal(P.tongue(t.s1, "abeille"), "fr");
  const back = P.open(JSON.parse(JSON.stringify(P.snapshot ? p : p))), u = back.vocabularies[v].terms; assert.deepEqual(P.glossesOf(back, v), ["en", "fr"]);
  P.speakIn(back, v, "en"); assert.deepEqual([u.s1.gloss, u.s1.q, u.s1.def, u.s2.gloss], ["bee/honey", ["bee/honey", "bee", "honey"], "An insect, or its honey", "milk"]);
  assert.equal(P.layer(back, v, "en").pairs[0].b[1], "s2"); assert.equal(P.layer(back, v, "fr").pairs[0].b[1], "s3");
});
test("each sense is a term: headword, homograph number, sense number, and translation", async () => {
  const t = terms(await X.open("a.fwbackup", backup()), "qaa", "en");
  assert.deepEqual(Object.fromEntries(Object.entries(t).map(([i, x]) => [i, [x.n, x.gloss]])), { s1: ["m\u00e1 & co", "bee/honey"], s2: ["ba₂ 1", "milk"], s4: ["ba₂ 1.1", "sap"], s3: ["ba₂ 2", "breast"], s5: ["-s", "plural"], s6: ["kubu", ""] });
  assert.deepEqual(t.s1.q, ["bee/honey", "bee", "honey"]); assert.equal(t.s1.def, "An insect, or its honey"); assert.equal(t.s1.uri, "urn:uuid:s1");
  assert.deepEqual(t.s2.q, ["ba", "milk"]);
});
test("another choice of languages changes the words, and says what is missing", async () => {
  const i = await X.open("a.fwbackup", backup()), got = X.list(i, "qaa-x-tone", "fr"), [t] = Object.values(got.vocabularies[0].terms);
  assert.deepEqual([t.n, t.gloss, t.def], ["ma4", "abeille", ""]); assert.match(got.notes[0], /^5 senses left out: no headword/);
  assert.match(X.list(i, "qaa", "fr").notes[0], /^5 senses have no gloss in French\./); assert.match(got.notes[1], /^1 entry left out: no senses/);
});
test("the unzipped project, and a backup that is not compressed, give the same", async () => {
  const want = await X.open("My Project.fwbackup", backup());
  assert.deepEqual(await X.open("My Project.fwdata", bytes(XML)), want); assert.deepEqual(await X.open("x.fwbackup", backup(XML, { store: true })), want);
});
test("a large project is read whole, wherever its pieces are cut", async () => {
  const more = Array.from({ length: 4000 }, (_, n) => entry("E" + n, "F" + n, ["S" + n]) + form("F" + n, { qaa: "é" + n }) + sense("S" + n, { en: "ʿword " + n })).join("");
  const i = await X.open("a.fwbackup", backup(XML.replace("</languageproject>", more + "</languageproject>"))), t = terms(i, "qaa", "en");
  assert.equal(i.senses.length, 4006); for (let n = 0; n < 4000; n++) assert.deepEqual([t["S" + n].n, t["S" + n].gloss], ["é" + n, "ʿword " + n]);
});
test("damaged files are refused, and other files are left to the other readers", async () => {
  const b = backup(), bad = b.slice(); bad.fill(0xff, 140, 260);
  await assert.rejects(X.open("a.fwbackup", b.subarray(0, 300)), /not whole/); await assert.rejects(X.open("a.fwbackup", bad), /damaged/);
  await assert.rejects(X.open("a.fwbackup", backup(XML.slice(0, -400))), /stops partway/); await assert.rejects(X.open("a.fwbackup", zip([["a.txt", "a"]])), /no FLEx project/);
  assert.equal(await X.open("a.xlsx", zip([["xl/workbook.xml", "<a/>"]])), null); assert.equal(await X.open("a.xlsx", new Uint8Array([0x50, 0x4b, 3, 4])), null); assert.equal(await X.open("a.csv", bytes("name\nDog\n")), null);
  await assert.rejects(X.open("a.fwdata", bytes("<languageproject>\n</languageproject>")), /no senses/);
});
test("translations survive saving the project, and opening the file again in another language keeps the matches", async () => {
  const i = await X.open("a.fwbackup", backup(XML.replace(/<AUni ws="qaa-x-tone">ma4<\/AUni>/, ""))), p = P.create(), v = P.addVocabulary(p, X.list(i, "qaa", "en").vocabularies[0]), w = P.addVocabulary(p, { name: "B", terms: { m: { n: "Milk" }, h: { n: "honey" } } });
  assert.equal(P.propose(p, v, w), 2); P.answer(p, [v, "s2"], [w, "m"], "same");  // from before there were views
  const back = P.open(JSON.parse(JSON.stringify(p))); assert.equal(back.vocabularies[v].terms.s2.gloss, "milk");
  assert.equal(P.addVocabulary(back, X.list(i, "qaa", "fr").vocabularies[0]), v); assert.equal(back.pairs.length, 0); assert.equal(P.layer(back, v, "en").pairs.length, 2); assert.equal(back.vocabularies[v].terms.s1.gloss, "abeille");
});
test("saved lists say which language each name is in", async () => {
  const p = P.create(), v = P.addVocabulary(p, X.list(await X.open("a.fwbackup", backup()), "qaa", "en").vocabularies[0]), write = (k) => F.WORDS.find((f) => f.key === k).write(p, v, []).text;
  assert.match(write("skos-ttl"), /"ba₂ 1"@qaa/); assert.match(write("skos-ttl"), /"milk"@en/); assert.match(write("skos-ttl"), /"ba"@qaa/); assert.match(write("skos-ttl"), /"An insect, or its honey"@en/); assert.match(write("iso"), /xml:lang="qaa">ba₂ 1</);
  for (const f of F.WORDS) { const got = Object.values(F.read("a." + f.ext, f.write(p, v, []).text, "en").vocabularies[0].terms).find((t) => t.n === "ba₂ 1"); assert.ok(got && got.q.includes("milk"), f.name); }
});

/* ---- One project on both sides, and new copies with links in them ---- */
const C = require("../src/match-core.js"), SYN = X.USUAL.same.id, GEN = X.USUAL.broader.id;
const type = (id, name, kind, back = "", more = "") => rt("LexRefType", id, `<MappingType val="${kind}" />\n${more}<Name>\n${au({ en: name })}\n</Name>${back ? `\n<ReverseName>\n${au({ en: back })}\n</ReverseName>` : ""}`);
const RELATED = XML.replace("</languageproject>", rt("LexDb", "db", to("References", "rels")) + rt("CmPossibilityList", "rels", `<ListVersion val="0" />\n${to("Possibilities", SYN, "ant", GEN)}`) + type(SYN, "Synonyms", 0, "", to("Members", "x1") + "\n") + type("ant", "Antonym", 1) + type(GEN, "Specific", 3, "Generic") + rt("LexReference", "x1", "<Targets>\n<objsur guid=\"s2\" t=\"r\" />\n<objsur guid=\"s3\" t=\"r\" />\n</Targets>").replace('guid="x1"', `guid="x1" ownerguid="${SYN}"`) + "</languageproject>").replace(/\n/g, "\r\n");
const PLSX = '<?xml version="1.0"?><LexiconSettings><WritingSystems><WritingSystem id="qaa"><LanguageName>Project</LanguageName></WritingSystem></WritingSystems></LexiconSettings>';
const whole = () => zip([["BackupSettings/BackupSettings.xml", "<x/>"], ["My Project 2020.fwdata", RELATED], ["SharedSettings/LexiconSettings.plsx", PLSX]]);
async function open(bytes_ = whole()) { const i = await X.open("My Project 2020 2026-01-01 0900.fwbackup", bytes_), got = X.list(i, "qaa", "en", X.suggested(i, "qaa")), p = P.create(), v = P.addVocabulary(p, got.vocabularies[0]); return { i, got, p, v, known: P.addKnown(p, v, got.known), own: P.layer(p, v, ""), en: P.layer(p, v, "en"), at: (s) => [v, s] }; }
const text = async (b) => { const u = Buffer.from(b), c = u.lastIndexOf("My Project 2020.fwdata") - 46, at = u.readUInt32LE(c + 42) + 30 + u.readUInt16LE(c + 28); return zlib.inflateRawSync(u.subarray(at, at + u.readUInt32LE(c + 20))).toString(); };

test("the language has the project's fuller name for it, not its code", async () => {
  const { i, p, v } = await open();
  assert.equal(X.suggested(i, "qaa"), "My Project"); assert.equal(X.called("qaa", p.vocabularies[v].languages), "My Project");
  assert.equal(P.open(JSON.parse(JSON.stringify(p))).vocabularies[v].languages.qaa, "My Project");
});
test("one project on both sides: links go both ways around, and never to the same sense", async () => {
  const { p, v, own, known, at } = await open();
  assert.equal(known, 1); P.answer(own, at("s1"), at("s5"), "related", { id: "ant", first: at("s5") });
  const links = C.between(P.view(own).pairs, v, v); assert.deepEqual(links.map((x) => x.l + x.r).sort(), ["s1s5", "s2s3", "s3s2", "s5s1"]);
  P.group(own, at("s1"), [at("s4")], "narrower"); assert.deepEqual(C.grouped(own.groups, v, v).map((x) => x.side + x.l + x.r).sort(), ["ls1s4", "rs4s1"]);
  assert.throws(() => P.answer(own, at("s1"), at("s1"), "same"), /itself/); assert.throws(() => P.group(own, at("s1"), [at("s1")], "narrower"));
  const q = P.create(), w = P.addVocabulary(q, { name: "Q", source: "FLEx", terms: { a: { n: "x", gloss: "dog, hound" }, b: { n: "y", gloss: "hound" }, c: { n: "x", gloss: "cat" } } });
  assert.equal(P.propose(P.layer(q, w, "en"), w, w), 1); assert.equal(P.propose(P.layer(q, w, "en"), w, w), 0); assert.deepEqual(P.layer(q, w, "en").pairs.flatMap((x) => [x.a[1], x.b[1]]).sort(), ["a", "b"]);
});
test("a new copy has the links as lexical relations, the other matches in a field, and all else as it was", async () => {
  const { p, v, own, at } = await open(), w = P.addVocabulary(p, { name: "Animals", terms: { bee: { n: "Bee <&", uri: "http://e/bee" } } }), before = await text(whole());
  P.answer(own, at("s1"), at("s5"), "related", { id: "ant", first: at("s1") }); P.answer(own, at("s4"), at("s5"), "same"); P.group(own, at("s1"), [at("s2"), at("s4")], "narrower"); P.answer(own, at("s1"), at("s6"), "different");
  p.vocabularies[v].relations.push({ id: "00new", name: "Male", abbr: "m", reverse: "Female", reverseAbbr: "f", kind: 2 }); P.answer(own, at("s2"), at("s6"), "related", { id: "00new", first: at("s6") });
  P.answer(p, at("s1"), [w, "bee"], "same");
  const out = await X.save("a.fwbackup", whole(), p, v), now = await text(out.bytes), i = await X.open(out.name, out.bytes);
  assert.match(out.name, /^My Project 2020 \d{4}-\d\d-\d\d \d{4} Vocabulary Matcher\.fwbackup$/);
  const has = Object.fromEntries(i.references.map((r) => [i.relations.find((t) => t.id === r.type).name + " " + r.targets.join(), 1]));
  assert.deepEqual(Object.keys(has).sort(), ["Antonym s1,s5", "Male s6,s2", "Specific s1,s2,s4", "Synonyms s2,s3", "Synonyms s4,s5"].sort());
  assert.deepEqual(i.relations.find((r) => r.id === "00new"), { id: "00new", name: "Male", abbr: "m", reverse: "Female", reverseAbbr: "f", kind: 2 });
  assert.match(now, /<Run ws="fr">same as Bee &lt;&amp; \[Animals\] http:\/\/e\/bee<\/Run>/); assert.equal((now.match(/<AdditionalFields>/g) || []).length, 1); assert.ok(!/[^\r]\n/.test(now));
  assert.ok(out.notes.some((n) => /1 "not the same" answer left out/.test(n)) && out.notes.some((n) => /1 link was in the project already/.test(n)));
  const kept = now.split("\r\n"); let k = 0; for (const line of before.split("\r\n")) { k = kept.indexOf(line, k) + 1; assert.ok(k, "lost: " + line); }  // every old line, in order
  P.answer(p, at("s1"), [w, "bee"], "cleared"); const again = await X.save("a.fwbackup", out.bytes, p, v);  // saving once more adds nothing twice, and the old match goes
  assert.equal((await X.open("a.fwbackup", again.bytes)).references.length, 5); assert.ok(!(await text(again.bytes)).includes("<Custom "));
});
test("a set of synonyms grows only by senses that are all linked, and an order is joined end to end", async () => {
  const { p, v, own, at } = await open(zip([["My Project 2020.fwdata", RELATED + ""]]));
  for (const [a, b] of [["s1", "s4"], ["s4", "s5"], ["s1", "s5"], ["s5", "s6"]]) P.answer(own, at(a), at(b), "same");
  p.vocabularies[v].relations.push({ id: "row", name: "Days", abbr: "", reverse: "", reverseAbbr: "", kind: 4 }); for (const [a, b] of [["s2", "s4"], ["s1", "s2"]]) P.answer(own, at(a), at(b), "related", { id: "row", first: at(a) });
  const i = await X.open("a.fwbackup", (await X.save("a.fwbackup", whole(), p, v)).bytes), sets = (t) => i.references.filter((r) => r.type === t).map((r) => r.targets.join()).sort();
  assert.deepEqual(sets(SYN), ["s1,s4,s5", "s2,s3", "s5,s6"]); assert.deepEqual(sets("row"), ["s1,s2,s4"]);
});
test("a project file gives a project file, and a backup of another project is refused", async () => {
  const { p, v, own, at } = await open(); P.answer(own, at("s1"), at("s4"), "same");
  const out = await X.save("My Project 2020.fwdata", bytes(RELATED), p, v); assert.match(out.name, /\.fwdata$/); assert.equal((await X.open("x.fwdata", out.bytes)).references.length, 2);
  const other = P.create(), o = P.addVocabulary(other, { name: "Other", source: "FLEx", terms: { zz: { n: "z" } } }); await assert.rejects(X.save("a.fwbackup", whole(), other, o), /another project/);
});
test("each language has its own links: a bat is a bird in one and not in the other, and FLEx is told which is which", async () => {
  const { i, p, v, own, en, at } = await open();
  P.group(own, at("s1"), [at("s4")], "narrower"); P.answer(en, at("s1"), at("s4"), "different"); P.group(en, at("s5"), [at("s4")], "narrower"); P.answer(en, at("s1"), at("s6"), "same");
  assert.equal(own.groups.length, 1); assert.equal(en.groups.length, 1); assert.equal(P.view(en).pairs.length, 2); assert.equal(p.pairs.length, 0);
  const out = await X.save("a.fwbackup", whole(), p, v), j = await X.open(out.name, out.bytes), name = (t) => j.relations.find((r) => r.id === t);
  assert.deepEqual(j.references.map((r) => name(r.type).name + " " + r.targets.join()).sort(), ["Specific (English) s5,s4", "Specific s1,s4", "Synonyms (English) s1,s6", "Synonyms s2,s3"]);
  assert.match(await text(out.bytes), /<Description>\r\n<AStr ws="fr">\r\n<Run ws="fr">Based on the meaning of the English glosses/);
  const t = j.relations.find((r) => r.name === "Specific (English)"); assert.deepEqual([t.reverse, t.view, t.base, t.kind], ["Generic (English)", "en", GEN, 3]);
  const q = P.create(), got = X.list(j, "qaa", "en"), w = P.addVocabulary(q, got.vocabularies[0]);  // and read back, each goes to its own language
  assert.equal(P.addKnown(q, w, got.known), 4); assert.deepEqual([P.layer(q, w, "").groups[0].whole[1], P.layer(q, w, "en").groups[0].whole[1]], ["s1", "s5"]);
  const again = await X.open("a.fwbackup", (await X.save("a.fwbackup", out.bytes, q, w)).bytes); assert.deepEqual([again.references.length, again.relations.length], [j.references.length, j.relations.length]);
  assert.equal(i.relations.filter((r) => r.view).length, 0);
});
test("versions, saved projects, and removed lists keep each language's links right", async () => {
  const { p, v, own, en, at } = await open(); P.answer(en, at("s1"), at("s4"), "same"); P.saveVersion(p, "One"); P.answer(en, at("s1"), at("s4"), "different"); P.answer(own, at("s1"), at("s5"), "same");
  assert.deepEqual([P.versions(p)[0].differs, P.versions(p)[0].answers], [2, 2]);
  const r = P.open(JSON.parse(JSON.stringify(p))); P.restoreVersion(r, 1); assert.equal(P.layer(r, v, "en").pairs[0].decision, "same"); assert.equal(P.layer(r, v, "").pairs.length, 1);
  assert.ok(p.log.some((e) => e.view === "en")); P.removeVocabulary(r, v); assert.deepEqual(Object.keys(r.layers), []);
  const old = JSON.parse(JSON.stringify(P.create())); delete old.layers; old.versions = [{ id: 1, name: "Old", time: "", pairs: [], groups: [], looked: [], waiting: [] }]; assert.equal(P.versions(P.open(old))[0].differs, 0);
});
test("the last answer can be taken back, in its own language only", async () => {
  const { own, en, at, p } = await open(); P.answer(en, at("s1"), at("s4"), "same"); const was = P.snapshot(own);
  P.group(own, at("s1"), [at("s4")], "narrower"); P.answer(own, at("s1"), at("s5"), "same"); P.takeBack(own, was);
  assert.deepEqual(P.snapshot(own), was); assert.equal(en.pairs.length, 1); assert.equal(p.log.at(-1).undone, true);
  P.answer(own, at("s2"), at("s3"), "different"); assert.equal(was.pairs[0].decision, "same");  // the copy is its own
});
test("matches with another list are kept for each language too, and FLEx, files, and versions say which", async () => {
  const { p, v, own, en, at } = await open(), w = P.addVocabulary(p, { name: "Animals", terms: { bird: { n: "Bird", uri: "http://e/bird" }, milk: { n: "Milk" } } }), B = (i) => [w, i];
  assert.equal(P.ownerOf(p, w, v), v); assert.equal(P.ownerOf(p, w, w), null); assert.equal(P.propose(en, v, w), 1);
  P.group(own, B("bird"), [at("s4")], "narrower"); P.answer(en, at("s4"), B("bird"), "different"); P.answer(en, at("s2"), B("milk"), "same"); assert.equal(p.pairs.length + p.groups.length, 0);
  const now = await text((await X.save("a.fwbackup", whole(), p, v)).bytes); assert.match(now, />In My Project, narrower than Bird \[Animals\] http:\/\/e\/bird</); assert.match(now, />In English, same as Milk \[Animals\]</);
  const all = P.everyMatch(p, {}); assert.deepEqual(all.map((m) => m.note).sort(), ["As seen in My Project (qaa)", "As seen in en (en)", "As seen in en (en)"]);
  const sssom = F.MATCHES.find((f) => f.key === "sssom"), file = sssom.write(p, all, { version: "1", license: "", title: "" }).text, q = P.create(); P.addVocabulary(q, p.vocabularies[v]); P.addVocabulary(q, p.vocabularies[w]);
  assert.equal(P.addMatches(q, F.read("a.sssom.tsv", bytes(file), "en").matches).added, 3); assert.equal(P.layer(q, v, "").groups.length, 1); assert.equal(P.layer(q, v, "en").pairs.length, 2);
  P.saveVersion(p, "One"); P.removeVocabulary(p, w); assert.equal(own.groups.length, 0); assert.equal(P.versions(p)[0].answers, 4);
});
