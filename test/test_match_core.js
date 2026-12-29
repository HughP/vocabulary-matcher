const assert = require("node:assert"), test = require("node:test"), c = require("../src/match-core.js");
const t = (n, p = [], def = "", q = [n]) => ({ n, p, def, q });
const L = { a: t("Aspect"), b: t("Terminative Aspect", ["a"], "Denotes the termination of an event."), c: t("Case"), d: t("Dual Number") };
const R = { case: t("Case"), cess: t("Cessative Aspect", ["asp"], "Expresses the cessation or termination of an event."), asp: t("Aspect"), dog: t("Dog"), zed: t("Zed") };
const pair = (l, r, state = "proposed") => ({ a: ["x", l], b: ["y", r], state });
const pairs = [pair("a", "asp"), { a: ["y", "case"], b: ["x", "c"], state: "confirmed" }, pair("b", "cess"), pair("d", "dog", "rejected"), { a: ["x", "a"], b: ["z", "q"], state: "proposed" }];
const links = c.between(pairs, "x", "y"), ids = (rows) => rows.map((x) => x.id);

test("only the two chosen vocabularies' pairs are used, whichever way round they were saved", () => {
  assert.deepEqual(links.map((p) => [p.l, p.r]), [["a", "asp"], ["c", "case"], ["b", "cess"], ["d", "dog"]]);
  assert.deepEqual(c.between(pairs, "y", "x")[1], { l: "case", r: "c", ...pairs[1] });
});
test("the left is A to Z, or a tree that keeps every term, even in a circle", () => {
  assert.deepEqual(ids(c.leftOrder(L, "name")), ["a", "c", "d", "b"]);
  assert.deepEqual(c.leftOrder(L, "tree").map((x) => [x.id, x.depth]), [["a", 0], ["b", 1], ["c", 0], ["d", 0]]);
  assert.deepEqual(ids(c.leftOrder({ p: t("P", ["q"]), q: t("Q", ["p"]) }, "tree")).sort(), ["p", "q"]);
});
test("the right follows its matches, and a rejected pair does not count", () => {
  const left = c.leftOrder(L, "name");
  assert.deepEqual(ids(c.rightOrder(R, left, L, links, "beside")), ["asp", "case", "dog", "cess", "zed"]);
  assert.equal(c.rightOrder(R, c.leftOrder(L, "tree"), L, links, "tree").length, 5);
});
test("A to Z is A to Z on the right too, whatever is matched", () => {
  assert.deepEqual(ids(c.rightOrder(R, c.leftOrder(L, "name"), L, links, "name")), ["asp", "case", "cess", "dog", "zed"]);
  const crossed = c.between([pair("a", "zed"), pair("d", "asp"), pair("c", "case")], "x", "y"), left = c.leftOrder(L, "name"), m = c.anchors(left, c.rightOrder(R, left, L, crossed, "name"), crossed, "l");
  for (let n = 1; n < m.length; n++) assert.ok(m[n][0] > m[n - 1][0] && m[n][1] > m[n - 1][1]);
});
test("one far-off match does not decide the scrolling", () => {
  const rows = "abcdef".split("").map((id) => ({ id })), link = (l, r) => ({ l, r, state: "confirmed" });
  const m = c.anchors(rows, rows, [link("b", "f"), link("b", "b"), link("c", "c"), link("d", "a"), link("e", "e")], "l");
  assert.deepEqual(m, [[0, 0], [1, 1], [2, 2], [4, 4], [6, 6]]);
});
test("matched rows stay level, and the ends meet", () => {
  const left = c.leftOrder(L, "name"), right = c.rightOrder(R, left, L, links, "beside"), m = c.anchors(left, right, links, "l");
  assert.equal(c.level(m, 0), 0); assert.equal(c.level(m, 1), 1); assert.equal(c.level(m, 3), 3); assert.equal(c.level(m, 4), 5);
  assert.equal(c.level(c.anchors([], [], [], "l"), 3), 1);
  for (let n = 1; n < m.length; n++) assert.ok(m[n][0] > m[n - 1][0] && m[n][1] > m[n - 1][1]);
});
test("a term with another name is found by its definition, and known pairs are not offered", () => {
  const near = c.scorer(R, L).using([]);
  assert.equal(c.best(near, "r", "b", new Set())[0].id, "cess");
  assert.ok(!c.best(near, "r", "b", new Set(["cess"])).some((x) => x.id === "cess"));
});
test("the page's script has no mistakes in its grammar, and every element it names is on the page", () => {
  const page = require("node:fs").readFileSync(require("node:path").join(__dirname, "../src/page.html"), "utf8");
  const script = page.match(/<script>([\s\S]*)<\/script>/)[1];
  new Function(script.replace('"use strict";', ""));
  for (const [, id] of script.matchAll(/\$\("([\w-]+)"\)/g)) assert.ok(page.includes(`id="${id}"`) || script.includes(`id: "${id}"`), id);
});
test("a group becomes one link for each part, on whichever side its whole is", () => {
  const g = { whole: ["x", "a"], parts: [["y", "dog"], ["y", "zed"]], relation: "either" };
  assert.deepEqual(c.grouped([g], "x", "y").map((p) => [p.l, p.r, p.side]), [["a", "dog", "l"], ["a", "zed", "l"]]);
  assert.deepEqual(c.grouped([g], "y", "x").map((p) => [p.l, p.r, p.side]), [["dog", "a", "r"], ["zed", "a", "r"]]);
  assert.deepEqual(c.grouped([g], "x", "z"), []);
  assert.deepEqual([c.shape([], [1]), c.shape([1], [1]), c.shape([1], [1, 2]), c.shape([1, 2], [1, 2])], ["none", "pair", "group", "many"]);
});
test("a term under a broader one is narrower, on its own side only", () => {
  const under = { state: "group", side: "l", group: { relation: "narrower" } }, whole = { state: "group", side: "l", group: { relation: "either" } };
  assert.deepEqual([c.narrower([under], "r"), c.narrower([under], "l"), c.narrower([whole], "r"), c.narrower([under, { state: "proposed" }], "r"), c.narrower([], "r")], [true, false, false, false, false]);
});
test("a term keeps its equivalent while it is broader than others", () => {
  const states = { same: "confirmed", mine: "added", maybe: "proposed", no: "rejected", old: "group" }, f = (...x) => c.broaderParts(x, (y) => states[y]);
  assert.deepEqual(f("same", "new", "no", "old", "maybe", "mine"), { parts: ["new", "no", "old"], kept: ["same", "maybe", "mine"] });
  assert.deepEqual(f("same", "mine"), { parts: ["same", "mine"], kept: [] });
});
test("only terms with nothing left to answer are finished", () => {
  const f = (...states) => c.finished(states.map((state) => ({ state })));
  assert.deepEqual([f("confirmed"), f("added", "rejected"), f("group"), f("confirmed", "proposed"), f("proposed"), f("rejected"), f()], [true, true, true, false, false, false, false]);
});

