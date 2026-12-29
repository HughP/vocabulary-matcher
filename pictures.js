"use strict";
/* Makes the README's pictures: images/matching.png and the animation images/matching.gif, by using the built page in a temporary browser.
   Run "node build.js" first, then "node pictures.js". It needs Node.js 22 or later, a browser made from Chromium (Chrome, Brave, Edge, or Chromium), and ImageMagick.
   It also makes images/flex-own.png and images/flex-gloss.png, from examples/Examplish.fwdata, a dictionary of an invented language. And three pictures for a website, from the drawings beside them: see DRAWINGS.
   Only those invented examples are shown, so nobody's own lists can get into the pictures. Nothing is fetched from the internet. */
const fs = require("fs"), os = require("os"), path = require("path"), { spawn, execFileSync } = require("child_process");
const at = (...p) => path.join(__dirname, ...p), nap = (ms) => new Promise((r) => setTimeout(r, ms));

const BROWSERS = ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser", "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge", "/Applications/Chromium.app/Contents/MacOS/Chromium",
  "/usr/bin/google-chrome", "/usr/bin/brave-browser", "/usr/bin/chromium", "/usr/bin/chromium-browser", "/usr/bin/microsoft-edge", "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe", "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe"];
function findBrowser(given = process.env.BROWSER_PATH, there = fs.existsSync) {
  const found = given ? [given].find(there) : BROWSERS.find(there);
  if (!found) throw new Error(given ? `There is no browser at ${given}.` : "No browser was found. Put the path of Chrome, Brave, Edge, or Chromium in BROWSER_PATH.");
  return found;
}

/* The animation, step by step. Each step does one thing, then shows its caption for some seconds. do: key (a letter), term ([side, name], with shift to add it), or button (its words). */
const STORY = [
  { say: "Two lists, side by side. Dashed blue lines are suggestions.", seconds: 3 },
  { do: { key: "j" }, say: "Press J to go to the next suggestion.", seconds: 2.5 },
  { do: { key: "y" }, say: "Press Y if they are the same. Cat’s line turns green, and the next one comes up.", seconds: 4.5 },
  { do: { key: "y" }, say: "Y again: Dog is done too.", seconds: 2.5 },
  { do: { term: ["left", "Dairy cattle"] }, say: "To match by hand, select a term on the left…", seconds: 2 },
  { do: { term: ["right", "Holstein Friesian"] }, say: "…and one on the right.", seconds: 1.8 },
  { do: { term: ["right", "Jersey"], shift: true }, say: "Shift-click to add another.", seconds: 2 },
  { do: { button: "Broader than each" }, say: "Choose Broader than each: dairy cattle covers both breeds.", seconds: 4 },
];
/* The same dictionary seen in two languages: in its own, a word covers all that flies; in English, a bat goes with the mammals. view is the start of a language button's words. */
const DICTIONARY = "Examplish.fwdata", HEADWORDS = "qaa", GLOSSES = ["en", "fr"];
const VIEWS = [
  { file: "flex-own", view: "Examplish", links: [["tólu", "sàpú", "vèki", "nàpi"]] },
  { file: "flex-gloss", view: "English", links: [["tólu", "sàpú"], ["hémi", "kòlu"], ["gadù", "rúno", "vèki"]] },
];
/* Drawings for a website, where a picture of the page would be too small to read: a square one for a card, a wide one to put among the text of the project's page, and a banner for the top of it. */
const DRAWINGS = [{ file: "featured", width: 800, height: 800, scale: 1.5 }, { file: "project-page", width: 1520, height: 820, scale: 1 }, { file: "banner", width: 1280, height: 400, scale: 2 }];
/* What ImageMagick is told: each frame with its time in hundredths of a second. It plays three times, then rests on the last frame. */
const gifArguments = (frames, out) => ["-loop", "3", ...frames.flatMap((f) => ["-delay", String(Math.round(f.seconds * 100)), f.file]), "+dither", "-colors", "96", "-layers", "Optimize", out];

