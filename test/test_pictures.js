"use strict";
const test = require("node:test"), assert = require("node:assert"), fs = require("fs"), path = require("path"), V = require("../pictures.js"), at = (...p) => path.join(__dirname, "..", ...p), read = (...p) => fs.readFileSync(at(...p), "utf8");
test("the animation uses only the built-in example and buttons that the page has", () => {
  const lists = read("examples", "animal-types.csv") + read("examples", "animal-breeds.ttl"), page = read("src", "page.html");
  for (const { do: d } of V.STORY.filter((s) => s.do)) { if (d.term) assert.ok(lists.includes(d.term[1]), d.term[1]); if (d.button) assert.ok(page.includes(`_("${d.button}")`), d.button); }
  for (const s of V.STORY) assert.ok(s.say && s.seconds >= s.say.length / 30, `too short to read: ${s.say}`);
});
test("the invented dictionary has every word that is pictured, and a gloss in each language", async () => {
  const X = require("../src/flex.js"), i = await X.open(V.DICTIONARY, new Uint8Array(fs.readFileSync(at("examples", V.DICTIONARY)))), words = i.senses.map((s) => s.head[V.HEADWORDS]);
  for (const w of V.VIEWS.flatMap((v) => v.links.flat())) assert.ok(words.includes(w), w);
  for (const s of i.senses) for (const ws of V.GLOSSES) assert.ok(s.gloss[ws], ws);
  assert.deepEqual(i.relations.map((r) => r.name).sort(), ["Specific", "Synonyms"]);
});
test("each frame has its own time, and the animation stops after a few rounds", () => {
  const a = V.gifArguments([{ file: "0.png", seconds: 2.5 }, { file: "1.png", seconds: 1 }], "o.gif");
  assert.deepEqual(a.slice(0, 8), ["-loop", "3", "-delay", "250", "0.png", "-delay", "100", "1.png"]); assert.equal(a.at(-1), "o.gif");
});
test("each drawing for a website is there with its picture, in the size that is said", () => {
  for (const d of V.DRAWINGS) { assert.match(read("images", d.file + ".svg"), new RegExp(`width="${d.width}" height="${d.height}"`)); const png = fs.readFileSync(at("images", d.file + ".png")); assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [d.width * d.scale, d.height * d.scale]); }
});
test("a browser is looked for in the usual places, or where it is said to be", () => {
  assert.equal(V.findBrowser("", (f) => f === V.BROWSERS[2]), V.BROWSERS[2]); assert.equal(V.findBrowser("/x", () => true), "/x");
  assert.throws(() => V.findBrowser("", () => false), /BROWSER_PATH/); assert.throws(() => V.findBrowser("/x", () => false), /no browser at/);
});
test("the README's pictures are there, are small, and are described in words", () => {
  const found = [...read("README.md").matchAll(/!\[([^\]]*)\]\((images\/[^)]+)\)/g)]; assert.equal(found.length, 4);
  for (const [, words, file] of found) { assert.ok(words.length > 60, file); assert.ok(fs.statSync(at(file)).size < 1e6, file); }
});