/* The case that began this: one list puts Perfect under Tense, the other does not. */
const tense = {
  l: { tense: { n: "Tense", q: [], p: [] }, past: { n: "Past", q: [], p: ["tense"] }, remote: { n: "Remote", q: [], p: ["past"] }, perfect: { n: "Perfect", q: [], p: [] } },
  r: { T: { n: "Tense Property", q: [], p: ["Z"] }, Z: { n: "Property", q: [], p: ["T"] }, P: { n: "Past", q: [], p: ["T"] }, F: { n: "Future", q: [], p: ["T"] }, PF: { n: "Perfect Tense", q: [], p: ["T"] } } };
const mark = (l, r, set) => Object.assign({ l, r, state: "confirmed" }, set);
test("a same match implies broader links on both sides, and each has its reason", () => {
  const got = c.implied([mark("tense", "T"), mark("past", "P")], tense.l, tense.r), say = got.map((p) => `${p.side} ${p.l} ${p.r} ${p.via.l}`).sort();
  assert.ok(say.includes("l tense F tense") && say.includes("r past T tense"));
  assert.ok(say.includes("r remote P past"));
  assert.ok(!got.some((p) => p.l === "past" && p.r === "P") && !got.some((p) => p.l === "tense" && p.r === "T"), "a pair that has a match is not implied too");
});
test("only same matches that a person accepted imply anything", () => {
  for (const set of [{ state: "claude" }, { state: "proposed" }, { state: "rejected" }, { kind: "close" }, { kind: "related" }, { state: "group", group: {} }]) { assert.deepEqual(c.implied([mark("tense", "T", set)], tense.l, tense.r), []); assert.deepEqual(c.disagreements([mark("tense", "T", set), mark("perfect", "PF")], tense.l, tense.r), []); }
});
test("a term placed differently in the two lists is flagged once, with the list that puts it there", () => {
  const got = c.disagreements([mark("tense", "T"), mark("perfect", "PF"), mark("past", "P")], tense.l, tense.r);
  assert.deepEqual(got, [{ l: "perfect", r: "PF", under: { l: "tense", r: "T" }, only: "r", opposite: false }]);
});
test("lists that are the other way around say so, and only the nearest term is given", () => {
  const t = (p) => ({ n: "x", q: [], p }), L = { a: t([]), b: t(["a"]), c: t(["b"]) }, R = { A: t(["B"]), B: t([]), C: t([]) };
  const got = c.disagreements([mark("a", "A"), mark("b", "B"), mark("c", "C")], L, R);
  assert.deepEqual(got.filter((d) => d.l === "c").map((d) => d.under.l), ["b"]);
  assert.ok(got.some((d) => d.l === "b" && d.only === "l" && d.opposite) && got.some((d) => d.l === "a" && d.only === "r" && d.opposite));
});
test("a mark counts for its own four terms, whichever side the lists are on", () => {
  const d = { l: "perfect", r: "PF", under: { l: "tense", r: "T" } }, m = { a: ["x", "perfect"], b: ["y", "PF"], over: ["tense", "T"] };
  assert.ok(c.lookedAt([m], "x", "y")(d));
  assert.ok(c.lookedAt([m], "y", "x")({ l: "PF", r: "perfect", under: { l: "T", r: "tense" } }));
  assert.ok(!c.lookedAt([m], "x", "y")({ ...d, under: { l: "aspect", r: "T" } }) && !c.lookedAt([m], "x", "z")(d) && !c.lookedAt(undefined, "x", "y")(d));
});
test("in a single pair either side can be the broader, and the other side's term is the part", () => {
  const one = { l: ["left"], r: ["right"] }, asked = [], state = (l, r) => { asked.push([l, r]); return "claude"; };
  assert.deepEqual(c.underOne(one, "l", state).parts, ["right"]);
  assert.deepEqual(c.underOne(one, "r", state).parts, ["left"]);
  assert.deepEqual(asked.filter(([l, r]) => l !== "left" || r !== "right"), []);
  assert.deepEqual([c.underOne({ l: ["a", "b"], r: ["z"] }, undefined, () => "").one, c.underOne({ l: ["a", "b"], r: ["z"] }, undefined, () => "").parts], ["r", ["a", "b"]]);
});

