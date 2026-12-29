/**
 * Una stagione di gare finte in una città: crea gli atleti, li iscrive alle gare, li fa correre e applica il motore.
 * Tutto quello che riguarda il comportamento viene da ipotesi.ts; tutto quello che riguarda il punteggio da motore.ts.
 */
import { casuale, normale, USO } from "./casuale";
import type { Ipotesi, IpotesiSfide } from "./ipotesi";
import { calcolaGruppo, calcolaSfida, statoIniziale, tappaPerXp, type Dichiarazione, type Esito, type StatoAtleta, type Voce, type VoceSfida } from "./motore";
import { CREDITI_DELLE_TAPPE, LEGHE, type Lega, type Regole, type RegoleSfide } from "./regole";

/**
 * Partenze piccole unite con la regola della versione 4 (docs/sql/29, proposta nel pannello «Partenze»): una partenza
 * con meno di `sotto` iscritti si unisce alla lega più vicina che ha una partenza; a parità di distanza, quella sopra.
 * Si parte dalla più bassa e si ripete finché nessuna è sotto, o resta una partenza sola. I gruppi sono in ordine di lega.
 */
export function unisciAllaPiuVicina<T>(gruppi: { leghe: Lega[]; iscritti: T[] }[], sotto: number): { leghe: Lega[]; iscritti: T[] }[] {
  const g = gruppi.map((x) => ({ leghe: [...x.leghe], iscritti: [...x.iscritti] }));
  const pos = (l: Lega) => LEGHE.indexOf(l);
  for (;;) {
    if (g.length < 2) return g;
    const i = g.findIndex((x) => x.iscritti.length < sotto);
    if (i < 0) return g;
    const sotto_ = i > 0 ? pos(g[i]!.leghe[0]!) - pos(g[i - 1]!.leghe[g[i - 1]!.leghe.length - 1]!) : Infinity;
    const sopra = i < g.length - 1 ? pos(g[i + 1]!.leghe[0]!) - pos(g[i]!.leghe[g[i]!.leghe.length - 1]!) : Infinity;
    const j = sopra <= sotto_ ? i + 1 : i - 1;
    const [a, b] = [Math.min(i, j), Math.max(i, j)];
    g.splice(a, 2, { leghe: [...g[a]!.leghe, ...g[b]!.leghe], iscritti: [...g[a]!.iscritti, ...g[b]!.iscritti] });
  }
}

export type GruppoDichiarazione = "giusto" | "piu_lento" | "piu_veloce" | "non_lo_so" | "salta";
/** Comportamenti «furbi» provati su un piccolo gruppo di atleti forti. */
export type Strategia = "onesto" | "dichiara_lento" | "si_ritira" | "lento_e_si_ritira" | "sceglie_le_gare";

export interface Atleta {
  id: number;
  /** Forza vera: minuti sui 10 km. */
  tempoVero: number;
  dichiarazione: Dichiarazione;
  gruppo: GruppoDichiarazione;
  tipo: string;
  gareAnno: number;
  strategia: Strategia;
  coorte: boolean;
  stato: StatoAtleta;
  crediti: { tipo: "meta_prezzo" | "gratis"; scade: number }[];
  // ── diario della stagione
  /** Rating e lega all'inizio e alla fine di ogni mese (13 valori). */
  storicoRating: number[];
  storicoLega: Lega[];
  /** Distanza dal rating «giusto» prima della gara numero n + 1 (indice n = gare con rating già fatte); l'ultimo valore è a fine stagione. */
  errori: number[];
  iscrizioni: number;
  /** Gare in cui è partito (arrivato o ritirato). */
  gare: number;
  podi: number;
  vittorie: number;
  promozioni: number;
  retrocessioni: number;
  ritiri: number;
  /** Numero di gare fatte quando ha raggiunto ogni Tappa. */
  gareAllaTappa: Record<number, number>;
  creditiRicevuti: { meta_prezzo: number; gratis: number };
  creditiUsati: { meta_prezzo: number; gratis: number };
  ratingMassimo: number;
  /** Giornata dell'ultima gara corsa (−1 = mai). */
  ultimaGara: number;
  // ── sfide tra atleti (solo se la stagione ha le sfide)
  /** Giro di amici (0 = nessuno; negativo = un gruppo di furbi). */
  giro: number;
  /** Sfide che vorrebbe fare in un anno (0 = non le fa), e quante di queste cerca da solo (sfide aperte della città). */
  sfideAnno: number;
  sfideDaSolo: number;
  /** Rating dopo l'ultima gara PEAQ corsa (o alla registrazione): serve solo per il limite `band` delle sfide (idea non decisa). */
  ancora: number;
  /** Punti presi (o persi) con le sfide, in tutto: serve solo per il limite `cap_total` (idea non decisa). */
  contributoSfide: number;
  ruoloSfide: RuoloSfide;
  /** Sfide fatte (con il check-in), sfide che hanno mosso il suo rating, XP presi con le sfide. */
  sfide: number;
  sfideConRating: number;
  xpSfide: number;
  promozioniSfide: number;
  retrocessioniSfide: number;
  /** Contatori del mese in corso, per i limiti: sfide con rating e sfide che hanno dato XP. */
  meseSfide: number;
  conRatingNelMese: number;
  xpNelMese: number;
}

