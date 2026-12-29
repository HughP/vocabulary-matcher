/* RDF without any library: reads Turtle, N-Triples, RDF/XML, and JSON-LD into triples, and writes Turtle, RDF/XML,
   and JSON-LD. A triple is [subject, predicate, object]. An object is {u: address} or {v: text, lang, type}.
   A blank node's address starts with "_:". Nothing is ever fetched, so JSON-LD with an outside context is refused. */
(function (root) {
  "use strict";
  const I = typeof module !== "undefined" ? require("./i18n.js") : root.MatcherWords, { _, many } = I;
  const RDF = "http://www.w3.org/1999/02/22-rdf-syntax-ns#", XSD = "http://www.w3.org/2001/XMLSchema#", XMLNS = "http://www.w3.org/XML/1998/namespace";
  const NAMES = { rdf: RDF, rdfs: "http://www.w3.org/2000/01/rdf-schema#", owl: "http://www.w3.org/2002/07/owl#", skos: "http://www.w3.org/2004/02/skos/core#", dct: "http://purl.org/dc/terms/", madsrdf: "http://www.loc.gov/mads/rdf/v1#", foaf: "http://xmlns.com/foaf/0.1/", wd: "http://www.wikidata.org/entity/" };

  function absolute(iri, base) {
    if (/^[a-z][a-z0-9+.-]*:/i.test(iri) || !base) return iri;
    try { return new URL(iri, base).href; } catch (e) { return base.replace(/#.*$/, "") + iri; }
  }
  const lineOf = (text, at) => text.slice(0, at).split("\n").length;

  /* ---- XML ---- */
  /* A plain reader: elements, attributes, text, CDATA, and entities declared in the file. Outside entities are ignored. */
  function parseXml(text) {
    const known = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
    let grown = 0;
    const decode = (s) => (s.includes("&") ? s.replace(/&(#x[0-9a-f]+|#\d+|[^;\s&]+);/gi, (all, name) => {
      if (name[0] === "#") { const n = /^#x/i.test(name) ? parseInt(name.slice(2), 16) : Number(name.slice(1)); return n <= 0x10ffff ? String.fromCodePoint(n) : all; }
      const out = Object.hasOwn(known, name) ? known[name] : all;
      if ((grown += out.length) > 5e7) throw new Error(_("The XML's entities grow too large."));
      return out;
    }) : s);
    const top = { kids: [], ns: { xml: XMLNS } }, stack = [top];
    const add = (s) => { if (s) stack[stack.length - 1].kids.push(s); };
    let at = text.charCodeAt(0) === 0xfeff ? 1 : 0;
    const until = (end, from) => { const n = text.indexOf(end, from); if (n < 0) throw new Error(_`The XML stops partway, in line ${lineOf(text, at)}.`); return n; };
    while (at < text.length) {
      const open = text.indexOf("<", at);
      if (open < 0) { if (stack.length > 1) throw new Error(_("The XML stops partway.")); break; }
      if (open > at && stack.length > 1) add(decode(text.slice(at, open)));
      at = open;
      if (text.startsWith("<!--", at)) at = until("-->", at + 4) + 3;
      else if (text.startsWith("<![CDATA[", at)) { const end = until("]]>", at); add(text.slice(at + 9, end)); at = end + 3; }
      else if (text.startsWith("<?", at)) at = until("?>", at) + 2;
      else if (text.startsWith("<!DOCTYPE", at)) {
        const close = until(">", at), inside = text.indexOf("[", at);
        if (inside > 0 && inside < close) {
          const end = until("]", inside);
          for (const m of text.slice(inside, end).matchAll(/<!ENTITY\s+([^\s%]+)\s+(?:"([^"]*)"|'([^']*)')\s*>/g)) known[m[1]] = decode(m[2] === undefined ? m[3] : m[2]);
          at = until(">", end) + 1;
        } else at = close + 1;
      } else if (text[at + 1] === "/") {
        const end = until(">", at), name = text.slice(at + 2, end).trim(), node = stack.pop();
        if (stack.length < 1 || node.name !== name) throw new Error(_`The XML is broken: </${name}> in line ${lineOf(text, at)} closes nothing.`);
        at = end + 1;
      } else {
        const re = /<([^\s/>]+)((?:\s+[^\s=>/]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>/y;
        re.lastIndex = at;
        const m = re.exec(text);
        if (!m) throw new Error(_`The XML is broken in line ${lineOf(text, at)}.`);
        const parent = stack[stack.length - 1], raw = [...m[2].matchAll(/([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)].map((x) => [x[1], decode(x[2] === undefined ? x[3] : x[2])]);
        const ns = Object.assign({}, parent.ns);
        for (const [n, v] of raw) if (n === "xmlns") ns[""] = v; else if (n.startsWith("xmlns:")) ns[n.slice(6)] = v;
        const split = (n, plain) => { const c = n.indexOf(":"); return c < 0 ? [plain, n] : [ns[n.slice(0, c)] || "", n.slice(c + 1)]; };
        const [space, local] = split(m[1], ns[""] || "");
        const node = { name: m[1], space, local, kids: [], ns, attrs: raw.filter(([n]) => !/^xmlns(:|$)/.test(n)).map(([n, value]) => { const [s, l] = split(n, ""); return { space: s, local: l, value }; }) };
        parent.kids.push(node);
        if (!m[3]) stack.push(node);
        at = re.lastIndex;
      }
    }
    const found = top.kids.find((k) => typeof k !== "string");
    if (!found) throw new Error(_("There is no XML in the file."));
    return found;
  }
  const elements = (node) => node.kids.filter((k) => typeof k !== "string");
  const textOf = (node) => node.kids.map((k) => (typeof k === "string" ? k : textOf(k))).join("");
  const attr = (node, local, space) => { const a = node.attrs.find((x) => x.local === local && (space === undefined || x.space === space)); return a && a.value; };

  /* ---- RDF/XML ---- */
  function parseRdfXml(text, base) {
    const top = typeof text === "string" ? parseXml(text) : text, out = [];
    let count = 0;
    const blank = () => `_:x${++count}`;
    const about = (n, b) => {
      const a = attr(n, "about", RDF), id = attr(n, "ID", RDF), node = attr(n, "nodeID", RDF);
      return a !== undefined ? absolute(a, b) : id !== undefined ? absolute("#" + id, b) : node !== undefined ? "_:n" + node : blank();
    };
    const plain = (a) => a.space !== RDF && a.space !== XMLNS && a.space !== "";
    const scope = (n, b, l) => [absolute(attr(n, "base", XMLNS) || b, b), attr(n, "lang", XMLNS) === undefined ? l : attr(n, "lang", XMLNS)];
    function subject(n, b, l) {
      [b, l] = scope(n, b, l);
      const s = about(n, b);
      if (n.space + n.local !== RDF + "Description") out.push([s, RDF + "type", { u: n.space + n.local }]);
      for (const a of n.attrs) if (plain(a)) out.push([s, a.space + a.local, { v: a.value, lang: l || "" }]);
        else if (a.space === RDF && a.local === "type") out.push([s, RDF + "type", { u: absolute(a.value, b) }]);
      properties(n, s, b, l);
      return s;
    }
    function properties(n, s, b, l) {
      let li = 0;
      for (const k of elements(n)) {
        const [kb, kl] = scope(k, b, l), p = k.space + k.local === RDF + "li" ? `${RDF}_${++li}` : k.space + k.local;
        const link = attr(k, "resource", RDF), node = attr(k, "nodeID", RDF), how = attr(k, "parseType", RDF), inner = elements(k);
        if (link !== undefined) out.push([s, p, { u: absolute(link, kb) }]);
        else if (node !== undefined) out.push([s, p, { u: "_:n" + node }]);
        else if (how === "Resource") { const o = blank(); out.push([s, p, { u: o }]); properties(k, o, kb, kl); }
        else if (how === "Collection") {
          let last = null, first = RDF + "nil";
          for (const item of inner) {
            const cell = blank(); if (last) out.push([last, RDF + "rest", { u: cell }]); else first = cell;
            out.push([cell, RDF + "first", { u: subject(item, kb, kl) }]); last = cell;
          }
          if (last) out.push([last, RDF + "rest", { u: RDF + "nil" }]);
          out.push([s, p, { u: first }]);
        } else if (inner.length && how !== "Literal") out.push([s, p, { u: subject(inner[0], kb, kl) }]);
        else if (k.attrs.some(plain)) { const o = blank(); out.push([s, p, { u: o }]); for (const a of k.attrs) if (plain(a)) out.push([o, a.space + a.local, { v: a.value, lang: kl || "" }]); }
        else { const type = attr(k, "datatype", RDF); out.push([s, p, { v: textOf(k), lang: type ? "" : kl || "", type: type || "" }]); }
      }
    }
    const [b, l] = scope(top, base || "", "");
    if (top.space + top.local === RDF + "RDF") for (const n of elements(top)) subject(n, b, l); else subject(top, b, l);
    return out;
  }

  /* ---- Turtle and N-Triples ---- */
  const ESCAPE = { t: "\t", b: "\b", n: "\n", r: "\r", f: "\f", '"': '"', "'": "'", "\\": "\\" };
  const unescape = (s) => (s.includes("\\") ? s.replace(/\\(?:u([0-9a-f]{4})|U([0-9a-f]{8})|(.))/gi, (all, a, b, c) => (a || b ? String.fromCodePoint(parseInt(a || b, 16)) : ESCAPE[c] === undefined ? c : ESCAPE[c])) : s);
  function parseTurtle(text, base) {
    const out = [], prefix = {};
    let at = text.charCodeAt(0) === 0xfeff ? 1 : 0, count = 0;
    const fail = (what) => { throw new Error(_`The Turtle is broken in line ${lineOf(text, at)}: ${what}.`); };
    const SPACE = /(?:\s+|#[^\n]*)*/y, IRI = /<([^<>"{}|^`\s]*)>/y, NAME = /((?:[\p{L}\p{N}_](?:[\p{L}\p{N}_.\-·]*[\p{L}\p{N}_\-·])?)?):((?:[\p{L}\p{N}_:]|%[0-9a-f]{2}|\\[_~.\-!$&'()*+,;=/?#@%])(?:(?:[\p{L}\p{N}_\-·:.]|%[0-9a-f]{2}|\\[_~.\-!$&'()*+,;=/?#@%])*(?:[\p{L}\p{N}_\-·:]|%[0-9a-f]{2}|\\[_~.\-!$&'()*+,;=/?#@%]))?)?/iuy;
    const BLANK = /_:([\p{L}\p{N}_](?:[\p{L}\p{N}_.\-·]*[\p{L}\p{N}_\-·])?)/uy, NUMBER = /[+-]?(?:\d+\.\d*e[+-]?\d+|\.?\d+e[+-]?\d+|\d*\.\d+|\d+)/iy, LANG = /@([a-z]+(?:-[a-z0-9]+)*)/iy;
    const LONG = /"""((?:"{0,2}(?:[^"\\]|\\[^]))*)"""|'''((?:'{0,2}(?:[^'\\]|\\[^]))*)'''/y, SHORT = /"((?:[^"\\\n\r]|\\.)*)"|'((?:[^'\\\n\r]|\\.)*)'/y;
    const take = (re) => { re.lastIndex = at; const m = re.exec(text); if (m) at = re.lastIndex; return m; };
    const skip = () => take(SPACE);
    const sign = (c) => { skip(); if (text[at] !== c) return false; at++; return true; };
    const need = (c) => { if (!sign(c)) fail(_`"${c}" is missing`); };
    const blank = () => `_:t${++count}`;
    function iri() {
      skip();
      let m = take(IRI);
      if (m) return absolute(unescape(m[1]), base);
      m = take(NAME);
      if (!m) return null;
      if (prefix[m[1]] === undefined) fail(_`the prefix "${m[1]}:" is not declared`);
      return prefix[m[1]] + (m[2] || "").replace(/\\(.)/g, "$1");
    }
    function node() {  // a subject or an object that is not text
      skip();
      const m = take(BLANK);
      if (m) return "_:n" + m[1];
      if (text[at] === "[") { at++; const s = blank(); if (!sign("]")) { statements(s); need("]"); } return s; }
      if (text[at] === "(") {
        at++;
        let first = RDF + "nil", last = null;
        while (!sign(")")) {
          if (at >= text.length) fail(_("a list is not closed"));
          const cell = blank(); if (last) out.push([last, RDF + "rest", { u: cell }]); else first = cell;
          out.push([cell, RDF + "first", object()]); last = cell;
        }
        if (last) out.push([last, RDF + "rest", { u: RDF + "nil" }]);
        return first;
      }
      return iri();
    }
    function object() {
      skip();
      let m = take(LONG) || take(SHORT);
      if (m) {
        const v = unescape(m[1] === undefined ? m[2] : m[1]), l = take(LANG);
        if (l) return { v, lang: l[1] };
        if (text.startsWith("^^", at)) { at += 2; return { v, lang: "", type: iri() || fail(_("a data type is missing")) }; }
        return { v, lang: "" };
      }
      if ((m = take(/(true|false)(?![\p{L}\p{N}_:-])/uy))) return { v: m[1], lang: "", type: XSD + "boolean" };
      const u = node();
      if (u) return { u };
      if ((m = take(NUMBER))) return { v: m[0], lang: "", type: XSD + (/e/i.test(m[0]) ? "double" : m[0].includes(".") ? "decimal" : "integer") };
      return fail(_("a value is missing"));
    }
    function statements(s) {
      for (;;) {
        skip();
        const a = take(/a(?=[\s<"'[(_])/y), p = a ? RDF + "type" : iri();
        if (!p) fail(_("a property is missing"));
        do out.push([s, p, object()]); while (sign(","));
        if (!sign(";")) return;
        while (sign(";"));
        skip();
        if (text[at] === "." || text[at] === "]" || at >= text.length) return;
      }
    }
    for (;;) {
      skip();
      if (at >= text.length) return out;
      const d = take(/@?(prefix|base)(?=[\s<])/iy);
      if (d) {
        skip();
        if (d[1].toLowerCase() === "prefix") { const n = take(/([^\s:]*):/y) || fail(_("a prefix has no name")); skip(); prefix[n[1]] = iri(); } else base = iri();
        if (d[0][0] === "@") need(".");
        continue;
      }
      const s = node() || fail(_("a subject is missing"));
      skip();
      if (text[at] !== ".") statements(s);
      need(".");
    }
  }

  /* ---- JSON-LD, with its context in the file ---- */
  function parseJsonLd(data, base) {
    if (typeof data === "string") data = JSON.parse(data);
    const out = [];
    let count = 0;
    const list = (x) => (Array.isArray(x) ? x : x === undefined || x === null ? [] : [x]);
    function extend(old, given) {
      let c = Object.assign(Object.create(null), old, { terms: Object.assign(Object.create(null), old.terms) });
      for (const one of list(given)) {
        if (typeof one === "string") throw new Error(_`This JSON-LD needs a context from ${one}, which is not fetched. Save it as expanded JSON-LD, Turtle, or RDF/XML.`);
        for (const [k, v] of Object.entries(one)) {
          if (k === "@base") c.base = v; else if (k === "@vocab") c.vocab = v; else if (k === "@language") c.lang = v || "";
          else if (k[0] !== "@") c.terms[k] = v && typeof v === "object" ? v : { "@id": v };
        }
      }
      return c;
    }
    function iri(s, c, word, depth = 0) {
      if (typeof s !== "string" || s[0] === "@" || depth > 20) return s;
      const t = c.terms[s];
      if (word && t) return t["@id"] ? (t["@id"] === s ? s : iri(t["@id"], c, true, depth + 1)) : s.includes(":") ? iri(s, c, false, depth + 1) : c.vocab ? c.vocab + s : null;
      const n = s.indexOf(":");
      if (s.startsWith("_:")) return "_:j" + s.slice(2);
      if (n > 0 && !s.startsWith("//", n + 1) && c.terms[s.slice(0, n)]) return iri(c.terms[s.slice(0, n)]["@id"], c, true, depth + 1) + s.slice(n + 1);
      if (n > 0) return s;
      return word ? (c.vocab ? c.vocab + s : null) : absolute(s, c.base);
    }
    function value(x, c, t) {
      if (x && typeof x === "object") {
        if ("@value" in x) return { v: String(x["@value"]), lang: x["@language"] || "", type: x["@type"] ? iri(x["@type"], c, true) : "" };
        if ("@list" in x) return collection(list(x["@list"]), c, t);
        return { u: node(x, c) };
      }
      if (t["@type"] === "@id") return { u: iri(String(x), c) };
      if (t["@type"] === "@vocab") return { u: iri(String(x), c, true) };
      return { v: String(x), lang: typeof x !== "string" || t["@type"] ? "" : t["@language"] === undefined ? c.lang || "" : t["@language"] || "", type: t["@type"] ? iri(t["@type"], c, true) : "" };
    }
    function collection(items, c, t) {
      let first = RDF + "nil", last = null;
      for (const x of items) {
        const cell = `_:l${++count}`; if (last) out.push([last, RDF + "rest", { u: cell }]); else first = cell;
        out.push([cell, RDF + "first", value(x, c, t)]); last = cell;
      }
      if (last) out.push([last, RDF + "rest", { u: RDF + "nil" }]);
      return { u: first };
    }
    function node(x, c) {
      if (x["@context"]) c = extend(c, x["@context"]);
      const key = (k) => { const t = c.terms[k]; return t && typeof t["@id"] === "string" && t["@id"][0] === "@" ? t["@id"] : k; };
      const own = {};
      for (const k of Object.keys(x)) if (key(k)[0] === "@") own[key(k)] = x[k];
      const s = own["@id"] ? iri(own["@id"], c) : `_:o${++count}`;
      for (const t of list(own["@type"])) out.push([s, RDF + "type", { u: iri(t, c, true) }]);
      for (const g of list(own["@graph"])) node(g, c);
      for (const [k, v] of Object.entries(own["@reverse"] || {})) for (const y of list(v)) out.push([node(y, c), iri(k, c, true), { u: s }]);
      for (const [k, v] of Object.entries(x)) {
        if (key(k)[0] === "@") continue;
        const p = iri(k, c, true), t = c.terms[k] || {}, box = list(t["@container"]);
        if (!p) continue;
        if (box.includes("@language") && v && typeof v === "object") for (const [l, ys] of Object.entries(v)) for (const y of list(ys)) out.push([s, p, { v: String(y), lang: l === "@none" ? "" : l }]);
        else if (box.includes("@list")) out.push([s, p, collection(list(v), c, t)]);
        else for (const y of list(v)) for (const z of y && y["@set"] ? list(y["@set"]) : [y]) if (z !== null) {
          const o = value(z, c, t);
          if (t["@reverse"]) out.push([o.u, iri(t["@reverse"], c, true), { u: s }]); else out.push([s, p, o]);
        }
      }
      return s;
    }
    const start = { terms: Object.create(null), base: base || "", vocab: "", lang: "" };
    for (const x of list(data)) if (x && typeof x === "object") node(x, start);
    return out;
  }

  /* All that is said of each thing: Map(subject, Map(predicate, [object])). */
  function graph(triples) {
    const g = new Map();
    for (const [s, p, o] of triples) {
      let m = g.get(s); if (!m) g.set(s, (m = new Map()));
      const have = m.get(p); if (have) have.push(o); else m.set(p, [o]);
    }
    return g;
  }
  function listOf(g, start) {
    const out = [], seen = new Set();
    for (let n = start; n && n !== RDF + "nil" && !seen.has(n) && g.has(n);) { seen.add(n); out.push(...(g.get(n).get(RDF + "first") || [])); n = ((g.get(n).get(RDF + "rest") || [])[0] || {}).u; }
    return out;
  }

  /* ---- Writing. Here an object may also be {list: [objects]} or {type: address, props: [[predicate, object]]}. ---- */
  const bySubject = (triples) => { const m = new Map(); for (const [s, p, o] of triples) { if (!m.has(s)) m.set(s, []); m.get(s).push([p, o]); } return m; };
  function prefixes(extra) {
    const all = Object.assign({}, NAMES, extra), used = {};
    const name = (iri) => {
      for (const [k, ns] of Object.entries(all)) if (iri.startsWith(ns) && /^[A-Za-z_][\w-]*$/.test(iri.slice(ns.length))) { used[k] = ns; return `${k}:${iri.slice(ns.length)}`; }
      return null;
    };
    return { name, used };
  }
  const safeIri = (iri) => iri.replace(/[\x00-\x20<>"{}|^`\\]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase().padStart(2, "0"));
  function writeTurtle(triples, extra) {
    const { name, used } = prefixes(extra);
    const iri = (i) => name(i) || `<${safeIri(i)}>`;
    const quote = (v) => '"' + v.replace(/[\\"]/g, "\\$&").replace(/\n/g, "\\n").replace(/\r/g, "\\r").replace(/\t/g, "\\t") + '"';
    const text = (o) => (o.list ? `( ${o.list.map(text).join(" ")} )` : o.props ? `[ a ${iri(o.type)} ; ${o.props.map(([p, x]) => `${iri(p)} ${text(x)}`).join(" ; ")} ]`
      : o.u !== undefined ? iri(o.u) : quote(o.v) + (o.lang ? "@" + o.lang : o.type ? "^^" + iri(o.type) : ""));
    const body = [...bySubject(triples)].map(([s, props]) => {
      const m = new Map();
      for (const [p, o] of props) m.set(p, [...(m.get(p) || []), text(o)]);
      return `${iri(s)}\n    ${[...m].map(([p, os]) => `${p === RDF + "type" ? "a" : iri(p)} ${os.join(", ")}`).join(" ;\n    ")} .\n`;
    }).join("\n");
    return Object.entries(used).map(([k, ns]) => `@prefix ${k}: <${ns}> .\n`).join("") + "\n" + body;
  }
  const escapeXml = (s) => String(s).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/\r/g, "&#13;");
  function writeRdfXml(triples, extra) {
    const { name, used } = prefixes(extra);
    used.rdf = RDF;
    const word = (iri) => { const n = name(iri); if (!n) throw new Error(_`RDF/XML cannot write the property ${iri}.`); return n; };
    const inner = ([p, o], pad) => {
      const w = word(p);
      if (o.list) return `${pad}<${w} rdf:parseType="Collection">\n${o.list.map((x) => `${pad}  <rdf:Description rdf:about="${escapeXml(x.u)}"/>\n`).join("")}${pad}</${w}>\n`;
      if (o.props) return `${pad}<${w}>\n${pad}  <${word(o.type)}>\n${o.props.map((x) => inner(x, pad + "    ")).join("")}${pad}  </${word(o.type)}>\n${pad}</${w}>\n`;
      if (o.u !== undefined) return `${pad}<${w} rdf:resource="${escapeXml(o.u)}"/>\n`;
      return `${pad}<${w}${o.lang ? ` xml:lang="${escapeXml(o.lang)}"` : o.type ? ` rdf:datatype="${escapeXml(o.type)}"` : ""}>${escapeXml(o.v)}</${w}>\n`;
    };
    const body = [...bySubject(triples)].map(([s, props]) => `  <rdf:Description rdf:about="${escapeXml(s)}">\n${props.map((x) => inner(x, "    ")).join("")}  </rdf:Description>\n`).join("");
    return `<?xml version="1.0" encoding="UTF-8"?>\n<rdf:RDF${Object.entries(used).map(([k, ns]) => `\n    xmlns:${k}="${escapeXml(ns)}"`).join("")}>\n${body}</rdf:RDF>\n`;
  }
  function writeJsonLd(triples, extra) {
    const { name, used } = prefixes(extra);
    const value = (o) => (o.list ? { "@list": o.list.map(value) } : o.props ? Object.assign({ "@type": name(o.type) || o.type }, Object.fromEntries(o.props.map(([p, x]) => [name(p) || p, value(x)])))
      : o.u !== undefined ? { "@id": o.u } : Object.assign({ "@value": o.v }, o.lang ? { "@language": o.lang } : o.type ? { "@type": o.type } : {}));
    const all = [...bySubject(triples)].map(([s, props]) => {
      const x = { "@id": s };
      for (const [p, o] of props) { const k = p === RDF + "type" ? "@type" : name(p) || p; (x[k] = x[k] || []).push(k === "@type" ? name(o.u) || o.u : value(o)); }
      return x;
    });
    return JSON.stringify({ "@context": used, "@graph": all }, null, 1) + "\n";
  }

  const api = { RDF, XSD, NAMES, parseXml, elements, textOf, attr, escapeXml, parseRdfXml, parseTurtle, parseJsonLd, graph, listOf, writeTurtle, writeRdfXml, writeJsonLd };
  if (typeof module !== "undefined") module.exports = api; else root.MatcherRdf = api;
})(this);
