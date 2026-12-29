/* Text and line colors must be readable on every background they appear on (WCAG: 4.5 for text, 3 for marks). */
"use strict";
const test = require("node:test"), assert = require("node:assert"), fs = require("fs"), path = require("path");
const page = fs.readFileSync(path.join(__dirname, "../src/page.html"), "utf8");
const [light, dark] = [...page.matchAll(/:root \{([^}]*)\}/g)].map((m) => Object.fromEntries([...m[1].matchAll(/--(\w+):(#\w+)/g)].map((x) => [x[1], x[2]])));
const shine = (h) => { const x = h.length === 4 ? [...h.slice(1)].map((c) => c + c) : h.slice(1).match(/../g); const [r, g, b] = x.map((c) => parseInt(c, 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => { const [x, y] = [shine(a), shine(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
const strong = [...page.matchAll(/:root\[data-contrast\] \{([^}]*)\}/g)].map((m) => Object.fromEntries([...m[1].matchAll(/--(\w+):(#\w+)/g)].map((x) => [x[1], x[2]])));
for (const [n, c] of strong.entries()) test(`high contrast is stronger than WCAG's strictest level, ${n ? "dark" : "light"}`, () => {
  assert.equal(strong.length, 2); assert.deepEqual(Object.keys(c).sort(), Object.keys(light).sort());
  const low = [], check = (a, b, least) => { const x = contrast(c[a], c[b]); if (!(x >= least)) low.push(`${a} on ${b}: ${x.toFixed(2)}`); };
  for (const b of ["bg", "field", "panel", "hover", "pick"]) for (const a of ["ink", "soft"]) check(a, b, 7);
  for (const a of ["proposed", "confirmed", "added", "rejected", "group", "none", "edge", "rule"]) for (const b of ["bg", "panel"]) check(a, b, 7);
  for (const b of ["accent", "confirmed", "added"]) check("on", b, 7);
  assert.deepEqual(low, []);
});
for (const [name, c] of [["light", light], ["dark", dark]]) test(`the ${name} colors are readable`, () => {
  const low = [], check = (a, b, least) => { const x = contrast(c[a], c[b]); if (!(x >= least)) low.push(`${a} on ${b}: ${x.toFixed(2)}`); };
  for (const b of ["bg", "field", "panel", "hover", "pick"]) { for (const a of ["ink", "soft"]) check(a, b, 4.5); check("none", b, 3); }
  for (const b of ["bg", "field"]) check("edge", b, 3);
  for (const a of ["proposed", "confirmed", "added", "rejected", "group"]) for (const b of ["bg", "panel"]) check(a, b, 4.5);
  for (const b of ["accent", "confirmed", "added"]) check("on", b, 4.5);
  assert.deepEqual(low, []);
});