/** Ruolo nelle sfide: «normale», oppure i furbi provati (amici d'accordo per far salire uno, coppie per gli XP). */
export type RuoloSfide = "normale" | "pompato" | "aiutante" | "onesto" | "coppia_xp";

/** Una sfida fatta (almeno 2 persone al check-in). */
export interface SfidaSimulata {
  settimana: number;
  mese: number;
  aperta: boolean;
  /** Chi l'ha creata l'ha voluta con rating. */
  conRatingScelto: boolean;
  /** Ha mosso il rating di almeno un atleta. */
  conRating: boolean;
  partecipanti: number;
  /** Partecipanti con almeno una gara PEAQ finita. */
  conGaraPeaq: number;
  furbi: boolean;
}

export interface PartecipazioneSfida {
  atleta: number;
  settimana: number;
  conRatingScelto: boolean;
  conRating: boolean;
  /** Aveva una gara PEAQ ma aveva già fatto le sfide con rating del mese. */
  fermo: boolean;
  variazione: number;
  grezzo: number;
  benvenuto: number;
  /** Punti tolti (o ridati) dai limiti «band» e «cap_total» (idee non decise). */
  tagliatiDalLimite: number;
  ridatiDalPavimento: number;
  xp: number;
  promosso: boolean;
  retrocesso: boolean;
}

export interface Partecipazione {
  atleta: number;
  giornata: number;
  lega: Lega;
  esito: Esito;
  posto: number | null;
  classificati: number;
  conRating: boolean;
  gareConRatingPrima: number;
  variazione: number;
  grezzo: number;
  benvenuto: number;
  ridatiDalPavimento: number;
  xp: number;
  promosso: boolean;
  retrocesso: boolean;
  /** Quota del prezzo pagata: 1, 0,5 (metà prezzo) o 0 (gara gratis). */
  pagato: number;
}

export interface Partenza {
  giornata: number;
  leghe: Lega[];
  iscritti: number;
  classificati: number;
  conRating: boolean;
  /** Differenza in minuti sui 10 km tra il 10% più veloce e il 10% più lento di chi è partito: quanto è «giusta» la gara. */
  distaccoMinuti: number | null;
}

export interface Stagione {
  atleti: Atleta[];
  partecipazioni: Partecipazione[];
  partenze: Partenza[];
  rimastiFuori: number;
  giornate: number;
  sfide: SfidaSimulata[];
  partecipazioniSfide: PartecipazioneSfida[];
}

export interface Parametri {
  seme: number;
  atleti: number;
  giornate: number;
  regole: Regole;
  ipotesi: Ipotesi;
  /** Durata in anni (se manca: 1). Le fotografie restano 13: una ogni dodicesimo della durata. */
  anni?: number;
  /** Gruppo di atleti forti aggiunti alla città per provare un comportamento. */
  coorte?: { numero: number; strategia: Strategia; gareAnno: number; tempo: [number, number] };
  /** Sfide tra atleti: le regole (proposta del 15 dicembre) e le ipotesi su chi le fa. Senza, la stagione è solo di gare. */
  sfide?: { regole: RegoleSfide; ipotesi: IpotesiSfide };
  /**
   * Furbi delle sfide, aggiunti alla città e tenuti fuori dalle misure generali:
   * «amici_d_accordo» = gruppi di 5 amici con una gara PEAQ finita che ogni due settimane fanno una sfida con rating tra loro
   * e lasciano vincere sempre lo stesso; «amici_onesti» = lo stesso gruppo che corre davvero (per confronto);
   * «coppia_xp» = coppie che ogni settimana fanno un'amichevole finta per gli XP; «coppia_senza_sfide» = le stesse coppie senza sfide.
   */
  furbiSfide?: { tipo: "amici_d_accordo" | "amici_onesti" | "coppia_xp" | "coppia_senza_sfide"; gruppi: number; gareAnno: number; tempo: [number, number] };
}

const MESI = 12;

