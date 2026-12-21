# Ukas tilbud

Personlig iPhone-app (PWA) som finner de billigste dagligvarene i Norge: søk, AI-assistent, handleliste-optimalisering og prishistorikk.

## Slik er den bygd

| Del | Hvor | Hva |
|---|---|---|
| Innhenting | `scripts/collect.mjs`, kjøres hver natt av `.github/workflows/collect.yml` | Henter ukas kundeavis-tilbud (Tjek, samme kilde som Mattilbud) for byene i `data/cities.json`, og vanlige priser fra Kassal for basisvarene i `data/watch.json` |
| Data | `data/` | `offers/<by>.json` (gjeldende tilbud), `history/<by>.json` (alle tilbud vi har sett), `regular.json` (vanlige priser), `status.json` (siste kjøring og feil) |
| App | `index.html`, `app.js` | Søk, handleliste (én butikk og flere butikker), historikk, følg varer med varsel i appen. Bruker nattlige data, eller henter direkte fra kundeavisene for andre byer |
| AI | `ai.js` | Claude (claude-opus-5-5) via brukerens egen API-nøkkel. Svarer bare ut fra prisdataene appen har |
| Kvitteringer | `receipt.js`, `receipts-db.js` | Mange bilder/PDF-er på en gang leses av Claude og lagres i IndexedDB på telefonen. Gir vanlige priser per butikk og «dette pleier du å betale». Sikkerhetskopi som JSON-fil |

## Oppsett

1. GitHub Pages: Settings → Pages → Deploy from a branch → `main` / `(root)`. Appen ligger da på https://emilopdal.github.io/mattilbud/
2. Vanlige priser i nattjobben (valgfritt): legg Kassal-nøkkelen inn som repository secret `KASSAL_API_KEY` (Settings → Secrets and variables → Actions).
3. På iPhone: åpne siden i Safari → Del → Legg til på Hjem-skjerm. Velg by, og lim inn Claude- og Kassal-nøkkel under Innstillinger hvis du vil.

## Begrensninger

- REMA 1000, KIWI og Coop deler ikke vanlige hyllepriser åpent. For dem finnes bare tilbudspriser og det du har på egne kvitteringer; vanlige priser finnes for MENY, SPAR, Joker og Bunnpris (via Kassal).
- Tjek har ikke et offisielt API for andre. Appen bruker de samme åpne dataene som nettsiden deres, med lav trafikk, og kan slutte å virke hvis de endrer noe.
- Varetreff er basert på ord i varenavnet, så noen treff kan være feil vare. Trykk ✕ i handlelista for å skjule dem.
- «Er dette et godt tilbud?» vises først når det finnes minst fire uker med historikk.
- Trumf, Coop og REMA har ingen åpen løsning for å hente kvitteringer rett inn i appen, så de legges inn som skjermbilde eller PDF.

Kun til privat bruk.
