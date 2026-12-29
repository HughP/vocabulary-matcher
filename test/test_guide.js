"use strict";
/* What the page says about files must be true: its sample list opens, and each kind of file it names is read. */
const test = require("node:test"), assert = require("node:assert"), fs = require("fs"), path = require("path"), F = require("../src/formats.js");
const page = fs.readFileSync(path.join(__dirname, "../src/page.html"), "utf8");
test("the sample list in the guide opens with its other names and broader term", () => {
  const text = JSON.parse(/el\("pre", \{ textContent: _\(("id,name[^]*?")\) \}/.exec(page)[1]);
  const { vocabularies: [v], notes } = F.read("sample.csv", new TextEncoder().encode(text)), all = Object.values(v.terms), dog = all.find((t) => t.n === "Dog"), beagle = all.find((t) => t.n === "Beagle");
  assert.deepEqual(notes, []); assert.equal(all.length, 2);
  assert.ok(dog.q.includes("Hound") && dog.q.includes("Canine")); assert.equal(v.terms[beagle.p[0]], dog);
});
test("a list needs only a name column, and broader may be a name", () => {
  const { vocabularies: [v] } = F.read("a.csv", new TextEncoder().encode("name,broader\nDog,\nBeagle,Dog\n")), all = Object.values(v.terms);
  assert.equal(v.terms[all.find((t) => t.n === "Beagle").p[0]].n, "Dog");
});
test("an Excel file is refused with advice to save it as CSV", () => {
  assert.throws(() => F.read("a.xlsx", new Uint8Array([0x50, 0x4b, 3, 4])), /CSV/);
});
test("the README names the file endings that are saved, and every ending it names for RDF is read", () => {
  const rows = fs.readFileSync(path.join(__dirname, "../README.md"), "utf8").split("### Files You Can Open and Save")[1].split("###")[0].split("\n").filter((l) => l.startsWith("| **")).map((l) => { assert.ok(/^\| \*\*(\[|Whole project)|\[CSV\]\(/.test(l), "no link: " + l); return l.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1"); }).map((l) => l.split("|").map((c) => c.trim()));
  const ends = (c) => [...c.matchAll(/`\.([\w.]+)`/g)].map((m) => m[1]).sort(), row = (n) => rows.find((r) => r[1].startsWith("**" + n)), all = [...F.WORDS, ...F.MATCHES];
  for (const [name, key] of [["Table", "csv"], ["SKOS", "skos-"], ["OWL", "owl-"], ["MADS", "mads"], ["MARC", "marc"], ["ISO", "iso"], ["SSSOM", "sssom"], ["Alignment", "align"]])
    assert.deepEqual(ends(row(name)[3]), [...new Set(all.filter((f) => f.key.startsWith(key)).map((f) => f.ext))].sort(), name);
  const S = "http://www.w3.org/2004/02/skos/core#", T = "http://www.w3.org/1999/02/22-rdf-syntax-ns#", nt = `<http://example.org/a> <${T}type> <${S}Concept> .\n<http://example.org/a> <${S}prefLabel> "Dog"@en .\n`, xml = `<rdf:RDF xmlns:rdf="${T}" xmlns:s="${S}"><s:Concept rdf:about="http://example.org/a"><s:prefLabel xml:lang="en">Dog</s:prefLabel></s:Concept></rdf:RDF>`;
  const json = JSON.stringify({ "@context": { s: S }, "@id": "http://example.org/a", "@type": "s:Concept", "s:prefLabel": { "@value": "Dog", "@language": "en" } });
  for (const e of ends(row("SKOS")[2])) assert.equal(Object.values(F.read("a." + e, new TextEncoder().encode(/ttl|nt/.test(e) ? nt : e === "jsonld" ? json : xml), "en").vocabularies[0].terms)[0].n, "Dog", e);
});
test("links between the README and CONTRIBUTING.md lead somewhere", () => {
  const fs = require("fs"), path = require("path"), root = path.join(__dirname, ".."), read = (f) => fs.readFileSync(path.join(root, f), "utf8").replace(/```[^]*?```/g, "");
  const heads = (f) => new Set([...read(f).matchAll(/^#+ (.+)$/gm)].map((m) => m[1].toLowerCase().replace(/[^\w\- ]/g, "").replace(/ /g, "-")));
  for (const f of ["README.md", "CONTRIBUTING.md"]) for (const [, to] of read(f).matchAll(/\]\((?!https?:)([^)]+)\)/g)) { const [file, id] = to.split("#"); assert.ok(!file || fs.existsSync(path.join(root, file)), to); if (id) assert.ok(heads(file || f).has(id), `${f}: ${to}`); }
});