function nuovoAtleta(id: number, tempoVero: number, dichiarazione: Dichiarazione, gruppo: GruppoDichiarazione, tipo: string, gareAnno: number, regole: Regole): Atleta {
  const stato = statoIniziale("run", dichiarazione, regole);
  return {
    id, tempoVero, dichiarazione, gruppo, tipo, gareAnno, strategia: "onesto", coorte: false, stato, crediti: [],
    storicoRating: [stato.rating], storicoLega: [stato.lega], errori: [],
    iscrizioni: 0, gare: 0, podi: 0, vittorie: 0, promozioni: 0, retrocessioni: 0, ritiri: 0,
    gareAllaTappa: {}, creditiRicevuti: { meta_prezzo: 0, gratis: 0 }, creditiUsati: { meta_prezzo: 0, gratis: 0 }, ratingMassimo: stato.rating, ultimaGara: -1,
    giro: 0, sfideAnno: 0, sfideDaSolo: 0, ancora: stato.rating, contributoSfide: 0, ruoloSfide: "normale", sfide: 0, sfideConRating: 0, xpSfide: 0, promozioniSfide: 0, retrocessioniSfide: 0,
    meseSfide: -1, conRatingNelMese: 0, xpNelMese: 0,
  };
}

const tempoIn = (minuti10k: number, distanza: 5 | 10, regole: Regole): Dichiarazione => ({
  tempoSecondi: Math.round((minuti10k * 60) / (distanza === 5 ? regole.start.run.factor_5k : 1)),
  distanzaKm: distanza,
});

/** Crea gli atleti di una città: forza vera, cosa dichiarano, quanto spesso corrono. */
export function creaAtleti(p: Parametri): Atleta[] {
  const { seme, ipotesi: ip, regole } = p;
  const atleti: Atleta[] = [];
  for (let id = 1; id <= p.atleti; id++) {
    const grezzo = Math.exp(Math.log(ip.tempoMediano10k) + ip.dispersioneTempo * normale(seme, USO.forza, id));
    const tempoVero = Math.min(Math.max(grezzo, ip.tempoMinimo), ip.tempoMassimo);

    let dichiarazione: Dichiarazione = {};
    let gruppo: GruppoDichiarazione = "salta";
    const quota = ip.conosceIlTempo.find((f) => tempoVero < f.finoA)?.quota ?? 0;
    if (casuale(seme, USO.conosce, id) < quota) {
      const u = casuale(seme, USO.tipoErrore, id);
      const v = casuale(seme, USO.errore, id);
      let rapporto: number;
      if (u < ip.quotaMoltoLenti) rapporto = ip.moltoLenti[0] + v * (ip.moltoLenti[1] - ip.moltoLenti[0]);
      else if (u < ip.quotaMoltoLenti + ip.quotaMoltoVeloci) rapporto = ip.moltoVeloci[0] + v * (ip.moltoVeloci[1] - ip.moltoVeloci[0]);
      else rapporto = Math.exp(ip.spintaDichiarazione + ip.erroreDichiarazione * normale(seme, USO.errore, id));
      dichiarazione = tempoIn(tempoVero * rapporto, casuale(seme, USO.distanza, id) < 0.5 ? 5 : 10, regole);
      gruppo = rapporto > 1.05 ? "piu_lento" : rapporto < 0.95 ? "piu_veloce" : "giusto";
    } else if (casuale(seme, USO.nonLoSo, id) < ip.quotaNonLoSo) {
      const km = ip.kmSettimanaA38 * Math.exp(-(tempoVero - 38) / ip.kmSettimanaDecadimento) * Math.exp(ip.dispersioneKm * normale(seme, USO.km, id));
      const confini = regole.start.weekly.run.km;
      const fascia = 1 + confini.filter((c) => km >= c).length;
      dichiarazione = { fasciaSettimanale: Math.min(fascia, 4) as 1 | 2 | 3 | 4 };
      gruppo = "non_lo_so";
    }

    let u = casuale(seme, USO.frequenza, id);
    let tipo = ip.frequenza[ip.frequenza.length - 1]!;
    for (const f of ip.frequenza) {
      if (u < f.quota) { tipo = f; break; }
      u -= f.quota;
    }
    atleti.push(nuovoAtleta(id, tempoVero, dichiarazione, gruppo, tipo.nome, tipo.gareAnno, regole));
  }

  if (p.coorte) {
    const c = p.coorte;
    for (let i = 0; i < c.numero; i++) {
      const id = 1_000_000 + i;
      const tempoVero = c.tempo[0] + casuale(seme, USO.forza, id) * (c.tempo[1] - c.tempo[0]);
      const lento = c.strategia === "dichiara_lento" || c.strategia === "lento_e_si_ritira";
      // Chi dichiara lento apposta scrive 70' sui 10 km: parte da 150, in Valle.
      const a = nuovoAtleta(id, tempoVero, tempoIn(lento ? 70 : tempoVero, 10, regole), lento ? "piu_lento" : "giusto", "coorte", c.gareAnno, regole);
      a.strategia = c.strategia;
      a.coorte = true;
      atleti.push(a);
    }
  }

  if (p.sfide) {
    const is = p.sfide.ipotesi;
    const normali = atleti.filter((a) => !a.coorte);
    // Giri di amici: in fila per forza «disturbata» (tempi diversi ma un po' simili), poi a gruppi di grandezza a caso.
    const inFila = [...normali].sort(
      (x, y) => Math.log(x.tempoVero) + is.mescolanza * normale(seme, USO.giro, x.id) - (Math.log(y.tempoVero) + is.mescolanza * normale(seme, USO.giro, y.id)),
    );
    const attivo = new Map<number, boolean>();
    let numero = 0;
    for (let i = 0; i < inFila.length; ) {
      numero += 1;
      const grandezza = is.giro[0] + Math.floor(casuale(seme, USO.giro, numero, 999) * (is.giro[1] - is.giro[0] + 1));
      attivo.set(numero, casuale(seme, USO.giro, numero, 777) < is.quotaGiriAttivi);
      for (const a of inFila.slice(i, i + grandezza)) a.giro = numero;
      i += grandezza;
    }
    // Chi fa sfide (nei giri attivi di più) e quante ne vorrebbe fare.
    for (const a of normali) {
      const quota = Math.min(0.95, (is.quotaPerTipo[a.tipo] ?? 0) * (attivo.get(a.giro) ? is.fattoreAttivi : is.fattoreAltri));
      if (casuale(seme, USO.sfidaVoglia, a.id) >= quota) continue;
      let u = casuale(seme, USO.sfidaFrequenza, a.id);
      let f = is.frequenza[is.frequenza.length - 1]!;
      for (const x of is.frequenza) {
        if (u < x.quota) { f = x; break; }
        u -= x.quota;
      }
      a.sfideAnno = f.sfideAnno;
    }
  }

  if (p.furbiSfide) {
    const f = p.furbiSfide;
    const quanti = f.tipo === "coppia_xp" || f.tipo === "coppia_senza_sfide" ? 2 : 5;
    for (let g = 0; g < f.gruppi; g++) {
      for (let k = 0; k < quanti; k++) {
        const id = 2_000_000 + g * 10 + k;
        const tempoVero = f.tempo[0] + casuale(seme, USO.forza, id) * (f.tempo[1] - f.tempo[0]);
        const a = nuovoAtleta(id, tempoVero, tempoIn(tempoVero, 10, regole), "giusto", "furbi", f.gareAnno, regole);
        a.coorte = true;
        a.giro = -(g + 1);
        a.ruoloSfide = f.tipo === "coppia_xp" ? "coppia_xp" : f.tipo === "coppia_senza_sfide" ? "normale" : f.tipo === "amici_onesti" ? "onesto" : k === 0 ? "pompato" : "aiutante";
        // Gli amici hanno già finito una gara PEAQ (la pilota), senza che il rating si muovesse: così contano nelle sfide con rating.
        if (f.tipo === "amici_d_accordo" || f.tipo === "amici_onesti") a.stato = { ...a.stato, gareFinite: 1, gareConRating: 1 };
        atleti.push(a);
      }
    }
  }
  return atleti;
}

