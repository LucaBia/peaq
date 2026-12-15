/**
 * IPOTESI sul comportamento degli atleti e sul calendario. NON sono regole di gioco: sono stime per far girare
 * la simulazione, da correggere appena ci sono dati veri (la gara pilota e le prime gare a Milano e Padova).
 * Le regole di gioco stanno in regole.ts (copia di `game_rules`).
 */
export interface Ipotesi {
  // ── Chi sono gli atleti ────────────────────────────────────────────────────────────────────────────────
  /**
   * Forza vera = tempo sui 10 km oggi, in minuti. Distribuzione log-normale: mediana 52', il 5% più veloce sotto i 38',
   * il 5% più lento sopra i 71'. Ipotesi: le statistiche pubbliche sulle gare di 10 km danno una media intorno a
   * 55–65 minuti per tutti gli arrivati (RunRepeat, «State of Running 2019», citato a memoria e non verificato);
   * chi si iscrive a gare brevi con una classifica è un po' più allenato della media, quindi mediana a 52'.
   */
  tempoMediano10k: number;
  /** Larghezza della distribuzione (deviazione standard del logaritmo del tempo). 0,19 → 38'–71' tra 5° e 95° percentile. */
  dispersioneTempo: number;
  tempoMinimo: number;
  tempoMassimo: number;

  // ── Cosa dichiarano alla registrazione ─────────────────────────────────────────────────────────────────
  /** Quota che conosce e dichiara un tempo, per fascia di forza vera: i più lenti lo sanno meno spesso. */
  conosceIlTempo: { finoA: number; quota: number }[];
  /** Tra chi non dichiara un tempo: quota che risponde «Non lo so» (il resto salta la domanda). */
  quotaNonLoSo: number;
  /** Chi dichiara: errore tipico (dev. standard, in log) e spinta media. −0,02 = in media ci si dichiara il 2% più veloci (si ricorda il record). */
  erroreDichiarazione: number;
  spintaDichiarazione: number;
  /** Quota che si dichiara molto più lenta del vero (prudenza o furbizia) e di quanto: tempo × 1,10–1,25. */
  quotaMoltoLenti: number;
  moltoLenti: [number, number];
  /** Quota che si dichiara molto più veloce (record di anni fa): tempo × 0,80–0,92. */
  quotaMoltoVeloci: number;
  moltoVeloci: [number, number];
  /** «Non lo so»: km a settimana tipici in funzione della forza (60 km a 38', poi scende), con molta variabilità. */
  kmSettimanaA38: number;
  kmSettimanaDecadimento: number;
  dispersioneKm: number;

  // ── Il giorno di gara ──────────────────────────────────────────────────────────────────────────────────
  /** Quanto cambia la prestazione da un giorno all'altro (dev. standard, in log). 0,04 = ±4%, cioè ±2 minuti su un 10 km da 50'. */
  rumoreDelGiorno: number;
  /** Quota di iscritti che non si presenta. */
  quotaAssenti: number;
  /** Quota di partiti che si ritira. */
  quotaRitirati: number;
  /** Distanza di una gara, in km (gare brevi). */
  kmGara: number;

  // ── Quanto spesso corrono ──────────────────────────────────────────────────────────────────────────────
  /** Tipi di atleta: quota della popolazione e gare che vorrebbe fare in un anno. */
  frequenza: { nome: string; quota: number; gareAnno: number }[];

  // ── Calendario (scelte dell'organizzazione, non regole) ────────────────────────────────────────────────
  /** Posti per ogni partenza (una partenza per lega). */
  postiPerPartenza: number;
  /**
   * Unire le partenze piccole: se è un numero, le leghe vicine con meno iscritti di così partono insieme
   * (il database lo permette: una partenza può avere più leghe). Oggi non è una regola: `null`.
   */
  unisciSotto: number | null;
  /**
   * Come si uniscono: «in_fila» (la prova dell'8 dicembre) mette insieme le leghe dal basso finché il gruppo arriva al
   * numero; «piu_vicina» è la regola della versione 4: la partenza piccola va con la lega più vicina, a parità quella sopra.
   */
  unisciRegola: "in_fila" | "piu_vicina";
  /** Prezzo di una gara in centesimi: serve solo a dare un ordine di grandezza al costo dei premi. */
  prezzoCentesimi: number;
}

export const IPOTESI: Ipotesi = {
  tempoMediano10k: 52,
  dispersioneTempo: 0.19,
  tempoMinimo: 30,
  tempoMassimo: 95,

  conosceIlTempo: [
    { finoA: 45, quota: 0.85 },
    { finoA: 60, quota: 0.6 },
    { finoA: Infinity, quota: 0.35 },
  ],
  quotaNonLoSo: 0.6,
  erroreDichiarazione: 0.04,
  spintaDichiarazione: -0.02,
  quotaMoltoLenti: 0.1,
  moltoLenti: [1.1, 1.25],
  quotaMoltoVeloci: 0.1,
  moltoVeloci: [0.8, 0.92],
  kmSettimanaA38: 60,
  kmSettimanaDecadimento: 14,
  dispersioneKm: 0.5,

  rumoreDelGiorno: 0.04,
  quotaAssenti: 0.06,
  quotaRitirati: 0.02,
  kmGara: 5,

  frequenza: [
    { nome: "curiosi", quota: 0.25, gareAnno: 1 },
    { nome: "occasionali", quota: 0.45, gareAnno: 3.5 },
    { nome: "regolari", quota: 0.22, gareAnno: 8 },
    { nome: "fedelissimi", quota: 0.08, gareAnno: 16 },
  ],

  postiPerPartenza: 40,
  unisciSotto: null,
  unisciRegola: "in_fila",
  prezzoCentesimi: 1500,
};

