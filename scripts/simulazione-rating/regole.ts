/**
 * Regole di gioco: copia di `game_rules` versione 3 del database
 * (docs/sql/11-sistema-di-punteggio.sql per la versione 2, docs/sql/23-non-lo-so-e-avvisi.sql per `start.weekly`),
 * e in fondo la versione 4 (docs/sql/29), che è quella attiva dall'8 dicembre.
 * Qui non si decide niente: è la fotografia dei numeri di oggi, in un oggetto, per poter provare varianti nella simulazione.
 */
export const LEGHE = ["valle", "collina", "passo", "cresta", "vetta", "peaq"] as const;
export type Lega = (typeof LEGHE)[number];
export type Sport = "run" | "bike";

export interface Regole {
  version: number;
  /** Rating minimo di ogni lega. */
  leagues: Record<Lega, number>;
  rating: {
    min: number;
    max: number;
    /** Divisore del risultato atteso: 1 / (1 + 10^((altro − mio) / scale)). */
    scale: number;
    k: number;
    k_first_races: number;
    first_races: number;
    welcome_points: number;
    welcome_races: number;
    floor_below_start: number;
    min_classified: number;
  };
  league: { relegation_margin: number; protected_races: number };
  xp: {
    finished: number;
    dnf: number;
    per_km: Record<Sport, number>;
    podium: number[];
    per_rating_point: number;
    rating_cap: number;
    first_race: number;
    promotion: number;
  };
  stage: { base: number; step: number };
  start: {
    default: number;
    run: { ref_minutes_10k: number; ref_rating: number; per_minute: number; min: number; max: number; factor_5k: number };
    bike: { ref_wkg: number; ref_rating: number; per_wkg: number; min: number; max: number };
    chosen_league: Partial<Record<Lega, number>>;
    weekly: { max: number; run: { km: number[]; rating: number[] }; bike: { km: number[]; rating: number[] } };
  };
}

export const REGOLE_V3: Regole = {
  version: 3,
  leagues: { valle: 0, collina: 200, passo: 350, cresta: 500, vetta: 650, peaq: 800 },
  rating: {
    min: 0,
    max: 1000,
    scale: 200,
    k: 60,
    k_first_races: 120,
    first_races: 3,
    welcome_points: 5,
    welcome_races: 10,
    floor_below_start: 100,
    min_classified: 5,
  },
  league: { relegation_margin: 25, protected_races: 3 },
  xp: {
    finished: 100,
    dnf: 30,
    per_km: { run: 5, bike: 1 },
    podium: [60, 40, 25],
    per_rating_point: 2,
    rating_cap: 100,
    first_race: 100,
    promotion: 150,
  },
  stage: { base: 200, step: 50 },
  start: {
    default: 250,
    run: { ref_minutes_10k: 35, ref_rating: 600, per_minute: 15, min: 150, max: 600, factor_5k: 2.085 },
    bike: { ref_wkg: 2.0, ref_rating: 150, per_wkg: 180, min: 150, max: 600 },
    chosen_league: { valle: 150, collina: 250, passo: 350 },
    weekly: {
      max: 499,
      run: { km: [10, 25, 50], rating: [150, 250, 350, 450] },
      bike: { km: [50, 150, 300], rating: [150, 250, 350, 450] },
    },
  },
};

/** Premi delle Tappe che costano soldi a PEAQ (docs/sql/19, funzione `peaq_stage_credits`): validi 12 mesi. */
export const CREDITI_DELLE_TAPPE: { tappa: number; tipo: "meta_prezzo" | "gratis" }[] = [
  { tappa: 2, tipo: "meta_prezzo" },
  { tappa: 8, tipo: "meta_prezzo" },
  { tappa: 12, tipo: "gratis" },
  { tappa: 18, tipo: "gratis" },
];

/** Una modifica alle regole: solo i gruppi e i numeri da cambiare. */
export type Modifica = { [G in keyof Regole]?: Regole[G] extends object ? { [C in keyof Regole[G]]?: unknown } : Regole[G] };

