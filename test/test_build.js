"use strict";
const test = require("node:test"), assert = require("node:assert"), { build, EXAMPLES } = require("../build.js"), F = require("../src/formats.js"), P = require("../src/project.js"), fs = require("fs"), path = require("path");
test("the page is whole: version and license in it, no outside files, no way to send anything", () => {
  const { page, version } = build();
  assert.ok(page.includes(`Vocabulary Matcher ${version}`) && page.includes("Copyright 2026 Hugh Paterson III"));
  assert.doesNotMatch(page, /<script[^>]+src=|<link|__VERSION__|__LICENSE__|SCRIPTS -->|\bfetch\(|XMLHttpRequest|sendBeacon|WebSocket/);
  assert.match(page, /default-src 'none'/);
  for (const m of page.matchAll(/<script>([^]*?)<\/script>/g)) new Function(m[1]);
});
const dir = path.join(__dirname, "../examples");
const opened = (...sets) => { const p = P.create(); for (const n of sets.flatMap((i) => EXAMPLES[i][1])) { const g = F.read(n, fs.readFileSync(path.join(dir, n))); assert.deepEqual(g.notes, []); g.vocabularies.forEach((v) => P.addVocabulary(p, v)); P.addMatches(p, g.matches); } return p; };
test("every example opens whole, and leaves something to do", () => {
  EXAMPLES.forEach(([title], i) => {
    const p = opened(i), lists = Object.values(p.vocabularies);
    assert.equal(lists.length, 2, title); assert.equal(p.waiting.length, 0, title); assert.ok(p.pairs.length + p.groups.length >= 2, title);
    for (const v of lists) for (const t of Object.values(v.terms)) { assert.ok(t.n && t.def && t.uri, title + ": " + t.n); for (const b of t.p) assert.ok(v.terms[b], title + ": " + t.n); }
  });
});
test("breeds and cars have Wikidata addresses and Wikipedia links, each used once", () => {
  const p = opened(0, 1), at = (n) => Object.values(Object.values(p.vocabularies).find((v) => v.name === n).terms);
  const all = [...at("Animal breeds"), ...at("Car makes and models")], real = all.filter((t) => /^http:\/\/www\.wikidata\.org\/entity\/Q\d+$/.test(t.uri));
  assert.equal(all.length - real.length, 7); assert.equal(new Set(real.map((t) => t.uri)).size, real.length);
  for (const t of all) assert.match(t.links.en, /^https:\/\/en\.wikipedia\.org\/wiki\//, t.n);
});
test("the animals example shows one disagreement as soon as it opens", () => {
  const C = require("../src/match-core.js"), p = opened(0), [l, r] = Object.keys(p.vocabularies), t = (v) => p.vocabularies[v].terms, seen = P.view(p);
  const odd = C.disagreements([...C.between(seen.pairs, l, r), ...C.grouped(seen.groups, l, r)], t(l), t(r));
  assert.deepEqual(odd.map((d) => [t(l)[d.l].n, t(l)[d.under.l].n, d.only]), [["Pony", "Horse", "l"]]);
});
test("animals and cars share names that do not mean the same", () => {
  const p = opened(0, 1), key = (n) => Object.keys(p.vocabularies).find((v) => p.vocabularies[v].name === n);
  assert.equal(Object.keys(p.vocabularies).length, 4);
  assert.ok(P.propose(p, key("Animal breeds"), key("Car makes and models")) >= 1);
});
test("the music example opens as before", () => {
  const p = P.create();
  for (const n of ["music-school.ttl", "concert-hall.csv", "music-matches.sssom.tsv"]) { const g = F.read(n, fs.readFileSync(path.join(dir, n))); g.vocabularies.forEach((v) => P.addVocabulary(p, v)); P.addMatches(p, g.matches); assert.deepEqual(g.notes, []); }
  assert.deepEqual([Object.keys(p.vocabularies).length, p.pairs.length, p.groups.length, p.waiting.length], [2, 4, 1, 0]);
});
test("the footer names the version, its date, and the license, and no mark is left unfilled", () => {
  const fs = require("node:fs"), path = require("node:path"), at = (...p) => path.join(__dirname, "..", ...p);
  const page = fs.readFileSync(at("dist", "vocabulary-matcher.html"), "utf8"), { version } = JSON.parse(fs.readFileSync(at("package.json"), "utf8"));
  const foot = /<footer id="colophon">[\s\S]*?<\/footer>/.exec(page)[0];
  assert.ok(foot.includes('<a href="https://github.com/HughP/vocabulary-matcher" target="_blank" rel="noopener">GitHub</a>'));
  assert.match(foot, new RegExp(`${version}, [A-Z][a-z]+ \\d{1,2}, \\d{4}<`)); assert.match(foot, /MIT License/); assert.match(foot, /Hugh Paterson III/);
  assert.doesNotMatch(page, /__(VERSION|DATE|LICENSE|OFL|FONTS|DAY)__/);
});
test("the page has no Windows line ends, which would make the browser refuse its scripts", () => assert.doesNotMatch(require("../build.js").build().page, /\r/));
