/**
 * Motore del punteggio: lo stesso calcolo del database, riscritto in TypeScript per la simulazione.
 * Fonte: docs/sql/11-sistema-di-punteggio.sql (`peaq_compute_event`, `peaq_league_for`, `peaq_stage_for_xp`)
 * e docs/sql/23-non-lo-so-e-avvisi.sql (`peaq_start_rating`). Dove lo SQL e docs/01 non coincidono vale lo SQL.
 * Non legge e non scrive niente: riceve lo stato degli atleti e i risultati, restituisce il nuovo stato.
 */
import { LEGHE, type Lega, type Regole, type RegoleSfide, type Sport } from "./regole";

/** Arrotondamento come nello SQL: floor(x + 0.5). */
const arrotonda = (x: number) => Math.floor(x + 0.5);
const posizione = (l: Lega) => LEGHE.indexOf(l);

/** La lega di un rating: quella con la soglia più alta che non lo supera. */
export function legaPer(rating: number, regole: Regole): Lega {
  const r = Math.max(rating, 0);
  let migliore: Lega = "valle";
  for (const l of LEGHE) if (regole.leagues[l] <= r && regole.leagues[l] >= regole.leagues[migliore]) migliore = l;
  return migliore;
}

/** Tappa dagli XP totali: dalla Tappa n alla n+1 servono base + step × (n − 1) XP. */
export function tappaPerXp(xp: number, regole: Regole): number {
  let n = 1;
  let resto = Math.max(xp, 0);
  for (;;) {
    const servono = regole.stage.base + regole.stage.step * (n - 1);
    if (resto < servono || n >= 500) break;
    resto -= servono;
    n += 1;
  }
  return n;
}

/** XP totali necessari per essere alla Tappa n. */
export function xpPerTappa(n: number, regole: Regole): number {
  let totale = 0;
  for (let i = 1; i < n; i++) totale += regole.stage.base + regole.stage.step * (i - 1);
  return totale;
}

/** Quello che l'atleta dichiara alla registrazione. Tutto vuoto = ha saltato la domanda. */
export interface Dichiarazione {
  tempoSecondi?: number;
  distanzaKm?: 5 | 10;
  wkg?: number;
  /** «Non lo so»: fascia dei km a settimana, da 1 (la più bassa) a 4. */
  fasciaSettimanale?: 1 | 2 | 3 | 4;
}

/** Rating di partenza: tempo sui 5 o 10 km (corsa) o W/kg (bici); poi la fascia di «Non lo so»; poi il valore di chi salta. */
export function ratingDiPartenza(sport: Sport, d: Dichiarazione, regole: Regole): number {
  const s = regole.start;
  if (sport === "run" && d.tempoSecondi !== undefined && d.distanzaKm !== undefined) {
    const minuti = (d.tempoSecondi / 60) * (d.distanzaKm === 5 ? s.run.factor_5k : 1);
    const r = s.run.ref_rating - s.run.per_minute * (minuti - s.run.ref_minutes_10k);
    return Math.min(Math.max(arrotonda(r), s.run.min), s.run.max);
  }
  if (sport === "bike" && d.wkg !== undefined) {
    const r = s.bike.ref_rating + s.bike.per_wkg * (d.wkg - s.bike.ref_wkg);
    return Math.min(Math.max(arrotonda(r), s.bike.min), s.bike.max);
  }
  const fasce = s.weekly[sport].rating;
  if (d.fasciaSettimanale !== undefined && fasce.length >= d.fasciaSettimanale) {
    return Math.min(fasce[d.fasciaSettimanale - 1]!, s.weekly.max);
  }
  return s.default;
}

/** Stato di un atleta in uno sport (tabelle `athlete_ratings` e `athlete_progression`). */
export interface StatoAtleta {
  rating: number;
  lega: Lega;
  /** Rating di partenza: serve per il pavimento. */
  partenza: number;
  /** Gare che hanno mosso il rating (`rated_races`). */
  gareConRating: number;
  /** Gare protette rimaste dopo una promozione. */
  protezione: number;
  xp: number;
  /** Gare finite (`events_completed`): serve per il bonus della prima gara. */
  gareFinite: number;
}

export function statoIniziale(sport: Sport, d: Dichiarazione, regole: Regole): StatoAtleta {
  const r = ratingDiPartenza(sport, d, regole);
  return { rating: r, lega: legaPer(r, regole), partenza: r, gareConRating: 0, protezione: 0, xp: 0, gareFinite: 0 };
}

export type Esito = "finished" | "dnf" | "dns" | "dsq";

