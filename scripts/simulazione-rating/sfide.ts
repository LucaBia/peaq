/**
 * Misure delle sfide tra atleti (simulazione del 15 dicembre 2026, risultati in docs/07, «Sfide tra atleti»).
 * Stesse città, stessi atleti e stessa fortuna della simulazione del rating; in più, tra una gara e l'altra, le sfide
 * (regole: `SFIDE_V5` in regole.ts; chi le fa: le ipotesi `SFIDE_*` in ipotesi.ts). Confronta la stagione senza sfide
 * con quella con le sfide, prova le varianti dei numeri e i furbi. Nessun accesso a file o rete: restituisce testo e CSV.
 */
import { CITTA, IPOTESI_V4, SEME, SFIDE_BASE, SFIDE_GRANDI, SFIDE_PICCOLE, SFIDE_POCHE, SFIDE_TANTE, type Citta, type IpotesiSfide } from "./ipotesi";
import { attivi, csv, media, n, NOMI_LEGA, ordine, pc, percentile, somma, tabella } from "./misure";
import { LEGHE, REGOLE_V4, SFIDE_DECISE, SFIDE_V5, type RegoleSfide } from "./regole";
import { simulaStagione, type Atleta, type Parametri, type Stagione } from "./simulazione";

type ConSfide = { regole: RegoleSfide; ipotesi: IpotesiSfide } | undefined;
type Furbi = NonNullable<Parametri["furbiSfide"]>;

/** Le stagioni di una città (stessi semi della simulazione del rating: replica r ↔ replica r). */
function stagioni(c: Citta, sfide: ConSfide, furbi?: Furbi, scala = 1): Stagione[] {
  const repliche = Math.max(1, Math.round(c.repliche * scala));
  return Array.from({ length: repliche }, (_, r) => {
    const p: Parametri = { seme: SEME + r * 7919, atleti: c.atleti, giornate: c.giornate, regole: REGOLE_V4, ipotesi: IPOTESI_V4 };
    if (sfide) p.sfide = sfide;
    if (furbi) p.furbiSfide = furbi;
    return simulaStagione(p);
  });
}

/** Idee nuove, non decise, contro gli amici d'accordo: limiti a quanto le sfide spostano il rating. */
const LIMITI: { nome: string; regole: RegoleSfide }[] = [
  { nome: "±50 tra una gara PEAQ e l'altra", regole: { ...SFIDE_V5, band: 50 } },
  { nome: "±100 tra una gara PEAQ e l'altra", regole: { ...SFIDE_V5, band: 100 } },
  { nome: "±50 in tutto", regole: { ...SFIDE_V5, cap_total: 50 } },
  { nome: "±100 in tutto", regole: { ...SFIDE_V5, cap_total: 100 } },
];

/** Distanza dal rating giusto a fine stagione (solo chi è in classifica). */
const distanzaFinale = (a: Atleta) => a.errori[a.stato.gareConRating]!;
const PREZZO_EURO = IPOTESI_V4.prezzoCentesimi / 100;

interface Riassunto {
  ordineFine: number;
  distanza: number;
  inflazione: number;
  dalleSfide: number;
  promozioni: number;
  promozioniSfide: number;
  suEGiu: number;
  vettaPeaq: number;
  pavimento: number;
  sfideAnno: number;
  quotaMuove: number;
  xpGare: number;
  xpSfide: number;
  tappa3: number;
  tappa5: number;
  tappa8: number;
  maglie: number;
  primaMeta: number;
  persa: number;
  metaRicevute: number;
  gratisRicevute: number;
  soloSfideTappa2: number;
}

