// Kvitteringsarkivet på telefonen (IndexedDB). Ingen avhengigheter, så prisene virker også uten nett.
window.RDB = (() => {
  const OLD = "tilbud.receipts"; // tidligere lå kvitteringene i localStorage (maks 60)
  let opened;
  const done = tx => new Promise((res, rej) => { tx.oncomplete = () => res(); tx.onerror = tx.onabort = () => rej(tx.error || new Error("Lagring feilet")); });
  const result = rq => new Promise((res, rej) => { rq.onsuccess = () => res(rq.result); rq.onerror = () => rej(rq.error); });

  function open() {
    return opened ||= (async () => {
      const rq = indexedDB.open("tilbud", 1);
      rq.onupgradeneeded = () => {
        rq.result.createObjectStore("receipts", { keyPath: "id" });
        rq.result.createObjectStore("queue", { keyPath: "id" }); // filer som venter på å bli lest
      };
      const db = await result(rq);
      const old = JSON.parse(localStorage.getItem(OLD) || "[]");
      if (old.length) {
        const tx = db.transaction("receipts", "readwrite");
        old.forEach((r, i) => tx.objectStore("receipts").put({ id: `old-${r.at || 0}-${i}`, ...r }));
        await done(tx);
        localStorage.removeItem(OLD);
      }
      return db;
    })().catch(e => { opened = null; throw e; });
  }
  const all = async store => result((await open()).transaction(store).objectStore(store).getAll());
  async function write(store, fn) {
    const tx = (await open()).transaction(store, "readwrite");
    fn(tx.objectStore(store));
    return done(tx);
  }

  // ---------- Butikknavn ----------
  const CHAINS = ["REMA 1000", "KIWI", "MENY", "SPAR", "Joker", "Coop Prix", "Coop Mega", "Coop Extra", "Coop Marked", "Coop Obs", "Bunnpris", "Matkroken", "Nærbutikken"];
  const CHAIN_RE = [[/\brema\b|rema ?1000/, "REMA 1000"], [/\bkiwi\b/, "KIWI"], [/\bmeny\b/, "MENY"], [/spar\b/, "SPAR"], [/\bjoker\b/, "Joker"],
    [/\bprix\b/, "Coop Prix"], [/\bmega\b/, "Coop Mega"], [/\bextra\b/, "Coop Extra"], [/\bobs\b/, "Coop Obs"], [/coop marked/, "Coop Marked"],
    [/bunnpris/, "Bunnpris"], [/matkroken/, "Matkroken"], [/nærbutikken/, "Nærbutikken"]];
  const chainOf = name => (CHAIN_RE.find(([re]) => re.test(String(name || "").toLowerCase())) || [])[1] || null;

  // ---------- Pris per kg/liter ----------
  const UNIT = { kg: ["kg", 1], g: ["kg", 0.001], gr: ["kg", 0.001], l: ["l", 1], ltr: ["l", 1], dl: ["l", 0.1], cl: ["l", 0.01], ml: ["l", 0.001] };
  // Pakningsstørrelse fra varenavnet: «LETTMELK 1L», «KJØTTDEIG 400G», «PEPSI MAX 6X0,33L», «COLA 4PK 1,5L»
  function sizeOf(name) {
    const t = String(name).toLowerCase();
    let best = null;
    for (const m of t.matchAll(/(?:(\d{1,2})\s*(?:x|pk|stk)\s*)?(\d+(?:[.,]\d+)?)\s*(kg|gr|g|ltr|dl|cl|ml|l)(?![a-zæøå0-9])/g)) {
      const [per, f] = UNIT[m[3]], v = parseFloat(m[2].replace(",", ".")) * f * (+m[1] || 1);
      if (v >= 0.005 && v <= 30 && (!best || v > best.v)) best = { per, v };
    }
    return best;
  }
  // Hva én enhet kostet. paid = etter rabatt (null hvis ukjent), shelf = før rabatt.
  function prices(it) {
    const n = it.antall > 0 ? it.antall : 1;
    const paid = it.betalt > 0 ? it.betalt / n : it.rabattert ? null : it.pris;
    const size = it.kilopris ? { per: "kg", v: 1 } : sizeOf(it.navn) || sizeOf(it.tekst || "");
    const unit = p => (size && p ? { per: size.per, v: p / size.v } : null);
    return { shelf: it.pris, paid, shelfUnit: unit(it.pris), paidUnit: unit(paid) };
  }

  return {
    CHAINS, chainOf, sizeOf, prices,
    all: () => all("receipts"), put: r => write("receipts", s => s.put(r)), putAll: rs => write("receipts", s => rs.forEach(r => s.put(r))), del: id => write("receipts", s => s.delete(id)),
    queue: () => all("queue"), enqueue: fs => write("queue", s => fs.forEach(f => s.put(f))), dequeue: id => write("queue", s => s.delete(id)), clearQueue: () => write("queue", s => s.clear())
  };
})();
