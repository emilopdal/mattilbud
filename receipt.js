// Les inn kvittering: Claude leser bildet og lagrer vanlige priser på telefonen.
// Gir vanlige priser fra REMA, KIWI og Coop, som ellers ikke finnes åpent.
import Anthropic from "https://cdn.jsdelivr.net/npm/@anthropic-ai/sdk@1.11.0/+esm";
import { betaJSONSchemaOutputFormat } from "https://cdn.jsdelivr.net/npm/@anthropic-ai/sdk@1.11.0/helpers/beta/json-schema/+esm";

const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const kr = n => n.toLocaleString("nb-NO", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " kr";

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["butikk", "dato", "varer"],
  properties: {
    butikk: { type: "string", description: "Kjeden, f.eks. REMA 1000, KIWI, Coop Extra, Coop Mega, Coop Prix, Coop Obs, MENY, SPAR, Joker, Bunnpris. Tom streng hvis uleselig." },
    dato: { type: "string", description: "Kjøpsdato som ÅÅÅÅ-MM-DD, tom streng hvis uleselig" },
    varer: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["navn", "pris", "antall", "kilopris", "rabattert"],
        properties: {
          navn: { type: "string", description: "Varenavnet slik det står, skrevet ut til vanlig norsk hvis forkortet (f.eks. 'TINE LETTMELK 1L')" },
          pris: { type: "number", description: "Pris for ÉN enhet i kroner, før eventuelle rabatter/kuponger" },
          antall: { type: "number", description: "Antall enheter, eller kilo for løsvekt" },
          kilopris: { type: "boolean", description: "true hvis prisen er per kg (løsvekt)" },
          rabattert: { type: "boolean", description: "true hvis varen fikk tilbud/rabatt på kvitteringen" }
        }
      }
    }
  }
};

const CHAINS = ["REMA 1000", "KIWI", "MENY", "SPAR", "Joker", "Coop Prix", "Coop Mega", "Coop Extra", "Coop Marked", "Coop Obs", "Bunnpris", "Matkroken", "Nærbutikken"];
const fold = s => String(s || "").toLowerCase().replace(/\s+/g, "");
function chainOf(name) {
  const f = fold(name);
  return CHAINS.find(c => fold(c) === f) || CHAINS.find(c => f.includes(fold(c)) || fold(c).includes(f)) || (f.includes("obs") ? "Coop Obs" : f.includes("extra") ? "Coop Extra" : f.includes("rema") ? "REMA 1000" : null);
}

async function toJpeg(file) {
  const img = await createImageBitmap(file);
  const s = Math.min(1, 1800 / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.85).split(",")[1];
}

const load = () => { try { return JSON.parse(localStorage.getItem("tilbud.receipts") || "[]"); } catch { return []; } };
const save = r => { try { localStorage.setItem("tilbud.receipts", JSON.stringify(r)); } catch {} };

function render() {
  const rs = load();
  $("#receipts").innerHTML = rs.length ? rs.slice().reverse().map((r, i) => `
    <details class="box"><summary><b>${esc(r.chain || r.store)}</b> · ${esc(new Date(r.date).toLocaleDateString("nb-NO", { day: "numeric", month: "short" }))} · ${r.items.length} varer</summary>
      ${r.items.map(it => `<div class="rank"><span>${esc(it.navn)}${it.rabattert ? " <small class='hint'>(rabatt)</small>" : ""}</span><span>${esc(kr(it.pris))}${it.kilopris ? "/kg" : ""}</span></div>`).join("")}
      <button class="ghost" data-delr="${rs.length - 1 - i}" style="margin-top:8px">Slett kvitteringen</button>
    </details>`).join("") : `<p class="hint">Ingen kvitteringer ennå.</p>`;
}

async function read(file) {
  const key = (() => { try { return localStorage.getItem("tilbud.ckey") || ""; } catch { return ""; } })();
  const out = $("#receiptStatus");
  if (!key) { out.textContent = "Legg inn Claude API-nøkkelen under Oppsett først."; return; }
  out.textContent = "Leser kvitteringen …";
  try {
    const data = await toJpeg(file);
    const client = new Anthropic({ apiKey: key, dangerouslyAllowBrowser: true });
    const res = await client.beta.messages.parse({
      model: "claude-opus-5-5",
      max_tokens: 16000,
      output_config: { effort: "low", format: betaJSONSchemaOutputFormat(SCHEMA) },
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      messages: [{ role: "user", content: [
        { type: "image", source: { type: "base64", media_type: "image/jpeg", data } },
        { type: "text", text: "Dette er en norsk dagligvarekvittering. Les av butikk, dato og hver vare med pris per enhet. Ta ikke med pant, poser, rabattlinjer eller totalsum som egne varer. Gjett aldri: hopp over linjer du ikke kan lese sikkert." }
      ] }]
    });
    if (res.stop_reason === "refusal") throw new Error("Claude kunne ikke lese bildet.");
    const p = res.parsed_output;
    if (!p || !p.varer.length) throw new Error("Fant ingen varer på bildet.");
    const chain = chainOf(p.butikk);
    const date = /^\d{4}-\d{2}-\d{2}$/.test(p.dato) ? p.dato : new Date().toISOString().slice(0, 10);
    const items = p.varer.filter(v => v.pris > 0 && v.pris < 2000 && v.navn);
    const rs = load(); rs.push({ store: p.butikk, chain, date, items, at: Date.now() }); save(rs.slice(-60));
    out.textContent = `Lagret ${items.length} priser fra ${chain || p.butikk || "ukjent butikk"} (${date}).${chain ? "" : " Fant ikke kjeden, så prisene brukes ikke i sammenligningen."}`;
    render();
    window.TB && window.TB.refreshReceipts();
  } catch (e) {
    out.textContent = e && e.status === 401 ? "API-nøkkelen ble avvist. Sjekk den under Oppsett." : "Klarte ikke å lese kvitteringen: " + (e.message || e);
  }
}

$("#receiptFile").addEventListener("change", e => { const f = e.target.files[0]; if (f) read(f); e.target.value = ""; });
$("#receipts").addEventListener("click", e => {
  const b = e.target.closest("[data-delr]"); if (!b) return;
  const rs = load(); rs.splice(+b.dataset.delr, 1); save(rs); render(); window.TB && window.TB.refreshReceipts();
});
render();
