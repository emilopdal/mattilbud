// Kvitteringsarkiv: Claude leser bilder og PDF-er, og prisene lagres på telefonen (receipts-db.js).
// Gir vanlige priser fra REMA, KIWI og Coop, som ellers ikke finnes åpent.
const SDK = "https://cdn.jsdelivr.net/npm/@anthropic-ai/sdk@1.11.0/"; // hentes først når noe skal leses
const DB = window.RDB;
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const kr = n => n.toLocaleString("nb-NO", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " kr";
const usd = n => "$" + n.toLocaleString("nb-NO", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;

const ASK_FIRST = 10;      // flere filer enn dette: vis anslått pris og vent på et trykk
const PARALLEL = 3;
const MAX_FILE = 20e6;

const SCHEMA = {
  type: "object", additionalProperties: false, required: ["kvitteringer"],
  properties: {
    kvitteringer: {
      type: "array", description: "Én per kvittering. Tom liste hvis filen ikke viser noen dagligvarekvittering.",
      items: {
        type: "object", additionalProperties: false, required: ["butikk", "dato", "klokkeslett", "total", "annet", "varer"],
        properties: {
          butikk: { type: "string", description: "Butikknavnet med kjede, f.eks. REMA 1000 Moholt, KIWI 505, Coop Extra, Coop Prix, Coop Obs, MENY, SPAR, Joker, Bunnpris. Tom streng hvis uleselig." },
          dato: { type: "string", description: "Kjøpsdato som ÅÅÅÅ-MM-DD, tom streng hvis den ikke er synlig" },
          klokkeslett: { type: "string", description: "TT:MM, tom streng hvis det ikke er synlig" },
          total: { type: "number", description: "Totalsummen som ble betalt, 0 hvis den ikke er synlig" },
          annet: { type: "number", description: "Netto sum av linjer som ikke er varer: pant, poser, og rabatter/kuponger på hele kjøpet (negativt). 0 hvis ingen." },
          varer: {
            type: "array",
            items: {
              type: "object", additionalProperties: false,
              required: ["tekst", "navn", "pris", "antall", "betalt", "kilopris", "rabattert"],
              properties: {
                tekst: { type: "string", description: "Varelinjens navn nøyaktig som trykket" },
                navn: { type: "string", description: "Varenavnet på vanlig norsk med forkortelser skrevet ut. Behold merke og pakningsstørrelse som står der (f.eks. 'TINE Lettmelk 1L'), men legg aldri til størrelse som ikke står der." },
                pris: { type: "number", description: "Pris i kroner for ÉN enhet, eller per kilo for løsvekt, før rabatt" },
                antall: { type: "number", description: "Antall enheter, eller kilo for løsvekt" },
                betalt: { type: "number", description: "Det som ble betalt for hele linjen, etter rabatt som gjelder denne varen" },
                kilopris: { type: "boolean", description: "true hvis prisen er per kg (løsvekt)" },
                rabattert: { type: "boolean", description: "true hvis varen fikk tilbud/rabatt på kvitteringen" }
              }
            }
          }
        }
      }
    }
  }
};
const PROMPT = "Dette er en eller flere norske dagligvarekvitteringer: foto, skjermbilde fra Trumf, Coop eller REMA-appen, eller PDF. Les av butikk, dato, sum og hver vare. Pant, poser og rabattlinjer er ikke egne varer: rabatt på en vare trekkes fra i «betalt» på den varen. Gjett aldri: hopp over linjer du ikke kan lese sikkert.";

// ---------- Filer ----------
const b64 = buf => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result.split(",")[1]); r.onerror = () => rej(r.error); r.readAsDataURL(new Blob([buf])); });
async function decode(blob) {
  try { return await createImageBitmap(blob); } catch {}
  const img = new Image(); img.src = URL.createObjectURL(blob);
  try { await img.decode(); return img; } catch { throw new Error("Bildet kan ikke åpnes."); } finally { URL.revokeObjectURL(img.src); }
}
// Lange kvitteringer deles i overlappende biter, ellers blir teksten for liten til å leses.
async function imageBlocks(blob) {
  const img = await decode(blob), W = img.width, H = img.height;
  const tile = H > W * 1.8 ? W * 1.4 : H, step = tile * 0.92;
  const n = tile >= H ? 1 : Math.min(8, Math.ceil((H - tile) / step) + 1);
  const h = n === 8 ? Math.max(tile, H / (1 + 7 * 0.92)) : tile, out = [];
  for (let i = 0; i < n; i++) {
    const y = n === 1 ? 0 : (H - h) * i / (n - 1), s = Math.min(1, 1600 / Math.max(W, h));
    const c = document.createElement("canvas");
    c.width = Math.round(W * s); c.height = Math.round(h * s);
    c.getContext("2d").drawImage(img, 0, y, W, h, 0, 0, c.width, c.height);
    out.push({ type: "image", source: { type: "base64", media_type: "image/jpeg", data: c.toDataURL("image/jpeg", 0.85).split(",")[1] } });
  }
  return out;
}
async function sha(buf) { return [...new Uint8Array(await crypto.subtle.digest("SHA-256", buf))].map(x => x.toString(16).padStart(2, "0")).join(""); }

