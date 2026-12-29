"use strict";
const test = require("node:test"), assert = require("node:assert"), P = require("../src/project.js"), F = require("../src/formats.js"), R = require("../src/rdf.js");

function sample() {
  const p = P.create(); p.reviewer = "A. Reviewer";
  P.addVocabulary(p, { name: "Birds & beasts", uri: "http://example.org/a", terms: {
    animal: { n: "Animal", q: ["Beast", 'Say "ah", <b>'], p: [], def: "Line one\nline two & é ʿ", uri: "http://example.org/a/animal" },
    owl: { n: "Owl", q: [], p: ["animal"], uri: "http://example.org/a/owl" }, hawk: { n: "Hawk", q: [], p: ["animal"], uri: "http://example.org/a/hawk" }, night: { n: "Night Bird", raw: "NightBird", q: [], p: ["animal"], uri: "http://example.org/a/NightBird" } } });
  P.addVocabulary(p, { name: "Second", uri: "http://example.org/b#", terms: Object.fromEntries(["animal", "strigiform", "raptor", "bird", "fish", "eagle"].map((n) => [n, { n, q: [], p: [], uri: "http://example.org/b#" + n }])) });
  const [a, b] = Object.keys(p.vocabularies);
  P.propose(p, a, b);
  P.answer(p, [a, "animal"], [b, "animal"], "same");
  P.answer(p, [a, "owl"], [b, "strigiform"], "close");
  P.answer(p, [a, "owl"], [b, "fish"], "different");
  P.group(p, [a, "animal"], [[b, "bird"], [b, "fish"]], "narrower");
  P.group(p, [b, "raptor"], [[a, "hawk"], [a, "owl"]], "either");
  P.group(p, [b, "eagle"], [[a, "hawk"], [a, "night"]], "both");
  return { p, a, b };
}
const words = (terms) => Object.values(terms).map((t) => [t.uri, t.n, [...t.q].sort(), t.def || "", t.p.length]).sort();
/* What each match says, however it is turned. */
const say = (ms) => ms.flatMap((m) => m.parts ? [[m.relation, m.s.uri, ...m.parts.map((t) => t.uri).sort()].join(" ")] : [m.relation === "broad" ? `narrow ${m.o.uri} ${m.s.uri}` : m.relation === "narrow" ? `narrow ${m.s.uri} ${m.o.uri}` : [m.relation, ...[m.s.uri, m.o.uri].sort()].join(" ")]).sort();