/* A temporary browser with its own empty profile, spoken to through its debugging port. */
async function browse(work) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "vm-pictures-"));
  const run = spawn(findBrowser(), ["--headless=new", `--user-data-dir=${profile}`, "--remote-debugging-port=0", "--no-first-run", "--lang=en-US", "--hide-scrollbars", "about:blank"], { stdio: "ignore" }), gone = new Promise((r) => run.once("exit", r));
  try {
    const port = path.join(profile, "DevToolsActivePort");
    for (let n = 0; n < 60 && !(fs.existsSync(port) && fs.readFileSync(port, "utf8").includes("\n")); n++) await nap(250);
    const tab = (await (await fetch(`http://127.0.0.1:${fs.readFileSync(port, "utf8").split("\n")[0]}/json`)).json()).find((x) => x.type === "page");
    const line = new WebSocket(tab.webSocketDebuggerUrl), waiting = new Map(); let n = 0;
    await new Promise((yes, no) => { line.onopen = yes; line.onerror = () => no(new Error("The browser did not answer.")); });
    line.onmessage = (m) => { const d = JSON.parse(m.data), w = waiting.get(d.id); if (w) { waiting.delete(d.id); if (d.error) w.no(new Error(d.error.message)); else w.yes(d.result); } };
    const send = (method, params = {}) => new Promise((yes, no) => { waiting.set(++n, { yes, no }); line.send(JSON.stringify({ id: n, method, params })); });
    const page = async (expression) => { const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception || {}).description || r.exceptionDetails.text); return r.result.value; };
    await work(send, page); line.close();
  } finally { run.kill(); await Promise.race([gone, nap(4000)]); fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
}