// ---------- Lesing ----------
let clientP = null;
async function claude(key) {
  clientP ||= Promise.all([import(SDK + "+esm"), import(SDK + "helpers/beta/json-schema/+esm")]).catch(e => { clientP = null; throw Object.assign(new Error("Får ikke kontakt med nettet."), { stop: true }); });
  const [{ default: Anthropic }, { betaJSONSchemaOutputFormat }] = await clientP;
  return { client: new Anthropic({ apiKey: key, dangerouslyAllowBrowser: true, maxRetries: 4 }), format: betaJSONSchemaOutputFormat(SCHEMA) };
}
async function readFile(f, key) {
  const { client, format } = await claude(key);
  const blocks = f.type === "application/pdf"
    ? [{ type: "document", source: { type: "base64", media_type: "application/pdf", data: await b64(f.data) } }]
    : await imageBlocks(new Blob([f.data], { type: f.type }));
  const hint = blocks.length > 1 ? " Bildene er overlappende utsnitt av samme bilde, ovenfra og ned. Ta med hver varelinje bare én gang." : "";
  const res = await client.beta.messages.stream({
    model: "claude-opus-5-5",
    max_tokens: 64000,
    output_config: { effort: "low", format },
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    messages: [{ role: "user", content: [...blocks, { type: "text", text: PROMPT + hint }] }]
  }).finalMessage();
  const cost = (res.usage.input_tokens * 4 + res.usage.output_tokens * 20) / 1e6; // $ per million tokens, claude-opus-5-5
  if (res.stop_reason !== "end_turn") throw Object.assign(new Error(res.stop_reason === "max_tokens" ? "Filen har for mange kvitteringer. Del den opp." : "Claude kunne ikke lese filen."), { cost });
  const list = (res.parsed_output?.kvitteringer || []).filter(r => r.varer.length);
  if (!list.length) throw Object.assign(new Error("Fant ingen varer."), { cost });
  return { list, cost };
}

const validDate = d => /^\d{4}-\d{2}-\d{2}$/.test(d) && d >= "2015-01-01" && Date.parse(d) <= Date.now() + 864e5;
function toReceipt(r, hash) {
  const items = r.varer.filter(v => v.navn && v.pris > 0 && v.pris < 5000 && v.antall > 0);
  return { id: crypto.randomUUID(), store: r.butikk, chain: DB.chainOf(r.butikk), date: validDate(r.dato) ? r.dato : "", time: /^\d\d:\d\d$/.test(r.klokkeslett) ? r.klokkeslett : "",
    total: r.total > 0 ? r.total : null, other: r.annet || 0, items, hashes: [hash], at: Date.now() };
}
// Samme kjøp lastet opp to ganger lagres én gang. Er kvitteringen tatt i to bilder, slås delene sammen.
function findSame(rs, r) {
  if (!r.date) return null;
  for (const o of rs) {
    if (o.date !== r.date || o.chain !== r.chain) continue;
    if (o.time && r.time && o.time !== r.time) continue;
    if (o.total && r.total) { if (Math.abs(o.total - r.total) < 0.01) return { o, part: false }; continue; }
    if (o.time && r.time) return { o, part: true };
  }
  return null;
}
let saving = Promise.resolve(); // én lagring om gangen, så to parallelle svar ikke lager duplikat
function store(list, hash) {
  const job = saving.then(async () => {
    const rs = await DB.all(), changed = new Map();
    let added = 0, dup = 0;
    for (const x of list) {
      const r = toReceipt(x, hash);
      if (!r.items.length) continue;
      const same = findSame(rs, r);
      if (!same) { rs.push(r); changed.set(r.id, r); added++; continue; }
      const { o, part } = same;
      if (part) {
        const has = new Set(o.items.map(i => `${i.tekst || i.navn}|${i.pris}`));
        o.items.push(...r.items.filter(i => !has.has(`${i.tekst}|${i.pris}`)));
        o.total ||= r.total; o.other = o.other || r.other;
      } else dup++;
      o.hashes = [...new Set([...(o.hashes || []), hash])];
      changed.set(o.id, o);
    }
    if (changed.size) await DB.putAll([...changed.values()]);
    return { added, dup };
  });
  saving = job.catch(() => {});
  return job;
}

