/* A name used for a function of the page must not be used again inside it for something else: that once hid every
   button for "one term against several". */
"use strict";
const test = require("node:test"), assert = require("node:assert"), fs = require("fs"), path = require("path");
const reused = (text) => {
  const lines = text.split("\n"), own = new Set();
  for (const l of lines) for (const m of l.matchAll(/^(?:async )?function (\w+)|(?:^const |, )(\w+) = (?:async )?\([^()]*\) =>/g)) if (!/^\s/.test(l)) own.add(m[1] || m[2]);
  return lines.flatMap((l, i) => (/^\s/.test(l) ? [...l.matchAll(/(?:const|let) (\w+) = (?!(?:async )?(?:\([^()]*\)|\w+) =>|C\.\w+\()/g)].filter((m) => {
    if (!own.has(m[1])) return false;
    let to = i; while (to < lines.length - 1 && /^\s/.test(lines[to])) to++;
    return new RegExp(`(?<![.\\w])${m[1]}\\(`).test(lines.slice(i, to).join("\n"));  // reused, and then called
  }).map((m) => `line ${i + 1}: ${m[1]}`) : []));
};
test("the page does not reuse a function's name for something else and then call it", () => assert.deepEqual(reused(fs.readFileSync(path.join(__dirname, "../src/page.html"), "utf8")), []));
test("and this check does notice", () => assert.deepEqual(reused('const a = 1, one = () => 2;\nfunction f() {\n  const one = "l";\n  one();\n}'), ["line 3: one"]));
test("only one place in the page writes where the work is saved, so the top and the footer agree", () => {
  const page = require("fs").readFileSync(require("path").join(__dirname, "../src/page.html"), "utf8");
  for (const id of ["saved", "where"]) assert.equal(page.split(`$("${id}").textContent =`).length, 2, id);
  assert.doesNotMatch(page.slice(page.indexOf("<body>"), page.indexOf("<!-- SCRIPTS")), /stay in this browser|saved only/i);
  assert.doesNotMatch(page, /Kept in this browser/); assert.doesNotMatch(page, /[^\w]status\(_\(/, "a message is given in English, so that it can change language");
});