/** Rating «giusto» di ognuno: quello che avrebbe se la classifica fosse in ordine di forza vera (stessi rating, ridistribuiti). */
export function ratingGiusti(gruppo: Atleta[]): Map<number, number> {
  const ratings = gruppo.map((a) => a.stato.rating).sort((x, y) => y - x);
  const perForza = [...gruppo].sort((x, y) => x.tempoVero - y.tempoVero);
  return new Map(perForza.map((a, i) => [a.id, ratings[i]!]));
}

export function simulaStagione(p: Parametri): Stagione {
  const { seme, regole, ipotesi: ip, giornate } = p;
  const atleti = creaAtleti(p);
  const partecipazioni: Partecipazione[] = [];
  const partenze: Partenza[] = [];
  let rimastiFuori = 0;
  const anni = p.anni ?? 1;
  const giorniPerGiornata = (365 * anni) / giornate;

  const sfideFatte: SfidaSimulata[] = [];
  const partecipazioniSfide: PartecipazioneSfida[] = [];

  const giornataDiGara = (g: number) => {
    const oggi = g * giorniPerGiornata;

    // 1. Iscrizioni, divise per lega (si parte solo con la propria).
    const perLega = new Map<Lega, Atleta[]>();
    for (const a of atleti) {
      if (casuale(seme, USO.iscrizione, a.id, g) >= Math.min((a.gareAnno * anni) / giornate, 0.95)) continue;
      const lista = perLega.get(a.stato.lega) ?? [];
      lista.push(a);
      perLega.set(a.stato.lega, lista);
    }

    // 2. Partenze: una per lega; se l'ipotesi lo chiede, le leghe vicine con pochi iscritti partono insieme.
    let gruppi: { leghe: Lega[]; iscritti: Atleta[] }[] = [];
    let corrente: { leghe: Lega[]; iscritti: Atleta[] } | null = null;
    if (ip.unisciSotto !== null && ip.unisciRegola === "piu_vicina") {
      gruppi = unisciAllaPiuVicina(LEGHE.filter((l) => perLega.has(l)).map((l) => ({ leghe: [l], iscritti: perLega.get(l)! })), ip.unisciSotto);
    }
    for (const lega of ip.unisciRegola === "piu_vicina" && ip.unisciSotto !== null ? [] : LEGHE) {
      const lista = perLega.get(lega);
      if (!lista) continue;
      if (ip.unisciSotto === null) {
        gruppi.push({ leghe: [lega], iscritti: lista });
        continue;
      }
      corrente = corrente ? { leghe: [...corrente.leghe, lega], iscritti: [...corrente.iscritti, ...lista] } : { leghe: [lega], iscritti: lista };
      if (corrente.iscritti.length >= ip.unisciSotto) {
        gruppi.push(corrente);
        corrente = null;
      }
    }
    if (corrente) {
      const ultimo = gruppi.pop();
      gruppi.push(ultimo ? { leghe: [...ultimo.leghe, ...corrente.leghe], iscritti: [...ultimo.iscritti, ...corrente.iscritti] } : corrente);
    }
    // Posti limitati: entra chi arriva prima (ordine casuale); gli altri restano fuori.
    gruppi = gruppi.map((gr) => {
      if (gr.iscritti.length <= ip.postiPerPartenza) return gr;
      const ordinati = [...gr.iscritti].sort((x, y) => casuale(seme, USO.ordine, x.id, g) - casuale(seme, USO.ordine, y.id, g));
      rimastiFuori += ordinati.length - ip.postiPerPartenza;
      return { leghe: gr.leghe, iscritti: ordinati.slice(0, ip.postiPerPartenza) };
    });

    // 3. Chi parte davvero, chi si ritira, in che ordine arrivano.
    const gare = gruppi.map((gr) => {
      const perRating = [...gr.iscritti].sort((x, y) => y.stato.rating - x.stato.rating);
      const voci = gr.iscritti.map((a) => {
        a.iscrizioni += 1;
        // Crediti: la gara gratis si usa appena c'è, altrimenti la metà prezzo si applica da sola.
        a.crediti = a.crediti.filter((c) => c.scade > oggi);
        let pagato = 1;
        const gratis = a.crediti.findIndex((c) => c.tipo === "gratis");
        const meta = a.crediti.findIndex((c) => c.tipo === "meta_prezzo");
        if (gratis >= 0) { a.crediti.splice(gratis, 1); a.creditiUsati.gratis += 1; pagato = 0; }
        else if (meta >= 0) { a.crediti.splice(meta, 1); a.creditiUsati.meta_prezzo += 1; pagato = 0.5; }

        let esito: Esito = "finished";
        if (casuale(seme, USO.assente, a.id, g) < ip.quotaAssenti) esito = "dns";
        else if (casuale(seme, USO.ritirato, a.id, g) < ip.quotaRitirati) esito = "dnf";
        // Comportamenti furbi.
        if (a.strategia === "sceglie_le_gare" && perRating.indexOf(a) > 2) esito = "dns"; // guarda la griglia: parte solo se è tra i primi 3 rating
        if (esito === "finished" && (a.strategia === "si_ritira" || a.strategia === "lento_e_si_ritira")) {
          const sopra = LEGHE[LEGHE.indexOf(a.stato.lega) + 1];
          const k = a.stato.gareConRating < regole.rating.first_races ? regole.rating.k_first_races : regole.rating.k;
          // Se una vittoria lo farebbe salire di lega, si ritira apposta.
          if (sopra && a.stato.rating + k / 2 + regole.rating.welcome_points >= regole.leagues[sopra]) esito = "dnf";
        }
        const tempo = a.tempoVero * Math.exp(ip.rumoreDelGiorno * normale(seme, USO.prestazione, a.id, g));
        return { a, esito, tempo, pagato };
      });
      const arrivati = voci.filter((v) => v.esito === "finished").sort((x, y) => x.tempo - y.tempo);
      const posto = new Map(arrivati.map((v, i) => [v.a.id, i + 1]));
      return { gr, voci, posto };
    });

    // 4. Prima delle gare: quanto è lontano dal rating «giusto» chi sta per partire.
    const inGara = new Set(gare.flatMap((x) => x.voci.filter((v) => v.esito !== "dns").map((v) => v.a.id)));
    const giusti = ratingGiusti(atleti.filter((a) => a.stato.gareConRating > 0 || inGara.has(a.id)));
    for (const a of atleti) if (inGara.has(a.id)) a.errori[a.stato.gareConRating] = Math.abs(a.stato.rating - giusti.get(a.id)!);

    // 5. Il calcolo, gruppo per gruppo.
    for (const { gr, voci, posto } of gare) {
      const ingresso: Voce[] = voci.map((v) => {
        const voce: Voce = { id: v.a.id, esito: v.esito, stato: v.a.stato };
        if (v.esito === "finished") voce.posto = posto.get(v.a.id)!;
        if (v.esito === "dnf") voce.km = ip.kmGara / 2;
        return voce;
      });
      const esiti = calcolaGruppo(ingresso, { sport: "run", km: ip.kmGara }, regole);
      const partiti = voci.filter((v) => v.esito !== "dns").map((v) => v.a.tempoVero).sort((x, y) => x - y);
      partenze.push({
        giornata: g,
        leghe: gr.leghe,
        iscritti: voci.length,
        classificati: partiti.length,
        conRating: partiti.length >= regole.rating.min_classified,
        distaccoMinuti: partiti.length >= 5 ? partiti[Math.floor(partiti.length * 0.9)]! - partiti[Math.floor(partiti.length * 0.1)]! : null,
      });
      esiti.forEach((e, i) => {
        const { a, pagato } = voci[i]!;
        const tappaPrima = tappaPerXp(a.stato.xp, regole);
        partecipazioni.push({
          atleta: a.id, giornata: g, lega: e.legaPrima, esito: e.esito, posto: e.posto, classificati: e.classificati, conRating: e.conRating,
          gareConRatingPrima: a.stato.gareConRating, variazione: e.ratingDopo - e.ratingPrima, grezzo: e.grezzo, benvenuto: e.benvenuto,
          ridatiDalPavimento: e.ridatiDalPavimento, xp: e.xp, promosso: e.promosso, retrocesso: e.retrocesso, pagato,
        });
        a.stato = e.stato;
        if (e.esito === "dns" || e.esito === "dsq") return;
        a.ancora = a.stato.rating;
        a.gare += 1;
        a.ultimaGara = g;
        if (e.esito === "dnf") a.ritiri += 1;
        if (e.esito === "finished" && e.posto !== null && e.posto <= 3) a.podi += 1;
        if (e.esito === "finished" && e.posto === 1) a.vittorie += 1;
        if (e.promosso) a.promozioni += 1;
        if (e.retrocesso) a.retrocessioni += 1;
        a.ratingMassimo = Math.max(a.ratingMassimo, a.stato.rating);
        for (let t = tappaPrima + 1; t <= e.tappaDopo; t++) {
          a.gareAllaTappa[t] = a.gare;
          const premio = CREDITI_DELLE_TAPPE.find((c) => c.tappa === t);
          if (premio) {
            a.crediti.push({ tipo: premio.tipo, scade: oggi + 365 });
            a.creditiRicevuti[premio.tipo] += 1;
          }
        }
      });
    }

    // 6. Fotografia a fine mese.
    const mese = Math.floor(((g + 1) * MESI) / giornate);
    for (const a of atleti) {
      while (a.storicoRating.length <= mese) {
        a.storicoRating.push(a.stato.rating);
        a.storicoLega.push(a.stato.lega);
      }
    }
  };

  // ── Sfide tra atleti: una «settimana di sfide» ogni 7 giorni, a metà settimana, tra una giornata di gara e l'altra.
  const rs = p.sfide?.regole;
  const is = p.sfide?.ipotesi;
  const giri = new Map<number, Atleta[]>();
  for (const a of atleti) {
    if (a.giro === 0) continue;
    const lista = giri.get(a.giro) ?? [];
    lista.push(a);
    giri.set(a.giro, lista);
  }
  const attiviIn = (membri: Atleta[]) => membri.filter((a) => a.sfideAnno > 0 && a.ruoloSfide === "normale");
  // Ogni giro con almeno due persone che fanno sfide ne fa una con la frequenza di chi sta nel mezzo (la mediana);
  // ognuno viene con la sua voglia, se è libero. Il resto della voglia lo cerca da solo nelle sfide aperte della città.
  const frequenzaGiro = new Map<number, number>();
  if (is) {
    for (const [id, membri] of giri) {
      const att = attiviIn(membri);
      if (id < 0 || att.length < 2) continue;
      const v = att.map((a) => a.sfideAnno).sort((x, y) => x - y);
      const q = Math.min(0.9, v[Math.floor((v.length - 1) / 2)]! / 52);
      frequenzaGiro.set(id, q);
      for (const a of att) a.sfideDaSolo = Math.max(0, a.sfideAnno - 52 * q * Math.min(1, a.sfideAnno / 52 / q) * is.presenza);
    }
    for (const a of atleti) if (a.sfideAnno > 0 && a.ruoloSfide === "normale" && !frequenzaGiro.has(a.giro)) a.sfideDaSolo = a.sfideAnno;
  }
  const cercaDaSolo = atleti.filter((a) => a.sfideDaSolo > 0);

  const settimanaDiSfide = (w: number, giorno: number) => {
    if (!rs || !is) return;
    const mese = Math.floor(giorno / (365 / 12));
    for (const a of atleti) {
      if (a.meseSfide === mese) continue;
      a.meseSfide = mese;
      a.conRatingNelMese = 0;
      a.xpNelMese = 0;
    }
    type Bozza = { membri: Atleta[]; aperta: boolean; creatore: Atleta; chiave: number; furbi?: "accordo" | "onesti" | "xp" };
    const bozze: Bozza[] = [];

    // 0. I furbi: gli amici d'accordo (o onesti) ogni due settimane, le coppie per gli XP ogni settimana.
    for (const [id, membri] of giri) {
      if (id > 0) continue;
      const ruolo = membri[0]!.ruoloSfide;
      if (ruolo === "coppia_xp") bozze.push({ membri, aperta: false, creatore: membri[0]!, chiave: id, furbi: "xp" });
      else if ((ruolo === "pompato" || ruolo === "onesto") && w % 2 === 0) bozze.push({ membri, aperta: false, creatore: membri[0]!, chiave: id, furbi: ruolo === "pompato" ? "accordo" : "onesti" });
    }

    // 1. I giri: una sfida con la frequenza del giro; vengono quelli che hanno voglia e sono liberi.
    for (const [id, q] of frequenzaGiro) {
      if (casuale(seme, USO.sfidaCompagnia, id, w) >= q) continue;
      const att = attiviIn(giri.get(id)!);
      const vengono = att.filter((a) => casuale(seme, USO.sfidaViene, a.id, w) < Math.min(1, a.sfideAnno / 52 / q) * is.presenza).slice(0, is.postiMassimi);
      if (vengono.length < 2) continue;
      const creatore = vengono[Math.floor(casuale(seme, USO.sfidaCreatore, id, w) * vengono.length)]!;
      bozze.push({ membri: vengono, aperta: casuale(seme, USO.sfidaAperta, id, w) < is.quotaAperte, creatore, chiave: id });
    }

    // 2. Da soli: entra nella prima sfida aperta con chi l'ha creata entro ± raggio, oppure ne crea una aperta.
    const occupati = new Set(bozze.flatMap((b) => b.membri.map((a) => a.id)));
    const soli = cercaDaSolo
      .filter((a) => !occupati.has(a.id) && casuale(seme, USO.sfidaSolo, a.id, w) < a.sfideDaSolo / 52)
      .sort((x, y) => casuale(seme, USO.sfidaOrdine, x.id, w) - casuale(seme, USO.sfidaOrdine, y.id, w));
    for (const a of soli) {
      const aperta = bozze.find((b) => b.aperta && b.furbi === undefined && b.membri.length < is.postiMassimi && Math.abs(b.creatore.stato.rating - a.stato.rating) <= is.raggio);
      if (aperta) aperta.membri.push(a);
      else bozze.push({ membri: [a], aperta: true, creatore: a, chiave: 1_000_000 + a.id });
    }

    // 3. Il giorno della sfida: check-in, ordine d'arrivo, calcolo.
    for (const b of bozze) {
      if (b.membri.length < 2) continue;
      const presenti = b.membri
        .map((a) => {
          let esito: "finished" | "dnf" | "dns" = "finished";
          if (b.furbi === undefined) {
            if (casuale(seme, USO.sfidaAssente, a.id, w) < ip.quotaAssenti) esito = "dns";
            else if (casuale(seme, USO.sfidaRitirato, a.id, w) < ip.quotaRitirati) esito = "dnf";
          }
          const tempo = a.tempoVero * Math.exp(ip.rumoreDelGiorno * normale(seme, USO.sfidaPrestazione, a.id, w));
          return { a, esito, tempo };
        })
        .filter((x): x is { a: Atleta; esito: "finished" | "dnf"; tempo: number } => x.esito !== "dns");
      if (presenti.length < 2) continue;
      const primo = (x: { a: Atleta }) => (b.furbi === "accordo" && x.a.ruoloSfide === "pompato" ? 0 : 1);
      const arrivati = presenti.filter((x) => x.esito === "finished").sort((x, y) => primo(x) - primo(y) || x.tempo - y.tempo);
      const posto = new Map(arrivati.map((x, k) => [x.a.id, k + 1]));
      const conRatingScelto =
        b.furbi === "accordo" || b.furbi === "onesti"
          ? true
          : b.furbi === "xp"
            ? false
            : b.creatore.stato.gareFinite > 0 && b.membri.length >= rs.min_places_rated && casuale(seme, USO.sfidaTipo, b.chiave, w) < is.quotaSceglieRating;
      const voci: VoceSfida[] = presenti.map((x) => {
        const v: VoceSfida = { id: x.a.id, esito: x.esito, stato: x.a.stato, fermo: x.a.conRatingNelMese >= rs.rated_per_month, ancora: x.a.ancora, contributo: x.a.contributoSfide };
        if (x.esito === "finished") v.posto = posto.get(x.a.id)!;
        return v;
      });
      const esiti = calcolaSfida(voci, conRatingScelto, regole, rs);
      sfideFatte.push({
        settimana: w, mese, aperta: b.aperta, conRatingScelto, conRating: esiti.some((e) => e.conRating), partecipanti: presenti.length,
        conGaraPeaq: presenti.filter((x) => x.a.stato.gareFinite > 0).length, furbi: b.furbi !== undefined,
      });
      esiti.forEach((e, k) => {
        const { a, esito } = presenti[k]!;
        let xp = 0;
        if (esito === "finished" && arrivati.length >= rs.xp_min_finished && a.xpNelMese < rs.xp_per_month) {
          xp = rs.xp_finished;
          a.xpNelMese += 1;
        }
        if (e.conRating) {
          a.conRatingNelMese += 1;
          a.contributoSfide += e.ratingDopo - e.ratingPrima;
        }
        const tappaPrima = tappaPerXp(a.stato.xp, regole);
        a.stato = { ...e.stato, xp: e.stato.xp + xp };
        const tappaDopo = tappaPerXp(a.stato.xp, regole);
        a.sfide += 1;
        a.xpSfide += xp;
        if (e.conRating) a.sfideConRating += 1;
        if (e.promosso) { a.promozioni += 1; a.promozioniSfide += 1; }
        if (e.retrocesso) { a.retrocessioni += 1; a.retrocessioniSfide += 1; }
        a.ratingMassimo = Math.max(a.ratingMassimo, a.stato.rating);
        partecipazioniSfide.push({
          atleta: a.id, settimana: w, conRatingScelto, conRating: e.conRating, fermo: voci[k]!.fermo && e.inGruppo && !e.conRating && esiti.some((x) => x.conRating),
          variazione: e.ratingDopo - e.ratingPrima, grezzo: e.grezzo, benvenuto: e.benvenuto, tagliatiDalLimite: e.tagliatiDalLimite, ridatiDalPavimento: e.ridatiDalPavimento, xp, promosso: e.promosso, retrocesso: e.retrocesso,
        });
        // Premi delle Tappe raggiunte con gli XP della sfida (come dopo una gara).
        for (let t = tappaPrima + 1; t <= tappaDopo; t++) {
          a.gareAllaTappa[t] = a.gare;
          const premio = CREDITI_DELLE_TAPPE.find((c) => c.tappa === t);
          if (premio) {
            a.crediti.push({ tipo: premio.tipo, scade: giorno + 365 });
            a.creditiRicevuti[premio.tipo] += 1;
          }
        }
      });
    }
  };

  // Gare e sfide in ordine di tempo (a parità di giorno prima la gara). Senza sfide restano solo le gare, come prima.
  const eventi: { giorno: number; gara: boolean; i: number }[] = [];
  for (let g = 0; g < giornate; g++) eventi.push({ giorno: g * giorniPerGiornata, gara: true, i: g });
  if (p.sfide) for (let w = 0; w < Math.floor(52 * anni); w++) eventi.push({ giorno: w * 7 + 3.5, gara: false, i: w });
  eventi.sort((x, y) => x.giorno - y.giorno);
  for (const e of eventi) {
    if (e.gara) giornataDiGara(e.i);
    else settimanaDiSfide(e.i, e.giorno);
  }
  // L'ultima fotografia comprende le sfide fatte dopo l'ultima gara.
  if (p.sfide) {
    for (const a of atleti) {
      a.storicoRating[a.storicoRating.length - 1] = a.stato.rating;
      a.storicoLega[a.storicoLega.length - 1] = a.stato.lega;
    }
  }

  const finali = ratingGiusti(atleti.filter((a) => a.stato.gareConRating > 0));
  for (const a of atleti) if (a.stato.gareConRating > 0) a.errori[a.stato.gareConRating] = Math.abs(a.stato.rating - finali.get(a.id)!);
  return { atleti, partecipazioni, partenze, rimastiFuori, giornate, sfide: sfideFatte, partecipazioniSfide };
}