/** Il calendario con le regole versione 4: le partenze con meno di 5 iscritti si uniscono alla lega più vicina. */
export const IPOTESI_V4: Ipotesi = { ...IPOTESI, unisciSotto: 5, unisciRegola: "piu_vicina" };

/** Le città simulate: quanti atleti registrati e quante giornate di gara in un anno. */
export interface Citta {
  nome: string;
  atleti: number;
  giornate: number;
  /** Quante città uguali si simulano (semi diversi) per fare la media: le città piccole cambiano molto da un caso all'altro. */
  repliche: number;
}

export const CITTA: Citta[] = [
  { nome: "100 atleti", atleti: 100, giornate: 24, repliche: 30 }, // 2 gare al mese
  { nome: "300 atleti", atleti: 300, giornate: 24, repliche: 12 }, // 2 gare al mese
  { nome: "1.000 atleti", atleti: 1000, giornate: 48, repliche: 6 }, // 1 gara a settimana
];

/** Seme casuale fisso: con gli stessi numeri la simulazione dà sempre gli stessi risultati. */
export const SEME = 20261208;

// ── Sfide tra atleti (simulazione del 15 dicembre) ─────────────────────────────────────────────────────────────
/**
 * IPOTESI su chi fa le sfide e come si formano: stime, come quelle qui sopra. Le regole delle sfide sono in regole.ts
 * (`SFIDE_V5`). Ogni atleta sta in un «giro» (amici, compagni di allenamento, club). Ogni giro con almeno due persone
 * che fanno sfide ne organizza una ogni tanto e vengono quelli che hanno voglia e sono liberi quel giorno. Chi non ha
 * un giro attivo, o vuole correre più spesso, cerca una sfida aperta della sua città con un rating vicino (± 60) o la crea.
 */
export interface IpotesiSfide {
  nome: string;
  /** Quota di atleti che fa sfide, per tipo di atleta (i nomi di `frequenza` qui sopra), in un giro qualunque. */
  quotaPerTipo: Record<string, number>;
  /** Giri «attivi» (gli amici si trascinano a vicenda): quota dei giri, e per quanto si moltiplica la voglia dentro e fuori. */
  quotaGiriAttivi: number;
  fattoreAttivi: number;
  fattoreAltri: number;
  /** Chi fa sfide: quante ne vorrebbe fare in un anno. */
  frequenza: { quota: number; sfideAnno: number }[];
  /** Giri: da quante a quante persone (tutti gli atleti, anche chi non fa sfide). */
  giro: [number, number];
  /**
   * Quanto i giri mescolano forze diverse: rumore sul logaritmo del tempo prima di formare i giri.
   * La forza degli atleti ha 0,19: con 0,25 in un giro ci sono tempi molto diversi, ma un po' simili.
   */
  mescolanza: number;
  /** Quando il giro fa una sfida, quota di chi la vorrebbe che è libero quel giorno. */
  presenza: number;
  /** Quota di sfide di un giro aperte anche agli atleti della città con un rating vicino. */
  quotaAperte: number;
  /** Rating vicino: entro quanti punti da chi ha creato la sfida. */
  raggio: number;
  /** Chi crea una sfida e la può fare con rating (ha una gara PEAQ, almeno 5 posti): quota che sceglie «con rating». */
  quotaSceglieRating: number;
  postiMassimi: number;
}

export const SFIDE_BASE: IpotesiSfide = {
  nome: "Uso medio",
  quotaPerTipo: { curiosi: 0.1, occasionali: 0.3, regolari: 0.5, fedelissimi: 0.7 },
  quotaGiriAttivi: 0.35,
  fattoreAttivi: 2,
  fattoreAltri: 0.4,
  frequenza: [
    { quota: 0.5, sfideAnno: 6 },
    { quota: 0.35, sfideAnno: 12 },
    { quota: 0.15, sfideAnno: 24 },
  ],
  giro: [4, 20],
  mescolanza: 0.25,
  presenza: 0.75,
  quotaAperte: 0.3,
  raggio: 60,
  quotaSceglieRating: 0.7,
  postiMassimi: 20,
};

export const SFIDE_POCHE: IpotesiSfide = {
  ...SFIDE_BASE,
  nome: "Poche sfide",
  quotaPerTipo: { curiosi: 0.05, occasionali: 0.15, regolari: 0.25, fedelissimi: 0.35 },
  frequenza: [
    { quota: 0.7, sfideAnno: 4 },
    { quota: 0.3, sfideAnno: 8 },
  ],
};

export const SFIDE_TANTE: IpotesiSfide = {
  ...SFIDE_BASE,
  nome: "Tante sfide",
  quotaPerTipo: { curiosi: 0.2, occasionali: 0.5, regolari: 0.7, fedelissimi: 0.85 },
  frequenza: [
    { quota: 0.3, sfideAnno: 12 },
    { quota: 0.4, sfideAnno: 24 },
    { quota: 0.3, sfideAnno: 40 },
  ],
};

/** Variante delle ipotesi: sfide piccole, tra pochi amici (giri da 3 a 6 persone). */
export const SFIDE_PICCOLE: IpotesiSfide = {
  ...SFIDE_BASE,
  nome: "Sfide piccole (giri di 3–6 amici)",
  giro: [3, 6],
};
/** Variante delle ipotesi: sfide grandi, da club (giri da 15 a 40 persone, quasi tutti attivi). */
export const SFIDE_GRANDI: IpotesiSfide = {
  ...SFIDE_BASE,
  nome: "Sfide grandi (giri di 15–40, come un club)",
  giro: [15, 40],
  quotaGiriAttivi: 0.6,
};