/* The score */
const term = (n, set) => ({ n, q: [n], p: [], def: "", ...set });
test("the score rises with names, definitions, links, and broader terms, and gives its reasons", () => {
  const left = { top: term("Tense"), past: term("Past Tense", { p: ["top"], def: "A tense that locates an event before now." }), city: term("Syllabary"), q: term("Dog", { url: "http://www.wikidata.org/entity/Q144" }) };
  const right = { top: term("Tenses"), past: term("Past Tense", { p: ["top"], def: "The tense locating events before the present." }), same: term("Past tense"), city: term("Syllabaries"), q: term("Hound", { wd: [["Q144"]] }), other: term("Vowel") };
  const s = c.scorer(left, right), whole = s.of("past", "past").score;
  assert.ok(whole > s.of("past", "same").score && s.of("past", "same").score > s.of("past", "other").score);
  assert.equal(s.of("city", "city").name, 1);
  assert.ok(s.of("q", "q").link && s.of("q", "q").score >= 70 && !s.of("q", "other").link);
  assert.ok(s.of("past", "past").why.some((x) => x.startsWith("definitions share")));
  assert.equal(s.of("past", "past").near, 0.8);
  s.using([{ l: "top", r: "top", state: "confirmed" }]);
  assert.equal(s.of("past", "past").near, 1); assert.ok(s.of("past", "past").score > whole);
  for (const l of Object.keys(left)) for (const r of Object.keys(right)) { const x = s.of(l, r).score; assert.ok(x >= 0 && x <= 100); }
  assert.deepEqual(c.scorer({ a: term("") }, { b: term("") }).of("a", "b").name, 0);
});
test("the best terms leave out those given, and suggestions are each other's best and still free", () => {
  const left = { a: term("Glottal stop"), b: term("Glottal"), d: term("Vowel") }, right = { x: term("Glottal stop"), y: term("Glottal stops here"), z: term("Vowel") }, s = c.scorer(left, right);
  assert.equal(c.best(s, "l", "a", new Set())[0].id, "x"); assert.equal(c.best(s, "r", "z", new Set())[0].id, "d");
  assert.ok(!c.best(s, "l", "a", new Set(["x"])).some((k) => k.id === "x"));
  assert.deepEqual(c.suggest(s, [], 60).map((k) => [k.l, k.r]).sort(), [["a", "x"], ["d", "z"]]);
  assert.deepEqual(c.suggest(s, [{ l: "d", r: "z", state: "rejected" }, { l: "a", r: "x", state: "confirmed" }], 60), []);
});
test("the next pair to review follows the list or the score, and comes round to the start", () => {
  const w = [{ l: "a", r: "1", s: 50 }, { l: "b", r: "2", s: 90 }, { l: "c", r: "3", s: 10 }], place = (l) => "abc".indexOf(l), go = (how, after) => (c.nextToReview(w, how, after, place, (p) => p.s) || {}).l;
  assert.deepEqual([go("list", null), go("list", w[0]), go("list", w[2])], ["a", "b", "a"]);
  assert.deepEqual([go("strong", null), go("strong", w[1]), go("strong", w[0]), go("strong", w[2])], ["b", "a", "c", "b"]);
  assert.deepEqual([go("weak", null), go("weak", w[2])], ["c", "a"]);
  assert.equal(c.nextToReview([w[0]], "list", w[0], place, () => 0), null); assert.equal(c.nextToReview([], "list", null, place, () => 0), null);
});
