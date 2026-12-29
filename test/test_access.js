/* What a keyboard or screen reader needs from the page, as far as its text can show. */
"use strict";
const test = require("node:test"), assert = require("node:assert"), fs = require("fs"), path = require("path");
const page = fs.readFileSync(path.join(__dirname, "../src/page.html"), "utf8"), body = page.slice(page.indexOf("<body>"), page.indexOf("<!-- SCRIPTS -->"));
test("the page has a language, and every control in it has a name", () => {
  assert.match(page, /<html lang="en">/);
  for (const [tag] of body.matchAll(/<(?:input|select)\b[^>]*>/g)) assert.ok(/aria-label=| hidden/.test(tag) || /<label>[^<]*$/.test(body.slice(0, body.indexOf(tag))), tag);
  for (const [, tag, text] of body.matchAll(/<button\b([^>]*)>([^<]*)/g)) { const id = (/id="(\w+)"/.exec(tag) || [])[1]; assert.ok(text.trim() || /aria-label=/.test(tag) || page.includes(`$("${id}").textContent = `), tag); }  // or the script fills in its words
});
test("the lists allow several terms, and say where each one is", () => {
  assert.equal(body.match(/role="listbox" aria-multiselectable="true"/g).length, 2);
  for (const x of ["aria-selected", "aria-posinset", "aria-setsize", "aria-activedescendant"]) assert.ok(page.includes(`"${x}"`), x);
});
test("the heading is never removed, headers of tables have a scope, and letter keys can be turned off", () => {
  assert.doesNotMatch(page, /h1 \{ display:none/); assert.doesNotMatch(page, /el\("th", \{ (?!scope)/); assert.match(page, /if \(!letters \|\| /);
});
test("Open files is on the screen once: on the start page, or at the top when lists are shown", () => {
  assert.match(page, /for \(const id of \["open", [^\]]*\]\) \$\(id\)\.hidden = !ready;/);
  const start = page.slice(page.indexOf("function welcome()"), page.indexOf("/* ---- Saving files")); assert.equal(start.split('_("Open files")').length - 1, 1);
});
test("a window has at most one blue button of its own", () => assert.match(page, /className: text \? "main" : ""/));
