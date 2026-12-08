// Nattlig innhenting: tilbud fra kundeaviser (Tjek) + vanlige priser (Kassal, valgfritt).
// Skriver data/offers/<by>.json, data/history/<by>.json, data/regular.json og data/status.json.
// Kjøres av GitHub Actions. Ingen avhengigheter (Node 20+).
import { readFile, writeFile, mkdir } from "node:fs/promises";

const API = "https://squid-api.tjek.com/v2/";
const KASSAL = "https://kassal.app/api/v1/products";
const RADIUS = 10000;
const CITIES = JSON.parse(await readFile("data/cities.json", "utf8"));
const CHAINS = {
  "REMA 1000": "REMA 1000", "KIWI": "KIWI", "MENY": "MENY", "SPAR": "SPAR", "Joker": "Joker",
  "Coop Prix": "Coop Prix", "Coop Mega": "Coop Mega", "Extra": "Coop Extra", "Coop Extra": "Coop Extra",
  "Coop Marked": "Coop Marked", "Obs": "Coop Obs", "Bunnpris": "Bunnpris", "Matkroken": "Matkroken", "Nærbutikken": "Nærbutikken"
};
const today = new Date().toISOString().slice(0, 10);
const status = { run: new Date().toISOString(), cities: {}, regular: null, errors: [] };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const norm = s => String(s || "").toLowerCase().replace(/\s+/g, " ").trim();

async function getJSON(url, headers = {}) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url, { headers: { Accept: "application/json", "User-Agent": "personal-price-app", ...headers } });
      if (r.status === 429) { await sleep(5000 * (i + 1)); continue; }
      if (!r.ok) throw new Error(`${r.status} ${url.split("?")[0]}`);
      return await r.json();
    } catch (e) { if (i === 2) throw e; await sleep(2000); }
  }
  throw new Error("429 " + url.split("?")[0]);
}
function haversine(a1, o1, a2, o2) {
  const R = 6371, r = x => x * Math.PI / 180, da = r(a2 - a1), dO = r(o2 - o1);
  const h = Math.sin(da / 2) ** 2 + Math.cos(r(a1)) * Math.cos(r(a2)) * Math.sin(dO / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
const readJSON = async (p, d) => { try { return JSON.parse(await readFile(p, "utf8")); } catch { return d; } };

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
  if (si && size && /^(kg|l)$/.test(si.symbol)) unit = { per: si.symbol, v: +(o.pricing.price / (size * si.factor * pcs)).toFixed(2) };
  const text = `${o.heading} ${o.description || ""}`;
  const st = statedUnit(o.description || "");
  if (st && (!unit || unit.per !== st.per || Math.abs(unit.v - st.v) / st.v > 0.15)) unit = st;
  return {
    id: o.id, h: o.heading, d: o.description || "", p: o.pricing.price, pre: o.pricing.pre_price,
    img: o.images && o.images.thumb, chain, from: o.run_from, till: o.run_till, unit, cat: o.catalog_id,
    member: /medlem|trumf|æ-pris|\bæ\b|coop-?pris/i.test(text)
  };
}

// ---------- Tilbud per by ----------
for (const [city, [lat, lng]] of Object.entries(CITIES)) {
  try {
    const geo = `r_lat=${lat}&r_lng=${lng}&r_radius=${RADIUS}&r_locale=nb_NO`;
    const cats = await getJSON(`${API}catalogs?${geo}&limit=100&order_by=-publication_date`);
    const now = Date.now();
    const grocery = cats.filter(c => CHAINS[c.branding?.name || c.dealer?.name] && c.offer_count > 0 && Date.parse(c.run_till) >= now && Date.parse(c.run_from) <= now + 3 * 864e5);
    const seen = new Set(), offers = [];
    for (const c of grocery) {
      const chain = CHAINS[c.branding?.name || c.dealer?.name];
      for (let off = 0; off < 1000; off += 100) {
        const page = await getJSON(`${API}offers?catalog_ids=${encodeURIComponent(c.id)}&limit=100&offset=${off}`);
        for (const o of page) if (o.pricing?.price && !seen.has(o.id)) { seen.add(o.id); offers.push(slim(o, chain)); }
        if (page.length < 100) break;
        await sleep(300);
      }
      await sleep(300);
    }
    if (offers.length < 50) throw new Error(`bare ${offers.length} tilbud, beholder gårsdagens data`);
    const slug = city.toLowerCase().replace(/ø/g, "o").replace(/å/g, "a").replace(/æ/g, "ae").replace(/[^a-z0-9]+/g, "-");
    await mkdir("data/offers", { recursive: true }); await mkdir("data/history", { recursive: true }); await mkdir("data/stores", { recursive: true });
    await writeFile(`data/offers/${slug}.json`, JSON.stringify({ city, at: status.run, offers }));

    // Historikk: ett punkt per vare når et nytt tilbud dukker opp (nøkkel = kjede + varenavn + beskrivelse)
    const hist = await readJSON(`data/history/${slug}.json`, {});
    for (const o of offers) {
      const key = `${o.chain}|${norm(o.h)}|${norm(o.d)}`;
      const e = hist[key] ||= { chain: o.chain, h: o.h, d: o.d, pts: [] };
      const last = e.pts[e.pts.length - 1];
      if (!last || last[3] !== o.id) e.pts.push([today, o.p, o.unit ? o.unit.v : null, o.id, (o.till || "").slice(0, 10)]);
    }
    // Rydder bort varer som ikke er sett på over ett år
    const yearAgo = new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10);
    for (const k in hist) if (hist[k].pts[hist[k].pts.length - 1][0] < yearAgo) delete hist[k];
    await writeFile(`data/history/${slug}.json`, JSON.stringify(hist));
    // Butikker i nærheten (for avstand i appen). Feil her stopper ikke resten.
    try {
      const stores = [];
      for (let off = 0; off < 500; off += 100) {
        const page = await getJSON(`${API}stores?${geo}&limit=100&offset=${off}`);
        for (const st of page) {
          const chain = CHAINS[st.branding?.name || st.dealer?.name];
          if (!chain || st.latitude == null) continue;
          const dKm = haversine(lat, lng, st.latitude, st.longitude);
          stores.push({ chain, street: st.street, city: st.city, lat: st.latitude, lng: st.longitude, km: +dKm.toFixed(2) });
        }
        if (page.length < 100) break;
        await sleep(300);
      }
      stores.sort((a, b) => a.km - b.km);
      await writeFile(`data/stores/${slug}.json`, JSON.stringify({ city, center: [lat, lng], at: status.run, stores }));
    } catch (e) { status.errors.push(`${city} butikker: ${e.message}`); }
    status.cities[city] = { file: slug, offers: offers.length, chains: [...new Set(offers.map(o => o.chain))].sort(), historyItems: Object.keys(hist).length };
  } catch (e) {
    status.errors.push(`${city}: ${e.message}`);
  }
}

