/**
 * Le misure: fa girare le stagioni (più città uguali con semi diversi) e ne ricava le tabelle del rapporto
 * docs/07-simulazione-rating.md e i CSV dei grafici. Nessun accesso a file o rete: restituisce solo testo.
 */
import { CITTA, IPOTESI_V4, SEME, type Citta, type Ipotesi } from "./ipotesi";
import { xpPerTappa } from "./motore";
import { CREDITI_DELLE_TAPPE, DA_V4_A_V3, LEGHE, REGOLE_V4, variante, type Lega, type Modifica, type Regole } from "./regole";
import { simulaStagione, type Atleta, type GruppoDichiarazione, type Parametri, type Stagione, type Strategia } from "./simulazione";

// ── Piccoli attrezzi ─────────────────────────────────────────────────────────────────────────────────────
export const somma = (v: number[]) => v.reduce((t, x) => t + x, 0);
export const media = (v: number[]) => (v.length ? somma(v) / v.length : NaN);
export const percentile = (v: number[], q: number) => {
  if (!v.length) return NaN;
  const o = [...v].sort((a, b) => a - b);
  return o[Math.min(o.length - 1, Math.max(0, Math.ceil(q * o.length) - 1))]!;
};
/** Numero all'italiana: virgola per i decimali. */
export const n = (x: number, decimali = 0) => (Number.isFinite(x) ? x.toFixed(decimali).replace(".", ",") : x === Infinity ? "mai" : "–");
export const pc = (x: number, decimali = 0) => `${n(x * 100, decimali)}%`;
export const tabella = (testa: string[], righe: (string | number)[][]) =>
  [`| ${testa.join(" | ")} |`, `|${testa.map(() => "---").join("|")}|`, ...righe.map((r) => `| ${r.join(" | ")} |`)].join("\n");
export const csv = (testa: string[], righe: (string | number)[][]) =>
  [testa, ...righe].map((r) => r.map((c) => (typeof c === "number" ? String(c).replace(".", ",") : c)).join(";")).join("\n") + "\n";

function ranghi(v: number[]): number[] {
  const idx = v.map((x, i) => [x, i] as const).sort((a, b) => a[0] - b[0]);
  const r = new Array<number>(v.length).fill(0);
  for (let i = 0; i < idx.length; ) {
    let j = i;
    while (j + 1 < idx.length && idx[j + 1]![0] === idx[i]![0]) j++;
    for (let k = i; k <= j; k++) r[idx[k]![1]] = (i + j) / 2;
    i = j + 1;
  }
  return r;
}
/** Quanto due classifiche sono nello stesso ordine: 1 = identiche, 0 = a caso. */
export function ordine(x: number[], y: number[]): number {
  const a = ranghi(x), b = ranghi(y), ma = media(a), mb = media(b);
  let sab = 0, saa = 0, sbb = 0;
  for (let i = 0; i < a.length; i++) {
    sab += (a[i]! - ma) * (b[i]! - mb);
    saa += (a[i]! - ma) ** 2;
    sbb += (b[i]! - mb) ** 2;
  }
  return saa && sbb ? sab / Math.sqrt(saa * sbb) : NaN;
}

export const NOMI_LEGA: Record<Lega, string> = { valle: "Valle", collina: "Collina", passo: "Passo", cresta: "Cresta", vetta: "Vetta", peaq: "PEAQ" };
const NOMI_GRUPPO: Record<GruppoDichiarazione, string> = {
  giusto: "Dichiara giusto (entro il 5%)",
  piu_lento: "Si dichiara più lento",
  piu_veloce: "Si dichiara più veloce",
  non_lo_so: "«Non lo so»",
  salta: "Salta la domanda",
};
const GRUPPI = Object.keys(NOMI_GRUPPO) as GruppoDichiarazione[];
/** Entro quanti punti il rating si considera «vicino» alla forza vera (un terzo di lega). */
export const VICINO = 50;

// ── Far girare le stagioni ───────────────────────────────────────────────────────────────────────────────
export function corri(citta: Citta, regole: Regole, ipotesi: Ipotesi, coorte?: Parametri["coorte"], scala = 1): Stagione[] {
  const repliche = Math.max(1, Math.round(citta.repliche * scala));
  return Array.from({ length: repliche }, (_, r) => {
    const p: Parametri = { seme: SEME + r * 7919, atleti: citta.atleti, giornate: citta.giornate, regole, ipotesi };
    if (coorte) p.coorte = coorte;
    return simulaStagione(p);
  });
}
/** In classifica a fine stagione: almeno una gara che ha mosso il rating (senza il gruppo dei «furbi»). */
export const attivi = (s: Stagione) => s.atleti.filter((a) => !a.coorte && a.stato.gareConRating > 0);

/** Dopo quante gare il rating è entro VICINO punti dal giusto e ci resta alla gara dopo. Solo chi ha almeno `minimo` gare. */
function garePerAvvicinarsi(a: Atleta, minimo: number): number | null {
  if (a.errori.length < minimo + 1) return null;
  for (let i = 0; i < minimo; i++) if (a.errori[i]! <= VICINO && a.errori[i + 1]! <= VICINO) return i;
  return Infinity;
}