/** Un atleta in un gruppo di partenza, con il risultato inserito dall'admin. */
export interface Voce {
  id: number;
  esito: Esito;
  /** Posto dato a mano (gara classica). */
  posto?: number;
  /** Giro di uscita (gara a eliminazione): chi esce nello stesso giro è pari merito. */
  giro?: number;
  /** Km fatti, se scritti a mano; altrimenti la distanza della gara per chi arriva e 0 per chi si ritira. */
  km?: number;
  /** Lega scelta alla conferma: conta solo con `ratingDallaLegaScelta` (gara pilota). */
  legaScelta?: Lega;
  stato: StatoAtleta;
}

export interface Gara {
  sport: Sport;
  km: number;
  /** Interruttore «rating dalla lega scelta»: alla prima gara si parte dal rating della lega scelta. */
  ratingDallaLegaScelta?: boolean;
}

export interface RigaXp {
  k: "finished" | "dnf" | "km" | "podium" | "rating" | "first_race" | "promotion";
  xp: number;
}

export interface Risultato {
  id: number;
  esito: Esito;
  posto: number | null;
  classificati: number;
  /** La gara ha mosso il rating (gruppo con abbastanza classificati, atleta arrivato o ritirato). */
  conRating: boolean;
  ratingPrima: number;
  ratingDopo: number;
  legaPrima: Lega;
  legaDopo: Lega;
  promosso: boolean;
  retrocesso: boolean;
  xp: number;
  righeXp: RigaXp[];
  tappaDopo: number;
  /** Scomposizione della variazione (solo per le misure): confronto, benvenuto, punti ridati dal pavimento e dai limiti. */
  grezzo: number;
  benvenuto: number;
  ridatiDalPavimento: number;
  /** Stato dell'atleta dopo la gara. */
  stato: StatoAtleta;
}

/**
 * Calcolo di un gruppo di partenza (chi parte insieme). Classificati = arrivati + ritirati; i ritirati sono ultimi, pari tra loro;
 * chi non parte o è squalificato non conta e non cambia.
 */
export function calcolaGruppo(voci: Voce[], gara: Gara, regole: Regole): Risultato[] {
  const rr = regole.rating;
  const rx = regole.xp;
  const arrivati = voci.filter((v) => v.esito === "finished");
  const conPosto = arrivati.filter((v) => v.posto !== undefined).length;
  const n = voci.filter((v) => v.esito === "finished" || v.esito === "dnf").length;

  const righe = voci.map((v) => {
    let posto: number | null = null;
    if (v.esito === "finished" && v.posto !== undefined) posto = v.posto;
    else if (v.esito === "finished") {
      posto = 1 + conPosto + arrivati.filter((o) => o.posto === undefined && (o.giro ?? -1) > (v.giro ?? -1)).length;
    } else if (v.esito === "dnf") posto = 1 + arrivati.length;

    const dallaLega =
      gara.ratingDallaLegaScelta === true && v.stato.gareConRating === 0 && v.legaScelta !== undefined && regole.start.chosen_league[v.legaScelta] !== undefined;
    const rb = dallaLega ? regole.start.chosen_league[v.legaScelta!]! : v.stato.rating;
    const partenza = dallaLega ? rb : v.stato.partenza;
    const lb = dallaLega ? legaPer(rb, regole) : v.stato.lega;
    return { v, posto, rb, partenza, lb, classificato: v.esito === "finished" || v.esito === "dnf" };
  });

  return righe.map((s) => {
    const { v } = s;
    let reale = 0;
    let atteso = 0;
    if (s.classificato) {
      for (const o of righe) {
        if (o === s || !o.classificato) continue;
        reale += s.posto! < o.posto! ? 1 : s.posto === o.posto ? 0.5 : 0;
        atteso += 1 / (1 + Math.pow(10, (o.rb - s.rb) / rr.scale));
      }
    }
    const conRating = s.classificato && n >= rr.min_classified;
    const primaGara = v.esito === "finished" && v.stato.gareFinite === 0;
    const km = v.km ?? (v.esito === "finished" ? gara.km : 0);

    let nuovo = s.rb;
    let lega = s.lb;
    let protezione = v.stato.protezione;
    let promosso = false;
    let retrocesso = false;
    let grezzo = 0;
    let benvenuto = 0;
    if (conRating) {
      const k = v.stato.gareConRating < rr.first_races ? rr.k_first_races : rr.k;
      grezzo = arrotonda((k / (n - 1)) * (reale - atteso));
      benvenuto = v.esito === "finished" && v.stato.gareConRating < rr.welcome_races ? rr.welcome_points : 0;
      nuovo = s.rb + grezzo + benvenuto;
      // Pavimento: mai sotto il rating di partenza meno 100; il pavimento non alza mai un rating.
      const pavimento = s.partenza - rr.floor_below_start;
      if (nuovo < pavimento) nuovo = Math.max(nuovo, Math.min(s.rb, pavimento));
      nuovo = Math.min(Math.max(nuovo, rr.min), rr.max);
      // Lega: promozione subito; retrocessione solo oltre il margine e mai durante le gare protette.
      const naturale = legaPer(nuovo, regole);
      if (posizione(naturale) > posizione(lega)) {
        lega = naturale;
        promosso = true;
        protezione = regole.league.protected_races;
      } else {
        if (posizione(naturale) < posizione(lega) && protezione === 0 && nuovo < regole.leagues[lega] - regole.league.relegation_margin) {
          lega = naturale;
          retrocesso = true;
        }
        protezione = Math.max(protezione - 1, 0);
      }
    }

    const righeXp: RigaXp[] = [];
    const kmXp = arrotonda(km * rx.per_km[gara.sport]);
    if (v.esito === "finished") {
      righeXp.push({ k: "finished", xp: rx.finished });
      if (kmXp > 0) righeXp.push({ k: "km", xp: kmXp });
      if (s.posto! >= 1 && s.posto! <= rx.podium.length) righeXp.push({ k: "podium", xp: rx.podium[s.posto! - 1]! });
      const guadagno = Math.min(Math.max(nuovo - s.rb, 0) * rx.per_rating_point, rx.rating_cap);
      if (guadagno > 0) righeXp.push({ k: "rating", xp: guadagno });
      if (primaGara) righeXp.push({ k: "first_race", xp: rx.first_race });
    } else if (v.esito === "dnf") {
      righeXp.push({ k: "dnf", xp: rx.dnf });
      if (kmXp > 0) righeXp.push({ k: "km", xp: kmXp });
    }
    if (promosso) righeXp.push({ k: "promotion", xp: rx.promotion });
    const xp = righeXp.reduce((t, r) => t + r.xp, 0);

    // Come nello SQL: lo stato si scrive solo per chi è arrivato o si è ritirato.
    const stato: StatoAtleta = s.classificato
      ? {
          rating: nuovo,
          lega,
          partenza: s.partenza,
          gareConRating: v.stato.gareConRating + (conRating ? 1 : 0),
          protezione,
          xp: v.stato.xp + xp,
          gareFinite: v.stato.gareFinite + (v.esito === "finished" ? 1 : 0),
        }
      : v.stato;

    return {
      id: v.id,
      esito: v.esito,
      posto: s.posto,
      classificati: n,
      conRating,
      ratingPrima: s.rb,
      ratingDopo: nuovo,
      legaPrima: s.lb,
      legaDopo: lega,
      promosso,
      retrocesso,
      xp,
      righeXp,
      tappaDopo: tappaPerXp(v.stato.xp + xp, regole),
      grezzo,
      benvenuto,
      ridatiDalPavimento: conRating ? nuovo - (s.rb + grezzo + benvenuto) : 0,
      stato,
    };
  });
}

