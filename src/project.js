/* A project: vocabularies, the matches between them, and every answer given. No browser needed.

   pairs   {a: [vocabulary, term], b, proposal, decision, day, by, note}
           proposal is null or {relation, how, fit, note, confidence, justification}
           decision is null, "same", "close", "related", or "different"
   groups  {whole: [vocabulary, term], parts: [[vocabulary, term]], relation, state, day, by, how}
           relation is "narrower" (each part is narrower than the whole; always one part), "either" (the whole is exactly
           the parts together), or "both" (the whole applies only where all the parts do)
           state is "accepted", "proposed", or "rejected"
   looked  {a, b, over: [term, term], day, by}: a disagreement that a person has looked at. over holds the terms above a and b
   versions {id, time, name, pairs, groups, looked, waiting}: named copies of the matches, oldest first
   layers  {vocabulary: {view: {pairs, groups, looked}}}: links between the terms of one FLEx project, and
           between them and another list. Languages sort the world differently, so each language has its own: view is "" for the language of the headwords, or the code of a translation
   waiting matches from files whose terms are in no vocabulary opened so far
   log     every answer, in order */
(function (root) {
  "use strict";
  const I = typeof module !== "undefined" ? require("./i18n.js") : root.MatcherWords, { _, many } = I;
  const FORMAT = "vocabulary-matcher-project";
  const bare = () => Object.create(null);
  const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
  const same = (a, b) => a[0] === b[0] && a[1] === b[1];
  const id = (x) => JSON.stringify(x);
  const pairKey = (a, b) => [id(a), id(b)].sort().join();
  const groupKey = (whole, parts) => id(whole) + "=" + parts.map(id).sort().join();
  const slug = (s) => String(s).toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "list";
  const DECISIONS = ["same", "close", "related", "different", "cleared"], TURN = { exact: "exact", close: "close", related: "related", broad: "narrow", narrow: "broad" };

  const create = () => ({ format: FORMAT, vocabularies: bare(), pairs: [], groups: [], looked: [], waiting: [], layers: bare(), versions: [], log: [] });

  const copy = (x) => JSON.parse(JSON.stringify(x)), LISTS = ["pairs", "groups", "looked", "waiting"], KEPT = [...LISTS, "layers"];
  /* The matches in data that are well made and whose terms are all in the project. */
  function fitting(p, data) {
    const has = (t) => Array.isArray(t) && !!(p.vocabularies[t[0]] && p.vocabularies[t[0]].terms[t[1]]);
    const layers = bare();
    for (const [v, views] of Object.entries(data.layers || {})) if (p.vocabularies[v]) { layers[v] = bare(); for (const [w, x] of Object.entries(views)) { const { pairs, groups, looked } = fitting(p, x); layers[v][w] = { pairs, groups, looked }; } }
    return { layers,
      pairs: (data.pairs || []).filter((x) => has(x.a) && has(x.b) && (x.proposal || x.decision) && (!x.decision || (DECISIONS.includes(x.decision) && x.decision !== "cleared"))),
      groups: (data.groups || []).filter((g) => has(g.whole) && Array.isArray(g.parts) && g.parts.length && g.parts.every(has) && ["narrower", "either", "both"].includes(g.relation)),
      looked: (data.looked || []).filter((x) => x && has(x.a) && has(x.b) && Array.isArray(x.over) && has([x.a[0], x.over[0]]) && has([x.b[0], x.over[1]])),
      waiting: data.waiting || [] };
  }

  /* A project read back from a file or the browser's store, checked, and safe to use. */
  function open(data) {
    if (!data || data.format !== FORMAT || typeof data.vocabularies !== "object") throw new Error(_("This is not a Vocabulary Matcher project."));
    const p = create();
    for (const [v, x] of Object.entries(data.vocabularies)) {
      const terms = bare();
      for (const [i, t] of Object.entries(x.terms || {})) terms[i] = clean(t, i);
      p.vocabularies[v] = Object.assign({ name: String(x.name || v), uri: String(x.uri || ""), source: String(x.source || ""), terms }, extras(x));
    }
    Object.assign(p, fitting(p, data)); p.log = data.log || [];
    p.versions = (Array.isArray(data.versions) ? data.versions : []).filter((v) => v && Number.isInteger(v.id) && LISTS.every((k) => Array.isArray(v[k]))).map((v) => Object.assign(v, { name: String(v.name || "Unnamed"), time: String(v.time || "") }));
    for (const z of [p, ...p.versions]) rehome(p, z);
    if (data.reviewer) p.reviewer = String(data.reviewer);
    if (data.license) p.license = String(data.license);
    return p;
  }
  /* The links inside one FLEx project, as one language sees them. It can be used as a project wherever pairs and groups are. */
  function layer(p, v, view) {
    const views = p.layers[v] || (p.layers[v] = bare()), at = views[view] || (views[view] = { pairs: [], groups: [], looked: [] });
    return Object.create(p, Object.assign({ view: { value: view } }, Object.fromEntries(["pairs", "groups", "looked"].map((k) => [k, { get: () => at[k], set: (x) => { at[k] = x; } }]))));
  }
  const langOf = (p, v, k) => (Object.values(p.vocabularies[v].terms).find((t) => t[k]) || {})[k] || "", glossOf = (p, v) => langOf(p, v, "glossLang");
  /* A FLEx project can have glosses in several languages. A term keeps them all in "glosses", {language: {gloss, def}}, and shows one of them. */
  const glossesOf = (p, v) => { const all = p.vocabularies[v].glosses || [], now = glossOf(p, v); return all.length ? all : now ? [now] : []; };
  /* Show the glosses of another language, and match by them. Returns whether anything changed. */
  function speakIn(p, v, ws) {
    if (glossOf(p, v) === ws || !glossesOf(p, v).includes(ws)) return false;
    for (const t of Object.values(p.vocabularies[v].terms)) {
      const old = meanings(t.gloss), word = t.n.replace(/[₀-₉]+( [\d.]+)?$| [\d.]+$/, ""), x = (t.glosses || {})[ws] || {};
      t.q = [...new Set([...t.q.filter((q) => q === word || !old.includes(q)), ...meanings(x.gloss)])];
      for (const k of ["gloss", "def"]) if (x[k]) t[k] = x[k]; else delete t[k];
      t.glossLang = ws;
    }
    return true;
  }
  /* Every name a term has, in all its languages, for the files that can say which language a name is in. */
  const namesOf = (t) => [...new Set([...t.q, ...Object.values(t.glosses || {}).flatMap((x) => meanings(x.gloss))])];
  /* The FLEx project whose languages decide what is said between two lists, or null. Between two projects neither one does. */
  const ownerOf = (p, v, w) => { const flex = [...new Set([v, w])].filter((k) => p.vocabularies[k] && p.vocabularies[k].source === "FLEx"); return flex.length === 1 ? flex[0] : null; };
  /* Whose view it is, as a note in a file says it, and the view that such a note names (null if it names none). */
  const seenAs = (p, v, view) => { const code = view || langOf(p, v, "lang"); return `As seen in ${(p.vocabularies[v].languages || {})[code] || code} (${code})`; };
  const SEEN = /^As seen in .*? \(([A-Za-z0-9-]+)\)(?:\. |$)/;
  function viewIn(p, v, text) { const m = SEEN.exec(text || ""); return m ? (m[1] === langOf(p, v, "lang") ? "" : m[1]) : null; }
  /* Matches made before there were views compared the translations, so they go to the translation's view. z is a project or a version. */
  function rehome(p, z) {
    const at = Object.create(p, { layers: { value: z.layers || (z.layers = bare()) } });
    for (const [k, ends] of [["pairs", (x) => [x.a, x.b]], ["groups", (g) => [g.whole, g.parts[0]]], ["looked", (x) => [x.a, x.b]]]) z[k] = z[k].filter((x) => {
      const [a, b] = ends(x), v = a[0] !== b[0] ? ownerOf(p, a[0], b[0]) : null;
      if (v) layer(at, v, glossesOf(p, v)[0] || "")[k].push(x);
      return !v;
    });
  }
  const layersOf = (z) => [["", z], ...Object.entries(z.layers || {}).flatMap(([v, views]) => Object.entries(views).map(([w, x]) => [id([v, w]), x]))];
  /* A gloss as names to match by: the whole of it, then each part, as in "bee/honey". */
  const meanings = (gloss) => (gloss ? [...new Set([gloss, ...gloss.split(/[;,/]/).map((s) => s.trim())])].filter(Boolean) : []);
  /* The language of one of a term's names or its definition, "" if it is not known. */
  const tongue = (t, name) => { const l = name === undefined || (name !== t.n && meanings(t.gloss).includes(name)) ? t.glossLang : (name !== t.n && !t.q.includes(name) && Object.keys(t.glosses || {}).find((ws) => meanings(t.glosses[ws].gloss).includes(name))) || t.lang; return /^[a-z]{2,8}(-[a-z0-9]{1,8})*$/i.test(l || "") ? l : ""; };
  /* What only a FLEx project has: the names of its languages, and its lexical relations {id, name, abbr, reverse, reverseAbbr, kind}. */
  const extras = (x) => Object.assign({}, Array.isArray(x.glosses) ? { glosses: x.glosses.map(String) } : {}, x.languages ? { languages: Object.fromEntries(Object.entries(x.languages).map(([k, n]) => [k, String(n)])) } : {},
    Array.isArray(x.relations) ? { relations: x.relations.filter((r) => r && r.id && r.name && Number.isInteger(r.kind)).map((r) => ({ id: String(r.id), name: String(r.name), abbr: String(r.abbr || ""), reverse: String(r.reverse || ""), reverseAbbr: String(r.reverseAbbr || ""), kind: r.kind, ...(r.view ? { view: String(r.view) } : {}), ...(r.base ? { base: String(r.base) } : {}) })) } : {});
  function clean(t, i) {
    const out = { n: String(t.n || i), q: (t.q || []).map(String), p: (t.p || []).map(String) };
    for (const k of ["def", "uri", "url", "raw", "notation", "gloss", "lang", "glossLang", "kind", "tag"]) if (t[k]) out[k] = String(t[k]);
    if (t.links && typeof t.links === "object") out.links = t.links;
    if (t.heading && Array.isArray(t.heading.sub)) out.heading = { i1: String(t.heading.i1 || " "), i2: String(t.heading.i2 || " "), sub: t.heading.sub.map(([c, s]) => [String(c), String(s)]) };
    if (t.glosses && typeof t.glosses === "object") out.glosses = Object.fromEntries(Object.entries(t.glosses).map(([ws, x]) => [ws, Object.fromEntries(["gloss", "def"].filter((k) => x && x[k]).map((k) => [k, String(x[k])]))]));
    return out;
  }

  /* A term's address. One that has none gets a made-up address, which says so by starting with "urn:vocabulary-matcher:". */
  function uriOf(p, [v, i]) {
    const x = p.vocabularies[v], t = x.terms[i];
    return t.uri || t.url || (/^[a-z][a-z0-9+.-]*:[^\s]+$/i.test(i) ? i : `urn:vocabulary-matcher:${slug(x.name)}:${encodeURIComponent(i)}`);
  }
  const madeUp = (p, v) => Object.keys(p.vocabularies[v].terms).filter((i) => uriOf(p, [v, i]).startsWith("urn:vocabulary-matcher:")).length;

  /* Add a vocabulary. One with the same address, or the same name and no address, is brought up to date. Returns its key. */
  function addVocabulary(p, given) {
    const name = given.name || "Untitled list";
    let v = Object.keys(p.vocabularies).find((k) => { const x = p.vocabularies[k]; return given.uri && x.uri ? given.uri === x.uri : x.name === name; });
    if (!v) {
      v = slug(name);
      for (let n = 2; p.vocabularies[v]; n++) v = `${slug(name)}-${n}`;
      p.vocabularies[v] = { name, uri: given.uri || "", source: given.source || "", terms: bare() };
    }
    for (const [i, t] of Object.entries(given.terms)) p.vocabularies[v].terms[i] = clean(t, i);
    const x = p.vocabularies[v], more = extras(given), mine = (x.relations || []).filter((r) => !(more.relations || []).some((y) => y.id === r.id));
    Object.assign(x, more, more.relations ? { relations: [...more.relations, ...mine] } : {});  // relations defined here stay
    return v;
  }
  function removeVocabulary(p, v) {
    delete p.vocabularies[v]; delete p.layers[v];
    for (const at of Object.values(p.layers).flatMap((views) => Object.values(views))) { at.pairs = at.pairs.filter((x) => x.a[0] !== v && x.b[0] !== v); at.groups = at.groups.filter((g) => g.whole[0] !== v && g.parts[0][0] !== v); at.looked = at.looked.filter((x) => x.a[0] !== v && x.b[0] !== v); }
    p.pairs = p.pairs.filter((x) => x.a[0] !== v && x.b[0] !== v);
    p.groups = p.groups.filter((g) => g.whole[0] !== v && g.parts[0][0] !== v);
    p.looked = p.looked.filter((x) => x.a[0] !== v && x.b[0] !== v);
  }

  const find = (p, a, b) => { const k = pairKey(a, b); return p.pairs.find((x) => pairKey(x.a, x.b) === k); };
  const note = (p, entry) => p.log.push(Object.assign({ time: new Date().toISOString() }, p.reviewer ? { by: p.reviewer } : {}, p.view === undefined ? {} : { view: p.view }, entry));
  const mark = (p, day, by) => Object.assign({ day: day || today() }, by || p.reviewer ? { by: by || p.reviewer } : {});

  /* An answer about one pair. "cleared" takes the answer back and leaves a proposal waiting again. */
  function answer(p, a, b, decision, rel) {
    if (!DECISIONS.includes(decision)) throw new Error(_("An unknown answer."));
    if (same(a, b)) throw new Error(_("A term cannot be linked to itself."));
    note(p, Object.assign({ a, b, decision }, rel ? { rel } : {}));
    let x = find(p, a, b);
    if (decision === "cleared") {
      if (x && x.proposal) { x.decision = null; delete x.day; delete x.by; delete x.rel; } else p.pairs = p.pairs.filter((y) => y !== x);
      return;
    }
    if (!x) p.pairs.push((x = { a, b, proposal: null }));
    delete x.by; delete x.rel;
    Object.assign(x, { decision }, rel ? { rel } : {}, mark(p));
  }

  const lookKey = (x) => [id([...x.a, x.over[0]]), id([...x.b, x.over[1]])].sort().join();
  /* Mark a disagreement as looked at, or take the mark back. It is for these four terms only. */
  function look(p, a, b, over, looked) {
    const mine = lookKey({ a, b, over });
    note(p, { a, b, over, looked });
    p.looked = p.looked.filter((x) => lookKey(x) !== mine);
    if (looked) p.looked.push(Object.assign({ a, b, over }, mark(p)));
  }

  /* An answer about one term and one or more others. Each broader link is its own answer. An answer replaces the earlier
     ones it covers, and of two terms only one can be the broader. */
  function group(p, whole, parts, relation) {
    if (!["narrower", "either", "both", "cleared", "different"].includes(relation) || !parts.length || parts.some((x) => x[0] !== parts[0][0]) || parts.some((x) => same(x, whole)) || (parts.length < 2 && (relation === "either" || relation === "both"))) throw new Error(_("These terms do not make a group."));
    note(p, { whole, parts, relation });
    const near = p.groups.filter((g) => same(g.whole, whole) && g.parts[0][0] === parts[0][0]);
    const exact = near.find((g) => groupKey(g.whole, g.parts) === groupKey(whole, parts));
    const targets = exact ? [exact] : near.filter((g) => g.relation === "narrower" && parts.some((x) => same(x, g.parts[0])));
    if (relation === "cleared") { p.groups = p.groups.filter((g) => !targets.includes(g)); return; }
    if (relation === "different") { for (const g of targets) Object.assign(g, { state: "rejected" }, mark(p)); return; }
    const within = (g) => g.parts.every((x) => parts.some((y) => same(x, y)));
    p.groups = p.groups.filter((g) => {
      if (near.includes(g)) return !(within(g) || (relation !== "narrower" && g.relation !== "narrower"));
      return !(relation === "narrower" && g.relation === "narrower" && same(g.parts[0], whole) && parts.some((x) => same(x, g.whole)));
    });
    for (const some of relation === "narrower" ? parts.map((x) => [x]) : [parts]) p.groups.push(Object.assign({ whole, parts: some, relation, state: "accepted" }, mark(p)));
    for (const x of parts) { const pair = find(p, whole, x); if (pair && pair.decision) answer(p, pair.a, pair.b, "cleared"); }
  }

  /* How many matches differ between two states. The day of an answer does not count. */
  function apart(x, y) {
    const all = (whole) => new Map(layersOf(whole).flatMap(([at, z]) => [...z.pairs.map((m) => [pairKey(m.a, m.b), JSON.stringify([m.decision, m.proposal, m.rel])]), ...z.groups.map((g) => ["g" + groupKey(g.whole, g.parts), g.relation + g.state]), ...z.looked.map((m) => ["l" + lookKey(m), ""])].map(([k, x]) => [at + k, x])));
    const a = all(x), b = all(y);
    return [...new Set([...a.keys(), ...b.keys()])].filter((k) => a.get(k) !== b.get(k)).length + (JSON.stringify(x.waiting) === JSON.stringify(y.waiting) ? 0 : 1);
  }
  /* The matches as they are now, and a return to them, for undoing the last answer. */
  const snapshot = (p) => copy({ pairs: p.pairs, groups: p.groups, looked: p.looked });
  function takeBack(p, was) { note(p, { undone: true }); Object.assign(p, copy(was)); }
  const tally = (v) => layersOf(v).reduce((n, [, x]) => ({ answers: n.answers + x.pairs.filter((y) => y.decision).length + x.groups.filter((g) => g.state !== "proposed").length, proposals: n.proposals + x.pairs.filter((y) => !y.decision).length + x.groups.filter((g) => g.state === "proposed").length }), { answers: 0, proposals: 0 });
  /* The versions, newest first, with how much each holds and how many matches differ from now. */
  const versions = (p) => p.versions.map((v) => ({ id: v.id, time: v.time, name: v.name, differs: apart(p, v), ...tally(v) })).reverse();
  function saveVersion(p, name) {
    const v = { id: Math.max(0, ...p.versions.map((x) => x.id)) + 1, time: new Date().toISOString(), name: String(name || "").trim().slice(0, 120) || "Unnamed" };
    for (const k of KEPT) v[k] = copy(p[k]);
    p.versions.push(v);
    return v;
  }
  const size = (z) => layersOf(z).reduce((n, [, x]) => n + x.pairs.length + x.groups.length, 0);
  const removeVersion = (p, n) => { p.versions = p.versions.filter((v) => v.id !== n); };
  /* Go back to a version. What is there now is saved first, unless a version already holds it. Returns {kept, missing}:
     the name of that new version, or null, and how many matches could not come back because their terms are gone. */
  function restoreVersion(p, n) {
    const v = p.versions.find((x) => x.id === n);
    if (!v) throw new Error(_("There is no such version."));
    const kept = p.versions.every((x) => apart(p, x)) ? saveVersion(p, `Before going back to “${v.name}”`).name : null, back = fitting(p, copy(v));
    note(p, { back: v.name, version: n });
    for (const k of KEPT) p[k] = back[k];
    return { kept, missing: size(v) - size(back) };
  }

  /* What the page draws: every pair with its state. A pair that an accepted group answers is left out. */
  function view(p) {
    const inside = new Set(p.groups.filter((g) => g.state === "accepted").flatMap((g) => g.parts.map((x) => pairKey(g.whole, x))));
    const pairs = p.pairs.filter((x) => !inside.has(pairKey(x.a, x.b))).map((x) => {
      const s = x.proposal || {};
      return { a: x.a, b: x.b, state: x.decision === "different" ? "rejected" : !x.decision ? "proposed" : x.proposal ? "confirmed" : "added", kind: x.decision || { close: "close", related: "related" }[s.relation] || "same", how: s.how || "", fit: s.fit || "", note: x.note || s.note || "", day: x.day || "", by: x.by || "", rel: x.rel || null };
    });
    return { pairs, groups: p.groups, looked: p.looked };
  }

  /* Finds a term from what a file says of it: its address, or its vocabulary and identifier. */
  function finder(p) {
    const by = new Map(), tidy = (u) => u.replace(/^https:/, "http:");
    for (const v of Object.keys(p.vocabularies)) for (const i of Object.keys(p.vocabularies[v].terms)) {
      const t = p.vocabularies[v].terms[i];
      for (const u of [uriOf(p, [v, i]), t.uri, t.url]) if (u && !by.has(tidy(u))) by.set(tidy(u), [v, i]);
    }
    return (x) => {
      if (x.uri && by.has(tidy(x.uri))) return by.get(tidy(x.uri));
      if (x.id === undefined || !x.list) return null;
      const v = Object.keys(p.vocabularies).find((k) => k === x.list || p.vocabularies[k].name === x.list);
      return v && p.vocabularies[v].terms[x.id] ? [v, x.id] : null;
    };
  }

  /* Add matches read from a file. A match is {s, o or parts, relation, state, ...}: s and o are {uri, label, list, id}, and
     relation says what o is to s: "exact", "close", "related", "broad" (o is broader), "narrow", "either", or "both".
     An answer already given is never changed. Matches whose terms are not open wait until they are. */
  function addMatches(p, matches) {
    const seek = finder(p), done = { added: 0, known: 0, waiting: 0, within: 0, dropped: 0 };
    /* Where a match belongs: the project itself, or a FLEx project's view of it. */
    const homes = new Map(), homeOf = (v, w, text) => {
      const owner = ownerOf(p, v, w), said = owner && viewIn(p, owner, text), view = owner && (said === null ? glossOf(p, owner) : said), k = id([owner, view]);
      if (!homes.has(k)) { const q = owner ? layer(p, owner, view) : p; homes.set(k, { q, pairs: new Map(q.pairs.map((x) => [pairKey(x.a, x.b), x])), groups: new Map(q.groups.map((g) => [groupKey(g.whole, g.parts), g])) }); }
      return homes.get(k);
    };
    const waits = new Set(p.waiting.map((m) => id([m.s, m.o, m.parts, m.relation])));
    for (let m of matches) {
      const s = seek(m.s), os = (m.parts || [m.o]).map(seek);
      if (!s || os.includes(null)) {
        if (m.weak) { done.dropped++; continue; }
        const k = id([m.s, m.o, m.parts, m.relation]);
        if (!waits.has(k)) { waits.add(k); p.waiting.push(m); }
        done.waiting++; continue;
      }
      if (os.some((o) => o[0] === s[0])) { done.within++; continue; }
      const { q, pairs, groups } = homeOf(s[0], os[0][0], m.note);
      if (ownerOf(p, s[0], os[0][0]) && m.note) m = Object.assign({}, m, { note: m.note.replace(SEEN, "") });
      const seen = Object.assign({}, m.day ? { day: m.day } : {}, m.by ? { by: m.by } : {});
      if (["broad", "narrow", "either", "both"].includes(m.relation)) {
        const [whole, parts] = m.relation === "broad" ? [os[0], [s]] : [s, os], k = groupKey(whole, parts), old = groups.get(k);
        if (old) {
          if (old.state === "proposed" && m.state !== "proposed") { Object.assign(old, { state: m.state === "rejected" ? "rejected" : "accepted" }, seen); done.added++; } else done.known++;
          continue;
        }
        const g = Object.assign({ whole, parts, relation: ["broad", "narrow"].includes(m.relation) ? "narrower" : m.relation, state: { proposed: "proposed", rejected: "rejected" }[m.state] || "accepted" }, m.how ? { how: m.how } : {}, m.note ? { note: m.note } : {}, seen);
        groups.set(k, g); q.groups.push(g); done.added++; continue;
      }
      const k = pairKey(s, os[0]), old = pairs.get(k), decision = { proposed: null, rejected: "different" }[m.state] === undefined ? { exact: "same", close: "close", related: "related" }[m.relation] : { proposed: null, rejected: "different" }[m.state];
      const proposal = m.state === "added" ? null : Object.fromEntries(Object.entries({ relation: m.relation, how: m.how, fit: m.fit, note: m.note, confidence: m.confidence, justification: m.justification }).filter(([, x]) => x !== undefined && x !== ""));
      if (old) {
        if (old.decision || !decision) { done.known++; continue; }
        Object.assign(old, { decision }, seen); done.added++; continue;
      }
      const x = Object.assign({ a: s, b: os[0], proposal, decision }, decision ? seen : {}, m.note && !proposal ? { note: m.note } : {});
      pairs.set(k, x); q.pairs.push(x); done.added++;
    }
    return done;
  }
  /* Try the waiting matches again, after a vocabulary is added. */
  function settle(p) {
    const waiting = p.waiting; p.waiting = [];
    return addMatches(p, waiting).added;
  }

  /* The matches between all lists, those of a FLEx project from each view, which the note names. */
  const everyMatch = (p, how) => [...matchesOf(p, how), ...Object.keys(p.layers).flatMap((v) => Object.keys(p.layers[v]).flatMap((view) => matchesOf(layer(p, v, view), how).filter((m) => (m.parts || [m.o]).every((o) => o.v !== m.s.v)).map((m) => Object.assign(m, { note: [seenAs(p, v, view), m.note].filter(Boolean).join(". ") }))))];
  /* Every match, ready for a file. between = [left, right] keeps those two, turned so that left is the subject.
     Each says what o is to s. A pair that an accepted group answers is left out. */
  const named = (p, x) => { const r = (p.vocabularies[x.a[0]].relations || []).find((y) => y.id === x.rel.id), t = p.vocabularies[x.rel.first[0]].terms[x.rel.first[1]]; return r ? `FLEx relation: ${r.name}${r.reverse ? " / " + r.reverse : ""}, from ${t ? t.n : x.rel.first[1]}` : ""; };
  function matchesOf(p, { between, proposals } = {}) {
    const ref = (t) => ({ uri: uriOf(p, t), label: p.vocabularies[t[0]].terms[t[1]].n, list: p.vocabularies[t[0]].name, id: t[1], v: t[0] }), out = [];
    const wanted = (a, b) => !between || (a === between[0] && b === between[1]) || (a === between[1] && b === between[0]);
    const put = (s, o, relation, rest) => out.push(between && s[0] !== between[0] ? Object.assign({ s: ref(o), o: ref(s), relation: TURN[relation] }, rest) : Object.assign({ s: ref(s), o: ref(o), relation }, rest));
    const inside = new Set(p.groups.filter((g) => g.state === "accepted").flatMap((g) => g.parts.map((x) => pairKey(g.whole, x))));
    for (const x of p.pairs) {
      if (!wanted(x.a[0], x.b[0]) || inside.has(pairKey(x.a, x.b)) || (!x.decision && !proposals)) continue;
      const s = x.proposal || {};
      const state = x.decision === "different" ? "rejected" : !x.decision ? "proposed" : x.proposal ? "confirmed" : "added";
      const relation = { same: "exact", close: "close", related: "related" }[x.decision] || s.relation || "exact";
      put(x.a, x.b, relation, { state, day: x.day || "", by: x.by || "", how: s.how || "", note: x.note || s.note || "", confidence: s.confidence, justification: s.justification, fit: s.fit, ...(x.rel ? { rel: x.rel, note: named(p, x) } : {}) });
    }
    for (const g of p.groups) {
      if (!wanted(g.whole[0], g.parts[0][0]) || (g.state === "proposed" && !proposals)) continue;
      const rest = { state: g.state === "accepted" ? (g.how ? "confirmed" : "added") : g.state, day: g.day || "", by: g.by || "", how: g.how || "", note: g.note || "" };
      if (g.relation === "narrower") put(g.whole, g.parts[0], "narrow", rest);
      else out.push(Object.assign({ s: ref(g.whole), parts: g.parts.map(ref), relation: g.relation }, rest));
    }
    return out;
  }

  /* Adds proposals for the pairs given, [{l, r}], leaving out any that already have a match or an answer. */
  function proposePairs(p, v, w, found, how) {
    const have = new Set(p.pairs.map((x) => pairKey(x.a, x.b)));
    for (const g of p.groups) for (const x of g.parts) have.add(pairKey(g.whole, x));
    let count = 0;
    for (const { l, r } of found) {
      const k = pairKey([v, l], [w, r]);
      if (have.has(k)) continue;
      have.add(k); count++;
      p.pairs.push({ a: [v, l], b: [w, r], proposal: { relation: "exact", how }, decision: null });
    }
    return count;
  }

  /* Add the relations a FLEx project already has. Each is {a, b, decision, rel} or {whole, part}, with the view it
     belongs to. Nothing answered here is changed. */
  const addKnown = (p, v, known) => [...new Set(known.map((k) => k.view || ""))].reduce((n, view) => n + knownIn(layer(p, v, view), v, known.filter((k) => (k.view || "") === view)), 0);
  function knownIn(p, v, known) {
    const pairs = new Map(p.pairs.map((x) => [pairKey(x.a, x.b), x])), tied = new Set(p.groups.flatMap((g) => g.parts.map((x) => pairKey(g.whole, x)))), NOTE = "Already in the FLEx project";
    let count = 0;
    for (const k of known) {
      const a = [v, k.whole || k.a], b = [v, k.part || k.b], key = pairKey(a, b), old = pairs.get(key);
      if (same(a, b) || tied.has(key) || (old && old.decision) || !p.vocabularies[v].terms[a[1]] || !p.vocabularies[v].terms[b[1]]) continue;
      count++;
      if (k.whole) { p.groups.push({ whole: a, parts: [b], relation: "narrower", state: "accepted", note: NOTE }); tied.add(key); continue; }
      const x = Object.assign(old || { a, b, proposal: null }, { decision: k.decision, note: NOTE }, k.rel ? { rel: { id: k.rel, first: a } } : {});
      if (!old) { p.pairs.push(x); pairs.set(key, x); }
    }
    return count;
  }

  /* Propose the terms of two vocabularies that share a name. In one FLEx list, propose the senses that share a translation. Returns how many are new. */
  function propose(p, v, w) {
    const tidy = (s) => s.toLowerCase().normalize("NFC").replace(/[\s_-]+/g, " ").trim();
    const names = new Map(), have = new Set(p.pairs.map((x) => pairKey(x.a, x.b)));
    for (const g of p.groups) for (const x of g.parts) have.add(pairKey(g.whole, x));
    const called = (t) => new Set((v === w ? meanings(t.gloss) : [t.n, ...t.q]).map(tidy));
    for (const [i, t] of Object.entries(p.vocabularies[w].terms)) for (const n of called(t)) if (n) names.set(n, [...(names.get(n) || []), i]);
    let count = 0;
    for (const [i, t] of Object.entries(p.vocabularies[v].terms)) for (const n of called(t)) for (const j of names.get(n) || []) {
      const k = pairKey([v, i], [w, j]);
      if (have.has(k) || (v === w && i === j)) continue;
      have.add(k); count++;
      p.pairs.push({ a: [v, i], b: [w, j], proposal: { relation: "exact", how: v === w ? "a shared gloss" : tidy(t.n) === tidy(p.vocabularies[w].terms[j].n) ? "same name" : "a shared name" }, decision: null });
    }
    return count;
  }

  const api = { FORMAT, meanings, tongue, create, open, uriOf, madeUp, slug, today, layer, ownerOf, glossOf, glossesOf, speakIn, namesOf, langOf, seenAs, everyMatch, snapshot, takeBack, addVocabulary, addKnown, removeVocabulary, answer, group, look, versions, saveVersion, removeVersion, restoreVersion, view, addMatches, settle, matchesOf, propose, proposePairs };
  if (typeof module !== "undefined") module.exports = api; else root.MatcherProject = api;
})(this);
