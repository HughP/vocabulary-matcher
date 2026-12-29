/* Reads the senses of a FLEx (FieldWorks Language Explorer) project, from a backup (.fwbackup, a zip file) or from the
   project file inside one (.fwdata), and makes a new copy with matches in it. The file given is never changed.

   open(name, bytes)  a promise of an index: {project, senses, bare, headwords, translations, names, relations, references, ...},
                      or null if it is some other file. headwords and translations are [{ws, count}], the writing systems in
                      use, the project's own order first. names is {ws: the project's name for the language}
   list(index, headword, translation, name)  {format, vocabularies: [one], matches: [], known, notes}, a term for each sense.
                      known is the lexical relations already there, for addKnown in project.js
   plan(project, v)   what the answers would put into FLEx: {links, fields, notes}
   save(name, bytes, project, v)  a promise of {name, bytes, notes}: the new copy

   Languages sort the world differently: a bat can be a kind of bird in one and not in another. So links between senses are kept
   for each language (layers in project.js). Those of the headwords' language become the project's own relations. Those of a
   translation become relations of their own that name it, such as "Specific (English)", because FLEx has no other place to say so.

   Links between senses of the project become FLEx lexical relations (LexReference in FLEx's model). Matches with other lists go
   into a custom field of the sense, "Vocabulary Matches". How FLEx stores both was read from its source, sillsdev/liblcm.

   The project file is unpacked and scanned a piece at a time, because it can be hundreds of megabytes. Only entries, senses,
   their forms, and the kinds of morpheme are kept. */