/** Un atleta in una sfida tra atleti: solo chi ha fatto il check-in, con l'ordine d'arrivo scritto da chi l'ha creata. */
export interface VoceSfida {
  id: number;
  /** Arrivato o ritirato (chi non si presenta non entra nella sfida). */
  esito: "finished" | "dnf";
  /** Posto tra gli arrivati (1 = primo). */
  posto?: number;
  stato: StatoAtleta;
  /** Ha già fatto le sfide con rating del mese: per lui vale come amichevole, ma resta un avversario con il suo rating. */
  fermo: boolean;
  /** Rating dopo l'ultima gara PEAQ (o alla registrazione): serve solo con il limite `band` (idea non decisa). */
  ancora?: number;
  /** Punti già presi (o persi) con le sfide, in tutto: serve solo con il limite `cap_total` (idea non decisa). */
  contributo?: number;
}

export interface RisultatoSfida {
  id: number;
  /** La sfida ha mosso il suo rating. */
  conRating: boolean;
  /** Ha una gara PEAQ finita, quindi conta per il rating della sfida (anche se è fermo). */
  inGruppo: boolean;
  ratingPrima: number;
  ratingDopo: number;
  legaPrima: Lega;
  legaDopo: Lega;
  promosso: boolean;
  retrocesso: boolean;
  grezzo: number;
  /** Punti +5 di benvenuto (solo se le sfide contano tra le prime gare). */
  benvenuto: number;
  /** Punti tolti (o ridati) dai limiti «band» e «cap_total» (idee non decise). */
  tagliatiDalLimite: number;
  /** Punti ridati dal pavimento (e dal limite 0–1000). */
  ridatiDalPavimento: number;
  stato: StatoAtleta;
}