// ── Sintesi di un insieme di stagioni (usata per la sensibilità) ─────────────────────────────────────────
export interface Sintesi {
  ordineInizio: number;
  ordineFine: number;
  erroreDopo3Male: number;
  erroreDopo3Giusto: number;
  erroreDopo5Veloci: number;
  inflazione: number;
  senzaRating: number;
  quotaValle: number;
  quotaVettaPeaq: number;
  inPeaq: number;
  suEGiu: number;
  distaccoFine: number;
  ratingMassimo: number;
}
export function sintesi(stagioni: Stagione[]): Sintesi {
  const tutti = stagioni.flatMap(attivi);
  const err = (f: (a: Atleta) => boolean, p: number) => media(tutti.filter((a) => f(a) && a.errori.length > p).map((a) => a.errori[p]!));
  const corse = stagioni.flatMap((s) => s.partecipazioni.filter((p) => p.esito === "finished" || p.esito === "dnf"));
  const ultime = stagioni.flatMap((s) => s.partenze.filter((p) => p.distaccoMinuti !== null && p.giornata >= s.giornate * 0.75));
  return {
    ordineInizio: media(stagioni.map((s) => ordine(attivi(s).map((a) => a.storicoRating[0]!), attivi(s).map((a) => -a.tempoVero)))),
    ordineFine: media(stagioni.map((s) => ordine(attivi(s).map((a) => a.stato.rating), attivi(s).map((a) => -a.tempoVero)))),
    erroreDopo3Male: err((a) => a.gruppo !== "giusto", 3),
    erroreDopo3Giusto: err((a) => a.gruppo === "giusto", 3),
    erroreDopo5Veloci: err((a) => a.gruppo === "piu_veloce", 5),
    inflazione: media(tutti.map((a) => a.stato.rating - a.storicoRating[0]!)),
    senzaRating: corse.filter((p) => !p.conRating).length / corse.length,
    quotaValle: tutti.filter((a) => a.stato.lega === "valle").length / tutti.length,
    quotaVettaPeaq: tutti.filter((a) => a.stato.lega === "vetta" || a.stato.lega === "peaq").length / tutti.length,
    inPeaq: tutti.filter((a) => a.stato.lega === "peaq").length / stagioni.length,
    suEGiu: (100 * tutti.filter((a) => a.promozioni > 0 && a.retrocessioni > 0).length) / tutti.length,
    distaccoFine: somma(ultime.map((p) => p.distaccoMinuti! * p.classificati)) / somma(ultime.map((p) => p.classificati)),
    ratingMassimo: media(stagioni.map((s) => Math.max(...s.atleti.filter((a) => !a.coorte).map((a) => a.stato.rating)))),
  };
}

/** Le varianti provate: un numero alla volta. `ipotesi` = non è una regola ma una scelta dell'organizzazione. */
export const VARIANTI: { nome: string; regole?: Modifica; ipotesi?: Partial<Ipotesi> }[] = [
  { nome: "Regole di oggi" },
  { nome: "Regole versione 3 (prima dell'8 dicembre)", regole: DA_V4_A_V3, ipotesi: { unisciSotto: null } },
  { nome: "K 40 (80 nelle prime 3)", regole: { rating: { k: 40, k_first_races: 80 } } },
  { nome: "K 90 (180 nelle prime 3)", regole: { rating: { k: 90, k_first_races: 180 } } },
  { nome: "Niente K doppio all'inizio (60 sempre)", regole: { rating: { k_first_races: 60 } } },
  { nome: "K 180 nelle prime 3", regole: { rating: { k_first_races: 180 } } },
  { nome: "K 120 nelle prime 5", regole: { rating: { first_races: 5 } } },
  { nome: "Niente +5 di benvenuto", regole: { rating: { welcome_points: 0 } } },
  { nome: "+5 nelle prime 10 gare (come la versione 3)", regole: { rating: { welcome_races: 10 } } },
  { nome: "Pavimento a −200", regole: { rating: { floor_below_start: 200 } } },
  { nome: "Risultato atteso su scala 400", regole: { rating: { scale: 400 } } },
  { nome: "Partenza fino a 700 (10 km in 28')", regole: { start: { run: { max: 700 } } } },
  { nome: "Partenza da 50 a 700", regole: { start: { run: { min: 50, max: 700 } } } },
  { nome: "Minimo 4 classificati", regole: { rating: { min_classified: 4 } } },
  { nome: "Minimo 3 classificati", regole: { rating: { min_classified: 3 } } },
  { nome: "Soglie più basse in alto (Vetta da 600, PEAQ da 700)", regole: { leagues: { vetta: 600, peaq: 700 } } },
  { nome: "Margine di retrocessione 25 (come la versione 3)", regole: { league: { relegation_margin: 25 } } },
  { nome: "Nessuna gara protetta", regole: { league: { protected_races: 0 } } },
  { nome: "Partenze piccole non unite (come la versione 3)", ipotesi: { unisciSotto: null } },
  { nome: "Partenze piccole unite (sotto 8 iscritti)", ipotesi: { unisciSotto: 8 } },
  { nome: "Partenze unite + partenza fino a 700", regole: { start: { run: { max: 700 } } }, ipotesi: { unisciSotto: 8 } },
  { nome: "(ipotesi) giornata meno variabile: ±2,5%", ipotesi: { rumoreDelGiorno: 0.025 } },
  { nome: "(ipotesi) giornata più variabile: ±6%", ipotesi: { rumoreDelGiorno: 0.06 } },
];

