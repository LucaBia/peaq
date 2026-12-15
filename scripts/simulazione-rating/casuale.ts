/**
 * Numeri casuali ripetibili. Ogni numero dipende solo dal seme e dalle chiavi (per esempio atleta e giornata),
 * non dall'ordine dei calcoli: così due simulazioni con regole diverse usano la stessa «fortuna» e si possono confrontare.
 */
export function casuale(seme: number, ...chiavi: number[]): number {
  let h = (seme ^ 0x9e3779b9) >>> 0;
  for (const k of chiavi) {
    h = Math.imul(h ^ (k >>> 0), 0x85ebca6b) >>> 0;
    h ^= h >>> 13;
    h = Math.imul(h, 0xc2b2ae35) >>> 0;
    h ^= h >>> 16;
  }
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b) >>> 0;
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Numero con distribuzione normale (media 0, deviazione standard 1). */
export function normale(seme: number, ...chiavi: number[]): number {
  const u1 = Math.max(casuale(seme, ...chiavi, 101), 1e-12);
  const u2 = casuale(seme, ...chiavi, 202);
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

/** Etichette per tenere separati i diversi usi della fortuna. */
export const USO = {
  forza: 1,
  conosce: 2,
  tipoErrore: 3,
  errore: 4,
  distanza: 5,
  nonLoSo: 6,
  km: 7,
  frequenza: 8,
  iscrizione: 9,
  ordine: 10,
  assente: 11,
  ritirato: 12,
  prestazione: 13,
  // Sfide tra atleti (simulazione del 15 dicembre): usi separati, così aggiungere le sfide non cambia la fortuna delle gare.
  giro: 14,
  sfidaVoglia: 15,
  sfidaFrequenza: 16,
  sfidaCompagnia: 17,
  sfidaViene: 18,
  sfidaCreatore: 19,
  sfidaAperta: 20,
  sfidaSolo: 21,
  sfidaOrdine: 22,
  sfidaAssente: 23,
  sfidaRitirato: 24,
  sfidaPrestazione: 25,
  sfidaTipo: 26,
} as const;