test("Wikipedia links are read and written where a format has a place for them", () => {
  const links = { en: "https://en.wikipedia.org/wiki/Chihuahua_(dog_breed)", fr: "https://fr.wikipedia.org/wiki/Hibou_%C3%A9" }, p = P.create();
  const v = P.addVocabulary(p, { name: "Pets", uri: "http://example.org/p", terms: { a: { n: "A", q: [], p: [], uri: "http://example.org/p/a", links: { ...links, xx: "javascript:alert(1)" } } } });
  const kept = F.WORDS.filter((f) => { const t = Object.values(F.read("p." + f.ext, f.write(p, v, []).text).vocabularies[0].terms)[0]; if (t.links) assert.deepEqual(t.links, links); return t.links; }).map((f) => f.key);
  assert.deepEqual(kept.sort(), F.WORDS.map((f) => f.key).filter((k) => /^(skos|owl|csv)/.test(k)).sort());
});
for (const f of F.WORDS) test(`a list written as ${f.name} reads back the same`, () => {
  const { p, a, b } = sample(), ms = f.holds ? P.matchesOf(p, { between: [a, b] }) : [], got = F.read("birds." + f.ext, f.write(p, a, ms).text);
  assert.equal(got.vocabularies.length, 1);
  assert.deepEqual(words(got.vocabularies[0].terms), words(p.vocabularies[a].terms));
  if (f.holds) assert.ok(got.matches.some((m) => m.relation === "exact" && m.o && m.o.uri.endsWith("b#animal")), "its matches came along");
});
const HELD = { sssom: /./, csv: /./, "skos-ttl": /^(exact|close|related|narrow)/, "skos-rdf": /^(exact|close|related|narrow)/, "skos-jsonld": /^(exact|close|related|narrow)/, "owl-ttl": /./, "owl-rdf": /./, align: /^(exact|close|related|narrow)/ };
for (const f of F.MATCHES) test(`matches written as ${f.name} read back the same`, () => {
  const { p, a, b } = sample(), ms = P.matchesOf(p, { between: [a, b], proposals: !!f.proposals }), out = f.write(p, ms, { between: [a, b], version: "1" }), got = F.read("m." + f.ext, out.text);
  const loses = !f.proposals, want = say(ms.filter((m) => !(loses && m.state === "rejected"))).filter((s) => HELD[f.key].test(s));
  const extra = f.key.startsWith("skos") ? ["narrow http://example.org/b#raptor http://example.org/a/hawk", "narrow http://example.org/b#raptor http://example.org/a/owl"] : [];
  assert.deepEqual(say(got.matches), [...want, ...extra].sort());
  if (loses) assert.ok(out.notes.length, "says what was left out");
  if (f.proposals) {
    assert.deepEqual(got.matches.map((m) => m.state).sort(), ms.map((m) => m.state).sort());
    assert.ok(got.matches.filter((m) => m.state !== "proposed").every((m) => m.by === "A. Reviewer" && /^\d{4}-/.test(m.day)));
  }
});
test("the direction of a broader link is right in every format", () => {
  const { p, a, b } = sample(), ms = P.matchesOf(p, { between: [b, a] }), w = (k) => F.MATCHES.find((f) => f.key === k).write(p, ms, { between: [b, a] }).text;
  assert.match(w("skos-ttl"), /b#bird>\n(.*\n)?.*broadMatch <http:\/\/example.org\/a\/animal>/);
  assert.match(w("owl-ttl"), /b#bird>\n\s+rdfs:subClassOf <http:\/\/example.org\/a\/animal>/);
  assert.match(w("sssom"), /:bird\tbird\tskos:broadMatch\t\t[a-z_]+:animal\t/);
  assert.match(w("align"), /b#bird"\/>\s+<entity2 rdf:resource="http:\/\/example.org\/a\/animal"\/>\s+<relation>&lt;</);
});
test("matches that arrive before their lists wait for them", () => {
  const { p, a, b } = sample(), text = F.MATCHES[0].write(p, P.matchesOf(p), {}).text, q = P.create();
  assert.ok(P.addMatches(q, F.read("m.tsv", text).matches).waiting > 5);
  for (const v of [a, b]) { P.addVocabulary(q, F.read("v.ttl", F.WORDS[0].write(p, v, []).text).vocabularies[0]); P.settle(q); }
  assert.equal(q.waiting.length, 0);
  assert.deepEqual(say(P.matchesOf(q)), say(P.matchesOf(p)));
});
test("a file never changes an answer already given, and reading it twice adds nothing", () => {
  const { p, a, b } = sample(), ms = F.read("m.tsv", F.MATCHES[0].write(p, P.matchesOf(p), {}).text).matches;
  P.answer(p, [a, "animal"], [b, "animal"], "different");
  const before = JSON.stringify([p.pairs, p.groups]);
  assert.equal(P.addMatches(p, ms).added, 0);
  assert.equal(JSON.stringify([p.pairs, p.groups]), before);
});
test("a saved project opens the same, and a term it lacks is dropped", () => {
  const { p } = sample(), q = F.read("x.json", JSON.stringify(p)).project;
  assert.deepEqual(JSON.parse(JSON.stringify(q)), JSON.parse(JSON.stringify(p)));
  const d = JSON.parse(JSON.stringify(p)); d.pairs.push({ a: ["nope", "x"], b: ["nope", "y"], decision: "same" });
  assert.equal(P.open(d).pairs.length, p.pairs.length);
});
test("the answer rules", () => {
  const { p, a, b } = sample(), A = (i) => [a, i], B = (i) => [b, i];
  assert.equal(p.pairs.find((x) => x.b[1] === "fish" && x.a[1] === "animal"), undefined);
  P.group(p, B("bird"), [A("animal")], "narrower");  // the newer answer turns the older link around
  assert.equal(p.groups.filter((g) => g.whole[1] === "animal" && g.parts[0][1] === "bird").length, 0);
  P.group(p, B("raptor"), [A("hawk"), A("owl"), A("night")], "either");
  assert.equal(p.groups.filter((g) => g.whole[1] === "raptor").length, 1);
  P.group(p, B("animal"), [A("animal")], "narrower");  // a broader link takes back "same"
  assert.equal(p.pairs.find((x) => x.a[1] === "animal" && x.b[1] === "animal").decision, null);
  P.group(p, B("animal"), [A("animal")], "cleared");
  assert.equal(P.view(p).pairs.find((x) => x.a[1] === "animal" && x.b[1] === "animal").state, "proposed");
  assert.throws(() => P.group(p, A("owl"), [A("owl")], "narrower")); assert.throws(() => P.answer(p, A("owl"), A("owl"), "same"));  // never to itself
  assert.throws(() => P.group(p, A("owl"), [B("bird")], "either"));
});
test("Turtle's harder parts", () => {
  const t = R.parseTurtle('@prefix : <http://e/> . PREFIX x: <http://x/>\n# note\n:a a x:B ; x:p "one", """two "quoted"\n\\u00e9"""@fr-CA, 3.5, true ; x:q [ x:r (1 "b") ; ] .\n<http://e/z> x:p x:a\\,b, x:c.d. ');
  assert.equal(t.length, 13);
  assert.deepEqual(t.find((y) => y[2].lang === "fr-CA")[2].v, 'two "quoted"\né');
  assert.ok(t.some((y) => y[2].u === "http://x/a,b") && t.some((y) => y[2].u === "http://x/c.d"));
  assert.throws(() => R.parseTurtle("<http://e/a> <http://e/b> "), /line 1/);
  assert.throws(() => R.parseTurtle("x:a x:b x:c ."), /not declared/);
});
test("JSON-LD with a context in the file, and one with a context elsewhere", () => {
  const g = F.read("c.jsonld", JSON.stringify({ "@context": { skos: "http://www.w3.org/2004/02/skos/core#", id: "@id", type: "@type", label: { "@id": "skos:prefLabel", "@container": "@language" }, broader: { "@id": "skos:broader", "@type": "@id" } }, "@graph": [{ id: "http://e/1", type: "skos:Concept", label: { en: "One", fr: "Un" } }, { id: "http://e/2", type: "skos:Concept", label: { en: "Two" }, broader: "http://e/1" }] }));
  assert.deepEqual(Object.values(g.vocabularies[0].terms).map((t) => [t.n, t.p.length]), [["One", 0], ["Two", 1]]);
  assert.throws(() => F.read("c.jsonld", '{"@context":"https://e/c","@id":"http://e/1"}'), /not fetched/);
});
test("binary MARC", () => {
  const E = "\x1e", S = "\x1f", fields = [["001", "x1" + E], ["150", `  ${S}aCafé` + E], ["450", `  ${S}aCoffee house` + E]], bytes = (s) => Buffer.from(s, "utf8");
  let dir = "", body = "", at = 0;
  for (const [t, d] of fields) { const n = bytes(d).length; dir += t + String(n).padStart(4, "0") + String(at).padStart(5, "0"); body += d; at += n; }
  const base = 24 + dir.length + 1, size = base + at + 1, rec = `${String(size).padStart(5, "0")}nz  a22${String(base).padStart(5, "0")}n  4500${dir}${E}${body}\x1d`;
  const g = F.read("a.mrc", new Uint8Array(bytes(rec + rec.replace("x1", "x2"))));
  assert.equal(g.format, "MARC 21");
  assert.deepEqual(Object.values(g.vocabularies[0].terms).map((t) => [t.n, t.q]), [["Café", ["Coffee house"]], ["Café", ["Coffee house"]]]);
});
test("a SSSOM file from elsewhere", () => {
  const g = F.read("x.sssom.tsv", "#curie_map:\n#  A: http://a/\n#  B: \"http://b/\"\n#mapping_date: 2024-01-02\nsubject_id\tsubject_label\tpredicate_id\tobject_id\tobject_label\tmapping_justification\tconfidence\nA:1\tone\tskos:exactMatch\tB:1\tuno\tsemapv:LexicalMatching\t0.8\nA:2\ttwo\tskos:broadMatch\tB:2\tdos\tsemapv:ManualMappingCuration\t\nA:3\tx\tex:odd\tB:3\ty\tsemapv:LexicalMatching\t\n");
  assert.deepEqual(g.matches.map((m) => [m.s.uri, m.o.uri, m.relation, m.state, m.confidence, m.day]), [["http://a/1", "http://b/1", "exact", "proposed", 0.8, "2024-01-02"], ["http://a/2", "http://b/2", "broad", "added", undefined, "2024-01-02"]]);
  assert.equal(g.notes.length, 2);
});
test("plain lists, tables with other separators, and odd files", () => {
  assert.deepEqual(Object.values(F.read("a.txt", "Dog\nCat\n").vocabularies[0].terms).map((t) => t.n), ["Dog", "Cat"]);
  assert.equal(Object.values(F.read("a.csv", "id;label;broader\n1;Dog;\n2;Pug;Dog\n").vocabularies[0].terms)[1].p[0], "1");
  assert.equal(Object.keys(F.read("a.csv", new Uint8Array([0x6e, 0x61, 0x6d, 0x65, 10, 0x43, 0x61, 0x66, 0xe9])).vocabularies[0].terms)[0], "Café");
  assert.throws(() => F.read("a.xlsx", new Uint8Array([0x50, 0x4b, 3, 4])), /CSV/);
  assert.throws(() => F.read("a.png", new Uint8Array([137, 80, 78, 71, 0, 1])), /not a text file/);
  assert.throws(() => F.read("a.ttl", "<x> <y> "), /Turtle/);
  assert.throws(() => F.read("a.html", "<!DOCTYPE html><html></html>"), /web page/);
  assert.throws(() => F.read("a.xml", "<x><y></x>"), /broken/);
  assert.throws(() => F.read("a.csv", "  "), /empty/);
});
test("names such as __proto__ and constructor are only names", () => {
  const p = P.create(), v = P.addVocabulary(p, F.read("a.csv", "id,name\n__proto__,Odd\nconstructor,Odder\n").vocabularies[0]);
  assert.equal(Object.keys(p.vocabularies[v].terms).length, 2);
  assert.equal({}.n, undefined);
});

test("a looked-at mark is kept in the project file, can be taken back, and goes with its list", () => {
  const { p } = sample(), [a, b] = Object.keys(p.vocabularies);
  P.look(p, [a, "owl"], [b, "bird"], ["animal", "animal"], true);
  const again = P.open(JSON.parse(JSON.stringify(p)));
  assert.deepEqual(again.looked.map((x) => [x.a, x.b, x.over, x.by]), [[[a, "owl"], [b, "bird"], ["animal", "animal"], "A. Reviewer"]]);
  P.look(again, [b, "bird"], [a, "owl"], ["animal", "animal"], false);
  assert.equal(again.looked.length, 0);
  assert.equal(P.open({ ...JSON.parse(JSON.stringify(p)), looked: [{ a: [a, "owl"], b: [b, "bird"], over: ["gone", "animal"] }, {}, null] }).looked.length, 0);
  assert.deepEqual(P.open({ ...JSON.parse(JSON.stringify(p)), looked: undefined }).looked, [], "a project from an earlier version opens");
  P.removeVocabulary(p, b); assert.equal(p.looked.length, 0);
});

test("going back to a version brings every match back, saves what was there, and can be undone", () => {
  const { p, a, b } = sample(), say = (q) => JSON.stringify([q.pairs, q.groups, q.looked, q.waiting]), first = say(p);
  P.saveVersion(p, " Before ");
  assert.deepEqual(P.versions(p).map((v) => [v.name, v.differs]), [["Before", 0]]);
  P.answer(p, [a, "animal"], [b, "animal"], "different"); P.group(p, [a, "animal"], [[b, "fish"]], "narrower"); P.look(p, [a, "owl"], [b, "bird"], ["animal", "animal"], true);
  const second = say(p);
  assert.equal(P.versions(p)[0].differs, 2);
  const q = P.open(JSON.parse(JSON.stringify(p)));  // versions are in the project file
  assert.deepEqual(P.restoreVersion(q, 1), { kept: "Before going back to “Before”", missing: 0 });
  assert.equal(say(q), first);
  assert.deepEqual(P.restoreVersion(q, 2), { kept: null, missing: 0 });
  assert.equal(say(q), second);
  P.answer(q, [a, "animal"], [b, "animal"], "cleared");
  assert.equal(JSON.stringify(q.versions[1].pairs), JSON.stringify(JSON.parse(second)[0]), "a later answer does not reach into a version");
  P.removeVersion(q, 1); assert.deepEqual(q.versions.map((v) => v.id), [2]);
  assert.throws(() => P.restoreVersion(q, 1));
});
test("a version whose list is gone says what could not come back, and odd versions in a file are passed over", () => {
  const { p, a, b } = sample();
  P.saveVersion(p, "one"); P.removeVocabulary(p, b);
  assert.ok(P.restoreVersion(p, 1).missing > 0); assert.equal(p.pairs.length, 0);
  assert.deepEqual(P.open({ ...JSON.parse(JSON.stringify(p)), versions: [null, { id: 1 }, { id: "x", pairs: [], groups: [], looked: [], waiting: [] }] }).versions, []);
  assert.deepEqual(P.open({ ...JSON.parse(JSON.stringify(p)), versions: undefined }).versions, []);
});
test("pairs proposed by score leave out those that have an answer, a group, or a proposal", () => {
  const { p, a, b } = sample(), n = p.pairs.length;
  assert.equal(P.proposePairs(p, a, b, [{ l: "animal", r: "animal" }, { l: "animal", r: "bird" }, { l: "night", r: "bird" }, { l: "night", r: "bird" }], "the score"), 1);
  assert.equal(p.pairs.length, n + 1);
  assert.deepEqual([P.view(p).pairs.at(-1).state, P.view(p).pairs.at(-1).how], ["proposed", "the score"]);
});
const FIELD = (tag, i1, i2, ...sub) => `<datafield tag="${tag}" ind1="${i1}" ind2="${i2}">${sub.map(([c, t]) => `<subfield code="${c}">${t}</subfield>`).join("")}</datafield>`;
const RECORDS = `<collection xmlns="http://www.loc.gov/MARC21/slim">${[
  ["n1", FIELD("100", "1", " ", ["a", "Example, Ada,"], ["d", "1900-1980"]), FIELD("400", "1", " ", ["a", "Sample, Ada"])], ["n2", FIELD("110", "2", " ", ["a", "Example Library."], ["b", "Map Room"])], ["n3", FIELD("151", " ", " ", ["a", "Exampleland"])],
  ["n4", FIELD("151", " ", " ", ["a", "Example City (Exampleland)"]), FIELD("551", " ", " ", ["w", "g"], ["a", "Exampleland"])], ["n5", FIELD("150", " ", " ", ["a", "Owls"], ["z", "Exampleland"])], ["n6", FIELD("155", " ", " ", ["a", "Maps"])], ["n7", FIELD("100", "3", " ", ["a", "Example family"])], ["n8", FIELD("130", " ", "0", ["a", "Example hymn"])],
].map(([id, ...f]) => `<record><controlfield tag="001">${id}</controlfield>${f.join("")}</record>`).join("")}</collection>`;
const library = () => { const p = P.create(), v = P.addVocabulary(p, F.read("local.xml", RECORDS).vocabularies[0]); return { p, v }; }, by = (key) => F.WORDS.find((f) => f.key === key);
const tags = (text, n) => [...text.matchAll(/<datafield tag="(\d+)" ind1="(.)" ind2="(.)">(.*?)<\/datafield>/g)].filter((m) => m[1][0] === n).map((m) => [m[1], m[2], m[3], m[4].replace(/<subfield code="(.)">/g, "$$$1").replace(/<\/subfield>/g, "")].join("|"));
test("MARC keeps what kind of heading each one is, with its subfields", () => {
  const { p, v } = library(), text = by("marc").write(p, v, []).text;
  assert.deepEqual(tags(text, "1"), ["100|1| |$aExample, Ada,$d1900-1980", "110|2| |$aExample Library.$bMap Room", "151| | |$aExampleland", "151| | |$aExample City (Exampleland)", "150| | |$aOwls$zExampleland", "155| | |$aMaps", "100|3| |$aExample family", "130| |0|$aExample hymn"]);
  assert.deepEqual(tags(text, "4"), ["400|1| |$aSample, Ada"]); assert.match(tags(text, "5")[0], /^551\| \| \|\$wg\$aExampleland\$0/);
  const q = P.open(JSON.parse(JSON.stringify(P.save ? P.save(p) : p))); assert.equal(by("marc").write(q, v, []).text, text, "and a whole project keeps them too");
});
test("a match in MARC goes in the field for the other term's kind", () => {
  const { p, v } = library(), w = P.addVocabulary(p, { name: "Other", terms: { x: { n: "Land of Examples", uri: "http://e/x", kind: "Geographic" }, y: { n: "Bird", uri: "http://e/y" } } }), key = (n) => Object.keys(p.vocabularies[v].terms).find((i) => p.vocabularies[v].terms[i].n === n);
  P.answer(p, [v, key("Exampleland")], [w, "x"], "same"); P.answer(p, [v, key("Maps")], [w, "y"], "close");
  const out = tags(by("marc").write(p, v, P.matchesOf(p, { between: [v, w] })).text, "7"); assert.match(out[0], /^751\| \|4\|\$aLand of Examples\$0/); assert.match(out[1], /^750\| \|4\|\$aBird\$0/);
});
test("MADS keeps the kinds, there and back, and a list without them is made of topics", () => {
  const { p, v } = library(), text = by("mads").write(p, v, []).text, got = Object.values(F.read("a.rdf", text).vocabularies[0].terms).map((t) => t.kind);
  assert.deepEqual(got, ["PersonalName", "CorporateName", "Geographic", "Geographic", "ComplexSubject", "GenreForm", "FamilyName", "Title"]);
  const q = P.create(), w = P.addVocabulary(q, F.read("a.rdf", text).vocabularies[0]); assert.deepEqual(tags(by("marc").write(q, w, []).text, "1").map((x) => x.slice(0, 3)), ["100", "110", "151", "151", "150", "155", "100", "130"]);
  const s = sample(); assert.ok(tags(by("marc").write(s.p, s.a, []).text, "1").every((x) => x.startsWith("150")));
});
test("a MADS subject in parts takes the kind of its first part", () => {
  const M = "http://www.loc.gov/mads/rdf/v1#", g = F.read("a.ttl", `@prefix m: <${M}> . <http://e/1> a m:ComplexSubject, m:Authority ; m:authoritativeLabel "Exampleland--History" ; m:componentList ( [ a m:Geographic ] [ a m:Topic ] ) .`);
  assert.deepEqual(Object.values(g.vocabularies[0].terms).map((t) => [t.kind, t.tag]), [["ComplexSubject", "51"]]);
});
