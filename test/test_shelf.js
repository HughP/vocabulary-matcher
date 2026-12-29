/* The FLEx backups kept in the browser: the page's own functions, run on a pretend store. */
"use strict";
const test = require("node:test"), assert = require("node:assert"), fs = require("fs"), path = require("path"), vm = require("vm");
const page = fs.readFileSync(path.join(__dirname, "../src/page.html"), "utf8"), piece = (start) => { const i = page.indexOf(start); assert.ok(i >= 0, start); return page.slice(i, page.indexOf("\n}", i) + 2); };
function setup(records, vocabularies, full) {
  const objectStore = () => ({ put: (x, k) => { if (!full) records.set(k, x); }, delete: (k) => records.delete(k), getAllKeys: () => [...records.keys()], getAll: () => [...records.values()] });
  const store = { transaction: () => { const t = { objectStore }; setImmediate(() => { const f = full ? t.onabort : t.oncomplete; if (f) f(); }); return t; } };
  const world = vm.createContext({ setup: { store, vocabularies }, said: [] });
  vm.runInContext(`const kept = new Map(), BACKUP = "backup\\n", wait = async (x) => x, project = { vocabularies: setup.vocabularies }, keep = () => said.push("keep"); let store = setup.store, stale = false, unshelved = false;\n${piece("function shelve(")}\n${piece("async function unshelve(")}\nthis.api = { shelve, unshelve, kept, lost: () => unshelved };`, world);
  return Object.assign(world.api, { said: world.said });
}
const FILE = { name: "a.fwbackup", bytes: new Uint8Array([1, 2]) };
const until = async (done) => { for (let n = 0; n < 400 && !done(); n++) await new Promise((f) => setTimeout(f, 5)); };  // waits for the answer itself, however busy the computer is
test("an opened backup is there after a reload, and the work beside it is untouched", async () => {
  const records = new Map([["project", { stamp: 1 }]]); setup(records, { a: {} }).shelve("a", FILE);
  const again = setup(records, { a: {} }); await again.unshelve();
  assert.equal(again.kept.get("a").name, "a.fwbackup"); assert.deepEqual([...again.kept.get("a").bytes], [1, 2]); assert.deepEqual(records.get("project"), { stamp: 1 }); assert.equal(again.kept.size, 1);
});
test("a removed list's backup is forgotten, now or at the next visit", async () => {
  const records = new Map(), one = setup(records, { a: {} }); one.shelve("a", FILE); one.shelve("a", null); assert.equal(records.size + one.kept.size, 0);
  setup(records, { a: {} }).shelve("a", FILE); const later = setup(records, {}); await later.unshelve(); assert.equal(records.size + later.kept.size, 0);
});
test("when there is no room it says so, and the backup still works until the page is closed", async () => {
  const x = setup(new Map(), { a: {} }, true); x.shelve("a", FILE); await until(() => x.lost()); assert.equal(x.lost(), true); assert.equal(x.kept.has("a"), true); assert.deepEqual([...x.said], ["keep"]);
});