// ---------- Kø ----------
let running = false, msg = "";
const say = s => { msg = s; $("#receiptStatus").textContent = s; };
const getKey = () => { try { return localStorage.getItem("tilbud.ckey") || ""; } catch { return ""; } };

async function addFiles(files) {
  const known = new Set((await DB.all()).flatMap(r => r.hashes || [])), waiting = new Set((await DB.queue()).map(f => f.id));
  const add = [], bad = [];
  let dup = 0;
  for (const f of files) {
    const type = f.type || (/\.pdf$/i.test(f.name) ? "application/pdf" : "");
    if (type !== "application/pdf" && !type.startsWith("image/")) { bad.push(`${f.name}: ikke bilde eller PDF`); continue; }
    if (f.size > MAX_FILE) { bad.push(`${f.name}: større enn 20 MB`); continue; }
    const data = await f.arrayBuffer(), id = await sha(data);
    if (known.has(id) || waiting.has(id)) { dup++; continue; }
    waiting.add(id); add.push({ id, name: f.name, type, data, at: Date.now() + add.length });
  }
  if (add.length) await DB.enqueue(add);
  navigator.storage?.persist?.().catch(() => {});
  say([dup && `${count(dup, "fil var", "filer var")} allerede lagt inn.`, ...bad].filter(Boolean).join(" "));
  await renderQueue();
  if (add.length && add.length <= ASK_FIRST && !running) run();
}

async function run() {
  if (running) return;
  const key = getKey();
  if (!key) { say("Legg inn Claude-nøkkelen under Oppsett først. Filene venter her så lenge."); return; }
  running = true;
  const jobs = (await DB.queue()).sort((a, b) => a.at - b.at), total = jobs.length;
  let n = 0, added = 0, dup = 0, failed = 0, cost = 0, stop = null, lock = null;
  try { lock = await navigator.wakeLock?.request("screen"); } catch {}
  const progress = () => say(`Leser ${Math.min(n + 1, total)} av ${total} … Hold appen åpen.`);
  progress(); renderQueue();
  const worker = async () => {
    while (jobs.length && !stop) {
      const f = jobs.shift();
      try {
        const r = await readFile(f, key); cost += r.cost;
        const s = await store(r.list, f.id); added += s.added; dup += s.dup;
        await DB.dequeue(f.id);
      } catch (e) {
        cost += e.cost || 0;
        const text = String(e.message || e);
        if (e.stop || e.name === "APIConnectionError" || [401, 403, 429, 529].includes(e.status) || /credit|billing/i.test(text) || (!e.status && !navigator.onLine)) {
          stop ||= e.status === 401 ? "API-nøkkelen ble avvist. Sjekk den under Oppsett." : /credit|billing/i.test(text) ? "Claude-kontoen er tom for kreditt." : [429, 529].includes(e.status) ? "Claude har for mye å gjøre akkurat nå." : "Mistet kontakten med Claude.";
        } else { failed++; await DB.enqueue([{ ...f, error: text.slice(0, 160) }]); }
      }
      n++; if (!stop) progress();
    }
  };
  try { await Promise.all(Array.from({ length: PARALLEL }, worker)); }
  catch (e) { stop = "Klarte ikke å lagre: " + (e.message || e); }
  running = false;
  lock?.release?.().catch(() => {});
  say([stop && stop + " Resten venter, trykk Les inn for å fortsette.", `${count(added, "ny kvittering", "nye kvitteringer")} lagret.`,
    dup && `${count(dup, "var", "var")} allerede i arkivet.`, failed && `${count(failed, "fil", "filer")} kunne ikke leses.`, cost && `Kostet ca. ${usd(cost)}.`].filter(Boolean).join(" "));
  await changed();
  await renderQueue();
  if (!stop && (await DB.queue()).some(f => !f.error)) run(); // lagt til mens vi leste
}

