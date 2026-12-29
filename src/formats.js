/* Reads and writes the files. read(name, bytes) works out the format from what is in the file, not from its name, and gives
   {format, vocabularies, matches, notes} or {format, project}. The writers are in the lists WORDS and MATCHES. */
(function (root) {
  "use strict";
  const I = typeof module !== "undefined" ? require("./i18n.js") : root.MatcherWords, { _, many } = I;
  const R = typeof module !== "undefined" ? require("./rdf.js") : root.MatcherRdf, P = typeof module !== "undefined" ? require("./project.js") : root.MatcherProject;
  const { RDF, NAMES, escapeXml: x } = R, SKOS = NAMES.skos, OWL = NAMES.owl, RDFS = NAMES.rdfs, MADS = NAMES.madsrdf, DCT = NAMES.dct, FOAF = NAMES.foaf, DC = "http://purl.org/dc/elements/1.1/", XL = "http://www.w3.org/2008/05/skos-xl#";
  const ALIGN = "http://knowledgeweb.semanticweb.org/heterogeneity/alignment", ISO = "http://iso25964.org/", MARC = "http://www.loc.gov/MARC21/slim";
  const MATCH = { exact: SKOS + "exactMatch", close: SKOS + "closeMatch", related: SKOS + "relatedMatch", broad: SKOS + "broadMatch", narrow: SKOS + "narrowMatch" };
  const RELATION = Object.assign(Object.fromEntries(Object.entries(MATCH).map(([k, v]) => [v, k])), { [OWL + "equivalentClass"]: "exact", [OWL + "sameAs"]: "exact", [OWL + "equivalentProperty"]: "exact", [RDFS + "subClassOf"]: "broad", [RDFS + "seeAlso"]: "related",
    [MADS + "hasExactExternalAuthority"]: "exact", [MADS + "hasCloseExternalAuthority"]: "close", [MADS + "hasRelatedAuthority"]: "related", [MADS + "hasBroaderExternalAuthority"]: "broad", [MADS + "hasNarrowerExternalAuthority"]: "narrow" });
  const bare = () => Object.create(null);
  /* Library authority records say what a heading names: a term's kind is the name MADS has for it, and its tag is the last two digits of its MARC fields. A term with neither is a topic. */
  const TAG = { PersonalName: "00", FamilyName: "00", NameTitle: "00", CorporateName: "10", ConferenceName: "11", Title: "30", Temporal: "48", Topic: "50", Geographic: "51", HierarchicalGeographic: "51", GenreForm: "55" };
  const KIND = { "00": "PersonalName", 10: "CorporateName", 11: "ConferenceName", 30: "Title", 48: "Temporal", 50: "Topic", 51: "Geographic", 55: "GenreForm", 80: "Topic", 81: "Geographic", 82: "Temporal", 85: "GenreForm" };
  const kindOf = (tag, i1, codes) => (codes.some((c) => "vxyz".includes(c)) && codes[0] === "a" ? "ComplexSubject" : codes.includes("t") && /^[01]/.test(tag) ? "NameTitle" : tag === "00" && i1 === "3" ? "FamilyName" : KIND[tag] || "");
  const tagOf = (t) => t.tag || TAG[t.kind] || "50";
  const stem = (name) => name.replace(/^.*[\\/]/, "").replace(/\.(sssom\.)?[a-z0-9]+$/i, "") || name;
  const local = (u) => { try { return decodeURIComponent(u.replace(/[#/]$/, "").replace(/^.*[#/:]/, "")); } catch (e) { return u; } };
  const isUri = (s) => /^(https?|urn|info|ark|doi|tag):\S+$/i.test(s || "");
  /* Wikipedia articles about a term, by language, from any links given with it. */
  const wikipedia = (urls) => { const out = {}; for (const u of urls) { const m = /^https?:\/\/([a-z-]+)\.(?:m\.)?wikipedia\.org\/wiki\/\S+$/.exec(u || ""); if (m && !out[m[1]]) out[m[1]] = u.replace(/^http:/, "https:"); } return Object.keys(out).length ? { links: out } : {}; };
  const articles = (t) => Object.values(t.links || {}).filter((u) => wikipedia([u]).links);
  const unique = (xs) => [...new Set(xs)];
  /* "AbessiveCase" is shown as "Abessive Case". The name as written is kept, and is what gets written again. */
  const spaced = (n) => (/^\p{Lu}[\p{L}\d]*\p{Ll}\p{Lu}/u.test(n) ? n.replace(/(\p{Ll})(\p{Lu})/gu, "$1 $2").replace(/(\p{Lu})(\p{Lu}\p{Ll})/gu, "$1 $2") : n);

  /* ---- RDF: SKOS, OWL and RDFS classes, MADS, and the Alignment format ---- */
  function fromRdf(name, triples, format, lang = "en") {
    const g = R.graph(triples), notes = [], get = (s, ...ps) => ps.flatMap((p) => (g.get(s) && g.get(s).get(p)) || []), is = (s, t) => get(s, RDF + "type").some((o) => o.u === t);
    if ([...g.keys()].some((s) => is(s, ALIGN + "#Cell") || is(s, ALIGN + "Cell"))) return alignment(name, g, get);
    const want = lang.toLowerCase().split("-")[0], ALSO = { en: "eng", fr: "fre", de: "ger", es: "spa" }[want];
    const rank = (o) => { const l = (o.lang || "").toLowerCase().split("-")[0]; return l === want || l === ALSO ? 0 : !l ? 1 : l === "en" || l === "eng" ? 2 : 3; };
    const texts = (os) => os.filter((o) => o.v !== undefined && o.v.trim()).sort((a, b) => rank(a) - rank(b)).map((o) => o.v.trim());
    const outside = (u) => [RDF, RDFS, OWL, SKOS, R.XSD, MADS].some((ns) => u.startsWith(ns));
    const labels = (s) => texts([...get(s, SKOS + "prefLabel", MADS + "authoritativeLabel"), ...get(s, XL + "prefLabel").flatMap((o) => (o.u ? get(o.u, XL + "literalForm") : [])), ...get(s, RDFS + "label")]);
    const concepts = [], kinds = { skos: 0, owl: 0, mads: 0 };
    for (const s of g.keys()) {
      if (s.startsWith("_:") || outside(s) || is(s, SKOS + "ConceptScheme") || is(s, MADS + "MADSScheme") || is(s, SKOS + "Collection") || is(s, SKOS + "OrderedCollection")) continue;
      const skos = is(s, SKOS + "Concept") || get(s, SKOS + "prefLabel", XL + "prefLabel", SKOS + "inScheme").length > 0, mads = get(s, MADS + "authoritativeLabel").length > 0 && !is(s, MADS + "Variant"), owl = is(s, OWL + "Class") || is(s, RDFS + "Class");
      if (!skos && !mads && !owl) continue;
      concepts.push(s); kinds[skos ? "skos" : mads ? "mads" : "owl"]++;
    }
    const schemes = new Map(), title = (u) => texts(get(u, SKOS + "prefLabel", DCT + "title", DC + "title", RDFS + "label"))[0];
    const top = [...g.keys()].find((s) => is(s, OWL + "Ontology"));
    const under = new Map();
    for (const s of g.keys()) for (const o of get(s, SKOS + "hasTopConcept", MADS + "hasTopMemberOfMADSScheme")) if (o.u) under.set(o.u, s);
    const schemeOf = (s) => { const o = get(s, SKOS + "inScheme", SKOS + "topConceptOf", MADS + "isMemberOfMADSScheme", RDFS + "isDefinedBy")[0]; return o ? o.u || o.v : under.get(s) || ""; };
    const count = new Map();
    for (const s of concepts) { const k = schemeOf(s); count.set(k, (count.get(k) || 0) + 1); }
    const named = [...count.keys()].filter(Boolean), only = named.length === 1 ? named[0] : "";
    const whole = named.length > 12;  // so many schemes are more likely parts of one list
    if (whole) notes.push(_`The file names ${named.length} schemes. They are kept together as one list.`);
    const home = new Map();
    for (const s of concepts) {
      const k = whole ? "" : schemeOf(s) || only;
      home.set(s, k);
      if (!schemes.has(k)) schemes.set(k, { name: (k && title(k)) || (named.length < 2 && top && title(top)) || (k && named.length > 1 ? local(k) : stem(name)), uri: k || (top && !top.startsWith("_:") ? top : ""), source: name, terms: bare() });
      const [first, ...rest] = labels(s), label = first || local(s), shown = spaced(label);
      const others = [...rest, ...texts(get(s, SKOS + "altLabel", SKOS + "hiddenLabel")), ...texts(get(s, XL + "altLabel").flatMap((o) => (o.u ? get(o.u, XL + "literalForm") : []))), ...texts(get(s, MADS + "hasVariant").flatMap((o) => (o.u ? get(o.u, MADS + "variantLabel") : [])))];
      const def = texts(get(s, SKOS + "definition", MADS + "definitionNote", "http://purl.obolibrary.org/obo/IAO_0000115"))[0] || texts(get(s, SKOS + "scopeNote", SKOS + "note", MADS + "scopeNote", MADS + "note", RDFS + "comment", DCT + "description", DC + "description"))[0];
      schemes.get(k).terms[s] = Object.assign({ n: shown, q: unique(others).filter((n) => n !== shown && n !== label), p: [], uri: s }, def ? { def } : {}, shown !== label ? { raw: label } : {}, get(s, SKOS + "notation")[0] ? { notation: get(s, SKOS + "notation")[0].v || "" } : {}, wikipedia(get(s, FOAF + "page", FOAF + "isPrimaryTopicOf", RDFS + "seeAlso").map((o) => o.u || o.v)));
    }
    const typed = (o) => (o && o.u ? get(o.u, RDF + "type").map((y) => String(y.u).slice(MADS.length)).find((k) => TAG[k]) : undefined);
    for (const s of concepts) {
      const kind = is(s, MADS + "ComplexSubject") ? "ComplexSubject" : typed({ u: s }); if (!kind) continue;
      const first = kind === "ComplexSubject" ? typed(get(s, MADS + "componentList").flatMap((o) => (o.u ? R.listOf(g, o.u) : []))[0]) : kind;
      Object.assign(schemes.get(home.get(s)).terms[s], { kind, tag: TAG[first] || "50" });
    }
    const link = (child, parent) => { if (child !== parent && home.has(child) && home.get(child) === home.get(parent)) { const p = schemes.get(home.get(child)).terms[child].p; if (!p.includes(parent)) p.push(parent); return true; } return false; };
    const matches = [], from = `stated in ${name}`, say = (s, o, relation, weak) => matches.push(Object.assign({ s: { uri: s, label: labels(s)[0] || "" }, relation, state: "proposed", how: from }, Array.isArray(o) ? { parts: o.map((u) => ({ uri: u, label: labels(u)[0] || "" })) } : { o: { uri: o, label: labels(o)[0] || "" } }, weak ? { weak: true } : {}));
    for (const [s, props] of g) {
      if (s.startsWith("_:")) continue;
      for (const [p, os] of props) for (const o of os) {
        if (!o.u) continue;
        if (p === SKOS + "broader" || p === MADS + "hasBroaderAuthority" || p === SKOS + "broaderGeneric" || p === "http://purl.org/iso25964/skos-thes#broaderGeneric") link(s, o.u);
        else if (p === SKOS + "narrower" || p === MADS + "hasNarrowerAuthority") link(o.u, s);
        else if (o.u.startsWith("_:")) {
          if (p !== OWL + "equivalentClass" && p !== OWL + "sameAs") continue;
          for (const [how, relation] of [["unionOf", "either"], ["intersectionOf", "both"]]) {
            const parts = get(o.u, OWL + how).flatMap((y) => R.listOf(g, y.u)).map((y) => y.u);
            if (parts.length > 1 && parts.every((u) => u && !u.startsWith("_:"))) say(s, parts, relation, home.has(s) && parts.every((u) => home.get(u) === home.get(s)));
          }
        } else if (p === RDFS + "subClassOf") { if (!link(s, o.u) && !outside(o.u)) say(s, o.u, "broad", true); }
        else if (RELATION[p] && p !== RDFS + "seeAlso" && p !== MADS + "hasRelatedAuthority") say(s, o.u, RELATION[p], p === OWL + "sameAs" || p === OWL + "equivalentClass");
      }
    }
    if (!concepts.length && !matches.length) throw new Error(_("The file has no SKOS concepts, classes, MADS authorities, or matches."));
    const most = concepts.length ? (kinds.mads > kinds.skos && kinds.mads > kinds.owl ? "MADS" : kinds.owl > kinds.skos ? "OWL" : "SKOS") : "Matches";
    return { format: `${most} in ${format}`, vocabularies: [...schemes.values()], matches, notes };
  }
  function alignment(name, g, get) {
    const REL = { "=": "exact", "<": "broad", ">": "narrow", EquivRelation: "exact", SubsumedRelation: "broad", SubsumeRelation: "narrow", InstanceOfRelation: "broad" }, matches = [];
    let odd = 0;
    const pick = (s, k) => get(s, ALIGN + "#" + k, ALIGN + k)[0] || {};
    for (const s of g.keys()) {
      const a = pick(s, "entity1").u, b = pick(s, "entity2").u;
      if (!a || !b) continue;
      const said = (pick(s, "relation").v || pick(s, "relation").u || "=").trim(), relation = REL[said] || REL[said.replace(/^.*\./, "")] || RELATION[said], c = Number(pick(s, "measure").v);
      if (!relation || a.startsWith("_:") || b.startsWith("_:")) { odd++; continue; }
      matches.push(Object.assign({ s: { uri: a }, o: { uri: b }, relation, state: "proposed", how: `stated in ${name}` }, c >= 0 && c <= 1 ? { confidence: c } : {}));
    }
    return { format: "Alignment", vocabularies: [], matches, notes: odd ? [_`${many(odd, "match", "matches")} left out: a relation or expression this program does not know.`] : [] };
  }

  /* ---- Tables ---- */
  function table(text, mark) {
    if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
    const first = text.split(/\r?\n/, 1)[0], sep = mark || ["\t", ";", ","].map((c) => [first.split(c).length, c]).sort((a, b) => b[0] - a[0])[0][1];
    const rows = []; let row = [], cell = "", at = 0;
    while (at < text.length) {
      if (text[at] === '"' && cell === "") {
        for (at++; at < text.length; at++) { if (text[at] !== '"') cell += text[at]; else if (text[at + 1] === '"') { cell += '"'; at++; } else { at++; break; } }
        continue;
      }
      const c = text[at++];
      if (c === sep) { row.push(cell); cell = ""; } else if (c === "\n") { row.push(cell.replace(/\r$/, "")); rows.push(row); row = []; cell = ""; } else cell += c;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    return rows.filter((r) => r.some((y) => y.trim()));
  }
  const cells = (rows, sep) => rows.map((r) => r.map((c) => { const s = String(c === undefined || c === null ? "" : c); return s.includes(sep) || /["\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(sep)).join("\n") + "\n";
  const COLUMNS = { id: ["id", "identifier", "uri", "url", "code", "key", "term id", "concept", "conceptid", "concept id"], n: ["name", "label", "term", "preflabel", "preferred label", "preferred term", "heading", "title"], q: ["other names", "alternate names", "altlabel", "alternate label", "synonyms", "variants", "used for", "aliases"], p: ["broader", "parent", "parent uri", "broader term", "parent id", "bt"], def: ["definition", "description", "scope note", "note", "comment"], url: ["web address", "link", "webpage"], wiki: ["wikipedia"] };
  function wordList(name, rows) {
    const head = rows[0].map((h) => h.trim().toLowerCase().replace(/_/g, " ")), at = {};
    for (const [k, names] of Object.entries(COLUMNS)) { let n = head.findIndex((h) => names.includes(h)); if (n < 0 && k === "def") n = head.findIndex((h) => h.startsWith("definition")); if (n >= 0) at[k] = n; }
    const headed = Object.keys(at).length > 0, notes = [];
    if (at.n === undefined) { at.n = at.id === 0 && head.length > 1 ? 1 : 0; notes.push(headed ? _`No column is called "name", so column ${at.n + 1} is used.` : _("The first row is not headings, so the first column is taken as names.")); }
    const terms = bare(), byName = new Map(), body = headed ? rows.slice(1) : rows, cell = (r, k) => (at[k] === undefined ? "" : (r[at[k]] || "").trim()), split = (s) => s.split(/\s*[|;]\s*/).filter(Boolean);
    let twice = 0;
    for (const r of body) {
      const label = cell(r, "n"), i = cell(r, "id") || label;
      if (!label && !i) continue;
      if (terms[i]) twice++;
      const n = spaced(label || local(i)), url = cell(r, "url");
      terms[i] = Object.assign({ n, q: split(cell(r, "q")), p: split(cell(r, "p")) }, isUri(i) ? { uri: i } : {}, url ? (at.id !== undefined && isUri(i) ? { url } : { uri: url }) : {}, cell(r, "def") ? { def: cell(r, "def") } : {}, n !== label && label ? { raw: label } : {}, wikipedia(cell(r, "wiki").split(/[\s|]+/)));
      byName.set((label || i).toLowerCase(), i);
    }
    for (const t of Object.values(terms)) t.p = t.p.map((y) => (terms[y] ? y : byName.get(y.toLowerCase()) || y));
    if (twice) notes.push(_`${many(twice, "row")} repeated an identifier, and the last was kept.`);
    return { format: "Table", vocabularies: [{ name: stem(name), uri: "", source: name, terms }], matches: [], notes };
  }
  const PLAIN = ["left list", "left id", "left address", "left name", "relation", "right list", "right id", "right address", "right name", "state", "date", "by", "found by", "note"];
  const SAY = { exact: "same", close: "close", related: "related", broad: "narrower than", narrow: "broader than", either: "exactly these together", both: "both combined" };
  function matchTable(rows) {
    const back = Object.fromEntries(Object.entries(SAY).map(([k, v]) => [v, k])), matches = [];
    let odd = 0;
    for (const r of rows.slice(1)) {
      const c = Object.fromEntries(PLAIN.map((k, n) => [k, r[n] || ""])), relation = back[c.relation], split = (s) => s.split(" | ");
      const o = split(c["right id"]).map((i, n) => ({ list: c["right list"], id: i, uri: split(c["right address"])[n], label: split(c["right name"])[n] || "" }));
      if (!relation) { odd++; continue; }
      matches.push(Object.assign({ s: { list: c["left list"], id: c["left id"], uri: c["left address"], label: c["left name"] }, relation, state: ["proposed", "confirmed", "added", "rejected"].includes(c.state) ? c.state : "proposed", day: c.date, by: c.by, how: c["found by"], note: c.note }, ["either", "both"].includes(relation) ? { parts: o } : { o: o[0] }));
    }
    return { format: "Table of matches", vocabularies: [], matches, notes: odd ? [_`${many(odd, "row")} left out: the relation is not known.`] : [] };
  }

  /* ---- SSSOM ---- */
  const STANDARD = { skos: SKOS, owl: OWL, rdf: RDF, rdfs: RDFS, xsd: R.XSD, semapv: "https://w3id.org/semapv/vocab/", sssom: "https://w3id.org/sssom/", linkml: "https://w3id.org/linkml/" };
  const TOOL = "https://w3id.org/sssom/mappings/", TOGETHER = "https://w3id.org/sssom/composed/", SPREAD = ["mapping_date", "review_date", "reviewer_id", "reviewer_label", "author_id", "author_label", "mapping_justification", "predicate_id", "mapping_tool"];
  function yaml(lines) {  // only what an SSSOM heading uses: "key: value", and one level of names under curie_map
    const out = {}, value = (s) => { s = s.trim(); if (s[0] === '"' && s.endsWith('"')) { try { return JSON.parse(s); } catch (e) { return s.slice(1, -1); } } if (s[0] === "'" && s.endsWith("'")) return s.slice(1, -1).replace(/''/g, "'"); return s.replace(/\s+#.*$/, ""); };
    let under = null;
    for (const l of lines) {
      const m = /^(\s*)(- )?(?:("[^"]*"|'[^']*'|[^\s:][^:]*):(?:\s+(.*)|\s*$))?/.exec(l);
      if (!m) continue;
      if (m[2] || (m[1] && under)) { if (m[3] && under && !m[2] && out[under] && typeof out[under] === "object") out[under][value(m[3])] = value(m[4] || ""); else if (m[2] && under && typeof out[under] === "object") (out[under].items = out[under].items || []).push(value(l.replace(/^\s*- /, ""))); }
      else if (m[3]) { const k = value(m[3]), v = value(m[4] || ""); if (v === "") { out[k] = bare(); under = k; } else { out[k] = v; under = null; } }
    }
    return out;
  }
  function sssom(name, text) {
    const lines = text.replace(/^\ufeff/, "").split(/\r?\n/), head = [];
    while (lines.length && (lines[0][0] === "#" || !lines[0].trim())) head.push(lines.shift().replace(/^#/, ""));
    const meta = yaml(head), curie = Object.assign(bare(), STANDARD, meta.curie_map && typeof meta.curie_map === "object" ? meta.curie_map : {});
    const rows = table(lines.join("\n"), lines[0].includes("\t") ? "\t" : ","), names = rows.shift().map((h) => h.trim()), unknown = new Set(), notes = [], matches = [];
    const full = (s) => { const n = s.indexOf(":"), k = s.slice(0, n); if (n < 0) return s; if (curie[k] !== undefined) return curie[k] + s.slice(n + 1); if (!isUri(s)) unknown.add(k); return s; };
    const JUST = { LexicalMatching: "same name", ManualMappingCuration: "matched by a person", LLMBasedMatching: "matched by a language model" };
    let odd = 0;
    for (const row of rows) {
      const c = {}; names.forEach((n, i) => { c[n] = (row[i] || "").trim(); });
      for (const k of SPREAD) if (!c[k] && typeof meta[k] === "string") c[k] = meta[k];
      const relation = RELATION[full(c.predicate_id || "")];
      if (!relation || !c.subject_id || !c.object_id || c.subject_id === "sssom:NoTermFound" || c.object_id === "sssom:NoTermFound") { odd++; continue; }
      const just = (c.mapping_justification || "").replace(/^semapv:/, ""), by = c.reviewer_label || c.reviewer_id || c.author_label || c.author_id || c.creator_label || "";
      const state = c.predicate_modifier === "Not" ? "rejected" : c.review_date || c.reviewer_id || c.reviewer_label ? "confirmed" : just === "ManualMappingCuration" || just === "MappingReview" ? "added" : "proposed", conf = c.confidence === "" || c.confidence === undefined ? undefined : Number(c.confidence);
      const rest = { state, by, day: c.review_date || c.mapping_date || "", how: c.other || JUST[just] || just || `stated in ${name}`, note: c.comment || "" };
      if (c.mapping_justification && !["ManualMappingCuration", "LexicalMatching"].includes(just)) rest.justification = c.mapping_justification;
      if (conf >= 0 && conf <= 1) rest.confidence = conf;
      if (state === "added") delete rest.how;
      const sides = ["subject", "object"].map((k) => { const uri = full(c[k + "_id"]), m = uri.startsWith(TOGETHER) && /^(either|both)\/\((.*)\)$/.exec(uri.slice(TOGETHER.length)); return { uri, label: c[k + "_label"] || "", group: m && { relation: m[1], parts: [...m[2].matchAll(/'([^']*)'/g)].map((y) => ({ uri: full(y[1].replace(/%27/g, "'")) })) } }; });
      const g = sides[0].group || sides[1].group, plain = (s) => ({ uri: s.uri, label: s.label });
      if (!g && [c.subject_type, c.object_type].includes("composed entity expression")) { odd++; continue; }
      matches.push(Object.assign(g ? { s: plain(sides[0].group ? sides[1] : sides[0]), parts: g.parts, relation: g.relation } : { s: plain(sides[0]), o: plain(sides[1]), relation }, rest));
    }
    if (unknown.size) notes.push(_`These prefixes are not declared in the file: ${[...unknown].slice(0, 8).join(", ")}. Their terms may not be found.`);
    if (odd) notes.push(_`${many(odd, "row")} left out: no term, or a relation this program does not know.`);
    return { format: "SSSOM", vocabularies: [], matches, notes };
  }
  function writeSssom(p, matches, { version = "", license, title } = {}) {
    const space = new Map(), taken = new Set(Object.keys(STANDARD).concat("COMPOSED")), used = new Set(["semapv", "skos"]);
    const curie = (t) => {
      const n = Math.max(t.uri.lastIndexOf("/"), t.uri.lastIndexOf("#"), t.uri.startsWith("urn:") ? t.uri.lastIndexOf(":") : -1) + 1, ns = t.uri.slice(0, n);
      if (!space.has(ns)) { const base = ns === NAMES.wd ? "wd" : P.slug(t.list).replace(/-/g, "_").replace(/^(\d)/, "v$1").slice(0, 24); let k = base; for (let i = 2; taken.has(k); i++) k = `${base}_${i}`; taken.add(k); space.set(ns, k); }
      return `${space.get(ns)}:${t.uri.slice(n)}`;
    };
    const just = (m) => m.justification || (m.state === "added" || (m.state === "rejected" && !m.how) ? "semapv:ManualMappingCuration" : /name/i.test(m.how) ? "semapv:LexicalMatching" : "semapv:UnspecifiedMatching");
    let composed = false;
    const rows = matches.map((m) => {
      const r = { subject_id: curie(m.s), subject_label: m.s.label, predicate_id: "skos:" + (m.parts ? "exactMatch" : m.relation + "Match"), predicate_modifier: m.state === "rejected" ? "Not" : "", mapping_justification: just(m) };
      if (m.parts) { composed = true; Object.assign(r, { object_id: `COMPOSED:${m.relation}/(${m.parts.map((t, n) => `part${n + 1}:'${curie(t).replace(/'/g, "%27")}'`).join(",")})`, object_label: m.parts.map((t) => t.label).join(m.relation === "both" ? " and " : " or "), object_type: "composed entity expression" }); }
      else Object.assign(r, { object_id: curie(m.o), object_label: m.o.label });
      if (m.state === "added") Object.assign(r, { author_label: m.by, mapping_date: m.day }); else if (m.state !== "proposed") Object.assign(r, { reviewer_label: m.by, review_date: m.day });
      if (m.confidence !== undefined) r.confidence = m.confidence;
      if (m.state !== "added") r.other = m.how;
      r.comment = m.note;
      return r;
    });
    const all = ["subject_id", "subject_label", "predicate_id", "predicate_modifier", "object_id", "object_label", "mapping_justification", "object_type", "author_label", "reviewer_label", "mapping_date", "review_date", "confidence", "other", "comment"];
    const columns = all.filter((k, n) => [0, 2, 4, 6].includes(n) || rows.some((r) => r[k] !== undefined && r[k] !== ""));
    const map = Object.assign(Object.fromEntries([...space].map(([ns, k]) => [k, ns])), composed ? { COMPOSED: TOGETHER } : {}, Object.fromEntries([...used].map((k) => [k, STANDARD[k]])));
    const q = (s) => JSON.stringify(String(s)), key = typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : String(Date.now());
    const head = [`sssom_version: "1.1"`, "curie_map:", ...Object.entries(map).map(([k, v]) => `  ${k}: ${q(v)}`), `mapping_set_id: ${q(TOOL + key)}`, ...(title ? [`mapping_set_title: ${q(title)}`] : []), `license: ${q(license || "https://w3id.org/sssom/license/unspecified")}`, `mapping_tool: "Vocabulary Matcher"`, `mapping_tool_version: ${q(version)}`];
    const tidy = (s) => (s === undefined ? "" : String(s).replace(/[\t\r\n]+/g, " "));
    return head.map((l) => "#" + l + "\n").join("") + cells([columns, ...rows.map((r) => columns.map((k) => tidy(r[k])))], "\t");
  }

  /* ---- MARC 21 authority records, as MARCXML or in the older binary form ---- */
  function marcRecords(node) {
    const all = [], stack = [node];
    while (stack.length) { const n = stack.pop(); if (n.local === "record") all.push(n); else stack.push(...R.elements(n).reverse()); }
    return all.map((r) => ({ control: Object.fromEntries(R.elements(r).filter((f) => f.local === "controlfield").map((f) => [R.attr(f, "tag"), R.textOf(f)])), fields: R.elements(r).filter((f) => f.local === "datafield").map((f) => ({ tag: R.attr(f, "tag"), i1: R.attr(f, "ind1"), i2: R.attr(f, "ind2"), sub: R.elements(f).map((s) => [R.attr(s, "code"), R.textOf(s).trim()]) })) }));
  }
  function marcBinary(bytes) {
    const out = [], ascii = new TextDecoder("latin1"), utf = new TextDecoder("utf-8");
    let at = 0, old = 0;
    while (at + 24 < bytes.length) {
      while (bytes[at] === 10 || bytes[at] === 13) at++;
      const lead = ascii.decode(bytes.subarray(at, at + 24)), size = Number(lead.slice(0, 5)), base = Number(lead.slice(12, 17));
      if (!size || !base || at + size > bytes.length) { if (at + 24 < bytes.length) throw new Error(_`The MARC file is broken after ${many(out.length, "record")}.`); break; }
      if (lead[9] !== "a") old++;
      const index = ascii.decode(bytes.subarray(at + 24, at + base - 1)), r = { control: {}, fields: [] };
      for (let n = 0; n + 12 <= index.length; n += 12) {
        const tag = index.slice(n, n + 3), from = at + base + Number(index.slice(n + 7, n + 12)), text = utf.decode(bytes.subarray(from, from + Number(index.slice(n + 3, n + 7)) - 1));
        if (tag < "010") r.control[tag] = text; else r.fields.push({ tag, i1: text[0], i2: text[1], sub: text.slice(2).split("\x1f").filter(Boolean).map((s) => [s[0], s.slice(1).trim()]) });
      }
      out.push(r); at += size;
    }
    return { records: out, old };
  }
  function fromMarc(name, records, format, notes = []) {
    const terms = bare(), byName = new Map(), matches = [], one = (f, c) => (f.sub.find((s) => s[0] === c) || [])[1];
    const heading = (f) => { let s = ""; for (const [c, v] of f.sub) if (/[a-z]/.test(c) && c !== "w" && c !== "i") s += "vxyz".includes(c) ? "--" + v : (s ? " " : "") + v; return s.replace(/[.,]$/, ""); };
    const later = [];
    let odd = 0;
    for (const r of records) {
      const main = r.fields.find((f) => /^1[0-8]/.test(f.tag));
      if (!main) { odd++; continue; }
      const n = heading(main), given = r.fields.filter((f) => f.tag === "024").map((f) => one(f, "a")).find(isUri), key = (r.control["001"] || "").trim() || n;
      const loc = /^(DLC)?\s*$/.test(r.control["003"] || "") && /^sh\s*\d/.test(key) ? "http://id.loc.gov/authorities/subjects/" + key.replace(/\s/g, "") : "", uri = given || loc, i = uri || key;
      const def = r.fields.filter((f) => ["677", "678", "680"].includes(f.tag)).map((f) => f.sub.filter(([c]) => "aib".includes(c)).map((s) => s[1]).join(" ")).join("\n");
      terms[i] = Object.assign({ n: spaced(n), q: unique(r.fields.filter((f) => /^4[0-8]/.test(f.tag)).map(heading)), p: [] }, spaced(n) !== n ? { raw: n } : {}, uri ? { uri } : {}, def ? { def } : {}, { tag: main.tag.slice(1), kind: kindOf(main.tag.slice(1), main.i1, main.sub.map((s) => s[0])), heading: { i1: main.i1, i2: main.i2, sub: main.sub } });
      byName.set(n.toLowerCase(), i);
      for (const f of r.fields) {
        const link = f.sub.filter(([c]) => c === "0" || c === "1").map((s) => s[1]).find(isUri);
        if (/^5[0-8]/.test(f.tag)) { const w = (one(f, "w") || "")[0]; if (w === "g" || w === "h") later.push([i, w, link, heading(f)]); }
        else if (/^7[0-8]/.test(f.tag)) { if (link) matches.push({ s: { uri: uri || i, label: n, id: i, list: stem(name) }, o: { uri: link, label: heading(f) }, relation: f.sub.filter(([c]) => c === "4").map((s) => RELATION[s[1]]).find(Boolean) || "exact", state: "proposed", how: `stated in ${name}` }); else odd++; }
      }
    }
    for (const [i, w, link, label] of later) { const j = (link && terms[link] && link) || byName.get(label.toLowerCase()); if (j && terms[j]) (w === "g" ? terms[i] : terms[j]).p.push(w === "g" ? j : i); }
    if (odd) notes.push(_`${many(odd, "record or link", "records or links")} left out: no heading, or no web address for the other term.`);
    if (!Object.keys(terms).length) throw new Error(_("The file has no MARC authority records. Records for books and other items are not lists of terms."));
    return { format, vocabularies: [{ name: stem(name), uri: "", source: name, terms }], matches, notes };
  }

  /* ---- ISO 25964-1 ---- */
  function fromIso(name, top) {
    const E = R.elements, kid = (n, k) => E(n).find((y) => y.local === k), all = (n, k) => E(n).filter((y) => y.local === k), say = (n) => (n ? R.textOf(n).trim() : ""), value = (n) => say(kid(n, "lexicalValue"));
    const th = kid(top, "Thesaurus"), terms = bare();
    if (!th) throw new Error(_("The ISO 25964 file has no thesaurus."));
    for (const c of all(th, "ThesaurusConcept")) {
      const i = say(kid(c, "identifier")), best = all(c, "PreferredTerm").sort((a, b) => (/^en/.test(R.attr(kid(b, "lexicalValue"), "lang") || "en") ? 1 : 0) - (/^en/.test(R.attr(kid(a, "lexicalValue"), "lang") || "en") ? 1 : 0));
      const names = [...best, ...all(c, "SimpleNonPreferredTerm")].map(value), def = [...best.flatMap((t) => all(t, "Definition")), ...all(c, "ScopeNote")].map(value).filter(Boolean)[0];
      terms[i] = Object.assign({ n: spaced(names[0] || i), q: unique(names.slice(1)).filter((n) => n !== names[0]), p: [] }, spaced(names[0] || i) !== (names[0] || i) ? { raw: names[0] || i } : {}, isUri(i) ? { uri: i } : {}, def ? { def } : {}, kid(c, "notation") ? { notation: say(kid(c, "notation")) } : {});
    }
    for (const h of all(top, "HierarchicalRelationship")) {
      const role = say(kid(h, "role")), is = say(kid(h, "isHierRelConcept")), has = say(kid(h, "hasHierRelConcept")), [low, high] = /^NT/.test(role) ? [has, is] : [is, has];
      if (terms[low] && terms[high] && !terms[low].p.includes(high)) terms[low].p.push(high);
    }
    const uri = all(th, "identifier").map(say).find(isUri);
    return { format: "ISO 25964", vocabularies: [{ name: say(kid(th, "title")) || stem(name), uri: uri && !uri.startsWith("urn:vocabulary-matcher:") ? uri : "", source: name, terms }], matches: [], notes: [] };
  }

  /* ---- Working out what a file is ---- */
  function read(name, bytes, lang) {
    if (typeof bytes === "string") bytes = new TextEncoder().encode(bytes);
    if (bytes[0] === 0x50 && bytes[1] === 0x4b) throw new Error(_("This is a spreadsheet or a zip file. Save the spreadsheet as CSV, or unzip the file, and open that."));
    if (/^\d{5}[a-z ][a-z]/.test(new TextDecoder("latin1").decode(bytes.subarray(0, 8))) && bytes.includes(0x1e)) {
      const { records, old } = marcBinary(bytes);
      return fromMarc(name, records, "MARC 21", old ? [_`${many(old, "record")} may use the older MARC-8 letters, so accented letters may be wrong. MARCXML is safer.`] : []);
    }
    const wide = bytes[0] === 0xff && bytes[1] === 0xfe ? "utf-16le" : bytes[0] === 0xfe && bytes[1] === 0xff ? "utf-16be" : "utf-8";
    if (wide === "utf-8" && bytes.subarray(0, 4096).includes(0)) throw new Error(_("This is not a text file, so it is not a list of terms or matches."));
    let text, latin = false;
    try { text = new TextDecoder(wide, { fatal: true }).decode(bytes); } catch (e) { text = new TextDecoder("windows-1252").decode(bytes); latin = true; }
    const got = readText(name, text, lang);
    if (latin) got.notes.push(_("The file is not in UTF-8, so it was read as Windows text. Check the accented letters."));
    return got;
  }
  function readText(name, text, lang) {
    const start = text.replace(/^\ufeff/, "").trimStart();
    if (!start) throw new Error(_("The file is empty."));
    if (/\.(ttl|nt)$/i.test(name)) return fromRdf(name, R.parseTurtle(start), "Turtle", lang);
    if (start[0] === "{" || start[0] === "[") {
      const data = JSON.parse(start);
      if (data.format === P.FORMAT) return { format: "Vocabulary Matcher project", project: P.open(data), vocabularies: [], matches: [], notes: [] };
      return fromRdf(name, R.parseJsonLd(data), "JSON-LD", lang);
    }
    if (start[0] === "<" && !/^<[a-z][a-z0-9+.-]*:[^\s<>]*>\s/i.test(start)) {
      if (/^<(!doctype\s+)?html/i.test(start)) throw new Error(_("This is a web page, not a data file."));
      const top = R.parseXml(start);
      if (top.space === ISO || top.local === "ISO25964Interchange") return fromIso(name, top);
      if (top.space === MARC || top.local === "collection" || top.local === "record") return fromMarc(name, marcRecords(top), "MARCXML");
      if (top.space === RDF) return fromRdf(name, R.parseRdfXml(top), "RDF/XML", lang);
      throw new Error(_`This XML is not a kind this program knows. It starts with <${top.name}>.`);
    }
    const lines = start.split(/\r?\n/), first = lines.find((l) => l.trim() && l[0] !== "#") || "";
    if (/(^|[\t,])subject_id([\t,]|$)/.test(first) && /object_id/.test(first)) return sssom(name, text);
    if (/^(@prefix|@base|prefix\s|base\s|<|_:|[\w-]*:[\w-]+\s+(a|[\w-]*:|<))/i.test(first.trim()) || /\.(ttl|nt|n3)$/i.test(name)) return fromRdf(name, R.parseTurtle(start), "Turtle", lang);
    const rows = table(start);
    if (PLAIN.every((h, n) => (rows[0][n] || "").trim().toLowerCase() === h)) return matchTable(rows);
    return wordList(name, rows);
  }

  /* ---- Writing. Each gives {text, notes}. ---- */
  const label = (t) => t.raw || t.n;
  /* A name, or without one the definition, with its language where that is known. */
  const said = (t, name) => { const lang = P.tongue(t, name); return Object.assign({ v: name === undefined ? t.def : name }, lang ? { lang } : {}); };
  const together = { either: "unionOf", both: "intersectionOf" };
  function skosTerms(p, v) {
    const { name, uri, terms } = p.vocabularies[v], scheme = uri && isUri(uri) ? uri : `urn:vocabulary-matcher:${P.slug(name)}`, u = (i) => P.uriOf(p, [v, i]);
    const out = [[scheme, RDF + "type", { u: SKOS + "ConceptScheme" }], [scheme, DCT + "title", { v: name }]];
    for (const [i, t] of Object.entries(terms)) {
      const s = u(i), up = t.p.filter((q) => terms[q]);
      out.push([s, RDF + "type", { u: SKOS + "Concept" }], [s, SKOS + "prefLabel", said(t, label(t))], ...P.namesOf(t).filter((q) => q !== label(t)).map((q) => [s, SKOS + "altLabel", said(t, q)]));
      if (t.def) out.push([s, SKOS + "definition", said(t)]);
      if (t.notation) out.push([s, SKOS + "notation", { v: t.notation }]);
      out.push(...articles(t).map((w) => [s, FOAF + "page", { u: w }]));
      out.push(...up.map((q) => [s, SKOS + "broader", { u: u(q) }]), [s, SKOS + "inScheme", { u: scheme }]);
    }
    return out;
  }
  const left = (n, why) => (n ? [_`${many(n, "match", "matches")} left out: ${why}`] : []);
  function skosMatches(matches) {
    const good = matches.filter((m) => m.state !== "rejected"), notes = left(matches.length - good.length, _("SKOS cannot say that two terms do not match.")), either = good.filter((m) => m.relation === "either").length;
    if (either) notes.push(_`${many(either, '"exactly these together" match', '"exactly these together" matches')} written as narrower links, because SKOS cannot say "exactly".`);
    notes.push(...left(good.filter((m) => m.relation === "both").length, _('SKOS cannot say "both combined".')));
    return { triples: good.flatMap((m) => (m.relation === "both" ? [] : m.parts ? m.parts.map((t) => [m.s.uri, MATCH.narrow, { u: t.uri }]) : [[m.s.uri, MATCH[m.relation], { u: m.o.uri }]])), notes };
  }
  function owlTerms(p, v) {
    const { name, uri, terms } = p.vocabularies[v], top = uri && isUri(uri) ? uri : `urn:vocabulary-matcher:${P.slug(name)}`, u = (i) => P.uriOf(p, [v, i]);
    const out = [[top, RDF + "type", { u: OWL + "Ontology" }], [top, RDFS + "label", { v: name }]];
    for (const [i, t] of Object.entries(terms)) out.push([u(i), RDF + "type", { u: OWL + "Class" }], [u(i), RDFS + "label", said(t, label(t))], ...P.namesOf(t).filter((q) => q !== label(t)).map((q) => [u(i), SKOS + "altLabel", said(t, q)]), ...(t.def ? [[u(i), RDFS + "comment", said(t)]] : []), ...articles(t).map((w) => [u(i), FOAF + "page", { u: w }]), ...t.p.filter((q) => terms[q]).map((q) => [u(i), RDFS + "subClassOf", { u: u(q) }]), [u(i), RDFS + "isDefinedBy", { u: top }]);
    return out;
  }
  function owlMatches(matches) {
    const good = matches.filter((m) => m.state !== "rejected"), loose = good.filter((m) => ["close", "related"].includes(m.relation)).length;
    const notes = left(matches.length - good.length, _("a pair that is not the same is not written."));
    if (loose) notes.push(_`${many(loose, "close or related match", "close or related matches")} written with SKOS's words, because OWL has none.`);
    return { notes, triples: good.map((m) => (m.parts ? [m.s.uri, OWL + "equivalentClass", { type: OWL + "Class", props: [[OWL + together[m.relation], { list: m.parts.map((t) => ({ u: t.uri })) }]] }]
      : m.relation === "exact" ? [m.s.uri, OWL + "equivalentClass", { u: m.o.uri }] : m.relation === "broad" ? [m.s.uri, RDFS + "subClassOf", { u: m.o.uri }] : m.relation === "narrow" ? [m.o.uri, RDFS + "subClassOf", { u: m.s.uri }] : [m.s.uri, MATCH[m.relation], { u: m.o.uri }])) };
  }
  function madsTerms(p, v, matches) {
    const { name, uri, terms } = p.vocabularies[v], scheme = uri && isUri(uri) ? uri : `urn:vocabulary-matcher:${P.slug(name)}`, u = (i) => P.uriOf(p, [v, i]), by = new Map();
    const EXT = { exact: "hasExactExternalAuthority", close: "hasCloseExternalAuthority", broad: "hasBroaderExternalAuthority", narrow: "hasNarrowerExternalAuthority" }, good = matches.filter((m) => EXT[m.relation] && m.state !== "rejected");
    const out = [[scheme, RDF + "type", { u: MADS + "MADSScheme" }], [scheme, RDFS + "label", { v: name }]];
    for (const m of good) by.set(m.s.uri, [...(by.get(m.s.uri) || []), m]);
    for (const [i, t] of Object.entries(terms)) {
      const s = u(i);
      const type = MADS + (t.kind || KIND[tagOf(t)] || "Topic");
      out.push([s, RDF + "type", { u: type }], [s, RDF + "type", { u: MADS + "Authority" }], [s, MADS + "authoritativeLabel", said(t, label(t))], ...P.namesOf(t).filter((q) => q !== label(t)).map((q) => [s, MADS + "hasVariant", { type, props: [[RDF + "type", { u: MADS + "Variant" }], [MADS + "variantLabel", said(t, q)]] }]), ...(t.def ? [[s, MADS + "definitionNote", said(t)]] : []), ...t.p.filter((q) => terms[q]).map((q) => [s, MADS + "hasBroaderAuthority", { u: u(q) }]), [s, MADS + "isMemberOfMADSScheme", { u: scheme }], ...(by.get(s) || []).map((m) => [s, MADS + EXT[m.relation], { u: m.o.uri }]));
    }
    return { triples: out, notes: left(matches.length - good.length, _("MADS has no word for them.")) };
  }
  function marcXml(p, v, matches) {
    const { terms } = p.vocabularies[v], u = (i) => P.uriOf(p, [v, i]), by = new Map(), good = matches.filter((m) => !m.parts && m.state !== "rejected"), day = P.today().slice(2).replace(/-/g, "");
    for (const m of good) by.set(m.s.uri, [...(by.get(m.s.uri) || []), m]);
    const field = (tag, i1, i2, ...sub) => `    <datafield tag="${tag}" ind1="${i1}" ind2="${i2}">${sub.filter((s) => s[1]).map(([c, t]) => `<subfield code="${c}">${x(t)}</subfield>`).join("")}</datafield>\n`;
    /* A heading in the field for its kind, with the subfields it came with if there are any. */
    const head = (n, t, name, i2, before = [], after = []) => { const tag = tagOf(t), h = name === label(t) && t.heading; return field(n + tag, h ? h.i1 : t.kind === "FamilyName" ? "3" : tag === "00" ? "1" : tag === "10" || tag === "11" ? "2" : " ", i2 || (h ? h.i2 : tag === "30" ? "0" : " "), ...before, ...(h ? h.sub.filter(([c]) => /[a-z]/.test(c) && c !== "w" && c !== "i") : [["a", name]]), ...after); };
    const known = new Map(Object.keys(p.vocabularies).flatMap((w) => Object.entries(p.vocabularies[w].terms).map(([j, t]) => [P.uriOf(p, [w, j]), t])));
    const body = Object.entries(terms).map(([i, t]) => `  <record>\n    <leader>     nz  a22     n  4500</leader>\n    <controlfield tag="001">${x(i)}</controlfield>\n    <controlfield tag="008">${day}${"|".repeat(34)}</controlfield>\n${field("024", "7", " ", ["a", u(i)], ["2", "uri"])}${head("1", t, label(t))}${t.q.filter((q) => q !== label(t)).map((q) => head("4", t, q)).join("")}${t.p.filter((q) => terms[q]).map((q) => head("5", terms[q], label(terms[q]), "", [["w", "g"]], [["0", u(q)]])).join("")}${t.def ? field("680", " ", " ", ["i", t.def]) : ""}${(by.get(u(i)) || []).map((m) => { const o = known.get(m.o.uri); return head("7", o || t, o ? label(o) : m.o.label, "4", [], [["0", m.o.uri], ["4", MATCH[m.relation]]]); }).join("")}  </record>\n`).join("");
    return { text: `<?xml version="1.0" encoding="UTF-8"?>\n<collection xmlns="${MARC}">\n${body}</collection>\n`, notes: left(matches.length - good.length, _("MARC has no place for them.")) };
  }
  function isoXml(p, v) {
    const { name, uri, terms } = p.vocabularies[v], u = (i) => P.uriOf(p, [v, i]), lex = (s, lang) => `<lexicalValue xml:lang="${lang || "en"}">${x(s)}</lexicalValue>`;
    const concepts = Object.entries(terms).map(([i, t]) => `    <ThesaurusConcept>\n      <identifier>${x(u(i))}</identifier>\n${t.notation ? `      <notation>${x(t.notation)}</notation>\n` : ""}      <topConcept>${!t.p.some((q) => terms[q])}</topConcept>\n      <PreferredTerm>${lex(label(t), P.tongue(t, label(t)))}<identifier>${x(u(i))}#term</identifier></PreferredTerm>\n${P.namesOf(t).filter((q) => q !== label(t)).map((q, n) => `      <SimpleNonPreferredTerm>${lex(q, P.tongue(t, q))}<identifier>${x(u(i))}#term-${n + 2}</identifier></SimpleNonPreferredTerm>\n`).join("")}${t.def ? `      <ScopeNote>${lex(t.def, P.tongue(t))}</ScopeNote>\n` : ""}    </ThesaurusConcept>\n`).join("");
    const links = Object.entries(terms).flatMap(([i, t]) => t.p.filter((q) => terms[q]).map((q) => `  <HierarchicalRelationship><role>BT</role><hasHierRelConcept>${x(u(q))}</hasHierRelConcept><isHierRelConcept>${x(u(i))}</isHierRelConcept></HierarchicalRelationship>\n`)).join("");
    return { text: `<?xml version="1.0" encoding="UTF-8"?>\n<ISO25964Interchange xmlns="${ISO}" xmlns:dc="${DC}">\n  <Thesaurus>\n    <identifier>${x(uri || "urn:vocabulary-matcher:" + P.slug(name))}</identifier>\n    <dc:language>en</dc:language>\n    <dc:title>${x(name)}</dc:title>\n${concepts}  </Thesaurus>\n${links}</ISO25964Interchange>\n`, notes: [] };
  }
  function alignXml(p, matches, [v, w]) {
    const SIGN = { exact: "=", broad: "<", narrow: ">" }, good = matches.filter((m) => !m.parts && m.state !== "rejected"), loose = good.filter((m) => !SIGN[m.relation]).length;
    const onto = (n, k) => { const { name, uri } = p.vocabularies[k]; return `  <onto${n}>\n    <Ontology rdf:about="${x(uri || "urn:vocabulary-matcher:" + P.slug(name))}">\n      <location>${x(uri || name)}</location>\n    </Ontology>\n  </onto${n}>\n`; };
    const cell = (m) => `  <map>\n    <Cell>\n      <entity1 rdf:resource="${x(m.s.uri)}"/>\n      <entity2 rdf:resource="${x(m.o.uri)}"/>\n      <relation>${x(SIGN[m.relation] || MATCH[m.relation])}</relation>\n      <measure rdf:datatype="http://www.w3.org/2001/XMLSchema#float">${m.confidence === undefined ? "1.0" : m.confidence}</measure>\n    </Cell>\n  </map>\n`;
    return { text: `<?xml version="1.0" encoding="UTF-8" standalone="no"?>\n<rdf:RDF xmlns="${ALIGN}#"\n         xmlns:rdf="${RDF}"\n         xmlns:xsd="http://www.w3.org/2001/XMLSchema#">\n<Alignment>\n  <xml>yes</xml>\n  <level>0</level>\n  <type>**</type>\n${onto(1, v)}${onto(2, w)}${good.map(cell).join("")}</Alignment>\n</rdf:RDF>\n`,
      notes: [...left(matches.length - good.length, _("this format's basic level has no place for groups or for pairs that are not the same.")), ...(loose ? [_`${many(loose, "close or related match", "close or related matches")} written with SKOS's address for the relation. Other programs may not know it.`] : [])] };
  }
  const plainWords = (p, v) => { const { terms } = p.vocabularies[v]; return { notes: [], text: cells([["id", "name", "other names", "broader", "definition", "web address", "wikipedia"], ...Object.entries(terms).map(([i, t]) => [i, label(t), t.q.join(" | "), t.p.filter((q) => terms[q]).join(" | "), t.def || "", t.uri || t.url || "", articles(t).join(" | ")])], ",") }; };
  const plainMatches = (matches) => ({ notes: [], text: cells([PLAIN, ...matches.map((m) => { const o = m.parts || [m.o]; return [m.s.list, m.s.id, m.s.uri, m.s.label, SAY[m.relation], o[0].list, o.map((t) => t.id).join(" | "), o.map((t) => t.uri).join(" | "), o.map((t) => t.label).join(" | "), m.state, m.day, m.by, m.how, m.note]; })], ",") });

  const RDFS_AS = { ttl: ["Turtle", "ttl", "text/turtle", R.writeTurtle], rdf: ["RDF/XML", "rdf", "application/rdf+xml", R.writeRdfXml], jsonld: ["JSON-LD", "jsonld", "application/ld+json", R.writeJsonLd] };
  /* Word lists: write(project, vocabulary, its matches or []). holds says whether the list's matches can go in the same file. */
  const WORDS = [], MATCHES = [];
  for (const [k, [as, ext, type, write]] of Object.entries(RDFS_AS)) WORDS.push({ key: "skos-" + k, name: `SKOS, ${as}`, ext, type, holds: true, write: (p, v, ms) => { const m = skosMatches(ms); return { text: write([...skosTerms(p, v), ...m.triples]), notes: m.notes }; } });
  for (const k of ["ttl", "rdf"]) { const [as, ext, type, write] = RDFS_AS[k]; WORDS.push({ key: "owl-" + k, name: `OWL, ${as}`, ext: ext === "rdf" ? "owl" : ext, type, holds: true, write: (p, v, ms) => { const m = owlMatches(ms); return { text: write([...owlTerms(p, v), ...m.triples]), notes: m.notes }; } }); }
  WORDS.push({ key: "mads", name: "MADS/RDF, RDF/XML", ext: "rdf", type: "application/rdf+xml", holds: true, write: (p, v, ms) => { const m = madsTerms(p, v, ms); return { text: R.writeRdfXml(m.triples), notes: m.notes }; } },
    { key: "marc", name: "MARC 21 authorities, MARCXML", ext: "xml", type: "application/marcxml+xml", holds: true, write: marcXml },
    { key: "iso", name: "ISO 25964, XML", ext: "xml", type: "application/xml", holds: false, write: isoXml },
    { key: "csv", name: "Table, CSV", ext: "csv", type: "text/csv", holds: false, write: plainWords });
  /* Matches: write(project, matches, {between, ...}). proposals says whether the file can mark a match as not yet reviewed. */
  MATCHES.push({ key: "sssom", name: "SSSOM, TSV", ext: "sssom.tsv", type: "text/tab-separated-values", proposals: true, write: (p, ms, o) => ({ text: writeSssom(p, ms, o), notes: [] }) });
  for (const [k, [as, ext, type, write]] of Object.entries(RDFS_AS)) MATCHES.push({ key: "skos-" + k, name: `SKOS, ${as}`, ext, type, write: (p, ms) => { const m = skosMatches(ms); return { text: write(m.triples), notes: m.notes }; } });
  for (const k of ["ttl", "rdf"]) { const [as, ext, type, write] = RDFS_AS[k]; MATCHES.push({ key: "owl-" + k, name: `OWL, ${as}`, ext: ext === "rdf" ? "owl" : ext, type, write: (p, ms) => { const m = owlMatches(ms); return { text: write(m.triples), notes: m.notes }; } }); }
  MATCHES.push({ key: "align", name: "Alignment format, RDF/XML", ext: "rdf", type: "application/rdf+xml", two: true, write: (p, ms, o) => alignXml(p, ms, o.between) },
    { key: "csv", name: "Table, CSV", ext: "csv", type: "text/csv", proposals: true, write: (p, ms) => plainMatches(ms) });

  const api = { read, WORDS, MATCHES, table };
  if (typeof module !== "undefined") module.exports = api; else root.MatcherFormats = api;
})(this);