/**
 * Calcolo di una sfida (proposta del 15 dicembre, docs/01 «Sfide tra atleti»). Contano solo i classificati (arrivati, e
 * ritirati ultimi pari tra loro, come nelle gare) che hanno finito almeno una gara PEAQ: ne servono `min_classified`,
 * altrimenti la sfida vale come amichevole. Stessa formula delle gare con K 30, senza i +5 di benvenuto; gli XP li conta
 * chi chiama, con il limite del mese. Chi è «fermo» resta avversario ma non cambia. Per gli altri la lega si muove come
 * dopo una gara (promozione subito, retrocessione oltre il margine, gare protette), senza i +150 XP della promozione.
 */
export function calcolaSfida(voci: VoceSfida[], conRatingScelto: boolean, regole: Regole, sfide: RegoleSfide): RisultatoSfida[] {
  const rr = regole.rating;
  const arrivati = voci.filter((v) => v.esito === "finished").length;
  const gruppo = voci.filter((v) => v.stato.gareFinite > 0);
  const n = gruppo.length;
  const muove = conRatingScelto && n >= sfide.min_classified;
  const posto = (v: VoceSfida) => (v.esito === "finished" ? v.posto! : arrivati + 1);
  return voci.map((v) => {
    const rb = v.stato.rating;
    const inGruppo = v.stato.gareFinite > 0;
    const fisso = { id: v.id, inGruppo, ratingPrima: rb, legaPrima: v.stato.lega };
    if (!muove || !inGruppo || v.fermo) {
      return { ...fisso, conRating: false, ratingDopo: rb, legaDopo: v.stato.lega, promosso: false, retrocesso: false, grezzo: 0, benvenuto: 0, tagliatiDalLimite: 0, ridatiDalPavimento: 0, stato: v.stato };
    }
    let reale = 0;
    let atteso = 0;
    for (const o of gruppo) {
      if (o === v) continue;
      reale += posto(v) < posto(o) ? 1 : posto(v) === posto(o) ? 0.5 : 0;
      atteso += 1 / (1 + Math.pow(10, (o.stato.rating - rb) / rr.scale));
    }
    // Se le sfide contano tra le prime gare (scelta da confermare, proposta: no), anche nella sfida K doppio e +5 di benvenuto.
    const prima = sfide.count_as_race && v.stato.gareConRating < rr.first_races;
    const grezzo = arrotonda(((prima ? (sfide.k * rr.k_first_races) / rr.k : sfide.k) / (n - 1)) * (reale - atteso));
    const benvenuto = sfide.count_as_race && v.esito === "finished" && v.stato.gareConRating < rr.welcome_races ? rr.welcome_points : 0;
    let nuovo = rb + grezzo + benvenuto;
    if (sfide.band !== null && v.ancora !== undefined) {
      // Limite (idea non decisa): non oltre ± band dall'ultima gara PEAQ; non riporta indietro chi è già fuori.
      nuovo = Math.min(Math.max(nuovo, Math.min(rb, v.ancora - sfide.band)), Math.max(rb, v.ancora + sfide.band));
    }
    if (sfide.cap_total !== null && v.contributo !== undefined) {
      // Limite in tutto (idea non decisa): la somma delle sfide resta entro ± cap_total; non riporta indietro chi è già fuori.
      const d = Math.min(Math.max(nuovo - rb, Math.min(0, -sfide.cap_total - v.contributo)), Math.max(0, sfide.cap_total - v.contributo));
      nuovo = rb + d;
    }
    const dopoLimite = nuovo;
    if (sfide.floor) {
      const pavimento = v.stato.partenza - rr.floor_below_start;
      if (nuovo < pavimento) nuovo = Math.max(nuovo, Math.min(rb, pavimento));
    }
    nuovo = Math.min(Math.max(nuovo, rr.min), rr.max);
    let lega = v.stato.lega;
    let protezione = v.stato.protezione;
    let promosso = false;
    let retrocesso = false;
    const naturale = legaPer(nuovo, regole);
    if (posizione(naturale) > posizione(lega)) {
      lega = naturale;
      promosso = true;
      protezione = regole.league.protected_races;
    } else {
      if (posizione(naturale) < posizione(lega) && protezione === 0 && nuovo < regole.leagues[lega] - regole.league.relegation_margin) {
        lega = naturale;
        retrocesso = true;
      }
      protezione = Math.max(protezione - 1, 0);
    }
    const stato: StatoAtleta = { ...v.stato, rating: nuovo, lega, protezione, gareConRating: v.stato.gareConRating + (sfide.count_as_race ? 1 : 0) };
    return { ...fisso, conRating: true, ratingDopo: nuovo, legaDopo: lega, promosso, retrocesso, grezzo, benvenuto, tagliatiDalLimite: dopoLimite - (rb + grezzo + benvenuto), ridatiDalPavimento: nuovo - dopoLimite, stato };
  });
}