async function renderQueue() {
  const q = await DB.queue(), bad = q.filter(f => f.error);
  $("#receiptQueue").innerHTML = !q.length || running ? "" : `
    <p><b>${count(q.length, "fil venter", "filer venter")}</b> <span class="hint">Anslag: ${usd(q.length * 0.05)}–${usd(q.length * 0.1)} på Claude-kontoen din.</span></p>
    ${bad.map(f => `<div class="row"><span>${esc(f.name)}<small>${esc(f.error)}</small></span><span></span><button class="x" data-delq="${esc(f.id)}" aria-label="Fjern filen">✕</button></div>`).join("")}
    <button class="primary" id="runQueue">${bad.length === q.length ? "Prøv på nytt" : "Les inn"}</button>
    <button class="ghost" id="clearQueue" style="width:100%;margin-top:8px">Fjern alle som venter</button>`;
}

// ---------- Arkivet ----------
let showAll = false;
const openIds = new Set();
// Stemmer varelinjene med totalsummen? Avvik betyr som regel at noe er lest feil.
function mismatch(r) {
  if (!r.total || r.items.some(i => i.betalt == null)) return null;
  const sum = r.items.reduce((s, i) => s + i.betalt, r.other || 0);
  return Math.abs(sum - r.total) > Math.max(1, r.total * 0.01) ? sum : null;
}
async function render() {
  const rs = (await DB.all()).sort((a, b) => (b.date || "9999").localeCompare(a.date || "9999") || b.at - a.at);
  const day = (d, o) => new Date(d + "T12:00").toLocaleDateString("nb-NO", o);
  const dated = rs.filter(r => r.date), todo = rs.filter(r => !r.date || !r.chain).length;
  $("#receiptSum").textContent = rs.length ? `${count(rs.length, "kvittering", "kvitteringer")} · ${count(rs.reduce((n, r) => n + r.items.length, 0), "vare", "varer")}${dated.length ? ` · siden ${day(dated[dated.length - 1].date, { month: "long", year: "numeric" })}` : ""}${todo ? ` · ${todo} mangler butikk eller dato` : ""}` : "Ingen kvitteringer ennå.";
  $("#receiptBackup").hidden = !rs.length;
  $("#receipts").innerHTML = (showAll ? rs : rs.slice(0, 10)).map(r => {
    const off = mismatch(r);
    return `<details class="box" data-r="${esc(r.id)}"${openIds.has(r.id) ? " open" : ""}><summary><b>${esc(r.chain || r.store || "Ukjent butikk")}</b> · ${r.date ? esc(day(r.date, { day: "numeric", month: "short", year: "numeric" })) : "mangler dato"} · ${r.total ? esc(kr(r.total)) : count(r.items.length, "vare", "varer")}${off != null || !r.date || !r.chain ? ` <span class="tag">Sjekk</span>` : ""}</summary>
      ${off != null ? `<p class="hint">Varene summerer til ${esc(kr(off))}, men kvitteringen sier ${esc(kr(r.total))}. Noe kan være lest feil.</p>` : ""}
      ${!r.date || !r.chain ? `<p class="hint">Prisene brukes først når butikk og dato er satt.</p>` : ""}
      <div class="ask" style="grid-template-columns:1fr 1fr"><select data-chain aria-label="Butikk"><option value="">Velg butikk</option>${DB.CHAINS.map(c => `<option${c === r.chain ? " selected" : ""}>${esc(c)}</option>`).join("")}</select>
      <input type="date" data-date aria-label="Dato" value="${esc(r.date)}"></div>
      ${r.items.map((it, i) => `<div class="row"><span>${esc(it.navn)}<small>${it.kilopris ? `${esc(String(it.antall).replace(".", ","))} kg` : it.antall > 1 ? `${esc(it.antall)} stk` : ""}${it.rabattert ? " rabatt" : ""}</small></span><span class="p">${esc(kr(it.pris))}${it.kilopris ? "/kg" : ""}</span><button class="x" data-deli="${i}" aria-label="Fjern varen">✕</button></div>`).join("")}
      <button class="ghost" data-delr style="margin-top:8px">Slett kvitteringen</button></details>`;
  }).join("") + (!showAll && rs.length > 10 ? `<button class="ghost" id="allReceipts" style="width:100%;margin-bottom:8px">Vis alle ${rs.length}</button>` : "");
}
const changed = async () => { await render(); await window.TB?.refreshReceipts(); };