// ---------- Vanlige priser (Kassal) for en fast liste basisvarer ----------
const KEY = process.env.KASSAL_API_KEY;
if (KEY) {
  const watch = JSON.parse(await readFile("data/watch.json", "utf8"));
  const reg = await readJSON("data/regular.json", { items: {} });
  let n = 0;
  for (const item of watch) {
    try {
      const j = await getJSON(`${KASSAL}?search=${encodeURIComponent(item)}&size=100&sort=price_asc`, { Authorization: "Bearer " + KEY });
      const fresh = Date.now() - 21 * 864e5;
      const rows = [];
      for (const p of j.data || []) {
        if (!p.current_price || !p.store || Date.parse(p.updated_at) < fresh) continue;
        rows.push({ id: p.id, ean: p.ean, h: p.name, brand: p.brand, store: p.store.name, p: p.current_price,
          w: p.weight, wu: p.weight_unit, url: p.url, img: p.image, upd: p.updated_at,
          nut: Object.fromEntries((p.nutrition || []).map(x => [x.code, [x.amount, x.unit]])) });
      }
      const e = reg.items[item] ||= { pts: [] };
      e.rows = rows; e.at = status.run;
      const min = rows.length ? Math.min(...rows.map(r => r.p)) : null;
      if (min != null) e.pts.push([today, min]);
      if (e.pts.length > 400) e.pts = e.pts.slice(-400);
      n++;
      await sleep(1100); // under 60 kall i minuttet
    } catch (err) { status.errors.push(`Kassal ${item}: ${err.message}`); }
  }
  reg.at = status.run;
  await writeFile("data/regular.json", JSON.stringify(reg));
  status.regular = { items: n };
} else {
  status.regular = "hoppet over (ingen KASSAL_API_KEY)";
}

await writeFile("data/status.json", JSON.stringify(status, null, 1));
console.log(JSON.stringify(status, null, 1));
if (!Object.keys(status.cities).length) process.exit(1);
