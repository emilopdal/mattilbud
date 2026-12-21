{
const API = "https://squid-api.tjek.com/v2/";
const KASSAL = "https://kassal.app/api/v1/products";
// Byer (sentrum). Trondheim bruker Tyholtveien.
const CITIES = {
  "Trondheim": [63.4305, 10.4120], "Oslo": [59.9139, 10.7522], "Bergen": [60.3913, 5.3221],
  "Stavanger": [58.9700, 5.7331], "Bodø": [67.2804, 14.4049], "Tromsø": [69.6492, 18.9553],
  "Kristiansand": [58.1467, 7.9956], "Drammen": [59.7440, 10.2045], "Fredrikstad": [59.2181, 10.9298],
  "Sandnes": [58.8524, 5.7352], "Ålesund": [62.4722, 6.1495], "Tønsberg": [59.2675, 10.4076],
  "Moss": [59.4340, 10.6577], "Haugesund": [59.4138, 5.2680], "Sandefjord": [59.1312, 10.2166],
  "Arendal": [58.4615, 8.7725], "Bærum": [59.8940, 10.5463], "Skien": [59.2096, 9.6090],
  "Hamar": [60.7945, 11.0680], "Lillehammer": [61.1153, 10.4662], "Gjøvik": [60.7957, 10.6916],
  "Molde": [62.7375, 7.1591], "Kristiansund": [63.1105, 7.7279], "Harstad": [68.7983, 16.5417],
  "Narvik": [68.4385, 17.4272], "Alta": [69.9689, 23.2716], "Steinkjer": [64.0149, 11.4954],
  "Levanger": [63.7464, 11.2996], "Stjørdal": [63.4690, 10.9177], "Mo i Rana": [66.3128, 14.1428],
  "Larvik": [59.0533, 10.0352], "Halden": [59.1243, 11.3875], "Porsgrunn": [59.1405, 9.6561],
  "Lillestrøm": [59.9560, 11.0504], "Asker": [59.8331, 10.4392], "Elverum": [60.8819, 11.5623],
  "Førde": [61.4522, 5.8572], "Kongsberg": [59.6689, 9.6502], "Horten": [59.4172, 10.4833],
  "Hønefoss": [60.1680, 10.2563], "Jessheim": [60.1415, 11.1745], "Ski": [59.7195, 10.8350], "Lillesand": [58.2490, 8.3771],
  "Grimstad": [58.3405, 8.5934], "Mandal": [58.0290, 7.4605], "Egersund": [58.4517, 6.0016], "Bryne": [58.7357, 5.6480],
  "Stord": [59.7790, 5.5000], "Voss": [60.6280, 6.4180], "Sogndal": [61.2297, 7.1006], "Florø": [61.5996, 5.0328],
  "Ørsta": [62.2000, 6.1300], "Volda": [62.1468, 6.0716], "Orkanger": [63.3060, 9.8500], "Melhus": [63.2850, 10.2780],
  "Malvik": [63.4310, 10.6830], "Namsos": [64.4663, 11.4952], "Brønnøysund": [65.4740, 12.2125], "Mosjøen": [65.8370, 13.1900],
  "Sandnessjøen": [66.0217, 12.6316], "Fauske": [67.2590, 15.3920], "Svolvær": [68.2340, 14.5680], "Leknes": [68.1470, 13.6110],
  "Sortland": [68.6970, 15.4130], "Finnsnes": [69.2300, 17.9800], "Hammerfest": [70.6634, 23.6821], "Kirkenes": [69.7271, 30.0450],
  "Vadsø": [70.0740, 29.7490], "Røros": [62.5747, 11.3840], "Oppdal": [62.5947, 9.6910], "Kongsvinger": [60.1905, 11.9977],
  "Notodden": [59.5594, 9.2585], "Kragerø": [58.8690, 9.4150], "Mysen": [59.5530, 11.3260], "Sarpsborg": [59.2840, 11.1096],
  "Ås": [59.6640, 10.7910], "Raufoss": [60.7260, 10.6120], "Brumunddal": [60.8810, 10.9390], "Otta": [61.7730, 9.5380]
};
const city = () => { const c = ls.get("tilbud.city", null); return CITIES[c] ? c : null; };
const CACHE_KEY = "tilbud.v1", MAX_AGE = 6 * 3600e3;

// Dagligvarekjeder (navn i kundeavisa -> visningsnavn, medlemsprogram)
const CHAINS = {
  "REMA 1000": ["REMA 1000", "Æ"], "KIWI": ["KIWI", "Trumf"], "MENY": ["MENY", "Trumf"],
  "SPAR": ["SPAR", "Trumf"], "Joker": ["Joker", "Trumf"], "Coop Prix": ["Coop Prix", "Coop"],
  "Coop Mega": ["Coop Mega", "Coop"], "Extra": ["Coop Extra", "Coop"], "Coop Extra": ["Coop Extra", "Coop"],
  "Coop Marked": ["Coop Marked", "Coop"], "Obs": ["Coop Obs", "Coop"], "Bunnpris": ["Bunnpris", ""],
  "Matkroken": ["Matkroken", ""], "Nærbutikken": ["Nærbutikken", ""]
};

const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const kr = n => n.toLocaleString("nb-NO", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " kr";
const norm = s => String(s || "").toLowerCase().normalize("NFC");
const ls = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
};

let offers = [], loadedAt = 0, storeFilter = null, source = "";
const slugOf = c => c.toLowerCase().replace(/ø/g, "o").replace(/å/g, "a").replace(/æ/g, "ae").replace(/[^a-z0-9]+/g, "-");
const histKey = o => `${o.chain}|${String(o.h || "").toLowerCase().replace(/\s+/g, " ").trim()}|${String(o.d || "").toLowerCase().replace(/\s+/g, " ").trim()}`;
let excluded = new Set(ls.get("tilbud.excluded", []));
const kassalCache = ls.get("tilbud.kassal", {});

// ---------- Henting av kundeaviser ----------
async function getJSON(url, opts) {
  const r = await fetch(url, opts);
  if (!r.ok) throw new Error(r.status + " " + url);
  return r.json();
}

// Kundeavisas egen kilo-/literpris («146,53 pr. kg», «Pr kg 199,87», «178,18/KG») brukes når den finnes,
// siden pakningsstørrelsen i dataene av og til er feil (f.eks. 2 x 130 g).
function statedUnit(text) {
  const t = String(text).replace(/\s+/g, " ");
  let m = t.match(/(\d{1,4}[,.]\d{2})\s*(?:kr\.?\s*)?(?:pr\.?|per|\/)\s*(kg|l|liter)\b/i) || t.match(/(?:pr\.?|per)\s*(kg|l|liter)\.?\s*:?\s*(?:kr\.?\s*)?(\d{1,4}[,.]\d{2})/i);
  if (!m) return null;
  const [num, u] = /\d/.test(m[1]) ? [m[1], m[2]] : [m[2], m[1]];
  const v = parseFloat(num.replace(",", "."));
  return v > 0 ? { per: /^l/i.test(u) ? "l" : "kg", v } : null;
}
function slim(o, chain) {
  const q = o.quantity || {}, si = q.unit && q.unit.si, size = q.size && q.size.from, pcs = (q.pieces && q.pieces.from) || 1;
  let unit = null;
  if (si && size && /^(kg|l)$/.test(si.symbol)) unit = { per: si.symbol, v: o.pricing.price / (size * si.factor * pcs) };
  const text = `${o.heading} ${o.description || ""}`;
  const st = statedUnit(o.description || "");
  if (st && (!unit || unit.per !== st.per || Math.abs(unit.v - st.v) / st.v > 0.15)) unit = st;
  return {
    id: o.id, h: o.heading, d: o.description || "", p: o.pricing.price, pre: o.pricing.pre_price,
    img: o.images && o.images.thumb, chain: chain[0], prog: chain[1], till: o.run_till,
    unit, member: /medlem|trumf|æ-pris|\bæ\b|coop-?pris/i.test(text), t: norm(text)
  };
}

async function loadOffers(force) {
  const radius = +ls.get("tilbud.radius", 6000);
  const c = city(); if (!c) return;
  const [lat, lng] = CITIES[c];
  const cached = ls.get(CACHE_KEY, null);
  if (!force && cached && cached.city === c && cached.radius === radius && Date.now() - cached.at < MAX_AGE) {
    offers = cached.offers; loadedAt = cached.at; source = cached.source || "kundeavisene"; return;
  }
  // 1) Nattlig innhentet data fra repoet (raskt, og har historikk)
  try {
    const r = await fetch(`data/offers/${slugOf(c)}.json`, { cache: "no-cache" });
    if (r.ok) {
      const j = await r.json();
      if (Date.now() - Date.parse(j.at) < 30 * 3600e3) {
        const progOf = Object.fromEntries(Object.values(CHAINS));
        offers = j.offers.map(o => ({ ...o, prog: progOf[o.chain] || "", t: norm(`${o.h} ${o.d}`) }));
        loadedAt = Date.parse(j.at); source = "nattlig innhenting";
        ls.set(CACHE_KEY, { at: loadedAt, city: c, radius, offers, source });
        return;
      }
    }
  } catch {}
  // 2) Direkte fra kundeavisene
  setStatus("Henter ukas kundeaviser …");
  const geo = `r_lat=${lat}&r_lng=${lng}&r_radius=${radius}&r_locale=nb_NO`;
  const cats = await getJSON(`${API}catalogs?${geo}&limit=100&order_by=-publication_date`);
  const now = Date.now();
  const grocery = cats.filter(c => {
    const name = (c.branding && c.branding.name) || (c.dealer && c.dealer.name);
    return CHAINS[name] && c.offer_count > 0 && Date.parse(c.run_from) <= now && Date.parse(c.run_till) >= now;
  });
  const all = [];
  let done = 0;
  await Promise.all(grocery.map(async c => {
    const chain = CHAINS[c.branding.name || c.dealer.name];
    for (let off = 0; off < 1000; off += 100) {
      const page = await getJSON(`${API}offers?catalog_ids=${encodeURIComponent(c.id)}&limit=100&offset=${off}`);
      page.forEach(o => o.pricing && o.pricing.price && all.push(slim(o, chain)));
      if (page.length < 100) break;
    }
    setStatus(`Henter kundeaviser … ${++done} av ${grocery.length}`);
  }));
  const seen = new Set();
  offers = all.filter(o => !seen.has(o.id) && seen.add(o.id));
  loadedAt = Date.now(); source = "kundeavisene direkte";
  ls.set(CACHE_KEY, { at: loadedAt, city: c, radius, offers, source });
}

// ---------- Søk ----------
// Rangering: lavest pris per kg/liter først; varer uten mål kommer etter, sortert på pakkepris.
const byUnit = (a, b) => (a.unit ? 0 : 1) - (b.unit ? 0 : 1) || (a.unit && b.unit ? a.unit.v - b.unit.v : a.p - b.p);
// Enkel norsk stamme: «bananer» -> «banan», «egget» -> «egg», så flertall og bestemt form treffer.
const stem = w => (w.length > 4 ? w.replace(/(ene|er|en|et|a|e|r)$/, "") : w);
const words = q => norm(q).split(/[^a-zæøåäöü0-9]+/).filter(Boolean);
// Treff når et ord i teksten begynner med søkeordet («melk» -> «melkesjokolade»)
// eller slutter med det i et sammensatt ord («melk» -> «lettmelk», «egg» -> «gårdsegg», men ikke «legg»).
const hit = (t, w) => t.startsWith(w) || (w.length >= 4 && t.length - w.length >= 3 && t.endsWith(w));
function matcher(query) {
  const ws = words(query).map(stem);
  return text => ws.length > 0 && (toks => ws.every(w => toks.some(t => hit(t, w) || hit(stem(t), w))))(words(text));
}
// 2 = riktig vare: søkeordet står i varenavnet («kyllingfilet», «lettmelk» for «melk»)
// 1 = lignende: ordet står bare i beskrivelsen, eller varen er noe annet laget av den
//     («melkesjokolade», «laksburger», kattemat). Brukeren kan alltid skjule feil treff med ✕.
const OTHER = /(sjokolade|kjeks|godteri|drops|snacks|chips|dreamies|whiskas|felix|kattemat|hundemat|hundesnacks|burger|pizza|suppe|saus|dressing|krydder|mix|pålegg|postei|salat|is|smak|kake|vaffel|bar|shampo|såpe|lys|maskin|trimmer|panne|gryte|kopp|kopper|spill|lego|leke|leker|vegg|bok|kjele|kanne|termos|brett|fat|bolle|kniv|lampe|pute|teppe|håndkle|sko|jakke|genser|kabel|lader|stativ|boks|form|beger)$/;
function kindOf(o, query) {
  if (o.p > 800) return 1; // dagligvarer koster sjelden så mye; som regel elektronikk o.l. fra Obs
  const toks = words(o.h), qs = words(query).map(stem);
  // Korte ord («ris», «ost», «egg») må stå alene, ellers blir «risgrøt» og «skjegg» treff
  for (const w of qs) if (!toks.some(t => stem(t) === w || t === w || (w.length >= 4 && (hit(t, w) || hit(stem(t), w))))) return 1;
  if (toks.some(t => OTHER.test(t) && !qs.some(w => t.endsWith(w) || stem(t).endsWith(w)))) return 1;
  // Sammensatt ord med et forledd som gjør det til en annen vare («sjokomelk», «havremelk» for «melk»)
  if (toks.some(t => /^(sjoko|kakao|kokos|mandel|havre|soya|kondens|kjærne)/.test(t) && qs.some(w => t.endsWith(w) && t !== w) && !qs.some(w => t.startsWith(w)))) return 1;
  return 2;
}
const byKindUnit = q => (a, b) => kindOf(b, q) - kindOf(a, q) || byUnit(a, b);

function setStatus(s) { $("#status").textContent = s; }

function priceNote(o) {
  if (o.regular) return "";
  const e = history[histKey(o)];
  if (!e || !histSpanOk) return "";
  const prev = e.pts.filter(p => p[3] !== o.id);
  if (!prev.length) return "Første gang på tilbud siden vi startet";
  const min = Math.min(...prev.map(p => p[1]));
  if (o.p < min - 0.01) return `Laveste tilbudspris hittil (før ${kr(min)})`;
  if (o.p <= min + 0.01) return "Like lavt som tidligere tilbud";
  return `Har vært billigere: ${kr(min)}`;
}
function offerCard(o) {
  const note = priceNote(o);
  const pre = o.pre && o.pre > o.p ? `<s>${esc(kr(o.pre))}</s>` : "";
  const img = o.img ? `<img src="${esc(o.img)}" alt="" loading="lazy">` : `<span></span>`;
  return `<div class="offer">${img}<div><span class="store">${esc(o.chain)}</span>${kmTag(o.chain)}${o.member ? `<span class="tag">${esc(o.prog || "Medlem")}</span>` : ""}
    <b>${esc(o.h)}</b><small>${esc(o.d)}</small>${o.unit ? `<small class="up">${esc(kr(o.unit.v))}/${esc(o.unit.per)}</small>` : ""}${note ? `<small class="note">${esc(note)}</small>` : ""}${usualNote(o)}<small>${o.receipt ? `Vanlig pris fra din kvittering ${esc(new Date(o.verified).toLocaleDateString("nb-NO", { day: "numeric", month: "short" }))}` : o.regular ? `Vanlig pris · sjekket ${esc(new Date(o.verified).toLocaleDateString("nb-NO", { day: "numeric", month: "short" }))}` : `Tilbud til ${esc(new Date(o.till).toLocaleDateString("nb-NO", { weekday: "short", day: "numeric", month: "short" }))}`}</small></div>
    <div class="price${o.regular ? " reg" : ""}">${esc(o.p.toLocaleString("nb-NO", { minimumFractionDigits: 2 }))}${pre}</div></div>`;
}

function renderChips() {
  const chains = [...new Set(offers.map(o => o.chain))].sort();
  $("#storeChips").innerHTML = [`<button class="chip ${storeFilter ? "" : "on"}" data-c="">Alle</button>`]
    .concat(chains.map(c => `<button class="chip ${storeFilter === c ? "on" : ""}" data-c="${esc(c)}">${esc(c)}</button>`)).join("");
}

let searchSeq = 0;
async function search() {
  const q = $("#q").value.trim(), seq = ++searchSeq;
  const m = matcher(q);
  let hits = q ? offers.filter(o => m(o.t)) : [];
  if (q) hits = hits.concat(receiptSearch(q));
  if (q && ls.get("tilbud.kkey", "")) {
    try { hits = hits.concat(await kassalSearch(q)); } catch {}
    if (seq !== searchSeq) return;
  }
  if (storeFilter) hits = hits.filter(o => o.chain === storeFilter);
  hits.sort(byKindUnit(q));
  const age = loadedAt ? new Date(loadedAt).toLocaleString("nb-NO", { weekday: "long", hour: "2-digit", minute: "2-digit" }) : "";
  if (!q) {
    setStatus(`${offers.length} tilbud fra ${new Set(offers.map(o => o.chain)).size} kjeder · oppdatert ${age}`);
    $("#results").innerHTML = `<div class="empty">Skriv en vare for å se hvem som har den på tilbud.</div>`;
    return;
  }
  const chains = new Set(hits.map(o => o.chain));
  const nReg = hits.filter(h => h.regular).length;
  setStatus(hits.length ? `${hits.length - nReg} tilbud${nReg ? ` og ${nReg} vanlige priser` : ""} i ${chains.size} butikker, billigst per kilo/liter øverst` : "");
  const tracked = ls.get("tilbud.tracked", {});
  const follow = `<button class="ghost follow" id="follow">${tracked[norm(q)] ? "★ Du følger «" + esc(q) + "»" : "☆ Følg «" + esc(q) + "» og få beskjed når prisen går ned"}</button>`;
  const shown = hits.slice(0, 150);
  const firstLike = shown.findIndex(o => kindOf(o, q) < 2);
  const cards = shown.map((o, i) => (i === firstLike ? `<p class="lbl">${i ? "Lignende varer" : "Ingen nøyaktige treff, lignende varer:"}</p>` : "") + offerCard(o)).join("");
  $("#results").innerHTML = (hits.length ? follow : "") + (hits.length ? cards :
    `<div class="empty">Ingen har «${esc(q)}» på tilbud denne uka.</div>`);
}

// ---------- Vanlige priser fra Kassal ----------
function chainOf(storeName) {
  const n = norm(storeName);
  const c = Object.values(CHAINS).find(c => norm(c[0]) === n || norm(c[0]).replace("coop ", "") === n);
  return c ? c[0] : null;
}
function kUnit(p) {
  const w = +p.weight, u = norm(p.weight_unit);
  const f = { g: 0.001, kg: 1, ml: 0.001, cl: 0.01, dl: 0.1, l: 1 }[u];
  if (!w || !f || !p.current_price) return null;
  return { per: /l$/.test(u) ? "l" : "kg", v: p.current_price / (w * f) };
}
// Henter vanlige priser (bare ferske, maks 21 dager gamle) for et søkeord.
async function kassalSearch(item) {
  const key = ls.get("tilbud.kkey", "");
  if (!key) return [];
  const ck = norm(item), hit = kassalCache[ck];
  if (hit && Date.now() - hit.at < MAX_AGE && hit.list) return hit.list;
  const j = await getJSON(`${KASSAL}?search=${encodeURIComponent(item)}&size=100&sort=price_asc`, { headers: { Authorization: "Bearer " + key, Accept: "application/json" } });
  const m = matcher(item), fresh = Date.now() - 21 * 864e5, list = [];
  for (const p of j.data || []) {
    if (!p.current_price || !p.store || !m(norm(p.name))) continue;
    if (Date.parse(p.updated_at) < fresh) continue;
    const chain = chainOf(p.store.name);
    if (!chain) continue;
    const nut = {};
    for (const x of p.nutrition || []) nut[x.code] = `${x.amount} ${x.unit}`;
    list.push({ id: "k:" + p.id, h: p.name, d: [p.brand, p.weight ? `${p.weight} ${p.weight_unit}` : ""].filter(Boolean).join(", "),
      p: p.current_price, chain, regular: true, unit: kUnit(p), img: p.image, url: p.url, verified: p.updated_at, nutrition: nut, t: norm(p.name) });
  }
  kassalCache[ck] = { at: Date.now(), list };
  ls.set("tilbud.kassal", kassalCache);
  return list;
}
// ---------- Priser fra brukerens egne kvitteringer ----------
// receiptRows: siste hyllepris per vare og butikk (maks 120 dager gammel), brukes som vanlig pris.
// purchases: alle kjøp siste år gruppert per vare, brukes til «dette pleier du å betale».
let receiptRows = [], purchases = [];
const usualCache = new Map();
async function refreshReceipts() {
  let rs = [];
  try { rs = (await RDB.all()).filter(r => r.chain && r.date).sort((a, b) => b.date.localeCompare(a.date)); } catch {}
  const shelfFrom = Date.now() - 120 * 864e5, seen = new Set(), groups = new Map();
  receiptRows = []; usualCache.clear();
  for (const r of rs) for (const it of r.items) {
    const key = norm(it.tekst || it.navn).replace(/\s+/g, " ").trim(), k = r.chain + "|" + key, c = RDB.prices(it);
    if (!groups.has(k)) groups.set(k, { h: it.navn, chain: r.chain, toks: words(it.navn), t: norm(it.navn), pts: [] });
    groups.get(k).pts.push({ date: r.date, p: c.paid, unit: c.paidUnit, sale: it.rabattert });
    if (it.rabattert || seen.has(k) || Date.parse(r.date) < shelfFrom) continue; // rabatterte priser er ikke vanlige priser
    seen.add(k);
    receiptRows.push({ id: "r:" + k, h: it.navn, d: it.kilopris ? "Løsvekt" : "", p: c.shelf, chain: r.chain, regular: true, receipt: true,
      unit: c.shelfUnit, verified: r.date, t: norm(it.navn) });
  }
  purchases = [...groups.values()];
}
const receiptSearch = q => { const m = matcher(q); return receiptRows.filter(r => m(r.t)); };
const median = a => { const s = [...a].sort((x, y) => x - y), i = s.length >> 1; return s.length % 2 ? s[i] : (s[i - 1] + s[i]) / 2; };
// Hva brukeren pleier å betale per kg/liter for varen i et tilbud, etter rabatter. Hele tilbudsnavnet må
// finnes i varenavnet på kvitteringen, og begge må ha kjent mål; ellers sier vi heller ingenting.
function usual(o) {
  if (!o.unit || !purchases.length || o.regular) return null;
  if (usualCache.has(o.id)) return usualCache.get(o.id);
  const ws = words(o.h).map(stem), from = Date.now() - 365 * 864e5, vals = [], names = new Map();
  // Strengere enn i søket: «poteter» skal ikke sammenlignes med «potetgull»
  const same = (t, w) => t === w || (w.length >= 4 && t.length - w.length >= 3 && t.endsWith(w));
  if (ws.length) for (const g of purchases) {
    if (!ws.every(w => g.toks.some(t => same(t, w) || same(stem(t), w))) || kindOf({ h: g.h, p: 0 }, o.h) < 2) continue;
    for (const p of g.pts) if (p.unit && p.unit.per === o.unit.per && Date.parse(p.date) >= from) { vals.push(p.unit.v); names.set(g.h, (names.get(g.h) || 0) + 1); }
  }
  let res = vals.length ? { v: median(vals), per: o.unit.per, n: vals.length, name: [...names].sort((a, b) => b[1] - a[1])[0][0], names: names.size } : null;
  if (res) res.diff = 1 - o.unit.v / res.v;
  if (res && Math.abs(res.diff) > 0.6) res = null; // så stor forskjell betyr nesten alltid en annen vare
  usualCache.set(o.id, res);
  return res;
}
function usualNote(o) {
  const u = usual(o);
  if (!u) return "";
  const pct = Math.round(Math.abs(u.diff) * 100);
  const [cls, text] = u.diff >= 0.1 ? ["", `Godt tilbud: ${pct} % under det du pleier å betale`] : u.diff <= -0.1 ? ["bad", `${pct} % dyrere enn du pleier å betale`] : ["mid", "Omtrent det du pleier å betale"];
  return `<small class="note ${cls}">${esc(text)}</small><small>Du: ${esc(kr(u.v))}/${esc(u.per)} for ${esc(u.name)}${u.names > 1 ? " og lignende" : ""} (${u.n} kjøp)</small>`;
}
async function kassalPrices(item) {
  const by = {};
  for (const r of receiptSearch(item)) if (!excluded.has(r.id) && (!by[r.chain] || byUnit(r, by[r.chain]) < 0)) by[r.chain] = r;
  try {
    for (const r of await kassalSearch(item)) {
      if (excluded.has(r.id)) continue;
      if (!by[r.chain] || byUnit(r, by[r.chain]) < 0) by[r.chain] = r;
    }
  } catch (e) { $("#keyInfo").textContent = "Kassal svarte ikke: " + e.message; }
  return by;
}

// ---------- Handleliste ----------
function combos(arr, k) {
  const out = [];
  const go = (start, cur) => {
    if (cur.length === k) return out.push(cur.slice());
    for (let i = start; i < arr.length; i++) { cur.push(arr[i]); go(i + 1, cur); cur.pop(); }
  };
  go(0, []);
  return out;
}

function bestFor(items, stores) {
  let total = 0, found = 0, like = 0;
  const picks = items.map(it => {
    let best = null;
    for (const s of stores) { const c = it.by[s]; if (c && (!best || it.cmp(c, best) < 0)) best = c; }
    if (best) { total += best.p * it.qty; found++; if (best.like) like++; }
    return { item: it.qty > 1 ? `${it.qty} × ${it.name}` : it.name, qty: it.qty, pick: best };
  });
  return { stores, total, found, like, exact: found - like, picks };
}

const better = (a, b) => !b || a.exact > b.exact || (a.exact === b.exact && (a.found > b.found || (a.found === b.found && a.total < b.total - 1e-9)));

function lineRow(p) {
  if (!p.pick) return `<div class="row"><span class="missing">${esc(p.item)}: ikke funnet</span><span></span><span></span></div>`;
  const o = p.pick;
  return `<div class="row"><span>${esc(p.item)}<small>${esc(o.h)}${o.regular ? (o.receipt ? " · din kvittering" : " · vanlig pris") : " · tilbud"}${o.like ? " · lignende vare" : ""}${o.member ? " · medlemspris" : ""}</small></span>
    <span class="p">${esc(kr(o.p * (p.qty || 1)))}</span><button class="x" data-x="${esc(o.id)}" aria-label="Ikke denne varen">✕</button></div>`;
}

let lastPlan = "";
async function calcList() {
  const parsed = $("#list").value.split(/\n|,/).map(s => s.trim()).filter(Boolean).map(line => {
    let m = line.match(/^(\d+)\s*(?:x|stk\.?|pk\.?)?\s+(.+)$/i) || line.match(/^(\d+)x(.+)$/i);
    if (m) return { name: m[2].trim(), qty: +m[1] };
    m = line.match(/^(.+?)\s*(?:x|×)\s*(\d+)$/i);
    if (m) return { name: m[1].trim(), qty: +m[2] };
    return { name: line, qty: 1 };
  });
  const names = parsed.map(x => x.name), qtys = Object.fromEntries(parsed.map(x => [x.name, Math.min(x.qty, 50)]));
  ls.set("tilbud.list", $("#list").value);
  if (!names.length) { $("#listOut").innerHTML = `<div class="empty">Skriv inn noen varer først.</div>`; return; }
  $("#listOut").innerHTML = `<div class="status">Regner ut …</div>`;
  const chains = [...new Set(offers.map(o => o.chain))];
  const items = [];
  for (const name of names) {
    const m = matcher(name), by = {}, cmp = byKindUnit(name);
    // Per butikk velges varen med lavest pris per kg/liter (ikke bare lavest pakkepris),
    // så en liten pålegg-pakke ikke vinner over en vanlig pakke. Åpenbart ikke-mat (over 800 kr) hoppes over.
    for (const o of offers) {
      if (excluded.has(o.id) || o.p > 800 || !m(o.t)) continue;
      if (!by[o.chain] || cmp(o, by[o.chain]) < 0) by[o.chain] = o;
    }
    const reg = await kassalPrices(name);
    for (const [c, r] of Object.entries(reg)) { if (!by[c] || cmp(r, by[c]) < 0) by[c] = r; if (!chains.includes(c)) chains.push(c); }
    for (const c in by) by[c] = { ...by[c], like: kindOf(by[c], name) < 2 };
    items.push({ name, by, cmp, qty: qtys[name] || 1 });
  }
  // Én butikk
  const singles = chains.map(c => bestFor(items, [c])).sort((a, b) => b.exact - a.exact || b.found - a.found || a.total - b.total);
  // Flere butikker (prøver alle kombinasjoner opp til valgt antall)
  const maxK = Math.min(+$("#maxStores").value, chains.length);
  let multi = null;
  if (maxK >= chains.length || maxK > 3) multi = bestFor(items, chains);
  else for (let k = 1; k <= maxK; k++) for (const s of combos(chains, k)) { const r = bestFor(items, s); if (better(r, multi)) multi = r; }
  if (multi) {
    const used = [...new Set(multi.picks.filter(p => p.pick).map(p => p.pick.chain))];
    multi = bestFor(items, used);
  }
  const one = singles[0];
  const n = names.length;
  const group = multi ? Object.entries(multi.picks.reduce((g, p) => ((g[p.pick ? p.pick.chain : "Ikke funnet"] ||= []).push(p), g), {})) : [];
  const saved = one && multi && one.found === multi.found ? one.total - multi.total : 0;
  $("#listOut").innerHTML = (one && one.found ? `
    <div class="box"><h2>Billigst i én butikk</h2>
      <div class="big">${esc(one.stores[0])}</div>${nearest[one.stores[0]] ? `<p class="hint">Nærmeste: ${esc(nearest[one.stores[0]].street)}, ${esc(nearest[one.stores[0]].km.toLocaleString("nb-NO", { maximumFractionDigits: 1 }))} km fra ${city() === "Trondheim" ? "Tyholtveien" : "sentrum"}</p>` : ""}
      <p class="hint">${one.found} av ${n} varer funnet${one.like ? ` (${one.like} lignende)` : ""} · ${esc(kr(one.total))}${one.found < n ? " · resten mangler pris" : ""}</p>
      ${one.picks.map(lineRow).join("")}
      <p class="lbl">Alle butikker</p>
      ${singles.filter(s => s.found).map(s => `<div class="rank"><span>${esc(s.stores[0])}${kmTag(s.stores[0])} <small class="hint">(${s.found} av ${n}${s.like ? `, ${s.like} lignende` : ""})</small></span><span>${esc(kr(s.total))}</span></div>`).join("")}
    </div>` : `<div class="empty">Fant ingen av varene på tilbud denne uka.</div>`) +
    (multi && multi.found ? `
    <div class="box"><h2>Billigst fordelt på flere butikker</h2>
      <div class="big">${esc(kr(multi.total))}</div>
      <p class="hint">${multi.found} av ${n} varer · ${new Set(multi.picks.filter(p => p.pick).map(p => p.pick.chain)).size} butikker${saved > 0.5 ? ` · sparer ${esc(kr(saved))} mot én butikk` : ""}</p>
      ${group.map(([c, ps]) => `<p class="lbl">${esc(c)}${kmTag(c, true)}</p>${ps.map(lineRow).join("")}`).join("")}
    </div>` : "") +
    `<button class="ghost" id="copyPlan" style="width:100%">Kopier handleplanen</button>
    <p class="hint">Varer uten tilbud teller bare med hvis det finnes en vanlig pris (Kassal eller dine kvitteringer). Trykk ✕ hvis et treff er feil vare.</p>`;
  lastPlan = multi && multi.found ? group.map(([c, ps]) => `${c}:\n` + ps.map(p => `- ${p.item}${p.pick ? `: ${p.pick.h} ${kr(p.pick.p * (p.qty || 1))}` : ""}`).join("\n")).join("\n\n") + `\n\nTotalt ${kr(multi.total)}` : "";
}

// ---------- Historikk og varsler ----------
let history = {}, histSpanOk = false, histStart = null;
let nearest = {};
async function loadStores() {
  nearest = {};
  try {
    const r = await fetch(`data/stores/${slugOf(city())}.json`, { cache: "no-cache" });
    if (!r.ok) return;
    for (const st of (await r.json()).stores) if (!nearest[st.chain]) nearest[st.chain] = st;
  } catch {}
}
const kmTag = (chain, full) => nearest[chain] ? `<span class="km">${esc(nearest[chain].km.toLocaleString("nb-NO", { maximumFractionDigits: 1 }))} km${full ? ` · ${esc(nearest[chain].street || "")}` : ""}</span>` : "";
async function loadHistory() {
  history = {}; histSpanOk = false; histStart = null;
  try {
    const r = await fetch(`data/history/${slugOf(city())}.json`, { cache: "no-cache" });
    if (!r.ok) return;
    history = await r.json();
    let first = null;
    for (const e of Object.values(history)) for (const p of e.pts) if (!first || p[0] < first) first = p[0];
    histStart = first;
    histSpanOk = !!first && Date.now() - Date.parse(first) >= 28 * 864e5;
  } catch {}
}
function bestNow(q) {
  const m = matcher(q);
  return offers.filter(o => m(o.t)).sort(byUnit)[0] || null;
}
function checkTracked() {
  const tracked = ls.get("tilbud.tracked", {}), alerts = [];
  for (const [q, t] of Object.entries(tracked)) {
    const b = bestNow(t.q);
    if (!b) continue;
    const v = b.unit ? b.unit.v : b.p, was = t.v;
    if (was != null && v < was - 0.01) alerts.push(`${t.q}: nå ${kr(b.p)} hos ${b.chain}${b.unit ? ` (${kr(b.unit.v)}/${b.unit.per})` : ""}`);
    tracked[q] = { ...t, v, seen: Date.now() };
  }
  ls.set("tilbud.tracked", tracked);
  $("#alerts").innerHTML = alerts.length ? `<div class="alert"><b>Billigere nå</b>${alerts.map(a => `<div>${esc(a)}</div>`).join("")}<button class="x" id="closeAlert" aria-label="Lukk">✕</button></div>` : "";
  renderTracked();
}
function renderTracked() {
  const tracked = ls.get("tilbud.tracked", {});
  const rows = Object.entries(tracked).map(([k, t]) => {
    const b = bestNow(t.q);
    return `<div class="row"><span>${esc(t.q)}<small>${b ? `${esc(b.chain)}: ${esc(b.h)}` : "Ikke på tilbud nå"}</small></span><span class="p">${b ? esc(kr(b.p)) : "–"}</span><button class="x" data-unfollow="${esc(k)}" aria-label="Slutt å følge">✕</button></div>`;
  });
  $("#trackedList").innerHTML = rows.length ? rows.join("") : `<p class="hint">Du følger ingen varer ennå. Søk etter en vare og trykk «Følg».</p>`;
}
function histSearch() {
  const q = $("#hq").value.trim(), m = matcher(q);
  const info = histStart ? `Historikken startet ${new Date(histStart).toLocaleDateString("nb-NO", { day: "numeric", month: "long" })}.` + (histSpanOk ? "" : " Det er for lite historikk til å si om et tilbud er godt ennå; det trengs minst fire uker.") : "Ingen historikk ennå. Den bygges opp hver natt fra nå av.";
  $("#histInfo").textContent = info;
  if (!q) { $("#histOut").innerHTML = ""; return; }
  const mine = purchases.filter(g => m(g.t)).sort((a, b) => b.pts.length - a.pts.length).slice(0, 30);
  const bought = mine.length ? `<p class="lbl">Dette har du betalt</p>` + mine.map(g => `<div class="box"><span class="store">${esc(g.chain)}</span><h2 style="font-size:17px">${esc(g.h)}</h2>${g.pts.slice(0, 12).map(p =>
    `<div class="rank"><span>${esc(new Date(p.date).toLocaleDateString("nb-NO", { day: "numeric", month: "short", year: "2-digit" }))}${p.sale ? " <small class='hint'>(rabatt)</small>" : ""}</span><span>${p.p ? esc(kr(p.p)) : "–"}${p.unit && Math.abs(p.unit.v - p.p) > 0.01 ? ` · ${esc(kr(p.unit.v))}/${esc(p.unit.per)}` : ""}</span></div>`).join("")}</div>`).join("") + `<p class="lbl">Tidligere tilbud</p>` : "";
  const rows = Object.values(history).filter(e => m(String(`${e.h} ${e.d}`).toLowerCase())).slice(0, 60);
  $("#histOut").innerHTML = bought + (rows.length ? rows.map(e => {
    const pts = e.pts.map(p => `<div class="rank"><span>${esc(new Date(p[0]).toLocaleDateString("nb-NO", { day: "numeric", month: "short", year: "2-digit" }))}</span><span>${esc(kr(p[1]))}${p[2] ? ` · ${esc(kr(p[2]))}/kg-l` : ""}</span></div>`).join("");
    return `<div class="box"><span class="store">${esc(e.chain)}</span><h2 style="font-size:17px">${esc(e.h)}</h2><p class="hint">${esc(e.d)} · ${e.pts.length} ${e.pts.length === 1 ? "gang" : "ganger"} på tilbud</p>${pts}</div>`;
  }).join("") : `<div class="empty">Ingen tidligere tilbud på «${esc(q)}» ennå.</div>`);
}

// ---------- Forside: ukas største rabatter og siste søk ----------
function renderHome() {
  const recent = ls.get("tilbud.recent", []);
  const now = Date.now();
  const deals = offers.filter(o => o.pre && o.pre > o.p && o.p < 400 && o.unit && Date.parse(o.from || 0) <= now)
    .map(o => ({ o, off: 1 - o.p / o.pre })).filter(x => x.off >= 0.2 && x.off < 0.8)
    .sort((a, b) => b.off - a.off);
  const seen = new Set(), top = [];
  for (const d of deals) { const k = d.o.chain + norm(d.o.h); if (!seen.has(k)) { seen.add(k); top.push(d); } if (top.length >= 8) break; }
  const list = ls.get("tilbud.list", "").split(/\n/).filter(Boolean);
  $("#home").innerHTML = `
    ${recent.length ? `<p class="lbl">Siste søk</p><div class="chips">${recent.map(q => `<button class="chip" data-recent="${esc(q)}">${esc(q)}</button>`).join("")}</div>` : ""}
    ${list.length ? `<div class="box"><h2>Handlelista di</h2><p class="hint">${esc(list.slice(0, 8).join(", "))}${list.length > 8 ? " …" : ""}</p><button class="ghost" data-golist="1">Finn billigste butikk</button></div>` : ""}
    ${top.length ? `<p class="lbl">Største rabatter denne uka</p>${top.map(d => offerCard(d.o).replace('<div class="price', `<div class="off">-${Math.round(d.off * 100)}%</div><div class="price`)).join("")}<p class="hint">Rabatt i forhold til førprisen butikken oppgir. Sjekk pris per kilo før du handler.</p>` : ""}`;
}
function rememberSearch(q) {
  q = q.trim(); if (q.length < 2) return;
  const r = ls.get("tilbud.recent", []).filter(x => norm(x) !== norm(q));
  r.unshift(q); ls.set("tilbud.recent", r.slice(0, 8));
}

// ---------- Innstillinger ----------
function renderSettings() {
  const chains = [...new Set(offers.map(o => o.chain))].sort();
  $("#dataInfo").textContent = loadedAt ? `${offers.length} tilbud fra ${chains.join(", ")}. Hentet ${new Date(loadedAt).toLocaleString("nb-NO")} fra ${source}. Oppdateres automatisk.` : "Ikke hentet ennå.";
  $("#radius").value = String(ls.get("tilbud.radius", 6000));
  $("#cityNow").textContent = city() ? `Valgt by: ${city()}. Den huskes til du bytter.` : "Ingen by valgt ennå.";
  if (!$("#citySearch").value) renderCityHits();
  $("#sub").textContent = city() ? `Kundeaviser i ${city()} · trykk for å bytte by` : "Velg by for å komme i gang";
  $("#keyInfo").textContent = ls.get("tilbud.kkey", "") ? "Nøkkel er lagret." : "Ingen nøkkel lagret, bare tilbud brukes.";
  $("#exInfo").textContent = excluded.size ? `${excluded.size} skjulte treff.` : "Ingen skjulte treff.";
}

// ---------- Hendelser ----------
document.querySelectorAll("nav button").forEach(b => b.addEventListener("click", () => {
  document.querySelectorAll("nav button").forEach(x => x.classList.toggle("on", x === b));
  document.querySelectorAll(".view").forEach(v => v.classList.toggle("on", v.id === "v-" + b.dataset.v));
  if (b.dataset.v === "set") renderSettings();
  if (b.dataset.v === "hist") { renderTracked(); histSearch(); }
  if (b.dataset.v === "ask") renderHome();
  scrollTo(0, 0);
}));
let t;
let rt;
$("#q").addEventListener("input", () => { clearTimeout(t); t = setTimeout(search, 150); clearTimeout(rt); rt = setTimeout(() => rememberSearch($("#q").value), 1500); });
$("#home").addEventListener("click", e => {
  const r = e.target.closest("[data-recent]");
  if (r) { document.querySelector('nav [data-v="search"]').click(); $("#q").value = r.dataset.recent; search(); return; }
  if (e.target.closest("[data-golist]")) { document.querySelector('nav [data-v="list"]').click(); calcList(); }
});
$("#storeChips").addEventListener("click", e => {
  const b = e.target.closest(".chip"); if (!b) return;
  storeFilter = b.dataset.c || null; renderChips(); search();
});
$("#calc").addEventListener("click", calcList);
$("#results").addEventListener("click", e => {
  if (!e.target.closest("#follow")) return;
  const q = $("#q").value.trim(); if (!q) return;
  const tracked = ls.get("tilbud.tracked", {}), k = norm(q);
  if (tracked[k]) delete tracked[k];
  else { const b = bestNow(q); tracked[k] = { q, v: b ? (b.unit ? b.unit.v : b.p) : null, seen: Date.now() }; }
  ls.set("tilbud.tracked", tracked); search(); renderTracked();
});
document.addEventListener("click", e => {
  if (e.target.closest("#closeAlert")) $("#alerts").innerHTML = "";
  const u = e.target.closest("[data-unfollow]");
  if (u) { const t = ls.get("tilbud.tracked", {}); delete t[u.dataset.unfollow]; ls.set("tilbud.tracked", t); renderTracked(); }
});
let ht;
$("#hq").addEventListener("input", () => { clearTimeout(ht); ht = setTimeout(histSearch, 200); });
$("#listOut").addEventListener("click", async e => {
  if (e.target.closest("#copyPlan")) {
    try { await navigator.clipboard.writeText(lastPlan); e.target.textContent = "Kopiert!"; } catch { e.target.textContent = "Kunne ikke kopiere"; }
    return;
  }
  const b = e.target.closest("[data-x]"); if (!b) return;
  excluded.add(b.dataset.x); ls.set("tilbud.excluded", [...excluded]); calcList();
});
$("#refresh").addEventListener("click", () => start(true));
const fold = s => norm(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/æ/g, "ae").replace(/ø/g, "o").replace(/å/g, "a");
function renderCityHits() {
  const q = fold($("#citySearch").value.trim());
  const all = Object.keys(CITIES).sort((a, b) => a.localeCompare(b, "nb"));
  const hits = q ? all.filter(c => fold(c).includes(q)).sort((a, b) => fold(b).startsWith(q) - fold(a).startsWith(q)) : all;
  $("#cityHits").innerHTML = hits.length ? hits.map(c => `<button class="chip ${c === city() ? "on" : ""}" data-city="${esc(c)}">${esc(c)}</button>`).join("")
    : `<p class="hint">Fant ikke «${esc($("#citySearch").value)}». Prøv en større by i nærheten.</p>`;
}
$("#citySearch").addEventListener("input", renderCityHits);
$("#citySearch").addEventListener("keydown", e => { if (e.key === "Enter") { const b = $("#cityHits [data-city]"); if (b) b.click(); } });
$("#cityHits").addEventListener("click", e => {
  const b = e.target.closest("[data-city]"); if (!b) return;
  pickCity(b.dataset.city);
});
function pickCity(name) {
  $("#citySearch").value = ""; renderCityHits();
  ls.set("tilbud.city", name); ls.set(CACHE_KEY, null); offers = []; storeFilter = null;
  for (const k in kassalCache) delete kassalCache[k];
  $("#firstRun").hidden = true; start(true);
}
$("#sub").addEventListener("click", () => document.querySelector('nav [data-v="set"]').click());
$("#radius").addEventListener("change", e => { ls.set("tilbud.radius", +e.target.value); start(true); });
$("#saveKey").addEventListener("click", () => {
  ls.set("tilbud.kkey", $("#kkey").value.trim()); $("#kkey").value = "";
  for (const k in kassalCache) delete kassalCache[k];
  ls.set("tilbud.kassal", {}); renderSettings();
});
$("#clearEx").addEventListener("click", () => { excluded = new Set(); ls.set("tilbud.excluded", []); renderSettings(); });
$("#list").value = ls.get("tilbud.list", "");

async function start(force) {
  let err = "";
  if (!city()) {
    document.querySelector('nav [data-v="set"]').click();
    $("#firstRun").hidden = false;
    setStatus("Velg by under Innstillinger først.");
    return;
  }
  try { await loadOffers(force); }
  catch (e) {
    const c = ls.get(CACHE_KEY, null);
    if (c) { offers = c.offers; loadedAt = c.at; }
    err = "Fikk ikke hentet nye tilbud (" + e.message + "). " + (c ? "Viser sist lagrede." : "Prøv igjen senere.");
  }
  const now = Date.now();
  offers = offers.filter(o => !o.till || Date.parse(o.till) >= now);
  await Promise.all([loadHistory(), loadStores()]);
  renderChips(); search(); renderSettings(); checkTracked(); renderHome();
  if (err) setStatus(err);
}
window.TB = {
  get offers() { return offers; }, get loadedAt() { return loadedAt; }, city, matcher, norm, kassalSearch, byUnit, kindOf, byKindUnit,
  hasKassal: () => !!ls.get("tilbud.kkey", ""), receiptSearch, usual, refreshReceipts: async () => { await refreshReceipts(); search(); histSearch(); renderHome(); },
  setList(items) { $("#list").value = items.join("\n"); document.querySelector('nav [data-v="list"]').click(); calcList(); }
};
refreshReceipts().then(() => start(false));
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
}
