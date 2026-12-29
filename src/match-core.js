/* The matching page's workings that need no browser: order, level scrolling, and likely matches. */
(function (root) {
  "use strict";
  const I = typeof module !== "undefined" ? require("./i18n.js") : root.MatcherWords, { _, many } = I;
  const ACTIVE = new Set(["proposed", "confirmed", "added", "group"]);
  const byName = (terms) => (x, y) => terms[x].n.localeCompare(terms[y].n, "en", { sensitivity: "base" }) || (x < y ? -1 : 1);

  /* The pairs between two vocabularies, turned so that l is on the left. */
  function between(pairs, left, right) {
    const out = [];
    for (const p of pairs) {
      if (p.a[0] === left && p.b[0] === right) out.push(Object.assign({ l: p.a[1], r: p.b[1] }, p));
      // With one vocabulary on both sides, each pair is there both ways around.
      if (p.b[0] === left && p.a[0] === right) out.push(Object.assign({ l: p.b[1], r: p.a[1] }, p));
    }
    return out;
  }

  /* Groups between the two vocabularies as links, one for each part. side is where the whole is. */
  function grouped(groups, left, right) {
    const out = [];
    groups.forEach((g) => {
      const sides = [...(g.whole[0] === left && g.parts[0][0] === right ? ["l"] : []), ...(g.whole[0] === right && g.parts[0][0] === left ? ["r"] : [])];
      for (const side of sides) for (const [, part] of g.parts) out.push({ l: side === "l" ? g.whole[1] : part, r: side === "l" ? part : g.whole[1], state: { accepted: "group", rejected: "rejected" }[g.state] || "proposed", side, group: g });
    });
    return out;
  }

  /* A term is finished when the reviewer has matched it and none of its matches still waits for an answer. */
  const finished = (links) => links.some((p) => ACTIVE.has(p.state)) && !links.some((p) => p.state === "proposed");

  /* A term on side s is narrower when the reviewer made a term on the other side broader than it. One with a proposal still
     waiting for an answer does not count, so that hiding narrower terms hides no work. */
  const narrower = (links, s) => links.some((p) => p.state === "group" && p.group.relation === "narrower" && p.side !== s) && !links.some((p) => p.state === "proposed");

  /* What a choice of terms can be answered with: "pair", "group", or "many" when both sides have several. */
  function shape(l, r) {
    if (!l.length || !r.length) return "none";
    return l.length === 1 && r.length === 1 ? "pair" : l.length === 1 || r.length === 1 ? "group" : "many";
  }

  /* Which of the chosen parts "broader than each" is about. A part that is already the same concept as the one term, or
     proposed as such, keeps that and is left out, unless there is nothing else. stateOf gives a part's state. */
  function broaderParts(parts, stateOf) {
    const kept = parts.filter((x) => ["proposed", "confirmed", "added"].includes(stateOf(x)));
    return kept.length === parts.length ? { parts, kept: [] } : { parts: parts.filter((x) => !kept.includes(x)), kept };
  }

  /* The left column: A to Z, or each term under its broader term. Returns [{id, depth}]. */
  function leftOrder(terms, mode) {
    const ids = Object.keys(terms).sort(byName(terms));
    if (mode !== "tree") return ids.map((id) => ({ id, depth: 0 }));
    const kids = Object.create(null), tops = [], seen = new Set(), out = [];
    for (const id of ids) {
      const parent = terms[id].p.find((p) => terms[p] && p !== id);
      if (parent) (kids[parent] = kids[parent] || []).push(id); else tops.push(id);
    }
    const visit = (first) => {
      const stack = [[first, 0]];
      while (stack.length) {
        const [id, depth] = stack.pop();
        if (seen.has(id)) continue;
        seen.add(id); out.push({ id, depth });
        for (const k of (kids[id] || []).slice().reverse()) stack.push([k, depth + 1]);
      }
    };
    tops.forEach(visit); ids.forEach(visit);  // the second round reaches terms in a circle
    return out;
  }

  /* The right column follows the left: a matched term stands at its match, any other where it would come by name,
     or in tree order beside its broader term. So the lines stay short. */
  function rightOrder(terms, left, leftTerms, links, mode) {
    const at = new Map(left.map((x, n) => [x.id, n])), place = Object.create(null);
    for (const p of links) if (ACTIVE.has(p.state) && at.has(p.l)) place[p.r] = Math.min(place[p.r] === undefined ? Infinity : place[p.r], at.get(p.l));
    const ids = Object.keys(terms).sort(byName(terms));
    if (mode === "name") return ids.map((id) => ({ id, depth: 0 }));
    const names = left.map((x) => leftTerms[x.id].n);
    const byAlphabet = (id) => {
      let low = 0, high = names.length;
      while (low < high) { const mid = (low + high) >> 1; if (names[mid].localeCompare(terms[id].n, "en", { sensitivity: "base" }) < 0) low = mid + 1; else high = mid; }
      return low - 0.5;
    };
    const byTree = (id, seen) => {
      if (place[id] !== undefined) return place[id];
      if (seen.has(id)) return Infinity;
      seen.add(id);
      return Math.min(Infinity, ...terms[id].p.filter((p) => terms[p]).map((p) => byTree(p, seen) + 0.001));
    };
    const spot = Object.create(null);
    for (const id of ids) spot[id] = place[id] !== undefined ? place[id] : mode === "tree" ? byTree(id, new Set()) : byAlphabet(id);
    return ids.map((id, n) => ({ id, depth: 0, n })).sort((x, y) => (spot[x.id] === spot[y.id] ? x.n - y.n : spot[x.id] - spot[y.id]))
      .map(({ id, depth }) => ({ id, depth }));
  }

  /* Where one column should be so that matches stay level: anchors are [row here, row there], rising in both. */
  function anchors(from, to, links, side) {
    const a = new Map(from.map((x, n) => [x.id, n])), b = new Map(to.map((x, n) => [x.id, n])), all = [];
    const [here, there] = side === "l" ? ["l", "r"] : ["r", "l"];
    for (const p of links) if (ACTIVE.has(p.state) && a.has(p[here]) && b.has(p[there])) all.push([a.get(p[here]), b.get(p[there])]);
    // The longest run of matches that do not cross, so that one far-off match does not decide the scrolling.
    all.sort((x, y) => x[0] - y[0] || y[1] - x[1]);
    const ends = [];
    for (const [x, y] of all) {
      let low = 0, high = ends.length;
      while (low < high) { const mid = (low + high) >> 1; if (ends[mid].at[1] < y) low = mid + 1; else high = mid; }
      ends[low] = { at: [x, y], before: low ? ends[low - 1] : null };
    }
    const out = [];
    for (let e = ends[ends.length - 1]; e; e = e.before) out.unshift(e.at);
    return [[0, 0], ...out.filter(([x, y]) => x > 0 && y > 0), [Math.max(from.length, out.length ? out[out.length - 1][0] + 1 : 1), Math.max(to.length, out.length ? out[out.length - 1][1] + 1 : 1)]];
  }
  function level(marks, row) {
    if (row <= 0) return 0;
    for (let n = 1; n < marks.length; n++) {
      const [x0, y0] = marks[n - 1], [x1, y1] = marks[n];
      if (row <= x1) return y0 + (row - x0) * (y1 - y0) / (x1 - x0);
    }
    return marks[marks.length - 1][1];
  }

  /* Likely matches for a term, from the words of its names and definition. Rare words count more. */
  const STOP = new Set("a an and are as at be been being but by can do does for from given has have in into is it its may more most not of on one or other some such than that the their there these they this those to used was when where which while who whose will with".split(" "));
  function words(text) {
    const spaced = (text || "").replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase().replace(/\[[^\]]*\]/g, " ");
    return new Set((spaced.match(/\p{L}{2,}/gu) || []).filter((w) => !STOP.has(w))
      .map((w) => (w.length > 4 ? w.replace(/ies$/, "y").replace(/(ality|ative|ive|ity|al|ion|ing|ed|s)$/, "") : w)));
  }
  function index(terms) {
    const rows = Object.create(null), count = Object.create(null);
    for (const [id, t] of Object.entries(terms)) {
      rows[id] = { name: words([t.n, ...t.q].join(" ")), text: words(t.def) };
      for (const w of new Set([...rows[id].name, ...rows[id].text])) count[w] = (count[w] || 0) + 1;
    }
    return { rows, count, size: Object.keys(rows).length };
  }
  function overlap(a, b, weight) {
    let shared = 0, all = 0;
    for (const w of a) { const k = weight(w); all += k; if (b.has(w)) shared += k; }
    for (const w of b) all += weight(w);
    return all ? 2 * shared / all : 0;
  }

  /* ---- What the matches and the vocabularies' own trees say together. Nothing here is ever saved. ---- */
  const isSame = (p) => !p.group && ["confirmed", "hugh", "added"].includes(p.state) && (p.kind === undefined || p.kind === "same");
  /* All the terms above each term, and all those below, from the vocabulary's own broader terms. A circle does no harm. */
  function family(terms) {
    const kids = new Map(), walk = (next) => { const known = new Map(); return (id) => { if (!known.has(id)) { const out = new Set(), stack = [id]; while (stack.length) for (const x of next(stack.pop())) if (x !== id && !out.has(x)) { out.add(x); stack.push(x); } known.set(id, out); } return known.get(id); }; };
    const up = (id) => terms[id].p.filter((q) => terms[q]);
    for (const id of Object.keys(terms)) for (const q of up(id)) kids.set(q, [...(kids.get(q) || []), id]);
    return { above: walk(up), below: walk((id) => kids.get(id) || []) };
  }
  /* If two terms are the same, each is broader than all that is below the other. Only "same" matches count.
     Returns {l, r, side, via}: side is where the broader term is, via is the match it follows from. */
  function implied(links, left, right) {
    const said = new Set(links.filter((p) => p.state !== "rejected").map((p) => p.l + "\n" + p.r)), out = new Map(), fam = { l: family(left), r: family(right) };
    for (const p of links) if (isSame(p) && left[p.l] && right[p.r]) for (const [side, o] of [["l", "r"], ["r", "l"]]) for (const x of fam[o].below(p[o])) {
      const one = side === "l" ? { l: p.l, r: x } : { l: x, r: p.r }, key = one.l + "\n" + one.r, had = out.get(side + key);
      // The nearest match is the best reason.
      if (!said.has(key) && (!had || fam[o].above(p[o]).has(had.via[o]))) out.set(side + key, Object.assign(one, { side, via: { l: p.l, r: p.r } }));
    }
    return [...out.values()];
  }
  /* Two matches disagree when one vocabulary puts the first term under the second and the other does not. Returns
     {l, r, under: {l, r}, only, opposite}: only is the side that puts it there, and opposite is true when the other side has
     them the other way around. Only the nearest such term is given. */
  function disagreements(links, left, right) {
    const fam = { l: family(left), r: family(right) }, same = links.filter((p) => isSame(p) && left[p.l] && right[p.r]), at = { l: new Map(), r: new Map() }, out = [];
    for (const p of same) for (const s of ["l", "r"]) at[s].set(p[s], [...(at[s].get(p[s]) || []), p]);
    for (const p of same) for (const [s, o] of [["l", "r"], ["r", "l"]]) {
      const found = [];
      for (const a of fam[s].above(p[s])) {
        const ms = at[s].get(a) || [];
        if (!ms.length || ms.some((m) => m[o] === p[o] || fam[o].above(p[o]).has(m[o]))) continue;
        found.push({ l: p.l, r: p.r, under: { l: ms[0].l, r: ms[0].r }, only: s, opposite: ms.some((m) => fam[o].above(m[o]).has(p[o])) });
      }
      out.push(...found.filter((d) => !found.some((e) => e !== d && fam[s].above(e.under[s]).has(d.under[s]))));
    }
    return out;
  }
  /* Says of a disagreement whether a person has marked it as looked at. A mark is {a, b, over}: over holds the terms above
     a and b, in that order. It is for those four terms, whichever side each list is on. */
  function lookedAt(marks, left, right) {
    const four = (...x) => JSON.stringify(x), seen = new Set();
    for (const m of marks || []) { if (m.a[0] === left && m.b[0] === right) seen.add(four(m.a[1], m.b[1], ...m.over)); if (m.b[0] === left && m.a[0] === right) seen.add(four(m.b[1], m.a[1], m.over[1], m.over[0])); }
    return (d) => seen.has(four(d.l, d.r, d.under.l, d.under.r));
  }

  /* The one term, and the terms of the other list that are to be under or over it. one is the side of the one term. It must
     be given for a single pair, where either side could be the one. stateOf(l, r) is the state of the match on a pair. */
  function underOne(chosen, one, stateOf) {
    one = one || (chosen.l.length === 1 ? "l" : "r");
    const o = one === "l" ? "r" : "l", id = chosen[one][0];
    return Object.assign({ one, other: o }, broaderParts(chosen[o], (x) => (one === "l" ? stateOf(id, x) : stateOf(x, id))));
  }

  /* ---- The score: how strong the evidence is that two terms are the same concept, from 0 to 100. It is not a
     probability. Four kinds of evidence: names, definitions, links, and whether the broader terms match. ---- */
  const tidy = (s) => s.toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "").replace(/ies\b/g, "y").replace(/([^s])s\b/g, "$1").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const grams = (s) => { const t = `  ${s} `, out = new Set(); for (let n = 0; n < t.length - 2; n++) out.add(t.slice(n, n + 3)); return out; };
  const dice = (a, b) => { let n = 0; for (const x of a) if (b.has(x)) n++; return a.size + b.size ? 2 * n / (a.size + b.size) : 0; };
  /* A web address in one form, so that each way of writing a Wikidata item is the same. */
  const address = (u) => { const q = /(?:wikidata\.org\/(?:wiki|entity)\/|^)(Q\d+)$/.exec(u); return q ? q[1] : /^https?:/i.test(u) ? u.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "") : ""; };
  function addresses(id, t) { return new Set([id, t.url, t.uri, ...Object.values(t.links || {}), ...(t.wd || []).map((x) => x[0])].map((u) => address(String(u || ""))).filter(Boolean)); }
  const LEVEL = { name: 0.66, text: 0.2, near: 0.14 }, UNKNOWN = 0.4;
  /* Scores the pairs of two lists. using(links) gives it the matches made so far, for the broader terms; of(l, r) scores a pair. */
  function scorer(left, right, one) {  // one: the same vocabulary is on both sides
    const made = { l: index(left), r: index(right) }, size = made.l.size + made.r.size, keep = { l: new Map(), r: new Map() };
    const weight = (w) => Math.log(1 + size / (1 + (made.l.count[w] || 0) + (made.r.count[w] || 0)));
    let joined, taken;
    function using(links) {
      const same = links.filter((p) => isSame(p));
      joined = new Set(same.map((p) => p.l + "\n" + p.r)); taken = { l: new Set(same.map((p) => p.l)), r: new Set(same.map((p) => p.r)) };
      return api;
    }
    const known = (s, id) => {
      if (!keep[s].has(id)) {
        const t = (s === "l" ? left : right)[id], names = [...new Set([t.n, ...t.q].map(tidy))].filter(Boolean);
        keep[s].set(id, { t, names, main: tidy(t.n), grams: names.map(grams), words: names.map((n) => words(n)), text: made[s].rows[id].text, at: addresses(id, t), up: t.p.filter((x) => (s === "l" ? left : right)[x]) });
      }
      return keep[s].get(id);
    };
    function of(l, r) {
      const a = known("l", l), b = known("r", r), why = [];
      let name = 0;
      if (a.main && a.main === b.main) { name = 1; why.push(one ? _("the same gloss") : _("the same name")); }
      else if (a.names.some((n) => b.names.includes(n))) { name = 0.92; why.push(one ? _("a shared gloss") : _("one has the other's name, or they share another name")); }
      else {
        a.names.forEach((_a, i) => b.names.forEach((__, j) => { name = Math.max(name, 0.85 * (0.5 * overlap(a.words[i], b.words[j], weight) + 0.5 * dice(a.grams[i], b.grams[j]))); }));
        why.push(name >= 0.25 ? (one ? _`glosses ${Math.round(name * 100)}% alike` : _`names ${Math.round(name * 100)}% alike`) : one ? _("different glosses") : _("different names"));
      }
      let text = null;
      if (a.text.size && b.text.size) {
        text = Math.min(1, overlap(a.text, b.text, weight) / 0.4);
        const shared = [...a.text].filter((w) => b.text.has(w)).sort((x, y) => weight(y) - weight(x)).slice(0, 4), whole = (w) => ((a.t.def || "").replace(/([a-z])([A-Z])/g, "$1 $2").match(/\p{L}+/gu) || []).find((x) => words(x).has(w)) || w;
        why.push(shared.length ? _`definitions share ${shared.map((w) => whole(w).toLowerCase()).join(", ")}` : _("definitions share no words"));
      } else why.push(_("no definitions to compare"));
      const link = [...a.at].some((x) => b.at.has(x));
      if (link) why.push(_("both link to the same item or address"));
      let near = null;
      if (a.up.length && b.up.length) {
        const pair = a.up.flatMap((x) => b.up.map((y) => [x, y])).find(([x, y]) => joined.has(x + "\n" + y));
        if (pair) { near = 1; why.push(_`their broader terms match (${left[pair[0]].n})`); }
        else if (a.up.some((x) => b.up.some((y) => tidy(left[x].n) === tidy(right[y].n)))) { near = 0.8; why.push(_("their broader terms have the same name")); }
        else if (a.up.every((x) => taken.l.has(x)) && b.up.every((y) => taken.r.has(y))) { near = 0; why.push(_("their broader terms are matched with other terms")); }
      }
      let total = LEVEL.name * name + LEVEL.text * (text === null ? UNKNOWN : text) + LEVEL.near * (near === null ? UNKNOWN : near);
      if (link) total = 1 - (1 - total) * 0.3;
      return { score: Math.round(total * 100), name, text, link, near, why };
    }
    const api = { left, right, one: !!one, using, of, words: (s, id) => new Set(known(s, id).words.flatMap((w) => [...w])), at: (s, id) => known(s, id).at };
    return using([]);
  }
  /* The terms of the other list that score best for one term, best first. */
  function best(scores, side, id, not, most) {
    const out = [];
    for (const x of Object.keys(side === "l" ? scores.right : scores.left)) if (!not.has(x)) { const s = side === "l" ? scores.of(id, x) : scores.of(x, id); if (s.score >= 25) out.push(Object.assign(s, { id: x })); }
    return out.sort((x, y) => y.score - x.score).slice(0, most || 5);
  }
  /* New pairs worth proposing: each is the other's best, scores at least `least`, and neither has a match or a proposal.
     Only pairs that share a word in a name, or an address, are scored, so that long lists do not take minutes. */
  function suggest(scores, links, least) {
    const busy = { l: new Set(), r: new Set() }, have = new Set(links.map((p) => p.l + "\n" + p.r)), places = new Map(), top = { l: new Map(), r: new Map() };
    for (const p of links) if (ACTIVE.has(p.state) && !p.group) { busy.l.add(p.l); busy.r.add(p.r); }
    const keys = (s, id) => [...[...scores.words(s, id)].map((w) => "w " + w), ...[...scores.at(s, id)].map((u) => "a " + u)];
    for (const r of Object.keys(scores.right)) if (!busy.r.has(r)) for (const k of keys("r", r)) places.set(k, [...(places.get(k) || []), r]);
    for (const l of Object.keys(scores.left)) if (!busy.l.has(l)) for (const r of new Set(keys("l", l).flatMap((k) => places.get(k) || []))) {
      if (have.has(l + "\n" + r) || (scores.one && l === r)) continue;
      const found = { l, r, score: scores.of(l, r).score };
      if (found.score < least) continue;
      for (const s of ["l", "r"]) if (!top[s].has(found[s]) || top[s].get(found[s]).score < found.score) top[s].set(found[s], found);
    }
    return [...top.l.values()].filter((x) => top.r.get(x.r) === x).sort((x, y) => y.score - x.score);
  }
  /* The pair to review next. how: "list" follows the left column, "strong" and "weak" follow the score. after is the
     pair on the screen, or null to begin again. */
  function nextToReview(waiting, how, after, place, scoreOf) {
    const row = (p) => [how === "list" ? 0 : (how === "strong" ? -1 : 1) * scoreOf(p), place(p.l), p.r], less = (x, y) => (x[0] - y[0]) || (x[1] - y[1]) || (x[2] < y[2] ? -1 : x[2] > y[2] ? 1 : 0);
    const all = waiting.map((p) => ({ p, at: row(p) })).sort((x, y) => less(x.at, y.at)), here = after && row(after);
    const to = (here && all.find((x) => less(x.at, here) > 0)) || all.find((x) => !after || x.p.l !== after.l || x.p.r !== after.r);
    return to ? to.p : null;
  }
  /* Whether a name has what was typed. An accent may be stored in one piece with its letter or apart, so both are brought to
     one form. Typing no accents finds words with or without them; typing an accent asks for it. */
  function finder(typed) {
    const one = (s) => s.normalize("NFD").toLowerCase().normalize("NFD"), bare = (s) => s.replace(/\p{M}/gu, ""), want = one(typed.trim()), marked = /\p{M}/u.test(want);
    const whole = (s) => s.match(/\P{M}\p{M}*|\p{M}+/gu) || [], asked = whole(want);
    if (!want) return null;
    if (!marked) return (name) => bare(one(name)).includes(want);
    // Letter by letter: each must have the accents that were typed, and may have more.
    return (name) => { const has = whole(one(name)); return has.some((_a, i) => i + asked.length <= has.length && asked.every((x, j) => { const y = has[i + j]; return y[0] === x[0] && [...x].every((c) => y.includes(c)); })); };
  }
  const core = { finder, underOne, lookedAt, implied, disagreements, ACTIVE, between, grouped, shape, broaderParts, finished, narrower, leftOrder, rightOrder, anchors, level, words, index, scorer, best, suggest, nextToReview };
  if (typeof module !== "undefined") module.exports = core; else root.MatchCore = core;
})(this);