async function start(send, page, width, height, scale, dictionary) {
  await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: scale, mobile: false });
  await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "light" }, { name: "prefers-reduced-motion", value: "reduce" }] });
  await send("Page.navigate", { url: require("url").pathToFileURL(at("dist", "vocabulary-matcher.html")).href }); await nap(1500);
  if (dictionary) await page(`take([{ name: ${JSON.stringify(DICTIONARY)}, example: new TextEncoder().encode(${JSON.stringify(fs.readFileSync(at("examples", DICTIONARY), "utf8"))}), tongues: ${JSON.stringify([HEADWORDS, GLOSSES, VIEWS[0].view])} }])`);
  else await page(`(() => { const b = [...document.querySelectorAll("#welcome button")].find((x) => /^Animals/.test(x.textContent)); if (!b) throw new Error("The animals example has no button."); b.click(); })()`); await nap(1000);
  await page(`document.querySelector("#box").open && document.querySelector("#box").close()`);
}
/* Does one thing as a visitor would, with a real key or click. */
async function act(send, page, what) {
  if (what.key) { const k = { key: what.key, code: "Key" + what.key.toUpperCase(), text: what.key, windowsVirtualKeyCode: what.key.toUpperCase().charCodeAt(0) }; await send("Input.dispatchKeyEvent", { type: "keyDown", ...k }); await send("Input.dispatchKeyEvent", { type: "keyUp", ...k }); return; }
  if (what.term) await page(`(async () => { const [side, name] = ${JSON.stringify(what.term)}, box = document.getElementById(side), there = () => [...box.querySelectorAll(".row")].find((x) => x.textContent.trim().startsWith(name)), seen = () => { const e = there(); if (!e) return false; const a = e.getBoundingClientRect(), b = box.getBoundingClientRect(); return a.top >= b.top && a.bottom <= b.bottom; };
    box.dispatchEvent(new Event("pointerenter")); for (let y = 0; !seen() && y <= box.scrollHeight; y += 56) { box.dispatchEvent(new WheelEvent("wheel")); box.scrollTop = y; await new Promise((r) => setTimeout(r, 40)); } })()`);  // the page draws only the rows in view
  const where = await page(`(() => { const [side, name] = ${JSON.stringify(what.term || ["", what.button || what.view])}; const all = [...document.querySelectorAll(side ? "#" + side + " .row" : ${JSON.stringify(what.view ? "#views button" : "#answer button")})];
    const e = all.find((x) => x.textContent.trim().startsWith(name)); if (!e) throw new Error("Not on the page: " + name); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  await nap(200);
  const click = { ...where, button: "left", clickCount: 1, modifiers: what.shift ? 8 : 0 };
  await send("Input.dispatchMouseEvent", { type: "mouseMoved", ...where }); await send("Input.dispatchMouseEvent", { type: "mousePressed", ...click }); await send("Input.dispatchMouseEvent", { type: "mouseReleased", ...click });
}
/* The caption takes the place of the key and the footer, only while the animation is made. */
const caption = (text) => `(() => { let c = document.getElementById("caption"); if (!c) { c = document.createElement("div"); c.id = "caption"; c.style.cssText = "flex:none;padding:12px 16px;background:#1d2433;color:#fff;font-size:23px;font-weight:600;text-align:center"; document.getElementById("colophon").before(c); document.getElementById("colophon").style.display = "none"; document.getElementById("key").style.display = "none"; dispatchEvent(new Event("resize")); } c.textContent = ${JSON.stringify(text)}; })()`;

async function make(drawings) {
  if (!fs.existsSync(at("dist", "vocabulary-matcher.html"))) throw new Error('Run "node build.js" first.');
  fs.mkdirSync(at("images"), { recursive: true });
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "vm-frames-")), small = (from, to) => execFileSync(process.env.MAGICK || "magick", [path.join(work, from + ".png"), "-strip", "+dither", "-colors", "200", "PNG8:" + path.join(work, to + ".png")]), shoot = async (send, file) => { await nap(500); fs.writeFileSync(file, Buffer.from((await send("Page.captureScreenshot", { format: "png" })).data, "base64")); };
  try {
    if (!drawings) {
    await browse(async (send, page) => {
      await start(send, page, 1200, 900, 0.8);
      const frames = [];
      for (const [n, step] of STORY.entries()) {
        await page(caption(step.say)); if (step.do) await act(send, page, step.do);
        const file = path.join(work, `${n}.png`); await shoot(send, file); frames.push({ file, seconds: step.seconds });
      }
      execFileSync(process.env.MAGICK || "magick", gifArguments(frames, path.join(work, "a.gif")));
    });
    await browse(async (send, page) => {  // the picture is what the animation ends with, larger and with the key
      await start(send, page, 1200, 780, 2);
      for (const step of STORY) if (step.do) { await act(send, page, step.do); await nap(300); }
      await shoot(send, path.join(work, "a.png"));
      small("a", "b");
    });
    await browse(async (send, page) => {
      await start(send, page, 1200, 840, 2, true);
      for (const { file, view, links } of VIEWS) {
        await act(send, page, { view }); await nap(300);
        for (const [one, ...rest] of links) {
          await act(send, page, { term: ["left", one] }); for (const [n, name] of rest.entries()) await act(send, page, { term: ["right", name], shift: n > 0 });
          await nap(300); await act(send, page, { button: rest.length > 1 ? "Broader than each" : "Left broader" }); await nap(300);
        }
        await shoot(send, path.join(work, file + "-big.png")); small(file + "-big", file);
      }
    });
    }
    await browse(async (send) => {
      for (const { file, width, height, scale } of DRAWINGS) {
        await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: scale, mobile: false });
        await send("Page.navigate", { url: require("url").pathToFileURL(at("images", file + ".svg")).href });
        await shoot(send, path.join(work, file + "-big.png")); small(file + "-big", file);
      }
    });
    for (const [from, to] of [["a.gif", "matching.gif"], ["b.png", "matching.png"], ...DRAWINGS.map((d) => [d.file + ".png", d.file + ".png"]), ...VIEWS.map((v) => [v.file + ".png", v.file + ".png"])]) if (fs.existsSync(path.join(work, from))) { fs.copyFileSync(path.join(work, from), at("images", to)); console.log(`images/${to}, ${Math.round(fs.statSync(at("images", to)).size / 1024)} KB`); }
  } finally { fs.rmSync(work, { recursive: true, force: true }); }
}
/* "node pictures.js drawings" makes only the drawings, which takes a few seconds. */
if (require.main === module) make(process.argv[2] === "drawings").catch((e) => { console.error(e.message); process.exitCode = 1; });
module.exports = { STORY, DICTIONARY, HEADWORDS, GLOSSES, VIEWS, DRAWINGS, BROWSERS, findBrowser, gifArguments };
