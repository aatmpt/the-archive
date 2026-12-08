/* =========================================================
   The Archive — app.js  (no editing needed)
   ========================================================= */
(() => {
  "use strict";
  const CFG = window.ARCHIVE_CONFIG;
  const LABS = CFG.labs;
  const LAB_KEYS = Object.keys(LABS);
  const PAGE = CFG.pageSize || 48;

  /* ---------- tiny helpers ---------- */
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fmt = (n) => Number(n || 0).toLocaleString("en-US");
  const collator = new Intl.Collator(undefined, { sensitivity: "base", numeric: true });
  const fold = (s) => String(s ?? "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
  const store = {
    get(k, d) { try { return localStorage.getItem(k) ?? d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch {} }
  };
  const hash = (s) => { let h = 2166136261; for (const ch of String(s)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
  const labLabels = (k) => Object.assign({ creator: "Creator", category: "Category", medium: "Medium" }, LABS[k].labels || {});

  const state = {
    lab: null, q: "", sort: "best", view: store.get("archive.view", "grid"),
    filters: {}, expanded: new Set(), collapsed: new Set(["tags", "location", "collection"]),
    page: 1, results: [], qItems: [], strip: [], detail: { list: [], idx: -1, item: null },
    data: Object.fromEntries(LAB_KEYS.map((k) => [k, []])),
    status: Object.fromEntries(LAB_KEYS.map((k) => [k, "loading"])),
    errors: {}
  };

  const PALETTES = [
    { a: "#E4572E", b: "#F3A712", ink: "#1B1B1B" }, { a: "#1D3557", b: "#E63946", ink: "#F1FAEE" },
    { a: "#2A9D8F", b: "#E9C46A", ink: "#10221F" }, { a: "#F4F1DE", b: "#E07A5F", ink: "#3D405B" },
    { a: "#264653", b: "#F4A261", ink: "#FDF6EC" }, { a: "#6D597A", b: "#EAAC8B", ink: "#FFF5EE" },
    { a: "#111111", b: "#F5D547", ink: "#F5F5F5" }, { a: "#FFD6A5", b: "#FF6F59", ink: "#2B2118" },
    { a: "#3A86FF", b: "#FFBE0B", ink: "#0A1A3A" }, { a: "#E9EDC9", b: "#588157", ink: "#1F2A1A" },
    { a: "#8338EC", b: "#FF006E", ink: "#FFFFFF" }, { a: "#C9ADA7", b: "#4A4E69", ink: "#22223B" },
    { a: "#F7EDE2", b: "#2B59C3", ink: "#14213D" }, { a: "#0F4C5C", b: "#FB8B24", ink: "#FFF8F0" }
  ];
  const palette = (i) => PALETTES[hash(i.title + "|" + i.creator) % PALETTES.length];
  const inkOn = (hex) => { const n = parseInt(hex.slice(1), 16); const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255; return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? "#141210" : "#FFFDF8"; };

  /* =========================================================
     1. DATA CLEAN-UP
     ========================================================= */
  const GENRE_ALIASES = {
    "canto-pop": "Canto-Pop", "cantopop": "Canto-Pop", "cantonpop": "Canto-Pop", "canton pop": "Canto-Pop",
    "canton-pop": "Canto-Pop", "canto pop": "Canto-Pop", "cantpop": "Canto-Pop",
    "mando-pop": "Mando-Pop", "mandopop": "Mando-Pop", "mando pop": "Mando-Pop", "chinese pop": "Mando-Pop",
    "j-pop": "J-Pop", "jpop": "J-Pop", "k-pop": "K-Pop", "kpop": "K-Pop",
    "pop": "Pop", "ballad": "Pop", "dream pop": "Pop", "pop rock": ["Pop", "Rock"],
    "rock": "Rock", "art rock": "Rock", "classic rock": "Rock", "alt rock": "Rock", "grunge": "Rock", "punk": "Rock", "shoegaze": "Rock",
    "electronic rock": ["Electronic", "Rock"],
    "electronic": "Electronic", "eletronic": "Electronic", "tecno": "Electronic", "techno": "Electronic", "ebm": "Electronic",
    "dj": "Electronic", "dj remix": "Electronic", "disco": "Electronic",
    "classical": "Classical", "clssical": "Classical", "modern classical/ celtic/ new age": "Classical",
    "hip hop": "Hip Hop", "hip-hop": "Hip Hop", "hit hop": "Hip Hop", "hip pop": "Hip Hop",
    "funk / soul": "Funk / Soul", "funk": "Funk / Soul", "soul": "Funk / Soul", "r&b": "Funk / Soul",
    "soundtrack": "Soundtrack", "sountrack": "Soundtrack", "score": "Soundtrack", "film music": "Soundtrack",
    "stage & screen": "Soundtrack", "musical": "Soundtrack",
    "folk": "Folk, World & Country", "folk classics": "Folk, World & Country", "country": "Folk, World & Country",
    "jazz": "Jazz", "swing": "Jazz", "big band": "Jazz", "blues": "Blues", "latin": "Latin", "reggae": "Reggae",
    "compilation": "Compilation", "compilations": "Compilation", "chinese oldies": "Chinese Oldies",
    "alternative": "Alternative", "non-music": "Non-Music", "military": "Non-Music", "sound": "Non-Music",
    "children's": "Children's", "instrumental": "Instrumental"
  };
  const titleCase = (t) => t.replace(/\b\p{L}/gu, (c) => c.toUpperCase());

  function splitGenres(raw) {
    if (!raw) return [];
    const s = String(raw).replace(/folk\s*,\s*world\s*,?\s*&\s*country/gi, "§FWC§");
    const out = new Set();
    for (let t of s.split(",")) {
      t = t.trim();
      if (!t) continue;
      if (t === "§FWC§") { out.add("Folk, World & Country"); continue; }
      const key = t.toLowerCase().replace(/\s*-\s*/g, "-").replace(/\s+/g, " ");
      const m = GENRE_ALIASES[key];
      if (m) [].concat(m).forEach((x) => out.add(x)); else out.add(titleCase(t));
    }
    return [...out];
  }
  const splitList = (raw) => String(raw || "").split(/[,;|]/).map((x) => x.trim()).filter(Boolean);
  const COUNTRY = { "hk": "Hong Kong", "hong kong": "Hong Kong", "japen": "Japan", "japan": "Japan", "jp": "Japan", "usa": "US", "us": "US", "eu": "Europe", "uk": "UK" };
  const normCountry = (c) => { c = String(c || "").trim(); return c ? COUNTRY[c.toLowerCase()] || c : ""; };
  const toYear = (v) => { const m = String(v || "").match(/\b(189\d|19\d\d|20\d\d)\b/); return m ? +m[1] : null; };
  const yes = (v) => /^y/i.test(String(v || "").trim());
  const cleanVal = (v) => { v = String(v || "").trim(); return ["0", "-", "n/a", "na"].includes(v.toLowerCase()) ? "" : v; };
  function detectFormat(remarks, title) {
    const r = String(remarks || ""), t = String(title || "");
    if (/\b7\s*("|''|″|”|inch)/i.test(r)) return "7″ single";
    if (/\b10\s*("|''|″|”|inch)/i.test(r)) return "10″";
    if (/\b12\s*("|''|″|”|inch)/i.test(t + " " + r)) return "12″ single";
    return "LP";
  }
  function imgUrl(u, w = 800) {
    u = String(u || "").trim();
    if (!u) return "";
    const m = u.match(/(?:\/d\/|[?&]id=)([-\w]{20,})/);
    if (m && /google\.com/.test(u)) return `https://drive.google.com/thumbnail?id=${m[1]}&sz=w${w}`;
    return u;
  }

  /* =========================================================
     2. LOADING
     ========================================================= */
  const inAppsScript = () => typeof google !== "undefined" && google.script && google.script.run;
  const sheetNames = (src) => (src.sheets || []).map((s) => s.name);

  async function fetchRows(src) {
    if (inAppsScript()) {
      return new Promise((resolve, reject) =>
        google.script.run.withSuccessHandler(resolve).withFailureHandler(reject).getSheetData(sheetNames(src)));
    }
    if (!window.XLSX) throw new Error("The spreadsheet reader could not be loaded — please check the internet connection.");
    const res = await fetch(src.url, { cache: "no-store" });
    if (!res.ok) throw new Error(`Could not load “${src.url}” (error ${res.status}).`);
    const isCsv = /\.csv(\?|$)|output=csv|format=csv/i.test(src.url);
    const wb = isCsv ? XLSX.read(await res.text(), { type: "string" }) : XLSX.read(await res.arrayBuffer(), { type: "array" });
    return workbookRows(wb, src);
  }

  function workbookRows(wb, src) {
    const wanted = sheetNames(src);
    let names = wanted.filter((n) => wb.SheetNames.includes(n));
    if (!names.length) {
      if (!wanted.length || wb.SheetNames.length === 1) names = [wb.SheetNames[0]];
      else throw new Error(`Sheet tab(s) “${wanted.join("”, “")}” not found. Tabs in this file: ${wb.SheetNames.join(", ")}. Update js/config.js.`);
    }
    const out = {};
    for (const n of names) out[n] = XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, defval: "", raw: false, blankrows: false });
    return out;
  }

  const normH = (s) => String(s).trim().toLowerCase().replace(/[.:]+$/, "").replace(/\s+/g, " ");
  function rowsToRecords(rows, fields) {
    let h = rows.findIndex((r, i) => i < 10 && r.some((c) => normH(c) === "title"));
    if (h < 0) h = 0;
    const header = (rows[h] || []).map(normH);
    const idx = {};
    for (const [key, aliases] of Object.entries(fields)) {
      const al = aliases.map(normH);
      idx[key] = header.findIndex((x) => al.includes(x));
    }
    return rows.slice(h + 1).map((r) => {
      const o = {};
      for (const k in idx) o[k] = idx[k] >= 0 ? String(r[idx[k]] ?? "").trim() : "";
      return o;
    });
  }

  function musicItem(r, sc) {
    if (!r.title && !r.artist) return null;
    const year = toYear(r.year);
    const it = {
      lab: "music", ref: r.id ? `${sc.prefix || ""}${r.id}` : "",
      title: r.title || "Untitled", creator: r.artist || "Unknown artist",
      catalog: cleanVal(r.catalog), country: normCountry(r.country), year,
      decade: year ? `${Math.floor(year / 10) * 10}s` : "", genres: splitGenres(r.genre),
      publisher: cleanVal(r.publisher), qty: cleanVal(r.qty), signed: yes(r.signature), lyrics: yes(r.lyrics),
      isNew: /^new\b/i.test(r.status), remarks: r.remarks, donor: r.source, location: sc.location || "",
      format: detectFormat(r.remarks, r.title), added: r.dateAdded, image: r.cover
    };
    it._s = fold([it.title, it.creator, it.catalog, it.country, it.year, r.genre, it.genres.join(" "), it.publisher, it.remarks, it.ref, it.location].join(" "));
    return it;
  }

  function artItem(lab, r, sc) {
    if (!r.title && !r.image) return null;
    const year = toYear(r.year);
    const it = {
      lab, ref: r.id ? `${sc.prefix || ""}${r.id}` : "", title: r.title || "Untitled", creator: r.creator || "",
      year, decade: year ? `${Math.floor(year / 10) * 10}s` : "",
      category: splitList(r.category), medium: splitList(r.medium), tags: splitList(r.tags),
      collection: r.collection, image: r.image, description: r.description,
      location: r.location || sc.location || "", isNew: /^new\b/i.test(r.status), added: r.dateAdded
    };
    it._s = fold([it.title, it.creator, it.year, r.category, r.medium, r.tags, it.collection, it.description, it.location, it.ref].join(" "));
    return it;
  }

  function buildItems(labKey, sheetsRows) {
    const lab = LABS[labKey], cfgs = lab.source.sheets || [], names = Object.keys(sheetsRows), out = [];
    names.forEach((name, si) => {
      const sc = cfgs.find((s) => s.name === name) || cfgs[si] || {};
      rowsToRecords(sheetsRows[name], lab.fields).forEach((r, ri) => {
        const item = labKey === "music" ? musicItem(r, sc) : artItem(labKey, r, sc);
        if (!item) return;
        item.uid = `${labKey}-${si}-${ri}`;
        item.rank = (names.length - si) * 1e6 + (parseFloat(r.id) || ri);
        out.push(item);
      });
    });
    return out;
  }

  async function loadAll() {
    await Promise.all(LAB_KEYS.map(async (k) => {
      try {
        state.data[k] = buildItems(k, await fetchRows(LABS[k].source));
        state.status[k] = "ready";
      } catch (e) {
        console.error(`[${k}]`, e);
        state.status[k] = "error";
        state.errors[k] = (e && e.message) || String(e);
      }
      onData(k);
    }));
  }
  function onData(k) {
    stamp();
    if (state.lab === "home" || state.lab === k) { renderMasthead(); update(); }
  }
  function stamp() {
    const total = LAB_KEYS.reduce((n, k) => n + state.data[k].length, 0);
    $("#dataStamp").textContent = `${fmt(total)} items · updated ${new Date().toLocaleString()}`;
  }

  /* =========================================================
     3. SEARCH, FILTER, SORT
     ========================================================= */
  const musicFacets = [
    { key: "genre", label: "Genre", get: (i) => i.genres, top: 12 },
    { key: "decade", label: "Decade", get: (i) => (i.decade ? [i.decade] : []), order: "desc" },
    { key: "country", label: "Country / Region", get: (i) => (i.country ? [i.country] : []), top: 10 },
    { key: "format", label: "Format", get: (i) => [i.format] },
    { key: "extras", label: "Extras", get: (i) => [i.isNew && "New arrival", i.signed && "Signed copy", i.lyrics && "Lyrics sheet"].filter(Boolean) },
    { key: "location", label: "Shelf / Collection", get: (i) => (i.location ? [i.location] : []) }
  ];
  const artFacets = (k) => {
    const L = labLabels(k);
    return [
      { key: "category", label: L.category, get: (i) => i.category, top: 12 },
      { key: "medium", label: L.medium, get: (i) => i.medium, top: 10 },
      { key: "decade", label: "Decade", get: (i) => (i.decade ? [i.decade] : []), order: "desc" },
      { key: "collection", label: "Collection", get: (i) => (i.collection ? [i.collection] : []), top: 10 },
      { key: "tags", label: "Tags", get: (i) => i.tags, top: 16 },
      { key: "extras", label: "Extras", get: (i) => (i.isNew ? ["New arrival"] : []) }
    ];
  };
  const facetsFor = () =>
    state.lab === "home" ? [{ key: "lab", label: "Collection", get: (i) => [LABS[i.lab].name] }]
      : state.lab === "music" ? musicFacets : artFacets(state.lab);

  const allItems = () => LAB_KEYS.flatMap((k) => state.data[k]);
  const baseItems = () => (state.lab === "home" ? allItems() : state.data[state.lab] || []);
  const relevantLabs = () => (state.lab === "home" ? LAB_KEYS : [state.lab]);
  const hasFilters = () => Object.values(state.filters).some((s) => s && s.size);

  function passFacets(i, facets, except) {
    for (const f of facets) {
      if (f.key === except) continue;
      const sel = state.filters[f.key];
      if (!sel || !sel.size) continue;
      if (!f.get(i).some((v) => sel.has(v))) return false;
    }
    return true;
  }

  const SORTS = {
    recent: (a, b) => b.rank - a.rank,
    title: (a, b) => collator.compare(a.title, b.title),
    creator: (a, b) => collator.compare(a.creator, b.creator) || collator.compare(a.title, b.title),
    newest: (a, b) => (b.year || 0) - (a.year || 0) || b.rank - a.rank,
    oldest: (a, b) => (a.year || 9999) - (b.year || 9999) || b.rank - a.rank
  };
  function score(i, q) {
    const t = fold(i.title), c = fold(i.creator), nq = q.replace(/\s/g, "");
    let s = 0;
    if (t === q || c === q) s += 10;
    if (c.startsWith(q)) s += 6;
    if (t.startsWith(q)) s += 5;
    if (c.includes(q)) s += 2;
    if (t.includes(q)) s += 2;
    if (i.ref && fold(i.ref) === q) s += 12;
    if (i.catalog && fold(i.catalog).replace(/\s/g, "") === nq) s += 12;
    return s;
  }

  function compute() {
    const terms = fold(state.q).split(/\s+/).filter(Boolean);
    const base = baseItems();
    state.qItems = terms.length ? base.filter((i) => terms.every((t) => i._s.includes(t))) : base;
    const facets = facetsFor();
    state.results = state.qItems.filter((i) => passFacets(i, facets, null));
    const q = fold(state.q.trim());
    let mode = state.sort;
    if (mode === "best" && !q) mode = "recent";
    if (mode === "best") {
      const sc = new Map(state.results.map((i) => [i, score(i, q)]));
      state.results.sort((a, b) => sc.get(b) - sc.get(a) || b.rank - a.rank);
    } else state.results.sort(SORTS[mode]);
  }

  /* =========================================================
     4. RENDERING
     ========================================================= */
  function renderTabs() {
    const items = [["home", "Home"], ...LAB_KEYS.map((k) => [k, LABS[k].name])];
    $("#tabs").innerHTML = items.map(([k, n]) =>
      `<a href="#/${k}" class="tab" ${state.lab === k ? 'aria-current="page"' : ""} style="--tab:${k === "home" ? "var(--ink)" : LABS[k].accent}"><i></i>${esc(n)}</a>`).join("");
  }

  function statLine(k) {
    const items = state.data[k], lab = LABS[k];
    if (state.status[k] === "loading" && !items.length) return `<span>Loading collection…</span>`;
    if (state.status[k] === "error" && !items.length) return `<span>⚠ Collection not connected yet</span>`;
    const noun = lab.noun || ["item", "items"], cn = lab.creatorNoun || ["creator", "creators"];
    const creators = new Set(items.map((i) => i.creator).filter(Boolean)).size;
    let extra = "";
    if (k === "music") extra = `<span><b>${fmt(new Set(items.flatMap((i) => i.genres)).size)}</b>genres</span>`;
    return `<span><b>${fmt(items.length)}</b>${noun[1]}</span><span><b>${fmt(creators)}</b>${cn[1]}</span>${extra}`;
  }

  function renderMasthead() {
    const el = $("#masthead");
    if (state.lab === "home") {
      const total = LAB_KEYS.reduce((n, k) => n + state.data[k].length, 0);
      el.innerHTML = `<p class="eyebrow">${LAB_KEYS.map((k) => esc(LABS[k].name)).join(" &nbsp;·&nbsp; ")}</p>
        <h1 class="display">${CFG.headline}</h1>
        <p class="lede">${esc(CFG.intro)}</p>
        ${total ? `<p class="stats">${LAB_KEYS.map((k) => `<span><b>${fmt(state.data[k].length)}</b>${esc(LABS[k].noun ? LABS[k].noun[1] : "items")}</span>`).join("")}</p>` : ""}`;
    } else {
      const lab = LABS[state.lab];
      el.innerHTML = `<p class="eyebrow"><a href="#/home">${esc(CFG.siteName)}</a> &nbsp;/&nbsp; 0${LAB_KEYS.indexOf(state.lab) + 1}</p>
        <h1 class="display">${esc(lab.name).replace(/(\S+)$/, "<em>$1</em>")}</h1>
        <p class="lede">${esc(lab.description)}</p>
        <p class="stats">${statLine(state.lab)}</p>`;
    }
  }

  function sleeve(i, big = false) {
    const p = palette(i);
    const src = imgUrl(i.image, big ? 1200 : 500);
    return `<div class="sleeve pat${hash(i.creator) % 6}" style="--a:${p.a};--b:${p.b};--ink:${p.ink}">
      <span class="sleeve-artist">${esc(i.creator)}</span>
      <span class="sleeve-title">${esc(i.title)}</span>
      ${src ? `<img src="${esc(src)}" alt="" loading="lazy" onerror="this.remove()">` : ""}</div>`;
  }
  function disc(i, big = false) {
    const p = palette(i);
    return `<div class="disc" style="--label:${p.b};--labelInk:${inkOn(p.b)}">${big ? `<span>${esc(i.title)}<small>${esc(i.creator)}</small></span>` : ""}</div>`;
  }
  const labTag = (i) => (state.lab === "home" ? `<span class="labtag" style="--c:${LABS[i.lab].accent}">${esc(LABS[i.lab].short)}</span>` : "");

  function musicCard(i) {
    const badges = [i.isNew && '<b class="badge new">New</b>', i.signed && '<b class="badge">Signed</b>',
      i.format !== "LP" && `<b class="badge">${esc(i.format.split(" ")[0])}</b>`].filter(Boolean).join("");
    const sub = [i.year, i.genres[0], i.country].filter(Boolean).join(" · ");
    return `<article class="card vinyl" data-uid="${i.uid}" tabindex="0" role="button" aria-label="${esc(i.title)} by ${esc(i.creator)}">
      <div class="cover">${disc(i)}${sleeve(i)}<div class="badges">${badges}</div></div>
      <div class="meta">${labTag(i)}<h3>${esc(i.title)}</h3><p class="by">${esc(i.creator)}</p><p class="sub">${esc(sub)}</p></div></article>`;
  }
  function artCard(i) {
    const src = imgUrl(i.image, 700);
    const sub = [i.year, i.category[0], i.medium[0]].filter(Boolean).join(" · ");
    return `<article class="card art" data-uid="${i.uid}" tabindex="0" role="button" aria-label="${esc(i.title)}" style="--accent:${LABS[i.lab].accent}">
      <div class="img">${src ? `<img src="${esc(src)}" alt="${esc(i.title)}" loading="lazy" onerror="this.parentNode.classList.add('noimg');this.remove()">` : ""}
        ${!src ? '<div class="noimg"></div>' : ""}<div class="badges">${i.isNew ? '<b class="badge new">New</b>' : ""}</div></div>
      <div class="meta">${labTag(i)}<h3>${esc(i.title)}</h3>${i.creator ? `<p class="by">${esc(i.creator)}</p>` : ""}<p class="sub">${esc(sub)}</p></div></article>`;
  }
  const card = (i) => (i.lab === "music" ? musicCard(i) : artCard(i));
  const skeletons = (n) => Array.from({ length: n }, () =>
    `<article class="card skel" aria-hidden="true"><div class="cover"></div><div class="meta"><div class="line"></div><div class="line short"></div></div></article>`).join("");

  function labArt(k, items) {
    if (k === "music") {
      const fresh = items.filter((i) => i.isNew);
      const picks = (fresh.length ? fresh : items).slice(-3);
      const fb = [{ title: "Side A", creator: "V Music Library" }, { title: "33⅓", creator: "Vinyl" }, { title: "Side B", creator: "Archive" }];
      return `<div class="fan">${[0, 1, 2].map((j) => { const i = picks[j] || fb[j]; return `<div class="cover mini m${j}">${disc(i)}${sleeve(i)}</div>`; }).join("")}</div>`;
    }
    const imgs = items.filter((i) => i.image).slice(0, 3);
    if (imgs.length) return `<div class="collage c${imgs.length}">${imgs.map((i) => `<img src="${esc(imgUrl(i.image, 500))}" alt="" loading="lazy">`).join("")}</div>`;
    return `<div class="shapes ${k}"><i></i><i></i><i></i></div>`;
  }

  function freshItems() {
    const pick = (k) => { const it = state.data[k], n = it.filter((i) => i.isNew); return (n.length ? n : it).slice().sort((a, b) => b.rank - a.rank); };
    const lists = LAB_KEYS.map((k, idx) => pick(k).slice(0, idx === 0 ? 8 : 4));
    const out = [];
    while (out.length < 16 && lists.some((l) => l.length)) for (const l of lists) { const x = l.shift(); if (x) out.push(x); }
    return out;
  }

  function renderHomeExtras() {
    const cards = LAB_KEYS.map((k, n) => {
      const lab = LABS[k];
      return `<a class="labcard" href="#/${k}" style="--c:${lab.accent}">
        <div class="labart">${labArt(k, state.data[k])}</div>
        <div class="labcard-body"><span class="eyebrow">0${n + 1}</span><h3>${esc(lab.name)}</h3>
          <p>${esc(lab.description)}</p><p class="stat">${statLine(k).replace(/<\/?span>/g, " ").replace(/<b>/g, "<b>").replace(/<\/b>/g, "</b> ")}</p>
          <span class="go">Browse collection <span aria-hidden="true">→</span></span></div></a>`;
    }).join("");
    state.strip = freshItems();
    $("#homeExtras").innerHTML = `<div class="labcards">${cards}</div>
      ${state.strip.length ? `<div class="section-title"><h2>New &amp; noteworthy</h2><a href="#/${LAB_KEYS[0]}" class="linkbtn">Browse all →</a></div>
      <div class="strip" id="strip">${state.strip.map(card).join("")}</div>` : ""}`;
  }

  function renderFilters() {
    const facets = facetsFor();
    const html = facets.map((f) => {
      const counts = new Map();
      for (const i of state.qItems) {
        if (!passFacets(i, facets, f.key)) continue;
        for (const v of f.get(i)) if (v) counts.set(v, (counts.get(v) || 0) + 1);
      }
      const sel = state.filters[f.key] || new Set();
      sel.forEach((v) => { if (!counts.has(v)) counts.set(v, 0); });
      if (!counts.size) return "";
      const entries = [...counts].sort(f.order === "desc"
        ? (a, b) => collator.compare(b[0], a[0])
        : (a, b) => b[1] - a[1] || collator.compare(a[0], b[0]));
      const expanded = state.expanded.has(f.key);
      const limit = f.top && !expanded ? f.top : Infinity;
      const shown = entries.filter((e, idx) => idx < limit || sel.has(e[0]));
      let more = "";
      if (entries.length > shown.length) more = `<button class="linkbtn" data-expand="${f.key}">Show all ${entries.length}</button>`;
      else if (expanded && f.top && entries.length > f.top) more = `<button class="linkbtn" data-expand="${f.key}">Show less</button>`;
      return `<details class="facet" data-key="${f.key}" ${state.collapsed.has(f.key) && !sel.size ? "" : "open"}>
        <summary>${esc(f.label)}${sel.size ? `<em>${sel.size}</em>` : ""}</summary>
        <div class="fchips">${shown.map(([v, c]) => `<button class="fchip" data-f="${f.key}" data-v="${esc(v)}" aria-pressed="${sel.has(v)}"><span>${esc(v)}</span><small>${fmt(c)}</small></button>`).join("")}</div>${more}</details>`;
    }).join("");
    $("#filters").innerHTML = `<div class="filters-head"><h2>Refine</h2>
      <button class="linkbtn" data-action="clear-filters" ${hasFilters() ? "" : "hidden"}>Clear all</button>
      <button class="iconbtn only-mobile" id="closeFilters" aria-label="Close filters">✕</button></div>${html}`;
  }

  function renderActive() {
    const chips = [];
    for (const f of facetsFor()) for (const v of state.filters[f.key] || [])
      chips.push(`<button class="achip" data-f="${f.key}" data-v="${esc(v)}" aria-label="Remove filter ${esc(v)}">${esc(v)} <span aria-hidden="true">✕</span></button>`);
    $("#activeChips").innerHTML = chips.join("") + (chips.length > 1 ? `<button class="linkbtn" data-action="clear-filters">Clear all</button>` : "");
    $("#filterCount").textContent = chips.length || "";
  }

  function renderResults(reset) {
    const box = $("#results"), list = state.results;
    const isArt = state.lab !== "home" && state.lab !== "music";
    box.className = `results ${state.view}${isArt && state.view === "grid" ? " masonry" : ""}`;
    const loading = relevantLabs().some((k) => state.status[k] === "loading");
    const end = Math.min(list.length, state.page * PAGE);
    if (reset) box.innerHTML = !list.length && loading ? skeletons(12) : list.slice(0, end).map(card).join("");
    else box.insertAdjacentHTML("beforeend", list.slice((state.page - 1) * PAGE, end).map(card).join(""));
    const noun = state.lab === "home" ? ["item", "items"] : LABS[state.lab].noun || ["item", "items"];
    $("#resultCount").innerHTML = list.length
      ? `Showing <b>${fmt(end)}</b> of <b>${fmt(list.length)}</b> ${list.length === 1 ? noun[0] : noun[1]}${state.q ? ` for “${esc(state.q)}”` : ""}`
      : loading ? "Loading collection…" : "";
    $("#moreBtn").hidden = end >= list.length;
    renderEmpty(!list.length && !loading);
  }

  function renderEmpty(show) {
    const el = $("#empty");
    el.hidden = !show;
    if (!show) return;
    const errs = relevantLabs().filter((k) => state.status[k] === "error");
    if (errs.length && !relevantLabs().some((k) => state.data[k].length)) {
      el.innerHTML = `<div class="empty-art">⚠</div><h3>We couldn’t load this collection</h3><p>${esc(state.errors[errs[0]])}</p>
        <p class="hint">Opened <code>index.html</code> by double-clicking it? Browsers block reading files that way. Use a local server or online host (see the setup guide), or
        <button class="linkbtn" data-action="loader">preview a spreadsheet</button> instead.</p>`;
      return;
    }
    el.innerHTML = `<div class="empty-art">◌</div><h3>Nothing matches${state.q ? ` “${esc(state.q)}”` : ""}</h3>
      <p>Try fewer or different words, check the spelling, or remove a filter.</p>
      <div class="empty-actions">${hasFilters() ? '<button class="btn" data-action="clear-filters">Clear filters</button>' : ""}
      ${state.q ? '<button class="btn ghost" data-action="clear-q">Clear search</button>' : ""}
      ${state.lab !== "home" && state.q ? '<button class="btn ghost" data-action="search-all">Search all collections</button>' : ""}</div>`;
  }

  /* ---------- Detail dialog ---------- */
  function detailHTML(i, idx, total) {
    const lab = LABS[i.lab], L = labLabels(i.lab), isMusic = i.lab === "music";
    const rows = isMusic ? [
      ["Year", i.year], ["Genre", i.genres.join(", ")], ["Country / Region", i.country], ["Label / Publisher", i.publisher],
      ["Catalogue no.", i.catalog], ["Format", i.format], ["Copies / discs", i.qty], ["Signed", i.signed ? "Yes — signed copy" : ""],
      ["Lyrics sheet", i.lyrics ? "Included" : ""], ["Shelf / Collection", i.location], ["Donor / Source", i.donor],
      ["Remarks", i.remarks], ["Reference", i.ref], ["Date added", i.added]
    ] : [
      [L.creator, i.creator], ["Year", i.year], [L.category, i.category.join(", ")], [L.medium, i.medium.join(", ")],
      ["Collection", i.collection], ["Location", i.location], ["Reference", i.ref], ["Date added", i.added]
    ];
    const spec = rows.filter(([, v]) => v !== "" && v != null).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("");
    const badges = [i.isNew && '<b class="badge new">New arrival</b>',
      isMusic && i.signed && '<b class="badge">✍ Signed</b>', isMusic && i.lyrics && '<b class="badge">Lyrics sheet</b>',
      isMusic && `<b class="badge">${esc(i.format)}</b>`, isMusic && /missing|lost/i.test(i.remarks) && `<b class="badge warn">${esc(i.remarks)}</b>`
    ].filter(Boolean).join("");
    const media = isMusic ? `<div class="cover big">${disc(i, true)}${sleeve(i, true)}</div>`
      : i.image ? `<img class="d-img" src="${esc(imgUrl(i.image, 1600))}" alt="${esc(i.title)}">` : `<div class="noimg big"></div>`;
    const tags = !isMusic && i.tags.length ? `<div class="d-tags">${i.tags.map((t) => `<button class="fchip" data-search="${esc(t)}">#${esc(t)}</button>`).join("")}</div>` : "";
    const actions = isMusic
      ? `<a class="btn" target="_blank" rel="noopener" href="https://www.discogs.com/search/?q=${encodeURIComponent(i.creator + " " + i.title)}&type=release">Find on Discogs ↗</a>
         <button class="btn ghost" data-search="${esc(i.creator)}">More by this artist</button>`
      : `${i.image ? `<a class="btn" target="_blank" rel="noopener" href="${esc(imgUrl(i.image, 2400))}">Open full image ↗</a>` : ""}
         ${i.creator ? `<button class="btn ghost" data-search="${esc(i.creator)}">More by this ${esc(L.creator.toLowerCase())}</button>` : ""}`;
    const copy = i.ref ? `<button class="btn ghost" data-copy="${esc(i.ref)}">Copy ref · ${esc(i.ref)}</button>` : "";
    const nav = idx >= 0 && total > 1 ? `<div class="d-nav"><button class="iconbtn" data-nav="-1" ${idx <= 0 ? "disabled" : ""} aria-label="Previous">←</button>
      <span>${fmt(idx + 1)} / ${fmt(total)}</span><button class="iconbtn" data-nav="1" ${idx >= total - 1 ? "disabled" : ""} aria-label="Next">→</button></div>` : "";
    return `<div class="d-grid"><button class="iconbtn d-close" data-close aria-label="Close">✕</button>
      <div class="d-media ${isMusic ? "is-music" : ""}">${media}</div>
      <div class="d-info"><p class="eyebrow">${esc(lab.name)}${i.ref ? ` · ${esc(i.ref)}` : ""}</p>
        <h2>${esc(i.title)}</h2>
        ${i.creator ? `<button class="d-by" data-search="${esc(i.creator)}">${esc(i.creator)}</button>` : ""}
        <div class="d-badges">${badges}</div>
        ${i.description ? `<p class="d-desc">${esc(i.description)}</p>` : ""}
        <dl class="spec">${spec}</dl>${tags}
        <div class="actions">${actions}${copy}</div>${nav}</div></div>`;
  }

  function openDetail(uid, list = state.results) {
    const idx = list.findIndex((i) => i.uid === uid);
    const item = idx >= 0 ? list[idx] : allItems().find((i) => i.uid === uid);
    if (!item) return;
    state.detail = { list, idx, item };
    const dlg = $("#detail");
    dlg.style.setProperty("--accent", LABS[item.lab].accent);
    dlg.innerHTML = detailHTML(item, idx, list.length);
    if (!dlg.open) dlg.showModal();
    const info = dlg.querySelector(".d-info");
    if (info) info.scrollTop = 0;
  }
  function navDetail(d) {
    const { list, idx } = state.detail;
    if (idx < 0) return;
    const n = idx + d;
    if (n >= 0 && n < list.length) openDetail(list[n].uid, list);
  }

  /* =========================================================
     5. STATE / ROUTING
     ========================================================= */
  const qEl = $("#q");

  function update() {
    const browsing = state.lab !== "home" || state.q.trim() !== "" || hasFilters();
    $("#homeExtras").hidden = browsing;
    $("#browse").hidden = !browsing;
    if (!browsing) renderHomeExtras();
    else { compute(); renderFilters(); renderActive(); state.page = 1; renderResults(true); }
    syncHash();
  }
  function setPlaceholder() {
    qEl.placeholder = state.lab === "home" ? CFG.searchHint : LABS[state.lab].searchHint || "Search…";
  }
  function syncHash() {
    const h = `#/${state.lab}${state.q ? `?q=${encodeURIComponent(state.q)}` : ""}`;
    try { if (location.hash !== h) history.replaceState(null, "", h); } catch {}
  }
  function route() {
    const m = location.hash.match(/^#\/([\w-]+)(?:\?(.*))?$/);
    const key = m && (m[1] === "home" || LABS[m[1]]) ? m[1] : "home";
    const q = new URLSearchParams(m && m[2] ? m[2] : "").get("q") || "";
    if (key !== state.lab) {
      state.lab = key; state.filters = {}; state.expanded.clear(); closeDrawer();
      document.body.dataset.lab = key;
      document.documentElement.style.setProperty("--accent", key === "home" ? CFG.homeAccent || "#16140F" : LABS[key].accent);
      renderTabs(); renderMasthead(); setPlaceholder();
      window.scrollTo(0, 0);
    }
    state.q = q; qEl.value = q; $("#clearQ").hidden = !q;
    update();
  }
  function goSearch(lab, q) {
    state.filters = {};
    const h = `#/${lab}?q=${encodeURIComponent(q)}`;
    if (location.hash === h) route(); else location.hash = h;
    setTimeout(scrollToResults, 50);
  }
  function setQ(v) { qEl.value = v; state.q = v; $("#clearQ").hidden = !v; update(); }
  function scrollToResults() {
    const b = $("#browse");
    if (b.hidden) return;
    const top = b.getBoundingClientRect().top + window.scrollY - 150;
    if (window.scrollY > top) window.scrollTo({ top, behavior: "smooth" });
  }
  function setView(v, rerender = true) {
    state.view = v; store.set("archive.view", v);
    document.querySelectorAll("[data-view]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.view === v)));
    if (rerender && !$("#browse").hidden) renderResults(true);
  }
  const openDrawer = () => document.body.classList.add("filters-open");
  const closeDrawer = () => document.body.classList.remove("filters-open");
  let toastT;
  function toast(msg) { const t = $("#toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("show"), 2800); }
  function openLoader() {
    $("#loaderLab").innerHTML = LAB_KEYS.map((k) => `<option value="${k}" ${k === state.lab ? "selected" : ""}>${esc(LABS[k].name)}</option>`).join("");
    $("#loader").showModal();
  }

  /* =========================================================
     6. EVENTS
     ========================================================= */
  function wire() {
    qEl.addEventListener("input", debounce(() => { state.q = qEl.value; $("#clearQ").hidden = !state.q; update(); }, 140));
    qEl.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && qEl.value) { e.preventDefault(); setQ(""); }
      if (e.key === "Enter") { e.preventDefault(); scrollToResults(); qEl.blur(); }
    });
    $("#clearQ").addEventListener("click", () => { setQ(""); qEl.focus(); });
    $("#sort").addEventListener("change", (e) => { state.sort = e.target.value; update(); });
    document.querySelectorAll("[data-view]").forEach((b) => b.addEventListener("click", () => setView(b.dataset.view)));
    $("#filterBtn").addEventListener("click", openDrawer);
    $("#scrim").addEventListener("click", closeDrawer);
    $("#moreBtn").addEventListener("click", () => { state.page++; renderResults(false); });

    new IntersectionObserver((ents) => {
      if (ents[0].isIntersecting && !$("#moreBtn").hidden && !$("#browse").hidden) { state.page++; renderResults(false); }
    }, { rootMargin: "600px" }).observe($("#sentinel"));

    $("#filters").addEventListener("click", (e) => {
      const chip = e.target.closest(".fchip");
      if (chip) {
        const { f, v } = chip.dataset;
        const s = (state.filters[f] ||= new Set());
        s.has(v) ? s.delete(v) : s.add(v);
        update(); scrollToResults(); return;
      }
      const ex = e.target.closest("[data-expand]");
      if (ex) { const k = ex.dataset.expand; state.expanded.has(k) ? state.expanded.delete(k) : state.expanded.add(k); renderFilters(); return; }
      if (e.target.closest("#closeFilters")) closeDrawer();
    });
    $("#filters").addEventListener("toggle", (e) => {
      const d = e.target;
      if (d.matches && d.matches("details[data-key]")) d.open ? state.collapsed.delete(d.dataset.key) : state.collapsed.add(d.dataset.key);
    }, true);
    $("#activeChips").addEventListener("click", (e) => {
      const c = e.target.closest(".achip");
      if (!c) return;
      state.filters[c.dataset.f]?.delete(c.dataset.v);
      update();
    });

    document.addEventListener("click", (e) => {
      const a = e.target.closest("[data-action]");
      if (a) {
        const act = a.dataset.action;
        if (act === "clear-filters") { state.filters = {}; update(); }
        else if (act === "clear-q") setQ("");
        else if (act === "search-all") goSearch("home", state.q);
        else if (act === "loader") openLoader();
        return;
      }
      const c = e.target.closest(".card[data-uid]");
      if (c && !e.target.closest("dialog")) openDetail(c.dataset.uid, c.closest("#strip") ? state.strip : state.results);
    });
    document.addEventListener("keydown", (e) => {
      const dlgOpen = $("#detail").open;
      if (e.key === "/" && !dlgOpen && !/^(input|textarea|select)$/i.test(document.activeElement.tagName)) { e.preventDefault(); qEl.focus(); qEl.select(); }
      if (dlgOpen && (e.key === "ArrowLeft" || e.key === "ArrowRight")) navDetail(e.key === "ArrowLeft" ? -1 : 1);
      if ((e.key === "Enter" || e.key === " ") && e.target.matches?.(".card[data-uid]")) {
        e.preventDefault();
        openDetail(e.target.dataset.uid, e.target.closest("#strip") ? state.strip : state.results);
      }
      if (e.key === "Escape") closeDrawer();
    });

    const dlg = $("#detail");
    dlg.addEventListener("click", (e) => {
      if (e.target === dlg || e.target.closest("[data-close]")) { dlg.close(); return; }
      const nav = e.target.closest("[data-nav]");
      if (nav) { navDetail(+nav.dataset.nav); return; }
      const s = e.target.closest("[data-search]");
      if (s) { const lab = state.lab === "home" ? "home" : state.detail.item.lab; dlg.close(); goSearch(lab, s.dataset.search); return; }
      const cp = e.target.closest("[data-copy]");
      if (cp) {
        const t = cp.dataset.copy;
        (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => toast(`Copied “${t}”`), () => toast(t));
      }
    });

    $("#loaderFile").addEventListener("change", async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const k = $("#loaderLab").value;
      try {
        const wb = /\.csv$/i.test(file.name) ? XLSX.read(await file.text(), { type: "string" }) : XLSX.read(await file.arrayBuffer(), { type: "array" });
        state.data[k] = buildItems(k, workbookRows(wb, LABS[k].source));
        state.status[k] = "ready";
        $("#loader").close(); e.target.value = ""; stamp();
        toast(`Loaded ${fmt(state.data[k].length)} items from ${file.name}`);
        if (state.lab !== k) location.hash = `#/${k}`; else { renderMasthead(); update(); }
      } catch (err) { toast(`Couldn’t read that file — ${err.message}`); }
    });

    window.addEventListener("scroll", () => $("#toolbarShell").classList.toggle("stuck", window.scrollY > 140), { passive: true });
    window.addEventListener("hashchange", route);
  }

  /* ---------- go ---------- */
  function init() {
    $("#brandName").textContent = CFG.siteName;
    $("#footName").textContent = CFG.siteName;
    document.title = `${CFG.siteName} — Music · Graphic · Fashion`;
    $("#sort").value = state.sort;
    wire();
    setView(state.view, false);
    route();
    loadAll();
  }
  init();
})();