/** Copia delle regole con alcuni numeri cambiati (un livello di gruppi, più `start.run`, `start.bike`). */
export function variante(base: Regole, modifica: Modifica): Regole {
  const copia = JSON.parse(JSON.stringify(base)) as Record<string, unknown>;
  const unisci = (dst: Record<string, unknown>, src: Record<string, unknown>) => {
    for (const [chiave, valore] of Object.entries(src)) {
      const attuale = dst[chiave];
      if (valore !== null && typeof valore === "object" && !Array.isArray(valore) && attuale !== null && typeof attuale === "object") {
        unisci(attuale as Record<string, unknown>, valore as Record<string, unknown>);
      } else {
        dst[chiave] = valore;
      }
    }
  };
  unisci(copia, modifica as Record<string, unknown>);
  return copia as unknown as Regole;
}

/**
 * Regole versione 4 (decisioni dell'8 dicembre 2026, docs/sql/29-regole-v4-e-risultati.sql): come la 3, con 1 XP per punto
 * di rating (massimo 50), retrocessione 50 punti sotto la soglia, +5 di benvenuto nelle prime 5 gare con rating.
 * Le altre novità della versione 4 non sono numeri del calcolo: le partenze piccole unite sono in ipotesi.ts
 * (`IPOTESI_V4`); il tempo dichiarato bloccato e i premi degli inviti la simulazione non li prova.
 */
export const REGOLE_V4: Regole = variante(REGOLE_V3, {
  version: 4,
  rating: { welcome_races: 5 },
  league: { relegation_margin: 50 },
  xp: { per_rating_point: 1, rating_cap: 50 },
});
/** Le differenze per tornare alla versione 3 (per le varianti «prima»). */
export const DA_V4_A_V3: Modifica = { version: 3, rating: { welcome_races: 10 }, league: { relegation_margin: 25 }, xp: { per_rating_point: 2, rating_cap: 100 } };

/**
 * Regole delle sfide tra atleti (decise il 15 dicembre 2026, docs/01-prodotto-e-regole.md, «Sfide tra atleti»).
 * `SFIDE_V5` sono i numeri della proposta, provati con la simulazione del 15 dicembre (docs/07); dopo la simulazione
 * Giovanni ha deciso `SFIDE_DECISE` (qui sotto), da scrivere in `game_rules` (versione 5).
 */
export interface RegoleSfide {
  /** K delle sfide con rating: la metà di una gara PEAQ (60). Stessa formula. */
  k: number;
  /** Classificati con almeno una gara PEAQ finita che servono perché la sfida muova il rating. */
  min_classified: number;
  /** Posti minimi di una sfida con rating (l'amichevole parte da 2). */
  min_places_rated: number;
  /** Sfide che muovono il rating, al mese, per atleta: oltre, la sfida vale come amichevole per lui (resta avversario). */
  rated_per_month: number;
  /** XP a sfida finita, e quante sfide al mese danno XP. Niente podio né bonus. */
  xp_finished: number;
  xp_per_month: number;
  /** Una sfida con rating conta tra le «prime 3 gare» (K doppio) e le prime 5 dei +5? Deciso il 15 dicembre: no. */
  count_as_race: boolean;
  /** Il pavimento (mai più di 100 sotto il rating di partenza) vale anche nelle sfide? Deciso il 15 dicembre: sì. */
  floor: boolean;
  /**
   * Contro gli amici d'accordo (deciso il 15 dicembre dopo la simulazione: 50): tra una gara PEAQ e l'altra le sfide spostano
   * il rating al massimo di questi punti, in su o in giù, rispetto a com'era dopo l'ultima gara PEAQ. `null` = nessun limite.
   */
  band: number | null;
  /**
   * Idea scartata il 15 dicembre (contro gli amici d'accordo): in tutto, sommando tutte le sfide, il rating può salire o
   * scendere al massimo di questi punti per merito delle sfide; il resto lo muovono solo le gare PEAQ. `null` = nessun limite.
   */
  cap_total: number | null;
  /** Idea scartata il 15 dicembre (contro le amichevoli finte per gli XP): servono almeno questi arrivati perché la sfida dia XP. */
  xp_min_finished: number;
}

export const SFIDE_V5: RegoleSfide = {
  k: 30,
  min_classified: 5,
  min_places_rated: 5,
  rated_per_month: 2,
  xp_finished: 50,
  xp_per_month: 4,
  count_as_race: false,
  floor: true,
  band: null,
  cap_total: null,
  xp_min_finished: 1,
};

/** Le regole delle sfide decise da Giovanni il 15 dicembre dopo la simulazione: ±50 tra una gara PEAQ e l'altra, XP per 2 sfide al mese. */
export const SFIDE_DECISE: RegoleSfide = { ...SFIDE_V5, band: 50, xp_per_month: 2 };
