// AI-assistent: Claude svarer bare ut fra prisdataene appen faktisk har hentet.
import Anthropic from "https://cdn.jsdelivr.net/npm/@anthropic-ai/sdk@1.11.0/+esm";
import { betaTool } from "https://cdn.jsdelivr.net/npm/@anthropic-ai/sdk@1.11.0/helpers/beta/json-schema/+esm";

const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const KEY = "tilbud.ckey";
const getKey = () => { try { return localStorage.getItem(KEY) || ""; } catch { return ""; } };
let history = [];

const fmtUnit = u => (u ? `${u.v.toFixed(2)} kr/${u.per}` : null);

const searchTool = betaTool({
  name: "sok_priser",
  description: "Søk i ukas kundeavis-tilbud for valgt by, og i vanlige hyllepriser fra Kassal hvis brukeren har lagt inn nøkkel. Bruk korte norske søkeord, ett produkt per søk (f.eks. 'kyllingfilet', 'kjøttdeig', 'havregryn'). Kall verktøyet flere ganger for flere varer. Svarer med JSON sortert på lavest pris per kg/liter.",
  inputSchema: {
    type: "object",
    properties: {
      sokeord: { type: "string", description: "Norsk søkeord, 1-3 ord" },
      maks: { type: "integer", description: "Maks antall treff (standard 15)" }
    },
    required: ["sokeord"],
    additionalProperties: false
  },
  run: async ({ sokeord, maks }) => {
    const TB = window.TB, m = TB.matcher(sokeord);
    let hits = TB.offers.filter(o => m(o.t));
    let note = TB.hasKassal() ? "" : "Ingen Kassal-nøkkel: vanlige priser mangler, bare tilbud er med.";
    hits = hits.concat(TB.receiptSearch(sokeord));
    try { hits = hits.concat(await TB.kassalSearch(sokeord)); } catch (e) { note = "Kassal svarte ikke: " + e.message; }
    hits.sort(TB.byKindUnit(sokeord));
    const rows = hits.slice(0, Math.min(maks || 15, 40)).map(o => ({
      butikk: o.chain, produkt: o.h, beskrivelse: o.d, pris_kr: o.p,
      brukeren_betaler_vanligvis: (u => u ? `${fmtUnit(u)} for ${u.name} (${u.n} kjøp siste år)` : undefined)(TB.usual(o)),
      forpris_kr: o.pre || null, enhetspris: fmtUnit(o.unit) || "ukjent (mangler pakningsstørrelse)",
      type: o.regular ? (o.receipt ? "vanlig pris fra brukerens kvittering" : "vanlig pris") : "tilbud fra kundeavis",
      treff: TB.kindOf(o, sokeord) === 2 ? "riktig vare" : "lignende vare",
      gyldig_til: o.till || null, sist_sjekket: o.verified || new Date(TB.loadedAt).toISOString(),
      medlemspris: !!o.member, kilde: o.url || "kundeavis (Tjek/Mattilbud)",
      naering_per_100g: o.nutrition && Object.keys(o.nutrition).length ? o.nutrition : undefined
    }));
    return JSON.stringify({ by: TB.city(), antall_treff: hits.length, merknad: note || undefined, treff: rows });
  }
});

const listTool = betaTool({
  name: "lag_handleliste",
  description: "Legger varene inn i appens handleliste og regner ut billigste butikk og billigste fordeling. Bruk når brukeren vil ha en handleliste. Én kort vare per element.",
  inputSchema: {
    type: "object",
    properties: { varer: { type: "array", items: { type: "string" }, description: "Korte norske varenavn" } },
    required: ["varer"],
    additionalProperties: false
  },
  run: async ({ varer }) => { window.TB.setList(varer); return "Handlelista er lagt inn og regnet ut i fanen Handleliste."; }
});