const STRATEGIE: { s: Strategia; nome: string }[] = [
  { s: "onesto", nome: "Onesto" },
  { s: "dichiara_lento", nome: "Dichiara 70' (parte in Valle)" },
  { s: "si_ritira", nome: "Si ritira per non salire" },
  { s: "lento_e_si_ritira", nome: "Dichiara 70' e si ritira per non salire" },
  { s: "sceglie_le_gare", nome: "Parte solo se è tra i primi 3 della griglia" },
];

// ── Tutto il rapporto ────────────────────────────────────────────────────────────────────────────────────
export interface Uscita {
  tabelle: string;
  csv: Record<string, string>;
}

export function eseguiTutto(scala = 1, regole: Regole = REGOLE_V4, ipotesi: Ipotesi = IPOTESI_V4): Uscita {
  const out: string[] = [];
  const file: Record<string, string> = {};
  const base = CITTA.map((c) => ({ c, st: corri(c, regole, ipotesi, undefined, scala) }));
  const grande = base[base.length - 1]!;

  // 0. Quadro generale
  out.push("## 0. Quadro\n");
  out.push(tabella(
    ["Città", "Città simulate", "Giornate di gara", "In classifica a fine anno", "Gare a testa (chi è in classifica)", "Iscritti per giornata", "Rimasti fuori (posti finiti)"],
    base.map(({ c, st }) => [c.nome, st.length, c.giornate, pc(media(st.map((s) => attivi(s).length / c.atleti))), n(media(st.flatMap(attivi).map((a) => a.gare)), 1),
      n(media(st.map((s) => s.partecipazioni.length / s.giornate)), 0), pc(somma(st.map((s) => s.rimastiFuori)) / somma(st.map((s) => s.partecipazioni.length + s.rimastiFuori)), 1)]),
  ));
  const tutti0 = grande.st.flatMap((s) => s.atleti);
  out.push("\nCosa dichiarano (città da 1.000): " + GRUPPI.map((g) => `${NOMI_GRUPPO[g]} ${pc(tutti0.filter((a) => a.gruppo === g).length / tutti0.length)}`).join(" · "));

  // 1. Convergenza
  out.push("\n## 1. Quante gare servono\n");
  const righeConv: (string | number)[][] = [];
  for (const { c, st } of base) {
    const pop = st.flatMap(attivi);
    out.push(`\n**${c.nome}** — distanza media dal rating giusto, in punti, dopo n gare (tra parentesi: quanti sono entro ${VICINO} punti)\n`);
    const passi = [0, 1, 2, 3, 5, 8];
    out.push(tabella(
      ["Cosa ha dichiarato", "Atleti", ...passi.map((p) => (p === 0 ? "Prima gara" : `Dopo ${p}`)), "Gare per avvicinarsi: mediana", "90° percentile", "Non ci arriva in 6 gare"],
      GRUPPI.map((g) => {
        const gr = pop.filter((a) => a.gruppo === g);
        const per = gr.map((a) => garePerAvvicinarsi(a, 6)).filter((x): x is number => x !== null);
        const fmt = (x: number) => (x === Infinity ? "più di 5" : n(x));
        return [NOMI_GRUPPO[g], n(gr.length / st.length), ...passi.map((p) => {
          const v = gr.filter((a) => a.errori.length > p).map((a) => a.errori[p]!);
          return v.length >= 5 ? `${n(media(v))} (${pc(v.filter((x) => x <= VICINO).length / v.length)})` : "–";
        }), per.length >= 5 ? fmt(percentile(per, 0.5)) : "–", per.length >= 5 ? fmt(percentile(per, 0.9)) : "–", per.length >= 5 ? pc(per.filter((x) => x === Infinity).length / per.length) : "–"];
      }),
    ));
    for (const g of GRUPPI) for (let p = 0; p <= 12; p++) {
      const v = pop.filter((a) => a.gruppo === g && a.errori.length > p).map((a) => a.errori[p]!);
      if (v.length >= 5) righeConv.push([c.nome, NOMI_GRUPPO[g], p, v.length, +media(v).toFixed(1), +(v.filter((x) => x <= VICINO).length / v.length).toFixed(3)]);
    }
  }
  file["convergenza.csv"] = csv(["citta", "dichiarazione", "gare_fatte", "atleti", "distanza_media_punti", "quota_entro_50"], righeConv);
  out.push("\nOrdine giusto (1 = classifica identica all'ordine di forza vera): " + base.map(({ c, st }) => { const s = sintesi(st); return `${c.nome}: inizio ${n(s.ordineInizio, 2)}, fine ${n(s.ordineFine, 2)}`; }).join(" · "));

  // 2. Leghe
  out.push("\n## 2. Leghe\n");
  const righeLeghe: (string | number)[][] = [];
  for (const { c, st } of base) {
    const pop = st.flatMap(attivi);
    const quota = (m: number, l: Lega) => pop.filter((a) => a.storicoLega[m] === l).length / pop.length;
    out.push(`\n**${c.nome}** (atleti in classifica a fine anno: ${n(pop.length / st.length)})\n`);
    out.push(tabella(["Lega", "Alla registrazione", "Dopo 3 mesi", "Dopo 6 mesi", "Dopo 12 mesi", "Atleti a fine anno (media per città)"],
      LEGHE.map((l) => [NOMI_LEGA[l], pc(quota(0, l), 1), pc(quota(3, l), 1), pc(quota(6, l), 1), pc(quota(12, l), 1), n(quota(12, l) * pop.length / st.length, 1)])));
    for (let m = 0; m <= 12; m++) for (const l of LEGHE) righeLeghe.push([c.nome, m, NOMI_LEGA[l], +quota(m, l).toFixed(4)]);
    const s = sintesi(st);
    const primoMese = (soglia: number) => st.map((x) => { for (let m = 0; m <= 12; m++) if (x.atleti.some((a) => a.storicoRating[m]! >= soglia)) return m; return Infinity; });
    const mv = primoMese(650), mp = primoMese(800);
    out.push(`\nRating più alto a fine anno (media): ${n(s.ratingMassimo)} · atleti a 800+ per città: ${n(s.inPeaq, 1)} · città con almeno un atleta in Vetta: ${pc(mv.filter((x) => x < Infinity).length / st.length)} (primo dopo ${n(percentile(mv.filter((x) => x < Infinity), 0.5))} mesi, mediana) · con almeno uno in PEAQ: ${pc(mp.filter((x) => x < Infinity).length / st.length)}` + (mp.some((x) => x < Infinity) ? ` (primo dopo ${n(percentile(mp.filter((x) => x < Infinity), 0.5))} mesi)` : ""));
  }
  const finaliG = grande.st.flatMap(attivi).map((a) => a.stato.rating);
  out.push(`\nRating a fine anno nella città da 1.000 (chi è in classifica): metà degli atleti sotto ${n(percentile(finaliG, 0.5))} · il 25% migliore sopra ${n(percentile(finaliG, 0.75))} · il 10% sopra ${n(percentile(finaliG, 0.9))} · il 5% sopra ${n(percentile(finaliG, 0.95))} · l'1% sopra ${n(percentile(finaliG, 0.99))} · il 10% più basso sotto ${n(percentile(finaliG, 0.1))}`);
  const alti = grande.st.flatMap((s) => attivi(s).filter((a) => a.stato.rating >= 500).map((a) => (s.giornate - 1 - a.ultimaGara) / s.giornate));
  out.push(`\nAtleti in Cresta o più su a fine anno che non corrono da almeno 6 mesi (il rating non scende mai da fermi): ${pc(alti.filter((x) => x >= 0.5).length / alti.length, 1)}`);
  file["leghe.csv"] = csv(["citta", "mese", "lega", "quota_atleti_in_classifica"], righeLeghe);

  // 3. Inflazione
  out.push("\n## 3. Rating medio\n");
  const righeInfl: (string | number)[][] = [];
  out.push(tabella(["Città", "Rating medio all'inizio", "Dopo 6 mesi", "Dopo 12 mesi", "Variazione a testa", "di cui +5 di benvenuto", "di cui pavimento", "di cui confronti"],
    base.map(({ c, st }) => {
      const pop = st.flatMap(attivi);
      const m = (i: number) => media(pop.map((a) => a.storicoRating[i]!));
      for (let i = 0; i <= 12; i++) righeInfl.push([c.nome, i, +m(i).toFixed(1), percentile(pop.map((a) => a.storicoRating[i]!), 0.5)]);
      const ids = st.map((s) => new Set(attivi(s).map((a) => a.id)));
      const tot = (f: (p: Stagione["partecipazioni"][number]) => number) => somma(st.map((s, i) => somma(s.partecipazioni.filter((p) => ids[i]!.has(p.atleta)).map(f)))) / pop.length;
      return [c.nome, n(m(0)), n(m(6)), n(m(12)), `+${n(m(12) - m(0), 1)}`, `+${n(tot((p) => p.benvenuto), 1)}`, `+${n(tot((p) => p.ridatiDalPavimento), 1)}`, n(tot((p) => p.grezzo), 1)];
    })));
  file["rating-medio.csv"] = csv(["citta", "mese", "rating_medio", "rating_mediano"], righeInfl);
  const sulPavimento = grande.st.flatMap(attivi).filter((a) => a.stato.partenza - a.stato.rating >= regole.rating.floor_below_start - 5);
  out.push(`\nAtleti fermi sul pavimento a fine anno (città da 1.000): ${pc(sulPavimento.length / grande.st.flatMap(attivi).length, 1)} · il loro rating è lontano dal giusto in media ${n(media(sulPavimento.map((a) => a.errori[a.errori.length - 1]!)))} punti · cosa avevano dichiarato: ${GRUPPI.map((g) => `${NOMI_GRUPPO[g]} ${pc(sulPavimento.filter((a) => a.gruppo === g).length / sulPavimento.length)}`).join(", ")}`);

  // 4. Partenze piccole
  out.push("\n## 4. Partenze con pochi iscritti\n");
  const righePart: (string | number)[][] = [];
  for (const { c, st } of base) {
    const pr = st.flatMap((s) => s.partenze);
    out.push(`\n**${c.nome}**\n`);
    out.push(tabella(["Lega", "Partenze in un anno", "Partiti (mediana)", "Partenze senza rating (meno di 5)", "Distacco tra veloci e lenti (minuti sui 10 km)", "primi 3 mesi", "ultimi 3 mesi"],
      LEGHE.map((l) => {
        const pl = pr.filter((p) => p.leghe.length === 1 && p.leghe[0] === l);
        const cd = pl.filter((p) => p.distaccoMinuti !== null);
        righePart.push([c.nome, NOMI_LEGA[l], +(pl.length / st.length).toFixed(1), pl.length ? percentile(pl.map((p) => p.classificati), 0.5) : 0, pl.length ? +(pl.filter((p) => !p.conRating).length / pl.length).toFixed(3) : 0]);
        return [NOMI_LEGA[l], n(pl.length / st.length, 1), pl.length ? n(percentile(pl.map((p) => p.classificati), 0.5)) : "–", pl.length ? pc(pl.filter((p) => !p.conRating).length / pl.length) : "–", cd.length ? n(media(cd.map((p) => p.distaccoMinuti!)), 1) : "–",
          ...[0, 0.75].map((da) => { const v = cd.filter((p) => p.giornata >= da * c.giornate && p.giornata < (da + 0.25) * c.giornate); return v.length ? n(media(v.map((p) => p.distaccoMinuti!)), 1) : "–"; })];
      })));
    out.push(`\nGare corse che non muovono il rating: ${pc(sintesi(st).senzaRating, 1)}`);
  }
  file["partenze.csv"] = csv(["citta", "lega", "partenze_anno", "partiti_mediana", "quota_senza_rating"], righePart);
  const corse = grande.st.flatMap((s) => s.partecipazioni.filter((p) => p.esito === "finished"));
  const fasce: [string, number, number][] = [["2–4 (senza rating)", 2, 4], ["5–9", 5, 9], ["10–19", 10, 19], ["20–40", 20, 99]];
  const corseTutte = base.flatMap(({ st }) => st.flatMap((s) => s.partecipazioni.filter((p) => p.esito === "finished")));
  out.push("\n**Quanto conta la grandezza del gruppo** (tutte le città insieme, solo arrivati)\n");
  out.push(tabella(["Partiti nel gruppo", "Sul podio", "XP medi a gara", "Variazione tipica del rating (±)", "Un posto vale (K 60)"],
    fasce.map(([nome, a, b]) => {
      const v = corseTutte.filter((p) => p.classificati >= a && p.classificati <= b);
      return [nome, pc(v.filter((p) => p.posto !== null && p.posto <= 3).length / v.length), n(media(v.map((p) => p.xp))), a < 5 ? "0" : n(media(v.map((p) => Math.abs(p.grezzo))), 1), a < 5 ? "–" : `${n(60 / (b === 99 ? 29 : b - 1), 1)}–${n(60 / (a - 1), 1)} punti`];
    })));
  void corse;

  // 5–9. Varianti (anche K nelle prime gare)
  out.push("\n## 9. Varianti dei numeri\n");
  const righeVar: (string | number)[][] = [];
  const perCitta = CITTA;
  const sintesiVarianti = new Map<string, Map<string, { s: Sintesi; st: Stagione[] }>>();
  for (const c of perCitta) {
    const mappa = new Map<string, { s: Sintesi; st: Stagione[] }>();
    for (const v of VARIANTI) {
      const st = corri(c, v.regole ? variante(regole, v.regole) : regole, { ...ipotesi, ...v.ipotesi }, undefined, scala);
      mappa.set(v.nome, { s: sintesi(st), st });
    }
    sintesiVarianti.set(c.nome, mappa);
    out.push(`\n**${c.nome}**\n`);
    out.push(tabella(["Variante", "Ordine giusto a fine anno", "Distanza dopo 3 gare, chi ha dichiarato male", "Distanza dopo 3 gare, chi ha dichiarato giusto", "Distanza dopo 5 gare, chi si è dichiarato più veloce", "Rating medio in un anno", "Gare senza rating", "In Valle", "In Vetta o PEAQ", "Atleti in PEAQ per città", "Rating più alto", "Su e giù (ogni 100)", "Distacco nelle partenze, ultimi 3 mesi (min)"],
      VARIANTI.map((v) => {
        const s = mappa.get(v.nome)!.s;
        righeVar.push([c.nome, v.nome, +s.ordineFine.toFixed(3), +s.erroreDopo3Male.toFixed(1), +s.erroreDopo3Giusto.toFixed(1), +s.erroreDopo5Veloci.toFixed(1), +s.inflazione.toFixed(1), +s.senzaRating.toFixed(3), +s.quotaValle.toFixed(3), +s.quotaVettaPeaq.toFixed(3), +s.inPeaq.toFixed(2), +s.ratingMassimo.toFixed(0), +s.suEGiu.toFixed(1), +s.distaccoFine.toFixed(2)]);
        return [v.nome, n(s.ordineFine, 3), n(s.erroreDopo3Male), n(s.erroreDopo3Giusto), n(s.erroreDopo5Veloci), `+${n(s.inflazione, 1)}`, pc(s.senzaRating, 1), pc(s.quotaValle, 1), pc(s.quotaVettaPeaq, 1), n(s.inPeaq, 1), n(s.ratingMassimo), n(s.suEGiu, 1), n(s.distaccoFine, 1)];
      })));
  }
  file["varianti.csv"] = csv(["citta", "variante", "ordine_giusto_fine", "distanza_dopo_3_dichiarato_male", "distanza_dopo_3_dichiarato_giusto", "distanza_dopo_5_dichiarato_piu_veloce", "variazione_rating_medio", "quota_gare_senza_rating", "quota_valle", "quota_vetta_peaq", "atleti_in_peaq_per_citta", "rating_massimo", "su_e_giu_ogni_100", "distacco_minuti_fine"], righeVar);

  // 5. K nelle prime tre gare
  out.push("\n## 5. K 120 nelle prime tre gare (città da 1.000)\n");
  const kNomi = ["Niente K doppio all'inizio (60 sempre)", "Regole di oggi", "K 180 nelle prime 3", "K 120 nelle prime 5"];
  const errK = (st: Stagione[], giusto: boolean, p: number) => media(st.flatMap(attivi).filter((a) => (a.gruppo === "giusto") === giusto && a.errori.length > p).map((a) => a.errori[p]!));
  out.push(tabella(["Variante", "Dichiarato male: dopo 1", "dopo 2", "dopo 3", "dopo 5", "Dichiarato giusto: dopo 1", "dopo 3", "dopo 5"],
    kNomi.map((k) => { const st = sintesiVarianti.get(CITTA[2]!.nome)!.get(k)!.st; return [k, ...[1, 2, 3, 5].map((p) => n(errK(st, false, p))), ...[1, 3, 5].map((p) => n(errK(st, true, p)))]; })));

  // 6. Promozioni e retrocessioni
  out.push("\n## 6. Promozioni e retrocessioni\n");
  const righeProm: (string | number)[][] = [];
  out.push(tabella(["Città", "Promozioni (ogni 100 atleti in classifica)", "Retrocessioni", "Atleti promossi almeno una volta", "Retrocessi almeno una volta", "Su e giù (promossi e retrocessi)", "Promossi 2 volte o più"],
    base.map(({ c, st }) => {
      const pop = st.flatMap(attivi);
      const q = (f: (a: Atleta) => boolean) => pop.filter(f).length / pop.length;
      const r = [100 * media(pop.map((a) => a.promozioni)), 100 * media(pop.map((a) => a.retrocessioni)), q((a) => a.promozioni > 0), q((a) => a.retrocessioni > 0), q((a) => a.promozioni > 0 && a.retrocessioni > 0), q((a) => a.promozioni > 1)];
      righeProm.push([c.nome, ...r.map((x) => +x.toFixed(3))]);
      return [c.nome, n(r[0]!), n(r[1]!), pc(r[2]!, 1), pc(r[3]!, 1), pc(r[4]!, 1), pc(r[5]!, 1)];
    })));
  file["promozioni.csv"] = csv(["citta", "promozioni_ogni_100", "retrocessioni_ogni_100", "quota_promossi", "quota_retrocessi", "quota_su_e_giu", "quota_promossi_2_volte"], righeProm);
  const popG = grande.st.flatMap(attivi);
  const suGiu = popG.filter((a) => a.promozioni > 0 && a.retrocessioni > 0);
  out.push(`\nChi fa su e giù (città da 1.000): ${GRUPPI.map((g) => `${NOMI_GRUPPO[g]} ${pc(suGiu.filter((a) => a.gruppo === g).length / Math.max(1, popG.filter((a) => a.gruppo === g).length), 1)}`).join(" · ")} · gare fatte in media: ${n(media(suGiu.map((a) => a.gare)), 1)} (tutti: ${n(media(popG.map((a) => a.gare)), 1)})`);
  const promGiorno = grande.st.flatMap((s) => s.partecipazioni.filter((p) => p.promosso));
  out.push(`\nPromozioni arrivate nelle prime 3 gare (K 120): ${pc(promGiorno.filter((p) => p.gareConRatingPrima < 3).length / promGiorno.length)}`);

  // 7. Barare
  out.push("\n## 7. Conviene barare? (40 atleti forti, 40'–48' sui 10 km, 10 gare l'anno, in una città da 1.000)\n");
  const righeBar: (string | number)[][] = [];
  out.push(tabella(["Comportamento", "Iscrizioni", "Gare partite", "Ritiri", "Podi", "Vittorie", "Promozioni", "Rating a fine anno", "Lega più frequente", "XP in un anno", "Tappa (mediana)", "Gare a metà prezzo", "Gare gratis"],
    STRATEGIE.map(({ s, nome }) => {
      const st = corri(CITTA[2]!, regole, ipotesi, { numero: 40, strategia: s, gareAnno: 10, tempo: [40, 48] }, scala);
      const co = st.flatMap((x) => x.atleti.filter((a) => a.coorte));
      const lega = LEGHE.map((l) => [l, co.filter((a) => a.stato.lega === l).length] as const).sort((a, b) => b[1] - a[1])[0]![0];
      const tappe = co.map((a) => Math.max(1, ...Object.keys(a.gareAllaTappa).map(Number)));
      const r = [media(co.map((a) => a.iscrizioni)), media(co.map((a) => a.gare)), media(co.map((a) => a.ritiri)), media(co.map((a) => a.podi)), media(co.map((a) => a.vittorie)), media(co.map((a) => a.promozioni)), media(co.map((a) => a.stato.rating)), media(co.map((a) => a.stato.xp)), percentile(tappe, 0.5), media(co.map((a) => a.creditiRicevuti.meta_prezzo)), media(co.map((a) => a.creditiRicevuti.gratis))];
      righeBar.push([nome, ...r.map((x) => +x.toFixed(2)), NOMI_LEGA[lega]]);
      return [nome, n(r[0]!, 1), n(r[1]!, 1), n(r[2]!, 1), n(r[3]!, 1), n(r[4]!, 1), n(r[5]!, 1), n(r[6]!), NOMI_LEGA[lega], n(r[7]!), n(r[8]!), n(r[9]!, 2), n(r[10]!, 2)];
    })));
  file["barare.csv"] = csv(["comportamento", "iscrizioni", "gare_partite", "ritiri", "podi", "vittorie", "promozioni", "rating_fine", "xp", "tappa_mediana", "meta_prezzo", "gratis", "lega_piu_frequente"], righeBar);
  const lenti = popG.filter((a) => a.gruppo === "piu_lento" && a.gare >= 4), giusti = popG.filter((a) => a.gruppo === "giusto" && a.gare >= 4);
  out.push(`\nNella popolazione normale (chi ha fatto almeno 4 gare): podi ogni 10 gare, chi si è dichiarato più lento ${n(10 * somma(lenti.map((a) => a.podi)) / somma(lenti.map((a) => a.gare)), 1)}, chi ha dichiarato giusto ${n(10 * somma(giusti.map((a) => a.podi)) / somma(giusti.map((a) => a.gare)), 1)}; XP a gara ${n(somma(lenti.map((a) => a.stato.xp)) / somma(lenti.map((a) => a.gare)))} contro ${n(somma(giusti.map((a) => a.stato.xp)) / somma(giusti.map((a) => a.gare)))}`);

  out.push("\n**Dichiarare lento con regole diverse** (stessi 40 atleti: onesti contro chi dichiara 70')\n");
  const anti: { nome: string; m?: Modifica; ip?: Partial<Ipotesi> }[] = [
    { nome: "Regole di oggi" },
    { nome: "Regole versione 3 (prima dell'8 dicembre)", m: DA_V4_A_V3, ip: { unisciSotto: null } },
    { nome: "K 180 nelle prime 3", m: { rating: { k_first_races: 180 } } },
    { nome: "K 120 nelle prime 5", m: { rating: { first_races: 5 } } },
    { nome: "K 180 nelle prime 5", m: { rating: { k_first_races: 180, first_races: 5 } } },
    { nome: "Niente XP per la promozione", m: { xp: { promotion: 0 } } },
    { nome: "XP del podio dimezzati (30 / 20 / 12)", m: { xp: { podium: [30, 20, 12] } } },
    { nome: "XP per punto come la versione 3 (2 per punto, massimo 100)", m: { xp: { per_rating_point: 2, rating_cap: 100 } } },
  ];
  out.push(tabella(["Regole", "Podi: onesto", "Podi: furbo", "XP: onesto", "XP: furbo", "Vantaggio in XP", "Rating a fine anno: onesto", "furbo"],
    anti.map(({ nome, m, ip }) => {
      const rg = m ? variante(regole, m) : regole;
      const co = (s: Strategia) => corri(CITTA[2]!, rg, { ...ipotesi, ...ip }, { numero: 40, strategia: s, gareAnno: 10, tempo: [40, 48] }, scala).flatMap((x) => x.atleti.filter((a) => a.coorte));
      const o = co("onesto"), f = co("dichiara_lento");
      const xo = media(o.map((a) => a.stato.xp)), xf = media(f.map((a) => a.stato.xp));
      return [nome, n(media(o.map((a) => a.podi)), 1), n(media(f.map((a) => a.podi)), 1), n(xo), n(xf), `+${pc(xf / xo - 1)}`, n(media(o.map((a) => a.stato.rating))), n(media(f.map((a) => a.stato.rating)))];
    })));

  // 8. Tappe e premi
  out.push("\n## 8. Tappe e costo dei premi\n");
  const dopoLaPrima = grande.st.flatMap((s) => { const visti = new Set<number>(); return s.partecipazioni.filter((p) => { if (p.esito !== "finished") return false; const primo = !visti.has(p.atleta); visti.add(p.atleta); return !primo; }); });
  const xpTipico = media(dopoLaPrima.map((p) => p.xp));
  const xpPodio = media(dopoLaPrima.filter((p) => p.posto !== null && p.posto <= 3).map((p) => p.xp));
  const xpSenza = media(dopoLaPrima.filter((p) => p.posto !== null && p.posto > 3).map((p) => p.xp));
  const xpPrima = media(grande.st.flatMap((s) => { const visti = new Set<number>(); return s.partecipazioni.filter((p) => p.esito === "finished" && !visti.has(p.atleta) && visti.add(p.atleta)); }).map((p) => p.xp));
  out.push(`XP medi (città da 1.000): prima gara ${n(xpPrima)} · gare successive ${n(xpTipico)} (senza podio ${n(xpSenza)}, con podio ${n(xpPodio)})\n`);
  const righeTappe: (string | number)[][] = [];
  out.push(tabella(["Tappa", "XP totali", "Gare necessarie (simulate, mediana)", "Gare necessarie (stima)", "Anni con 3,5 gare l'anno", "Anni con 8", "Anni con 16", "Atleti in classifica che ci arrivano nel primo anno"],
    [2, 3, 5, 6, 8, 10, 12, 15, 18, 20].map((t) => {
      const sim = popG.map((a) => a.gareAllaTappa[t]).filter((x): x is number => x !== undefined);
      const stima = Math.max(1, Math.ceil(1 + (xpPerTappa(t, regole) - xpPrima) / xpTipico));
      righeTappe.push([t, xpPerTappa(t, regole), sim.length >= 20 ? percentile(sim, 0.5) : "", stima, +(sim.length / popG.length).toFixed(4)]);
      return [t, n(xpPerTappa(t, regole)), sim.length >= 20 ? n(percentile(sim, 0.5)) : "–", n(stima), n(stima / 3.5, 1), n(stima / 8, 1), n(stima / 16, 1), pc(sim.length / popG.length, 1)];
    })));
  file["tappe.csv"] = csv(["tappa", "xp_totali", "gare_mediana_simulata", "gare_stima", "quota_atleti_nel_primo_anno"], righeTappe);
  out.push("\n**Costo dei premi nel primo anno**\n");
  out.push(tabella(["Città", "Iscrizioni in un anno", "Metà prezzo ricevute (ogni 100 atleti che hanno corso)", "usate", "Gratis ricevute", "usate", "Incasso perso", "Sconto medio per atleta che ha corso"],
    base.map(({ c, st }) => {
      const pop = st.flatMap((s) => s.atleti.filter((a) => a.gare > 0));
      const isc = st.flatMap((s) => s.partecipazioni);
      const perso = somma(isc.map((p) => 1 - p.pagato));
      const per100 = (f: (a: Atleta) => number) => n(100 * media(pop.map(f)), 1);
      return [c.nome, n(isc.length / st.length), per100((a) => a.creditiRicevuti.meta_prezzo), per100((a) => a.creditiUsati.meta_prezzo), per100((a) => a.creditiRicevuti.gratis), per100((a) => a.creditiUsati.gratis), pc(perso / isc.length, 1), `${n((perso * ipotesi.prezzoCentesimi) / 100 / pop.length, 2)} €`];
    })));
  out.push(`\nPremi che costano: ${CREDITI_DELLE_TAPPE.map((c) => `Tappa ${c.tappa} ${c.tipo === "gratis" ? "gara gratis" : "metà prezzo"}`).join(", ")}. Prezzo ipotizzato: ${n(ipotesi.prezzoCentesimi / 100)} € a gara.`);

  // 10. Tre anni
  out.push("\n## 10. E dopo tre anni? (stessi atleti, nessun nuovo iscritto)\n");
  const righeAnni: (string | number)[][] = [];
  for (const c of [CITTA[1]!, CITTA[2]!]) {
    const st = Array.from({ length: Math.max(1, Math.round((c.repliche * scala) / 2)) }, (_, r) =>
      simulaStagione({ seme: SEME + r * 7919, atleti: c.atleti, giornate: c.giornate * 3, anni: 3, regole, ipotesi }));
    const pop = st.flatMap(attivi);
    const quota = (m: number, l: Lega) => pop.filter((a) => a.storicoLega[m] === l).length / pop.length;
    out.push(`\n**${c.nome}**\n`);
    out.push(tabella(["Lega", "Alla registrazione", "Dopo 1 anno", "Dopo 2 anni", "Dopo 3 anni"], LEGHE.map((l) => [NOMI_LEGA[l], ...[0, 4, 8, 12].map((m) => pc(quota(m, l), 1))])));
    for (const m of [0, 4, 8, 12]) for (const l of LEGHE) righeAnni.push([c.nome, m / 4, NOMI_LEGA[l], +quota(m, l).toFixed(4)]);
    const tappe = pop.map((a) => Math.max(1, ...Object.keys(a.gareAllaTappa).map(Number)));
    out.push(`\nRating medio: ${[0, 4, 8, 12].map((m) => n(media(pop.map((a) => a.storicoRating[m]!)))).join(" → ")} · rating più alto dopo 3 anni (media): ${n(media(st.map((s) => Math.max(...s.atleti.map((a) => a.stato.rating)))))} · atleti a 800+ per città: ${n(pop.filter((a) => a.stato.rating >= 800).length / st.length, 1)} · fermi sul pavimento: ${pc(pop.filter((a) => a.stato.partenza - a.stato.rating >= regole.rating.floor_below_start - 5).length / pop.length, 1)}`);
    out.push(`\nTappe dopo 3 anni: alla 5 o più ${pc(tappe.filter((t) => t >= 5).length / tappe.length)} · alla 8 o più ${pc(tappe.filter((t) => t >= 8).length / tappe.length)} · alla 10 o più ${pc(tappe.filter((t) => t >= 10).length / tappe.length, 1)} · alla 12 o più ${pc(tappe.filter((t) => t >= 12).length / tappe.length, 1)} · alla 20 ${pc(tappe.filter((t) => t >= 20).length / tappe.length, 1)} · Tappa più alta ${Math.max(...tappe)}`);
    const isc = st.flatMap((s) => s.partecipazioni);
    out.push(`\nPremi in 3 anni, ogni 100 atleti in classifica: metà prezzo ${n(100 * media(pop.map((a) => a.creditiRicevuti.meta_prezzo)), 1)} · gratis ${n(100 * media(pop.map((a) => a.creditiRicevuti.gratis)), 1)} · incasso perso ${pc(somma(isc.map((p) => 1 - p.pagato)) / isc.length, 1)}`);
  }
  file["leghe-tre-anni.csv"] = csv(["citta", "anno", "lega", "quota_atleti_in_classifica"], righeAnni);

  return { tabelle: out.join("\n") + "\n", csv: file };
}