function riassunto(st: Stagione[]): Riassunto {
  const pop = st.flatMap(attivi);
  const ids = st.map((s) => new Set(attivi(s).map((a) => a.id)));
  // Chi ha fatto qualcosa nell'anno (una gara o una sfida), senza i furbi.
  const fatti = st.flatMap((s) => s.atleti.filter((a) => !a.coorte && (a.gare > 0 || a.sfide > 0)));
  const sfide = st.flatMap((s) => s.sfide.filter((x) => !x.furbi));
  const isc = st.flatMap((s) => s.partecipazioni);
  const prime = st.flatMap((s) => {
    const visti = new Set<number>();
    return s.partecipazioni.filter((p) => !visti.has(p.atleta) && visti.add(p.atleta));
  });
  const tappa = (a: Atleta) => Math.max(1, ...Object.keys(a.gareAllaTappa).map(Number));
  const per100 = (f: (a: Atleta) => number) => 100 * media(fatti.map(f));
  return {
    ordineFine: media(st.map((s) => ordine(attivi(s).map((a) => a.stato.rating), attivi(s).map((a) => -a.tempoVero)))),
    distanza: media(pop.map(distanzaFinale)),
    inflazione: media(pop.map((a) => a.stato.rating - a.storicoRating[0]!)),
    dalleSfide: somma(st.map((s, i) => somma(s.partecipazioniSfide.filter((p) => ids[i]!.has(p.atleta)).map((p) => p.variazione)))) / pop.length,
    promozioni: 100 * media(pop.map((a) => a.promozioni)),
    promozioniSfide: 100 * media(pop.map((a) => a.promozioniSfide)),
    suEGiu: (100 * pop.filter((a) => a.promozioni > 0 && a.retrocessioni > 0).length) / pop.length,
    vettaPeaq: pop.filter((a) => a.stato.lega === "vetta" || a.stato.lega === "peaq").length / pop.length,
    pavimento: pop.filter((a) => a.stato.partenza - a.stato.rating >= REGOLE_V4.rating.floor_below_start - 5).length / pop.length,
    sfideAnno: sfide.length / st.length,
    quotaMuove: sfide.length ? sfide.filter((x) => x.conRating).length / sfide.length : 0,
    xpGare: media(fatti.map((a) => a.stato.xp - a.xpSfide)),
    xpSfide: media(fatti.map((a) => a.xpSfide)),
    tappa3: fatti.filter((a) => tappa(a) >= 3).length / fatti.length,
    tappa5: fatti.filter((a) => tappa(a) >= 5).length / fatti.length,
    tappa8: fatti.filter((a) => tappa(a) >= 8).length / fatti.length,
    maglie: per100((a) => (tappa(a) >= 10 ? 1 : 0)),
    primaMeta: prime.filter((p) => p.pagato < 1).length / prime.length,
    persa: somma(isc.map((p) => 1 - p.pagato)) / isc.length,
    metaRicevute: per100((a) => a.creditiRicevuti.meta_prezzo),
    gratisRicevute: per100((a) => a.creditiRicevuti.gratis),
    soloSfideTappa2: fatti.filter((a) => a.gare === 0 && tappa(a) >= 2).length / fatti.length,
  };
}

const segno = (x: number, d = 1) => (x >= 0 ? `+${n(x, d)}` : n(x, d));