(function (root) {
  "use strict";
  const I = typeof module !== "undefined" ? require("./i18n.js") : root.MatcherWords, { _, many } = I;
  const R = typeof module !== "undefined" ? require("./rdf.js") : root.MatcherRdf, P = typeof module !== "undefined" ? require("./project.js") : root.MatcherProject;
  const FORMS = new Set(["MoStemAllomorph", "MoAffixAllomorph", "MoAffixProcess"]), WANTED = new Set(["LexEntry", "LexSense", "MoMorphType", "LangProject", "LexDb", "LexRefType", "LexReference", ...FORMS]);
  const FIELD = "Vocabulary Matches";
  /* FLEx's "reference set types", by number: 0 to 4 are between senses, 5 to 9 between entries, 10 to 14 between either. */
  const shapeOf = (kind) => (kind > 14 ? "oneway" : ["set", "pair", "two", "tree", "row"][kind % 5]), levelOf = (kind) => (kind > 14 ? ["sense", "entry", "either"][kind - 15] : ["sense", "entry", "either"][Math.floor(kind / 5)]);
  const ordered = (kind) => !["set", "pair"].includes(shapeOf(kind));
  /* The relations that the plain answers stand for. FLEx gives them to every new project, with these identifiers. */
  const USUAL = {
    same: { id: "b77a435c-ea5e-11de-9a66-0013722f8dec", name: "Synonyms", abbr: "syn", reverse: "", reverseAbbr: "", kind: 0 },
    broader: { id: "b770ba08-ea5e-11de-9ca9-0013722f8dec", name: "Specific", abbr: "spec", reverse: "Generic", reverseAbbr: "gen", kind: 3 },
    related: { id: "b79ba420-ea5e-11de-8f71-0013722f8dec", name: "Compare", abbr: "cf", reverse: "", reverseAbbr: "", kind: 5 } };

  /* ---- The zip file ---- */
  function filesIn(bytes) {
    const d = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), out = [];
    let end = bytes.length - 22;
    while (end >= 0 && end > bytes.length - 65558 && d.getUint32(end, true) !== 0x06054b50) end--;
    if (end < 0 || d.getUint32(end, true) !== 0x06054b50) throw new Error(_("The backup is not whole. Copy it again, or make a new backup in FLEx."));
    let at = d.getUint32(end + 16, true);
    for (let n = d.getUint16(end + 10, true); n > 0; n--) {
      if (at + 46 > bytes.length || d.getUint32(at, true) !== 0x02014b50) throw new Error(_("The backup's list of files is damaged, or the file is too large to open here."));
      const long = d.getUint16(at + 28, true);
      out.push({ name: new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + long)), locked: !!(d.getUint16(at + 8, true) & 1), way: d.getUint16(at + 10, true), flags: d.getUint16(at + 8, true), when: d.getUint32(at + 12, true), crc: d.getUint32(at + 16, true), looks: d.getUint32(at + 38, true), packed: d.getUint32(at + 20, true), size: d.getUint32(at + 24, true), at: d.getUint32(at + 42, true) });
      at += 46 + long + d.getUint16(at + 30, true) + d.getUint16(at + 32, true);
    }
    return out;
  }
  async function unpack(bytes, f, take) {
    const d = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (f.locked) throw new Error(_("The backup has a password. Make one without."));
    if (f.at + 30 > bytes.length || d.getUint32(f.at, true) !== 0x04034b50) throw new Error(_("The backup is damaged."));
    const from = f.at + 30 + d.getUint16(f.at + 26, true) + d.getUint16(f.at + 28, true), part = bytes.subarray(from, from + f.packed);
    if (take === null) return part;
    if (f.way === 0) return take(part);
    if (f.way !== 8) throw new Error(_("The backup is packed in a way this page cannot read."));
    if (typeof DecompressionStream === "undefined") throw new Error(_("This browser is too old to unpack a backup. Update it, or unzip the backup and open the .fwdata file."));
    const pieces = new Blob([part]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
    let got = 0;
    try { for (;;) { const { done, value } = await pieces.read(); if (done) break; got += value.length; take(value); } } catch (e) { throw e instanceof TypeError ? new Error(_("The backup is damaged, so it could not be unpacked.")) : e; }
    if (got !== f.size) throw new Error(_("The backup is damaged, so it could not be unpacked."));
  }

  /* ---- The project file: a long row of <rt class="..." guid="...">, never one inside another ---- */
  function scanner(each) {
    const text = new TextDecoder("utf-8", { fatal: true });
    let held = "", whole = false;
    return {
      take(piece) {
        held += text.decode(piece, { stream: true });
        let at = 0;
        for (;;) {
          const from = held.indexOf("<rt ", at);
          if (from < 0) break;
          const open = held.indexOf(">", from);
          if (open < 0) { at = from; break; }
          const alone = held[open - 1] === "/", stop = alone ? open + 1 : held.indexOf("</rt>", open) + 5;
          if (stop < 5) { at = from; break; }
          const kind = /\sclass="([^"]*)"/.exec(held.slice(from, open));
          if (kind && WANTED.has(kind[1])) each(kind[1], R.parseXml(held.slice(from, stop)));
          at = stop;
        }
        if (held.includes("</languageproject>", at)) whole = true;
        held = at ? held.slice(at) : held.length > 100 && !held.includes("<rt ") ? held.slice(-100) : held;
      },
      end() { if (!whole) throw new Error(_("The FLEx project stops partway. Copy it again, or make a new backup in FLEx.")); },
    };
  }
  const attr = (n, k) => { const a = n.attrs.find((x) => x.local === k); return a ? a.value : ""; };
  const under = (n, k) => n.kids.filter((x) => typeof x !== "string" && x.local === k);
  const textOf = (n) => n.kids.map((k) => (typeof k === "string" ? k : textOf(k))).join("");
  const tidy = (s) => s.normalize("NFC").replace(/\s+/g, " ").trim();
  const ids = (n, k) => under(n, k).flatMap((x) => under(x, "objsur").map((o) => attr(o, "guid")));
  const val = (n, k) => { const x = under(n, k)[0]; return x ? attr(x, "val") : ""; };
  const uni = (n, k) => { const x = under(n, k)[0]; return x ? textOf(x).trim() : ""; };
  /* A text in several writing systems: {ws: text}. A plain one is AUni; one with formatting is AStr, holding Runs. */
  function texts(n, k) {
    const out = Object.create(null);
    for (const x of under(n, k)) for (const a of x.kids) if (typeof a !== "string") {
      const s = tidy(a.local === "AStr" ? under(a, "Run").map(textOf).join("") : textOf(a));
      if (s) out[attr(a, "ws")] = s;
    }
    return out;
  }

  async function open(name, bytes) {
    const zip = bytes[0] === 0x50 && bytes[1] === 0x4b;
    let inside = null, all = [], project = name.replace(/^.*[\\/]/, "").replace(/\.fw(backup|data)$/i, "");
    if (zip) {
      const mine = /\.fwbackup$/i.test(name);
      try { all = filesIn(bytes); inside = all.find((f) => /^[^\\/]+\.fwdata$/i.test(f.name)); } catch (e) { if (mine) throw e; return null; }
      if (!inside) { if (mine) throw new Error(_("There is no FLEx project in this backup.")); return null; }
      project = inside.name.replace(/\.fwdata$/i, "");
    } else if (!/<languageproject[\s>]/.test(new TextDecoder().decode(bytes.subarray(0, 400)))) return null;

    /* The names FLEx shows for the languages are beside the project, not in it. */
    const names = Object.create(null), settings = all.find((f) => /^SharedSettings[\\/]LexiconSettings\.plsx$/i.test(f.name));
    if (settings) try {
      const parts = []; await unpack(bytes, settings, (x) => parts.push(x));
      const look = (n) => { for (const k of n.kids) if (typeof k !== "string") { if (k.local === "WritingSystem") { const s = uni(k, "LanguageName"); if (s) names[attr(k, "id")] = tidy(s); } else look(k); } };
      look(R.parseXml(await new Blob(parts).text()));
    } catch (e) { /* the languages are then shown by their codes */ }

    const relations = [], references = [], more = { list: "", types: new Set() };
    const entries = [], senses = new Map(), forms = new Map(), kinds = new Map(), order = { head: [], other: [] };
    const scan = scanner((kind, n) => {
      const id = attr(n, "guid");
      if (kind === "LexEntry") entries.push({ id, citation: texts(n, "CitationForm"), form: ids(n, "LexemeForm")[0], homograph: Number(val(n, "HomographNumber")) || 0, senses: ids(n, "Senses") });
      else if (kind === "LexSense") senses.set(id, { gloss: texts(n, "Gloss"), def: texts(n, "Definition"), senses: ids(n, "Senses") });
      else if (kind === "MoMorphType") kinds.set(id, [uni(n, "Prefix"), uni(n, "Postfix")]);
      else if (kind === "LexDb") more.list = ids(n, "References")[0] || "";
      else if (kind === "LexReference") references.push({ type: attr(n, "ownerguid"), targets: ids(n, "Targets") });
      else if (kind === "LexRefType") relations.push({ id, name: texts(n, "Name"), abbr: texts(n, "Abbreviation"), reverse: texts(n, "ReverseName"), reverseAbbr: texts(n, "ReverseAbbreviation"), kind: Number(val(n, "MappingType")) || 0 });
      else if (kind === "LangProject") { order.head = uni(n, "CurVernWss").split(/\s+/); order.other = uni(n, "CurAnalysisWss").split(/\s+/); }
      else forms.set(id, { form: texts(n, "Form"), kind: ids(n, "MorphType")[0] });
    });
    if (inside) await unpack(bytes, inside, scan.take); else for (let at = 0; at < bytes.length; at += 65536) scan.take(bytes.subarray(at, at + 65536));
    scan.end();

    /* The headword is the citation form, or else the lexeme form with its affix marks, such as -s. */
    const found = [], heads = new Map(), others = new Map(), add = (m, ws) => m.set(ws, (m.get(ws) || 0) + 1);
    let bare = 0; const entryOf = Object.create(null);
    for (const e of entries) {
      const head = Object.create(null), f = forms.get(e.form), [before, after] = (f && kinds.get(f.kind)) || ["", ""];
      for (const [ws, s] of Object.entries(f ? f.form : {})) head[ws] = before + s + after;
      Object.assign(head, e.citation);
      const walk = (list, above) => list.map((id) => [id, senses.get(id)]).filter(([, s]) => s).forEach(([id, s], n, all) => {
        const number = above || all.length > 1 ? (above ? above + "." : "") + (n + 1) : "";
        found.push({ id, head, homograph: e.homograph, number, gloss: s.gloss, def: s.def });
        for (const ws of Object.keys(head)) add(heads, ws);
        for (const ws of new Set([...Object.keys(s.gloss), ...Object.keys(s.def)])) add(others, ws);
        entryOf[id] = e.id; senses.delete(id); // so that a damaged file cannot send this round in circles
        walk(s.senses, number || (s.senses.length ? "1" : ""));
      });
      if (e.senses.length) walk(e.senses, ""); else bare++;
    }
    if (!found.length) throw new Error(_("This FLEx project has no senses yet, so there is nothing to match."));
    const place = (list, ws) => (list.includes(ws) ? list.indexOf(ws) : list.length), sorted = (m, list) => [...m].map(([ws, count]) => ({ ws, count })).sort((a, b) => place(list, a.ws) - place(list, b.ws) || b.count - a.count);
    const main = order.other[0] || "en", say = (o) => o[main] || Object.values(o)[0] || "";
    for (const r of relations) for (const k of ["name", "abbr", "reverse", "reverseAbbr"]) r[k] = say(r[k]);
    /* Which relations are a translation's: view is its code, and base the relation it is the twin of. */
    const translations = sorted(others, order.other);
    for (const { ws } of translations) for (const r of relations) {
      const base = [...relations, ...Object.values(USUAL)].find((b) => twinId(b.id, ws) === r.id);
      if (base) Object.assign(r, { view: ws, base: base.id }); else if (r.name.endsWith(` (${called(ws, names)})`)) r.view = ws;
    }
    return { project, senses: found, bare, entryOf, names, relations: relations.filter((r) => r.name), references, list: more.list, main, headwords: sorted(heads, order.head), translations };
  }

  /* The relation that says the same as r, but as a translation language sees it. Its identifier always comes out the same. */
  function twinId(id, ws) {
    let h = ""; for (let part = 0; part < 4; part++) { let n = 2166136261 ^ part; for (const c of `${part}|${ws}|${id}`) n = Math.imul(n ^ c.charCodeAt(0), 16777619) >>> 0; n ^= n >>> 15; n = Math.imul(n, 2246822519) >>> 0; h += ((n ^ n >>> 13) >>> 0).toString(16).padStart(8, "0"); }
    return [h.slice(0, 8), h.slice(8, 12), "4" + h.slice(13, 16), "8" + h.slice(17, 20), h.slice(20)].join("-");
  }
  const twin = (r, ws, language) => ({ id: twinId(r.id, ws), name: `${r.name} (${language})`, abbr: `${r.abbr || r.name.slice(0, 5)} ${ws}`, reverse: r.reverse && `${r.reverse} (${language})`, reverseAbbr: r.reverse && `${r.reverseAbbr || r.reverse.slice(0, 5)} ${ws}`, kind: r.kind, view: ws, about: `Based on the meaning of the ${language} glosses, not on how the language itself classifies things.` });
  /* The project's name for a language, or the browser's, or else only the code. A code with more to it, such as
     en-fonipa, is shown too, because the same language can be there twice. */
  function called(ws, names, locale = "en") {
    let name = "";
    const usual = (code) => { try { return new Intl.DisplayNames([code], { type: "language", fallback: "none" }).of(ws) || ""; } catch (e) { return ""; } };
    if (locale !== "en" && names && names[ws] && names[ws] === usual("en")) return usual(locale) || names[ws];  // the project says "English", and the page is in German
    if (names && names[ws]) return ws.includes("-") && !names[ws].includes(ws) ? `${names[ws]} (${ws})` : names[ws];
    try { name = new Intl.DisplayNames([locale], { type: "language", fallback: "none" }).of(ws) || ""; } catch (e) { /* not a code that it knows */ }
    return name && name !== ws ? (ws.includes("-") ? `${name} (${ws})` : name) : ws;
  }
  /* A name to offer for the headword language. A project called "Upper Example 2016" whose language is "Example" has the fuller name. */
  function suggested(index, ws) {
    const known = index.names[ws] || called(ws), whole = index.project.replace(/[\s_-]*\d[\d\s_-]*$/, "").trim();
    return index.headwords[0] && ws === index.headwords[0].ws && known !== ws && whole.toLowerCase().endsWith(" " + known.toLowerCase()) ? whole : known;
  }
  const small = (n) => String(n).replace(/\d/g, (c) => "₀₁₂₃₄₅₆₇₈₉"[c]);
  /* "translations" is one gloss language or a list of them. The first is the one shown at the start. */
  function list(index, headword, translations, name) {
    const tongues = [].concat(translations), translation = tongues[0];
    const languages = Object.assign({}, index.names, name ? { [headword]: name } : {});
    const terms = Object.create(null), notes = [];
    let lost = 0; const untold = tongues.map(() => 0);
    for (const s of index.senses) {
      const word = s.head[headword], gloss = s.gloss[translation] || "", def = s.def[translation] || "";
      if (!word) { lost++; continue; }
      const glosses = {};
      tongues.forEach((ws, k) => { const x = Object.assign({}, s.gloss[ws] ? { gloss: s.gloss[ws] } : {}, s.def[ws] ? { def: s.def[ws] } : {}); if (x.gloss || x.def) glosses[ws] = x; else untold[k]++; });
      const n = word + (s.homograph ? small(s.homograph) : "") + (s.number ? " " + s.number : "");
      terms[s.id] = { n, q: [...new Set([...(n === word ? [] : [word]), ...P.meanings(gloss)])], p: [], def, uri: "urn:uuid:" + s.id, gloss, lang: headword, glossLang: translation, glosses };
    }
    if (lost) notes.push(_`${many(lost, "sense")} left out: no headword in ${called(headword, languages, I.locale())}.`);
    tongues.forEach((ws, k) => { if (untold[k]) notes.push(_`${many(untold[k], "sense has", "senses have")} no gloss in ${called(ws, languages, I.locale())}. Only the headword is listed.`); });
    if (index.bare) notes.push(_`${many(index.bare, "entry", "entries")} left out: no senses. Such entries are often variants of another.`);
    // With one headword language the name stays the same, so opening the file again with another translation keeps the matches.
    return { format: "FLEx project", vocabularies: [{ name: index.project + (index.headwords.length > 1 ? ` (${headword})` : ""), uri: "", source: "FLEx", terms, languages, glosses: tongues, relations: index.relations }], matches: [], known: known(index, notes), notes };
  }

  /* The project's own relations, as answers. One between entries is shown at the first sense of each entry. */
  function known(index, notes) {
    const out = [], first = Object.create(null), kinds = new Map(index.relations.map((r) => [r.id, r]));
    let large = 0;
    for (const s of index.senses) if (!first[index.entryOf[s.id]]) first[index.entryOf[s.id]] = s.id;
    for (const { type, targets } of index.references) {
      const r = kinds.get(type), at = targets.map((t) => (index.entryOf[t] ? t : first[t])).filter(Boolean);
      if (!r || at.length < 2) continue;
      if (at.length > 30) { large++; continue; }
      const is = r.base || type, link = (a, b) => out.push(Object.assign({ view: r.view || "" }, is === USUAL.broader.id ? { whole: a, part: b } : is === USUAL.same.id ? { a, b, decision: "same" } : is === USUAL.related.id ? { a, b, decision: "related" } : { a, b, decision: "related", rel: is }));
      if (shapeOf(r.kind) === "row") at.slice(1).forEach((b, n) => link(at[n], b));
      else if (ordered(r.kind)) at.slice(1).forEach((b) => link(at[0], b));
      else at.forEach((a, n) => at.slice(n + 1).forEach((b) => link(a, b)));
    }
    if (large) notes.push(_`${many(large, "lexical relation")} with more than 30 members not shown. The project keeps them.`);
    return out;
  }

  /* ---- Putting the answers into a new copy ---- */
  /* links are [{type, first, second}] between senses. fields is {sense: text} for matches with other lists. */
  function plan(p, v) {
    const links = [], fields = Object.create(null), notes = [], types = new Map((p.vocabularies[v].relations || []).map((r) => [r.id, r]));
    const TURN = { broad: "narrow", narrow: "broad" }, WORD = { exact: "same as", close: "close to", related: "related to", broad: "narrower than", narrow: "broader than" };
    const say = (t) => `${t.label} [${t.list}]${/^https?:/i.test(t.uri) ? ` ${t.uri}` : ""}`, tell = (t, text) => { fields[t.id] = [...(fields[t.id] || []), tongue + text]; };
    let tongue = "";  // each match says which language it holds in
    let no = 0, odd = 0;
    const usual = (k) => types.get(USUAL[k].id) || USUAL[k], views = Object.keys(p.layers[v] || {});
    for (const [view, m] of [...P.matchesOf(p, {}).map((m) => [null, m]), ...views.flatMap((w) => P.matchesOf(P.layer(p, v, w), {}).map((m) => [w, m]))]) {
      const all = [m.s, ...(m.parts || [m.o])], mine = all.filter((t) => t.v === v);
      if (!mine.length || (view === null && mine.length === all.length)) continue;
      if (m.state === "rejected") { no++; continue; }
      tongue = view === null ? "" : `In ${called(view || P.langOf(p, v, "lang"), p.vocabularies[v].languages)}, `;
      if (mine.length === all.length) {
        const seen = (r) => (view && !r.view ? types.get(twinId(r.id, view)) || twin(r, view, called(view, p.vocabularies[v].languages)) : r);
        if (m.parts || m.relation === "close") { odd++; continue; }
        const [a, b] = m.rel && m.rel.first[1] === m.o.id ? [m.o.id, m.s.id] : [m.s.id, m.o.id];
        if (m.rel) { const r = types.get(m.rel.id); if (r) links.push({ type: seen(r), first: a, second: b }); else odd++; }
        else if (m.relation === "exact" || m.relation === "related") links.push({ type: seen(usual(m.relation === "exact" ? "same" : "related")), first: a, second: b });
        else links.push(Object.assign({ type: seen(usual("broader")) }, m.relation === "narrow" ? { first: a, second: b } : { first: b, second: a }));
      } else if (!m.parts) { if (m.s.v === v) tell(m.s, `${WORD[m.relation]} ${say(m.o)}`); else tell(m.o, `${WORD[TURN[m.relation] || m.relation]} ${say(m.s)}`); }
      else if (m.s.v === v) tell(m.s, `${m.relation === "either" ? "exactly these together" : "all of these combined"}: ${m.parts.map(say).join(m.relation === "either" ? " or " : " and ")}`);
      else for (const t of m.parts) tell(t, m.relation === "either" ? `narrower than ${say(m.s)}` : `part of the combination ${say(m.s)}`);
    }
    if (no) notes.push(_`${many(no, '"not the same" answer')} left out: FLEx has no place for them.`);
    if (odd) notes.push(_`${many(odd, "link")} between senses left out: FLEx has no lexical relation for them.`);
    for (const k of Object.keys(fields)) fields[k] = fields[k].join("; ").normalize("NFC");
    return { links, fields, notes };
  }

  const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  const guid = () => { const b = crypto.getRandomValues(new Uint8Array(16)); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128; const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join(""); return [h.slice(0, 8), h.slice(8, 12), h.slice(12, 16), h.slice(16, 20), h.slice(20)].join("-"); };
  const x = R.escapeXml, obj = (id, t) => `<objsur guid="${id}" t="${t}" />`;

  /* The new members of each relation, joined where FLEx would keep them together. Returns {made, had, inside}. */
  function gather(index, links) {
    const made = [], had = { n: 0 }, there = index.references.map((r) => r), count = { inside: 0, lost: 0 };
    const holds = (r, type, a, b) => { const i = r.targets.indexOf(a), j = r.targets.indexOf(b); if (r.type !== type.id || i < 0 || j < 0) return false; const s = shapeOf(type.kind); return !ordered(type.kind) || (s === "row" ? j === i + 1 : i === 0); };
    const pairs = new Map();
    for (const { type: said, first, second } of links) {
      const type = index.relations.find((r) => r.id === said.id) || said;  // as the project has it now
      if (!index.entryOf[first] || !index.entryOf[second]) { count.lost++; continue; }
      const entry = levelOf(type.kind) === "entry", a = entry ? index.entryOf[first] : first, b = entry ? index.entryOf[second] : second;
      if (a === b) { count.inside++; continue; }
      if (there.some((r) => holds(r, type, a, b))) { had.n++; continue; }
      if (!pairs.has(type.id)) pairs.set(type.id, { type, list: [] });
      pairs.get(type.id).list.push([a, b]);
    }
    for (const { type, list } of pairs.values()) {
      const shape = shapeOf(type.kind), sets = [], linked = new Set(list.flatMap(([a, b]) => [a + b, b + a]));
      if (shape === "set") for (const [a, b] of list) {
        if (sets.some((s) => s.includes(a) && s.includes(b))) continue;
        // A set grows only by a sense that is linked to every member, so that nothing is said that was not answered.
        const s = sets.find((s) => s.includes(a) !== s.includes(b) && s.every((m) => m === a || m === b || (linked.has(m + a) || s.includes(a)) && (linked.has(m + b) || s.includes(b))));
        if (s) s.push(s.includes(a) ? b : a); else sets.push([a, b]);
      } else if (shape === "tree" || shape === "oneway") for (const [a, b] of list) { const s = sets.find((s) => s[0] === a); if (!s) sets.push([a, b]); else if (!s.includes(b)) s.push(b); }
      else if (shape === "row") for (const [a, b] of list) {
        const before = sets.find((s) => s[s.length - 1] === a && !s.includes(b)), after = sets.find((s) => s[0] === b && !s.includes(a));
        if (before && after && before !== after) { before.push(...after); sets.splice(sets.indexOf(after), 1); } else if (before) before.push(b); else if (after) after.unshift(a); else sets.push([a, b]);
      } else for (const pair of list) if (!sets.some((s) => s.includes(pair[0]) && s.includes(pair[1]) && (shape === "pair" || s[0] === pair[0]))) sets.push(pair);
      for (const targets of sets) made.push({ id: guid(), type, targets });
    }
    return { made, had: had.n, inside: count.inside, lost: count.lost };
  }

  async function save(name, bytes, p, v) {
    const index = await open(name, bytes);
    if (!index) throw new Error(_("This is not a FLEx backup."));
    const ours = Object.keys(p.vocabularies[v].terms);
    if (!ours.some((i) => index.entryOf[i])) throw new Error(_`This backup is of another project. Choose a backup of ${p.vocabularies[v].name}.`);
    const { links, fields, notes } = plan(p, v), { made, had, inside, lost } = gather(index, links), told = Object.keys(fields).filter((i) => index.entryOf[i]), away = lost + Object.keys(fields).length - told.length;
    const here = new Set(index.relations.map((r) => r.id)), fresh = [...new Map(made.filter((r) => !here.has(r.type.id)).map((r) => [r.type.id, r.type])).values()];
    if (fresh.length && !index.list) throw new Error(_("This project has no list of lexical relations, so new ones cannot be added."));
    const d = new Date(), two = (n) => String(n).padStart(2, "0"), when = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()} ${d.getHours()}:${d.getMinutes()}:${d.getSeconds()}.0`, ws = index.main;
    const text = (k, s) => (s ? `<${k}>\n<AUni ws="${x(ws)}">${x(s.normalize("NFC"))}</AUni>\n</${k}>\n` : "");
    const members = (id) => made.filter((r) => r.type.id === id).map((r) => obj(r.id, "o")).join("\n");
    const added = [...made.map((r) => [r.id, `<rt class="LexReference" guid="${r.id}" ownerguid="${r.type.id}">\n<Targets>\n${r.targets.map((t) => obj(t, "r")).join("\n")}\n</Targets>\n</rt>\n`]),
      ...fresh.map((r) => [r.id, `<rt class="LexRefType" guid="${r.id}" ownerguid="${index.list}">\n${text("Abbreviation", r.abbr || r.name.slice(0, 5))}<BackColor val="0" />\n<DateCreated val="${when}" />\n<DateModified val="${when}" />\n${r.about ? `<Description>\n<AStr ws="${x(ws)}">\n<Run ws="${x(ws)}">${x(r.about.normalize("NFC"))}</Run>\n</AStr>\n</Description>\n` : ""}<ForeColor val="0" />\n<Hidden val="False" />\n<IsProtected val="False" />\n<MappingType val="${r.kind}" />\n<Members>\n${members(r.id)}\n</Members>\n${text("Name", r.name)}${r.reverse ? text("ReverseAbbreviation", r.reverseAbbr || r.reverse.slice(0, 5)) + text("ReverseName", r.reverse) : ""}<SortSpec val="0" />\n<UnderColor val="0" />\n<UnderStyle val="0" />\n</rt>\n`])].sort((a, b) => (a[0] < b[0] ? -1 : 1));

    let line = "\n", crc = 0xffffffff, size = 0, held = "", headed = false;
    const out = [], decode = new TextDecoder("utf-8", { ignoreBOM: true }), encode = new TextEncoder(), own = (s) => (line === "\n" ? s : s.replace(/\n/g, line));
    const put = (s) => { if (!s) return; const b = encode.encode(s); for (let n = 0; n < b.length; n++) crc = CRC[(crc ^ b[n]) & 255] ^ (crc >>> 8); size += b.length; out.push(b); };
    const old = new RegExp(`<Custom name="${FIELD}"(?:\\s*/>|>[^]*?</Custom>)\\s*`, "g"), close = (s, extra) => s.replace(/<\/rt>$/, () => own(extra) + "</rt>");
    /* Adds members to a property that holds others, or makes it where FLEx would. */
    const join = (s, k, list, after) => { const has = new RegExp(`</${k}>`), at = new RegExp(`(<${after}[^>]*/>\\s*)`); return has.test(s) ? s.replace(has, () => own(list + "\n") + `</${k}>`) : at.test(s) ? s.replace(at, (m) => m + own(`<${k}>\n${list}\n</${k}>\n`)) : close(s, `<${k}>\n${list}\n</${k}>\n`); };
    function head(s) {
      if (s.includes("\r\n")) line = "\r\n";
      const mine = /<CustomField\s[^>]*>/g, is = (t, k, w) => new RegExp(`\\s${k}="${w}"`).test(t), had = (s.match(mine) || []).find((t) => is(t, "name", FIELD) && is(t, "class", "LexSense"));
      if (had && !is(had, "type", "String")) throw new Error(_`This project already has its own field called ${FIELD}, of another kind. Rename it in FLEx first.`);
      if (had || !told.length) return s;
      const field = `<CustomField name="${FIELD}" class="LexSense" type="String" wsSelector="-1" helpString="Matches with terms in other vocabularies, from Vocabulary Matcher" />\n`;
      return s.includes("</AdditionalFields>") ? s.replace("</AdditionalFields>", () => own(field) + "</AdditionalFields>") : s.replace(/\s*<AdditionalFields\s*\/>/, "").replace(/(<languageproject[^>]*>)\s*/, (_, t) => t + own(`\n<AdditionalFields>\n${field}</AdditionalFields>\n`));
    }
    function change(s) {
      const tag = s.slice(0, s.indexOf(">")), kind = /\sclass="([^"]*)"/.exec(tag)[1], id = /\sguid="([^"]*)"/.exec(tag)[1];
      while (added.length && added[0][0] < id) put(own(added.shift()[1]));  // FLEx keeps the objects in the order of their identifiers
      if (s.endsWith("/>") && !s.includes("</rt>")) return s;
      if (kind === "LexSense") { const t = s.includes(`"${FIELD}"`) ? s.replace(old, "") : s; return fields[id] ? close(t, `<Custom name="${FIELD}">\n<Str>\n<Run ws="${x(ws)}">${x(fields[id])}</Run>\n</Str>\n</Custom>\n`) : t; }
      if (kind === "LexRefType" && members(id)) return join(s, "Members", members(id), "MappingType");
      if (kind === "CmPossibilityList" && id === index.list && fresh.length) return join(s, "Possibilities", fresh.map((r) => obj(r.id, "o")).join("\n"), "ListVersion");
      return s;
    }
    const take = (piece) => {
      held += decode.decode(piece, { stream: true });
      let at = 0;
      for (;;) {
        const from = held.indexOf("<rt ", at); if (from < 0) break;
        const stop = held.indexOf(">", from); if (stop < 0) break;
        const end = held[stop - 1] === "/" ? stop + 1 : held.indexOf("</rt>", stop) + 5; if (end < 5) break;
        put(headed ? held.slice(at, from) : head(held.slice(0, from))); headed = true;
        put(change(held.slice(from, end))); at = end;
      }
      held = held.slice(at);
    };
    const files = bytes[0] === 0x50 ? filesIn(bytes) : null, inside_ = files && files.find((f) => /^[^\\/]+\.fwdata$/i.test(f.name));
    if (files) await unpack(bytes, inside_, take); else for (let at = 0; at < bytes.length; at += 65536) take(bytes.subarray(at, at + 65536));
    const tail = held.indexOf("</languageproject>");
    put(held.slice(0, tail)); for (const [, s] of added.splice(0)) { put((/\n$/.test(held.slice(0, tail)) ? "" : line) + own(s)); } put(held.slice(tail));
    crc = (crc ^ 0xffffffff) >>> 0;

    let made_;
    if (!files) made_ = new Uint8Array(await new Blob(out).arrayBuffer());
    else {
      const body = new Uint8Array(await new Response(new Blob(out).stream().pipeThrough(new CompressionStream("deflate-raw"))).arrayBuffer()), parts = [], list = []; let at = 0;
      for (const f of files) {
        const mine = f === inside_, n = encode.encode(f.name), data = mine ? body : await unpack(bytes, f, null), h = new DataView(new ArrayBuffer(30)), c = new DataView(new ArrayBuffer(46));
        const time = mine ? ((d.getFullYear() - 1980) << 25 | (d.getMonth() + 1) << 21 | d.getDate() << 16 | d.getHours() << 11 | d.getMinutes() << 5 | d.getSeconds() >> 1) >>> 0 : f.when;
        const same = (w, o) => { w.setUint16(o, 20, true); w.setUint16(o + 2, (f.flags & ~8) | 0x800, true); w.setUint16(o + 4, mine ? 8 : f.way, true); w.setUint32(o + 6, time, true); w.setUint32(o + 10, mine ? crc : f.crc, true); w.setUint32(o + 14, data.length, true); w.setUint32(o + 18, mine ? size : f.size, true); w.setUint16(o + 22, n.length, true); };
        h.setUint32(0, 0x04034b50, true); same(h, 4); c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); same(c, 6); c.setUint32(38, f.looks, true); c.setUint32(42, at, true);
        parts.push(h, n, data); list.push(c, n); at += 30 + n.length + data.length;
      }
      const e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, list.reduce((n, x) => n + (x.byteLength), 0), true); e.setUint32(16, at, true);
      made_ = new Uint8Array(await new Blob([...parts, ...list, e]).arrayBuffer());
    }
    const again = await open(name, made_);  // read the new copy back before giving it out
    if (again.senses.length !== index.senses.length || again.references.length !== index.references.length + made.length || again.relations.length !== index.relations.length + fresh.length) throw new Error(_("The new copy did not read back as it should, so it was not saved."));
    const per = new Map(); for (const { type, targets } of made) per.set(type.name, (per.get(type.name) || 0) + 1);
    return { name: `${index.project} ${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}${two(d.getMinutes())} Vocabulary Matcher.${files ? "fwbackup" : "fwdata"}`, bytes: made_, count: made.length + told.length,
      notes: [...(made.length ? [_`${many(made.length, "lexical relation")} added: ${[...per].map(([k, n]) => `${k} ${n}`).join(", ")}.`] : []), ...(fresh.length ? [_`New in the project's list of lexical relations: ${fresh.map((r) => r.name).join(", ")}.`] : []), ...(had ? [_`${many(had, "link was", "links were")} in the project already.`] : []),
        ...(told.length ? [_`${many(told.length, "sense")} with matches in other lists, in a field called ${FIELD}.`] : []), ...(inside ? [_`${many(inside, "link")} left out: both senses are in one entry, and that relation is between entries.`] : []), ...(away ? [_`${many(away, "answer")} left out: the sense is not in this backup.`] : []), ...notes] };
  }

  const api = { open, list, called, guid, suggested, plan, save, USUAL, FIELD, shapeOf, levelOf, ordered };
  if (typeof module !== "undefined") module.exports = api; else root.MatcherFlex = api;
})(this);