const SYSTEM = `Du er en norsk handleassistent som hjelper brukeren å bruke minst mulig penger på mat.
Regler:
- Bruk bare priser du får fra verktøyet sok_priser. Finn aldri på priser, butikker eller næringsinnhold.
- Sammenlign på pris per kg/liter når det finnes, og vis også pakkeprisen. Et tilbud er ikke billigst bare fordi det er tilbud.
- Si alltid butikk, pris, pakningsstørrelse, om det er tilbud eller vanlig pris, og når tilbudet varer til.
- REMA 1000, KIWI og Coop har bare tilbudspriser i dataene, med mindre brukeren har lest inn en kvittering derfra (type «vanlig pris fra brukerens kvittering», med dato). Ellers er vanlige priser fra dem ukjente; si det når det påvirker svaret.
- Når et treff har brukeren_betaler_vanligvis, si om tilbudet er bedre eller dårligere enn det. Tallet kommer fra brukerens egne kvitteringer.
- Skill tydelig mellom samme vare og en lignende erstatning.
- Næringsinnhold er bare verifisert når det kommer fra verktøyet; ellers si at det er et anslag.
- Svar kort på norsk bokmål, med en enkel liste. Ingen tabeller.`;

function addMsg(role, html) {
  $("#home").hidden = true; $("#examples").hidden = true;
  const d = document.createElement("div");
  d.className = "msg " + role;
  d.innerHTML = html;
  $("#chat").appendChild(d);
  d.scrollIntoView({ block: "end", behavior: "smooth" });
  return d;
}
const md = t => esc(t).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/^[-•] (.*)$/gm, "• $1").replace(/\n/g, "<br>");

async function ask(text) {
  const key = getKey();
  if (!key) { addMsg("bot", "Legg inn Claude API-nøkkelen din under Innstillinger først."); return; }
  if (!window.TB || !window.TB.offers.length) { addMsg("bot", "Tilbudene er ikke hentet ennå. Vent litt og prøv igjen."); return; }
  addMsg("me", esc(text));
  const wait = addMsg("bot", "<i>Leter i prisene …</i>");
  $("#askBtn").disabled = true;
  history.push({ role: "user", content: text });
  try {
    const client = new Anthropic({ apiKey: key, dangerouslyAllowBrowser: true });
    const runner = client.beta.messages.toolRunner({
      model: "claude-opus-5-5",
      max_tokens: 16000,
      output_config: { effort: "low" },
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: SYSTEM + `\nValgt by: ${window.TB.city()}. Dato: ${new Date().toLocaleDateString("nb-NO")}.`,
      tools: [searchTool, listTool],
      messages: history
    });
    let final;
    for await (const msg of runner) {
      final = msg;
      if (msg.content.some(b => b.type === "tool_use")) wait.innerHTML = "<i>Sammenligner priser …</i>";
    }
    if (final.stop_reason === "refusal") throw new Error("Claude kunne ikke svare på dette.");
    const msgs = [...runner.params.messages];
    if (!msgs.length || msgs[msgs.length - 1].role !== "assistant") msgs.push({ role: "assistant", content: final.content });
    history = msgs;
    const answer = final.content.filter(b => b.type === "text").map(b => b.text).join("\n").trim();
    wait.innerHTML = md(answer || "Fant ikke noe svar.");
  } catch (e) {
    history.pop();
    const m = e && e.status === 401 ? "API-nøkkelen ble avvist. Sjekk den under Innstillinger." : "Noe gikk galt: " + (e.message || e);
    wait.innerHTML = esc(m);
  } finally { $("#askBtn").disabled = false; }
}

$("#askForm").addEventListener("submit", e => {
  e.preventDefault();
  const t = $("#askIn").value.trim();
  if (!t) return;
  $("#askIn").value = "";
  ask(t);
});
document.querySelectorAll("[data-ask]").forEach(b => b.addEventListener("click", () => ask(b.dataset.ask)));
$("#newChat").addEventListener("click", () => { history = []; $("#chat").innerHTML = ""; $("#home").hidden = false; $("#examples").hidden = false; });
$("#saveCKey").addEventListener("click", () => {
  try { localStorage.setItem(KEY, $("#ckey").value.trim()); } catch {}
  $("#ckey").value = "";
  $("#ckeyInfo").textContent = getKey() ? "Nøkkel er lagret." : "Ingen nøkkel lagret.";
});
$("#ckeyInfo").textContent = getKey() ? "Nøkkel er lagret." : "Ingen nøkkel lagret.";
