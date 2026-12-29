/* Puts the whole program into one web page, dist/vocabulary-matcher.html, with nothing to install or fetch.
   Run: node build.js   The version comes from package.json. */
"use strict";
const fs = require("fs"), path = require("path"), crypto = require("crypto"), { readPo } = require("./src/i18n.js");
const at = (...p) => path.join(__dirname, ...p), read = (...p) => fs.readFileSync(at(...p), "utf8").replace(/\r\n?/g, "\n");  // a browser does the same, and the hashes of the scripts must agree
// Each example is two lists and some matches to start from.
const EXAMPLES = [
  ["Animals and breeds", ["animal-types.csv", "animal-breeds.ttl", "animal-matches.sssom.tsv"]],
  ["Cars and models", ["car-types.csv", "car-models.ttl", "car-matches.sssom.tsv"]],
  ["Musical instruments", ["music-school.ttl", "concert-hall.csv", "music-matches.sssom.tsv"]],
];
/* The translations in the locale folder, without their comments. */
function tongues() {
  const short = (n) => read("locale", n).replace(/^#(?!,).*\n/gm, ""), files = fs.readdirSync(at("locale")).filter((n) => n.endsWith(".po")).sort();
  for (const n of files) { const code = readPo(read("locale", n)).language; if (code !== n.slice(0, -3)) throw new Error(`${n} says that its language is "${code}"`); }
  return `const MatcherTongues = ${JSON.stringify({ template: read("locale", "vocabulary-matcher.pot"), files: Object.fromEntries(files.map((n) => [n.slice(0, -3), short(n)])) }).replaceAll("<", "\\u003c")};`;
}
/* Charis, as SIL gives it out for the web, inside the page so that it needs no internet. */
const fonts = () => [["Regular", "400"], ["Bold", "600 900"]].map(([name, weight]) => `@font-face { font-family:Charis; font-weight:${weight}; src:url(data:font/woff2;base64,${fs.readFileSync(at("fonts", `Charis-${name}.woff2`)).toString("base64")}) format("woff2"); }`).join("\n");
function build() {
  const { version } = JSON.parse(read("package.json")), license = read("LICENSE").trim();
  const example = `const MatcherExamples = ${JSON.stringify(EXAMPLES.map(([title, files]) => [title, files.map((n) => [n, read("examples", n)])]))};`;
  const scripts = [...["i18n.js", "rdf.js", "project.js", "formats.js", "flex.js", "match-core.js"].map((n) => read("src", n)), tongues(), example].map((s) => `<script>\n${s}</script>`).join("\n");
  const day = new RegExp(`^## ${version.replaceAll(".", "\\.")} \\((\\d{4}-\\d\\d-\\d\\d)\\)`, "m").exec(read("CHANGELOG.md"));
  if (!day) throw new Error(`CHANGELOG.md has no date for ${version}`);
  const dated = new Date(day[1] + "T00:00:00Z").toLocaleDateString("en-US", { dateStyle: "long", timeZone: "UTC" });
  let page = read("src", "page.html").replace("<!-- SCRIPTS -->", () => scripts).replaceAll("__VERSION__", version).replace("__DATE__", dated).replace("__DAY__", day[1]).replace("/* __FONTS__ */", fonts).replace("__OFL__", () => read("fonts", "OFL.txt").trim().replace(/[`\\$]/g, "\\$&")).replace("__LICENSE__", () => license.replace(/[`\\$]/g, "\\$&"));
  // Only the scripts below may run, and the page may not contact anything.
  const hashes = [...page.matchAll(/<script>([^]*?)<\/script>/g)].map((m) => `'sha256-${crypto.createHash("sha256").update(m[1]).digest("base64")}'`);
  const policy = `default-src 'none'; script-src ${hashes.join(" ")}; style-src 'unsafe-inline'; font-src data:; base-uri 'none'; form-action 'none'`;
  page = page.replace("<!doctype html>", () => `<!doctype html>\n<!--\nVocabulary Matcher ${version}\n\n${license}\n-->`).replace('<meta charset="utf-8">', (m) => `${m}\n<meta http-equiv="Content-Security-Policy" content="${policy}">`);
  return { page, version };
}
if (require.main === module) { const { page, version } = build(); fs.mkdirSync(at("dist"), { recursive: true }); fs.writeFileSync(at("dist", "vocabulary-matcher.html"), page); console.log(`dist/vocabulary-matcher.html, version ${version}, ${Math.round(page.length / 1024)} KB`); }
if (require.main === module && process.argv.includes("--zip")) {
  const { version } = JSON.parse(read("package.json")), name = `vocabulary-matcher-${version}`, { execFileSync } = require("child_process");
  fs.rmSync(at("dist", name + ".zip"), { force: true });
  const tmp = fs.mkdtempSync(path.join(require("os").tmpdir(), "vm-")), to = path.join(tmp, name);
  fs.mkdirSync(to);
  for (const f of ["README.md", "CONTRIBUTING.md", "LICENSE", "THIRD-PARTY.md", "CHANGELOG.md", "package.json", "build.js", "strings.js", "pictures.js", "images", "locale", "fonts", "src", "test", "examples"]) fs.cpSync(at(f), path.join(to, f), { recursive: true });
  fs.copyFileSync(at("dist", "vocabulary-matcher.html"), path.join(to, "vocabulary-matcher.html"));
  execFileSync("zip", ["-qrX", at("dist", name + ".zip"), name, "-x", "*.DS_Store"], { cwd: tmp });
  fs.rmSync(tmp, { recursive: true });
  console.log(`dist/${name}.zip`);
}
module.exports = { build, EXAMPLES };