$("#receiptFile").addEventListener("change", async e => {
  const fs = [...e.target.files]; e.target.value = "";
  if (!fs.length) return;
  if (!running) say("Gjør klar filene …");
  try { await addFiles(fs); } catch (err) { say("Klarte ikke å legge til filene: " + (err.message || err)); }
});
$("#receiptQueue").addEventListener("click", async e => {
  if (e.target.closest("#runQueue")) return run();
  const b = e.target.closest("[data-delq]");
  if (b) await DB.dequeue(b.dataset.delq); else if (e.target.closest("#clearQueue")) await DB.clearQueue(); else return;
  renderQueue();
});
$("#receipts").addEventListener("toggle", e => { const id = e.target.dataset?.r; if (id) e.target.open ? openIds.add(id) : openIds.delete(id); }, true);
$("#receipts").addEventListener("click", async e => {
  if (e.target.closest("#allReceipts")) { showAll = true; return render(); }
  const box = e.target.closest("[data-r]"); if (!box) return;
  const item = e.target.closest("[data-deli]");
  if (e.target.closest("[data-delr]")) await DB.del(box.dataset.r);
  else if (item) { const r = (await DB.all()).find(x => x.id === box.dataset.r); r.items.splice(+item.dataset.deli, 1); r.total = null; await DB.put(r); }
  else return;
  changed();
});
$("#receipts").addEventListener("change", async e => {
  const box = e.target.closest("[data-r]"); if (!box) return;
  const r = (await DB.all()).find(x => x.id === box.dataset.r);
  if (e.target.matches("[data-chain]")) r.chain = e.target.value || null;
  else if (e.target.matches("[data-date]")) r.date = validDate(e.target.value) ? e.target.value : "";
  await DB.put(r); changed();
});

// ---------- Sikkerhetskopi ----------
$("#receiptBackup").addEventListener("click", async () => {
  const file = new File([JSON.stringify({ app: "ukas-tilbud", version: 1, receipts: await DB.all() })], `kvitteringer-${new Date().toISOString().slice(0, 10)}.json`, { type: "application/json" });
  if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === "AbortError") return; } }
  const a = document.createElement("a"); a.href = URL.createObjectURL(file); a.download = file.name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
});
$("#receiptRestore").addEventListener("change", async e => {
  const f = e.target.files[0]; e.target.value = ""; if (!f) return;
  try {
    const j = JSON.parse(await f.text());
    const ok = (j.receipts || []).filter(r => typeof r.id === "string" && Array.isArray(r.items) && r.items.every(i => typeof i.navn === "string" && typeof i.pris === "number"));
    if (!ok.length) throw new Error("ingen kvitteringer i filen");
    await DB.putAll(ok.map(r => ({ ...r, date: validDate(r.date) ? r.date : "", chain: DB.CHAINS.includes(r.chain) ? r.chain : null })));
    say(`${count(ok.length, "kvittering", "kvitteringer")} hentet fra kopien.`); changed();
  } catch (err) { say("Kopien kan ikke leses: " + err.message); }
});

render().then(renderQueue).catch(e => say("Får ikke åpnet arkivet på denne telefonen: " + (e.message || e)));