export function eseguiSfide(scala = 1): { tabelle: string; csv: Record<string, string> } {
  const out: string[] = [];
  const file: Record<string, string> = {};
  const uso = (ipotesi: IpotesiSfide, regole: RegoleSfide = SFIDE_V5): ConSfide => ({ regole, ipotesi });
  const scenari: { nome: string; sfide: ConSfide }[] = [
    { nome: "Senza sfide", sfide: undefined },
    { nome: SFIDE_POCHE.nome, sfide: uso(SFIDE_POCHE) },
    { nome: SFIDE_BASE.nome, sfide: uso(SFIDE_BASE) },
    { nome: SFIDE_TANTE.nome, sfide: uso(SFIDE_TANTE) },
  ];
  const corse = new Map<string, Map<string, Stagione[]>>();
  for (const c of CITTA) {
    const m = new Map<string, Stagione[]>();
    for (const sc of scenari) m.set(sc.nome, stagioni(c, sc.sfide, undefined, scala));
    corse.set(c.nome, m);
  }
  const di = (c: Citta, nome: string) => corse.get(c.nome)!.get(nome)!;
  const riassunti = new Map<string, Riassunto>();
  for (const c of CITTA) for (const sc of scenari) riassunti.set(`${c.nome}|${sc.nome}`, riassunto(di(c, sc.nome)));
  const r = (c: Citta, nome: string) => riassunti.get(`${c.nome}|${nome}`)!;

  // ── A. Quadro
  out.push(`## A. Quadro delle sfide (${SFIDE_BASE.nome.toLowerCase()})\n`);
  out.push(tabella(
    ["Città", "Atleti che fanno almeno una sfida", "Sfide in un anno", "Persone a sfida (media)", "2–4 persone", "5–9", "10 o più", "Sfide a testa (chi ne fa)", "Aperte alla città", "Scelte con rating", "Hanno mosso il rating", "nei primi 3 mesi", "negli ultimi 3 mesi", "Sfide con rating a testa (chi ne ha almeno una)"],
    CITTA.map((c) => {
      const st = di(c, SFIDE_BASE.nome);
      const tutti = st.flatMap((s) => s.atleti.filter((a) => !a.coorte));
      const sf = st.flatMap((s) => s.sfide.filter((x) => !x.furbi));
      const quota = (v: typeof sf) => (v.length ? v.filter((x) => x.conRating).length / v.length : NaN);
      const conR = tutti.filter((a) => a.sfideConRating > 0);
      const grand = (da: number, a: number) => pc(sf.filter((x) => x.partecipanti >= da && x.partecipanti <= a).length / sf.length);
      return [c.nome, pc(tutti.filter((a) => a.sfide > 0).length / tutti.length), n(sf.length / st.length), n(media(sf.map((x) => x.partecipanti)), 1), grand(2, 4), grand(5, 9), grand(10, 99),
        n(media(tutti.filter((a) => a.sfide > 0).map((a) => a.sfide)), 1), pc(sf.filter((x) => x.aperta).length / sf.length), pc(sf.filter((x) => x.conRatingScelto).length / sf.length),
        pc(quota(sf)), pc(quota(sf.filter((x) => x.mese < 3))), pc(quota(sf.filter((x) => x.mese >= 9))), conR.length ? n(media(conR.map((a) => a.sfideConRating)), 1) : "–"];
    }),
  ));
  {
    const st = di(CITTA[2]!, SFIDE_BASE.nome);
    const sf = st.flatMap((s) => s.sfide.filter((x) => !x.furbi && x.conRatingScelto));
    const nonMuove = sf.filter((x) => !x.conRating);
    const ps = st.flatMap((s) => s.partecipazioniSfide);
    const mosse = ps.filter((p) => p.conRating);
    const gare = st.flatMap((s) => s.partecipazioni.filter((p) => p.conRating && (p.esito === "finished" || p.esito === "dnf")));
    out.push(`\nCittà da 1.000: delle sfide scelte con rating, ${pc(nonMuove.length / sf.length)} non muovono il rating perché ci sono meno di ${SFIDE_V5.min_classified} persone con una gara PEAQ finita (persone con una gara PEAQ in queste sfide: mediana ${n(percentile(nonMuove.map((x) => x.conGaraPeaq), 0.5))}). ` +
      `Chi aveva già fatto ${SFIDE_V5.rated_per_month} sfide con rating nel mese e resta fermo: ${pc(ps.filter((p) => p.fermo).length / Math.max(1, ps.filter((p) => p.fermo).length + mosse.length), 1)} delle volte. ` +
      `Variazione tipica del rating in una sfida che lo muove: ±${n(media(mosse.map((p) => Math.abs(p.grezzo))), 1)} punti (in una gara PEAQ: ±${n(media(gare.map((p) => Math.abs(p.grezzo))), 1)}).`);
  }

  // ── B. La classifica
  out.push("\n## B. La classifica: con le sfide è più giusta?\n");
  const righeScenari: (string | number)[][] = [];
  for (const c of CITTA) {
    out.push(`\n**${c.nome}**\n`);
    out.push(tabella(
      ["Stagione", "Sfide in un anno", "Che muovono il rating", "Ordine giusto a fine anno", "Distanza dal rating giusto (punti)", "Rating medio in un anno", "di cui con le sfide", "Promozioni ogni 100 (con le sfide)", "Su e giù ogni 100", "In Vetta o PEAQ", "Fermi sul pavimento"],
      scenari.map((sc) => {
        const x = r(c, sc.nome);
        righeScenari.push([c.nome, sc.nome, +x.sfideAnno.toFixed(0), +x.quotaMuove.toFixed(3), +x.ordineFine.toFixed(3), +x.distanza.toFixed(1), +x.inflazione.toFixed(1), +x.dalleSfide.toFixed(1), +x.promozioni.toFixed(1), +x.promozioniSfide.toFixed(1), +x.suEGiu.toFixed(1), +x.vettaPeaq.toFixed(3), +x.pavimento.toFixed(3),
          +x.xpGare.toFixed(0), +x.xpSfide.toFixed(0), +x.tappa3.toFixed(3), +x.tappa5.toFixed(3), +x.tappa8.toFixed(3), +x.maglie.toFixed(2), +x.primaMeta.toFixed(3), +x.persa.toFixed(4), +x.metaRicevute.toFixed(1), +x.gratisRicevute.toFixed(2), +x.soloSfideTappa2.toFixed(3)]);
        return [sc.nome, n(x.sfideAnno), sc.sfide ? pc(x.quotaMuove) : "–", n(x.ordineFine, 3), n(x.distanza), segno(x.inflazione), sc.sfide ? segno(x.dalleSfide) : "–", `${n(x.promozioni)} (${n(x.promozioniSfide)})`, n(x.suEGiu, 1), pc(x.vettaPeaq, 1), pc(x.pavimento, 1)];
      }),
    ));
  }
  // Gli stessi atleti, senza e con le sfide (stessa fortuna): chi fa sfide con rating finisce più vicino al giusto?
  out.push("\n**Gli stessi atleti senza e con le sfide** (uso medio): distanza dal rating giusto a fine anno, in punti\n");
  const fasce: [string, number, number][] = [["Nessuna sfida con rating", 0, 0], ["1–4 sfide con rating", 1, 4], ["5–9", 5, 9], ["10 o più", 10, 999]];
  out.push(tabella(["Città", ...fasce.map((f) => f[0])],
    CITTA.map((c) => {
      const senza = di(c, "Senza sfide");
      const con = di(c, SFIDE_BASE.nome);
      const coppie: { k: number; prima: number; dopo: number }[] = [];
      con.forEach((s, i) => {
        const prima = new Map(attivi(senza[i]!).map((a) => [a.id, distanzaFinale(a)]));
        for (const a of attivi(s)) {
          const p = prima.get(a.id);
          if (p !== undefined) coppie.push({ k: a.sfideConRating, prima: p, dopo: distanzaFinale(a) });
        }
      });
      return [c.nome, ...fasce.map(([, da, a]) => {
        const v = coppie.filter((x) => x.k >= da && x.k <= a);
        return v.length >= 10 ? `${n(media(v.map((x) => x.prima)))} → ${n(media(v.map((x) => x.dopo)))} (${n(v.length / con.length)} atleti)` : "–";
      })];
    })));

  // ── C. XP, Tappe e premi
  out.push("\n## C. XP, Tappe e premi\n");
  out.push("Atleti che nell'anno hanno fatto almeno una gara o una sfida. Prezzo ipotizzato di una gara: " + n(PREZZO_EURO) + " €.\n");
  for (const c of CITTA) {
    out.push(`\n**${c.nome}**\n`);
    out.push(tabella(
      ["Stagione", "XP dalle gare", "XP dalle sfide", "Tappa 3 o più", "Tappa 5 o più", "Tappa 8 o più", "Maglie (Tappa 10) ogni 100", "Prima gara a metà prezzo", "Metà prezzo ricevute ogni 100", "Gare gratis ogni 100", "Incasso perso", "Alla Tappa 2 senza una gara PEAQ"],
      scenari.map((sc) => {
        const x = r(c, sc.nome);
        return [sc.nome, n(x.xpGare), n(x.xpSfide), pc(x.tappa3), pc(x.tappa5), pc(x.tappa8, 1), n(x.maglie, 1), pc(x.primaMeta, 1), n(x.metaRicevute), n(x.gratisRicevute, 1), pc(x.persa, 1), pc(x.soloSfideTappa2, 1)];
      }),
    ));
  }
  file["sfide-scenari.csv"] = csv(["citta", "stagione", "sfide_anno", "quota_sfide_con_rating", "ordine_giusto", "distanza_punti", "rating_medio_variazione", "di_cui_sfide", "promozioni_ogni_100", "promozioni_sfide_ogni_100", "su_e_giu_ogni_100", "quota_vetta_peaq", "quota_pavimento",
    "xp_gare", "xp_sfide", "quota_tappa3", "quota_tappa5", "quota_tappa8", "maglie_ogni_100", "quota_prima_gara_meta_prezzo", "incasso_perso", "meta_prezzo_ogni_100", "gratis_ogni_100", "quota_tappa2_senza_gare"], righeScenari);

  // ── D. Varianti dei numeri
  out.push("\n## D. Varianti dei numeri delle sfide (uso medio)\n");
  const varianti: { nome: string; regole: RegoleSfide; ipotesi?: IpotesiSfide }[] = [
    { nome: "Proposta: K 30, minimo 5, 2 con rating e 4 con XP al mese, 50 XP", regole: SFIDE_V5 },
    { nome: "K 20", regole: { ...SFIDE_V5, k: 20 } },
    { nome: "K 45", regole: { ...SFIDE_V5, k: 45 } },
    { nome: "K 60 (come una gara PEAQ)", regole: { ...SFIDE_V5, k: 60 } },
    { nome: "Minimo 4 con una gara PEAQ", regole: { ...SFIDE_V5, min_classified: 4, min_places_rated: 4 } },
    { nome: "Minimo 3 con una gara PEAQ", regole: { ...SFIDE_V5, min_classified: 3, min_places_rated: 3 } },
    { nome: "1 sfida con rating al mese", regole: { ...SFIDE_V5, rated_per_month: 1 } },
    { nome: "4 sfide con rating al mese", regole: { ...SFIDE_V5, rated_per_month: 4 } },
    { nome: "25 XP a sfida", regole: { ...SFIDE_V5, xp_finished: 25 } },
    { nome: "XP solo per 2 sfide al mese", regole: { ...SFIDE_V5, xp_per_month: 2 } },
    { nome: "Le sfide con rating contano tra le prime gare (K doppio e +5 anche nelle sfide)", regole: { ...SFIDE_V5, count_as_race: true } },
    { nome: "Senza pavimento nelle sfide", regole: { ...SFIDE_V5, floor: false } },
    ...LIMITI.map((l) => ({ nome: `Idea nuova: le sfide spostano il rating al massimo di ${l.nome}`, regole: l.regole })),
    { nome: "Decise il 15 dicembre: ±50 tra una gara PEAQ e l'altra, XP per 2 sfide al mese", regole: SFIDE_DECISE },
    { nome: "Idea nuova: XP solo con almeno 3 arrivati", regole: { ...SFIDE_V5, xp_min_finished: 3 } },
    { nome: "(ipotesi) " + SFIDE_PICCOLE.nome.toLowerCase(), regole: SFIDE_V5, ipotesi: SFIDE_PICCOLE },
    { nome: "(ipotesi) " + SFIDE_GRANDI.nome.toLowerCase(), regole: SFIDE_V5, ipotesi: SFIDE_GRANDI },
    { nome: "(ipotesi) giri di forza più simile", regole: SFIDE_V5, ipotesi: { ...SFIDE_BASE, mescolanza: 0.08 } },
    { nome: "(ipotesi) nessuna sfida aperta alla città", regole: SFIDE_V5, ipotesi: { ...SFIDE_BASE, quotaAperte: 0 } },
  ];
  const righeVar: (string | number)[][] = [];
  for (const c of [CITTA[1]!, CITTA[2]!]) {
    out.push(`\n**${c.nome}**\n`);
    const senza = r(c, "Senza sfide");
    out.push(tabella(
      ["Variante", "Sfide che muovono il rating", "Ordine giusto", "Distanza dal giusto", "Rating medio in un anno", "Su e giù ogni 100", "XP dalle sfide a testa", "Tappa 5 o più", "Incasso perso"],
      [["Senza sfide", "–", n(senza.ordineFine, 3), n(senza.distanza), segno(senza.inflazione), n(senza.suEGiu, 1), "0", pc(senza.tappa5), pc(senza.persa, 1)],
        ...varianti.map((v) => {
          const x = v.regole === SFIDE_V5 && !v.ipotesi ? r(c, SFIDE_BASE.nome) : riassunto(stagioni(c, uso(v.ipotesi ?? SFIDE_BASE, v.regole), undefined, scala));
          righeVar.push([c.nome, v.nome, +x.quotaMuove.toFixed(3), +x.ordineFine.toFixed(3), +x.distanza.toFixed(1), +x.inflazione.toFixed(1), +x.suEGiu.toFixed(1), +x.xpSfide.toFixed(0), +x.tappa5.toFixed(3), +x.persa.toFixed(4)]);
          return [v.nome, pc(x.quotaMuove), n(x.ordineFine, 3), n(x.distanza), segno(x.inflazione), n(x.suEGiu, 1), n(x.xpSfide), pc(x.tappa5), pc(x.persa, 1)];
        })],
    ));
  }
  file["sfide-varianti.csv"] = csv(["citta", "variante", "quota_sfide_con_rating", "ordine_giusto", "distanza_punti", "rating_medio_variazione", "su_e_giu_ogni_100", "xp_sfide", "quota_tappa5", "incasso_perso"], righeVar);

  // ── E. Furbi
  const grande = CITTA[2]!;
  out.push(`\n## E. Conviene barare con le sfide? (${grande.nome})\n`);
  out.push("\n**Cinque amici d'accordo**: 10 gruppi di 5 amici di forza simile (45'–47' sui 10 km, partono intorno a 430, in Passo), ognuno con una gara PEAQ finita. Ogni due settimane fanno una sfida con rating tra loro e lasciano vincere sempre lo stesso.\n");
  const accordo: { nome: string; tipo: Furbi["tipo"]; gareAnno: number; regole: RegoleSfide }[] = [
    { nome: "Corrono davvero (per confronto)", tipo: "amici_onesti", gareAnno: 0, regole: SFIDE_V5 },
    { nome: "D'accordo, nessuna gara PEAQ nell'anno", tipo: "amici_d_accordo", gareAnno: 0, regole: SFIDE_V5 },
    { nome: "D'accordo, e corrono anche 8 gare PEAQ l'anno", tipo: "amici_d_accordo", gareAnno: 8, regole: SFIDE_V5 },
    { nome: "D'accordo, con K 20", tipo: "amici_d_accordo", gareAnno: 0, regole: { ...SFIDE_V5, k: 20 } },
    { nome: "D'accordo, con 1 sfida con rating al mese", tipo: "amici_d_accordo", gareAnno: 0, regole: { ...SFIDE_V5, rated_per_month: 1 } },
    { nome: "D'accordo, senza pavimento nelle sfide", tipo: "amici_d_accordo", gareAnno: 0, regole: { ...SFIDE_V5, floor: false } },
    ...LIMITI.flatMap((l) => [
      { nome: `Idea «${l.nome}», nessuna gara PEAQ`, tipo: "amici_d_accordo" as const, gareAnno: 0, regole: l.regole },
      { nome: `Idea «${l.nome}», e 8 gare PEAQ l'anno`, tipo: "amici_d_accordo" as const, gareAnno: 8, regole: l.regole },
    ]),
  ];
  const righeFurbi: (string | number)[][] = [];
  out.push(tabella(
    ["Caso", "Rating di chi vince: all'inizio", "dopo 6 mesi", "dopo 12 mesi", "Gli altri 4: variazione in un anno", "Lega di chi vince a fine anno", "Nella classifica della città: sopra di lui"],
    accordo.map((caso) => {
      const st = stagioni(grande, uso(SFIDE_BASE, caso.regole), { tipo: caso.tipo, gruppi: 10, gareAnno: caso.gareAnno, tempo: [45, 47] }, scala);
      const primi = st.map((s) => s.atleti.filter((a) => a.coorte && a.id % 10 === 0));
      const altri = st.flatMap((s) => s.atleti.filter((a) => a.coorte && a.id % 10 !== 0));
      const p = primi.flat();
      const sopra = st.flatMap((s, i) => {
        const classifica = attivi(s).map((a) => a.stato.rating);
        return primi[i]!.map((a) => classifica.filter((x) => x > a.stato.rating).length / classifica.length);
      });
      const lega = LEGHE.map((l) => [l, p.filter((a) => a.stato.lega === l).length] as const).sort((a, b) => b[1] - a[1])[0]![0];
      const rr = [media(p.map((a) => a.storicoRating[0]!)), media(p.map((a) => a.storicoRating[6]!)), media(p.map((a) => a.stato.rating)), media(altri.map((a) => a.stato.rating - a.storicoRating[0]!)), media(sopra)];
      righeFurbi.push([caso.nome, ...rr.map((x) => +x.toFixed(3)), NOMI_LEGA[lega]]);
      return [caso.nome, n(rr[0]!), n(rr[1]!), n(rr[2]!), segno(rr[3]!, 0), NOMI_LEGA[lega], pc(rr[4]!)];
    }),
  ));

  out.push("\n**Coppie che fanno amichevoli finte per gli XP**: 20 coppie (50'–60' sui 10 km) che corrono 2 gare PEAQ l'anno e ogni settimana segnano un'amichevole tra loro.\n");
  const coppie: { nome: string; tipo: Furbi["tipo"]; regole: RegoleSfide }[] = [
    { nome: "Senza sfide", tipo: "coppia_senza_sfide", regole: SFIDE_V5 },
    { nome: "Un'amichevole finta a settimana", tipo: "coppia_xp", regole: SFIDE_V5 },
    { nome: "… con 25 XP a sfida", tipo: "coppia_xp", regole: { ...SFIDE_V5, xp_finished: 25 } },
    { nome: "… con XP solo per 2 sfide al mese", tipo: "coppia_xp", regole: { ...SFIDE_V5, xp_per_month: 2 } },
    { nome: "… con l'idea «XP solo con almeno 3 arrivati»", tipo: "coppia_xp", regole: { ...SFIDE_V5, xp_min_finished: 3 } },
  ];
  out.push(tabella(
    ["Caso", "XP in un anno", "di cui dalle sfide", "Tappa a fine anno (mediana)", "Metà prezzo ricevute (a testa)", "Gare gratis ricevute", "Sconto avuto a testa"],
    coppie.map((caso) => {
      const st = stagioni(grande, uso(SFIDE_BASE, caso.regole), { tipo: caso.tipo, gruppi: 20, gareAnno: 2, tempo: [50, 60] }, scala);
      const co = st.flatMap((s) => s.atleti.filter((a) => a.coorte));
      const sconto = st.map((s) => {
        const ids = new Set(s.atleti.filter((a) => a.coorte).map((a) => a.id));
        return somma(s.partecipazioni.filter((p) => ids.has(p.atleta)).map((p) => 1 - p.pagato));
      });
      const tappe = co.map((a) => Math.max(1, ...Object.keys(a.gareAllaTappa).map(Number)));
      const rr = [media(co.map((a) => a.stato.xp)), media(co.map((a) => a.xpSfide)), percentile(tappe, 0.5), media(co.map((a) => a.creditiRicevuti.meta_prezzo)), media(co.map((a) => a.creditiRicevuti.gratis)), (somma(sconto) * PREZZO_EURO) / co.length];
      righeFurbi.push([caso.nome, ...rr.map((x) => +x.toFixed(3))]);
      return [caso.nome, n(rr[0]!), n(rr[1]!), n(rr[2]!), n(rr[3]!, 2), n(rr[4]!, 2), `${n(rr[5]!, 2)} €`];
    }),
  ));
  file["sfide-furbi.csv"] = csv(["caso", "valore_1", "valore_2", "valore_3", "valore_4", "valore_5", "valore_6"], righeFurbi);

  // ── F. I limiti toccano anche gli onesti?
  out.push(`\n## F. I limiti contro gli amici d'accordo: quanti atleti onesti toccano (${grande.nome})\n`);
  out.push("\nChi fa sfide con rating e almeno una volta si vede tagliare i punti dal limite, e quanti punti delle sfide il limite toglie in tutto. Sul primo anno e sui primi 3 anni (3 anni: un terzo delle repliche).\n");
  const righeLimiti: (string | number)[][] = [];
  const toccati = (ip: IpotesiSfide, regole: RegoleSfide, anni: number) => {
    const repliche = Math.max(1, Math.round((grande.repliche * scala) / anni));
    let chi = 0;
    let colpiti = 0;
    let punti = 0;
    let tolti = 0;
    for (let r = 0; r < repliche; r++) {
      const s = simulaStagione({ seme: SEME + r * 7919, atleti: grande.atleti, giornate: grande.giornate * anni, anni, regole: REGOLE_V4, ipotesi: IPOTESI_V4, sfide: { regole, ipotesi: ip } });
      const per = new Map<number, boolean>();
      for (const x of s.partecipazioniSfide) {
        if (!x.conRating) continue;
        per.set(x.atleta, (per.get(x.atleta) ?? false) || x.tagliatiDalLimite !== 0);
        punti += Math.abs(x.grezzo);
        tolti += Math.abs(x.tagliatiDalLimite);
      }
      chi += per.size;
      colpiti += [...per.values()].filter(Boolean).length;
    }
    return [colpiti / Math.max(1, chi), tolti / Math.max(1, punti)] as const;
  };
  out.push(tabella(
    ["Limite", "Uso medio, 1 anno", "Uso medio, 3 anni", "Tante sfide, 1 anno", "Tante sfide, 3 anni"],
    LIMITI.map((l) => {
      const v = [toccati(SFIDE_BASE, l.regole, 1), toccati(SFIDE_BASE, l.regole, 3), toccati(SFIDE_TANTE, l.regole, 1), toccati(SFIDE_TANTE, l.regole, 3)];
      righeLimiti.push([l.nome, ...v.flatMap(([a, b]) => [+a.toFixed(4), +b.toFixed(4)])]);
      return [l.nome, ...v.map(([a, b]) => `${pc(a, 1)} (punti tolti ${pc(b, 1)})`)];
    }),
  ));
  file["sfide-limiti.csv"] = csv(["limite", "medio_1_toccati", "medio_1_punti_tolti", "medio_3_toccati", "medio_3_punti_tolti", "tante_1_toccati", "tante_1_punti_tolti", "tante_3_toccati", "tante_3_punti_tolti"], righeLimiti);

  return { tabelle: out.join("\n") + "\n", csv: file };
}
