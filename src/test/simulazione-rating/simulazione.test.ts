/** Prove della simulazione (scripts/simulazione-rating/simulazione.ts): ripetibile, coerente con le regole. */
import { describe, expect, it } from "vitest";
import { IPOTESI, IPOTESI_V4, SEME } from "../../../scripts/simulazione-rating/ipotesi";
import { legaPer } from "../../../scripts/simulazione-rating/motore";
import { DA_V4_A_V3, REGOLE_V3 as R, REGOLE_V4, variante, type Lega } from "../../../scripts/simulazione-rating/regole";
import { eseguiTutto } from "../../../scripts/simulazione-rating/misure";
import { simulaStagione, unisciAllaPiuVicina } from "../../../scripts/simulazione-rating/simulazione";

const parametri = { seme: SEME, atleti: 120, giornate: 24, regole: R, ipotesi: IPOTESI };

describe("stagione simulata", () => {
  const s = simulaStagione(parametri);

  it("stesso seme, stessi risultati", () => {
    const di_nuovo = simulaStagione(parametri);
    expect(di_nuovo.atleti.map((a) => a.stato.rating)).toEqual(s.atleti.map((a) => a.stato.rating));
    expect(di_nuovo.partecipazioni.length).toBe(s.partecipazioni.length);
  });

  it("un seme diverso dà un'altra città", () => {
    const altra = simulaStagione({ ...parametri, seme: SEME + 1 });
    expect(altra.atleti.map((a) => a.tempoVero)).not.toEqual(s.atleti.map((a) => a.tempoVero));
  });

  it("rispetta i limiti delle regole", () => {
    for (const a of s.atleti) {
      expect(a.stato.rating).toBeGreaterThanOrEqual(Math.min(a.stato.partenza - R.rating.floor_below_start, a.storicoRating[0]!));
      expect(a.stato.rating).toBeLessThanOrEqual(R.rating.max);
      expect(a.storicoRating).toHaveLength(13);
      // partenza: mai sopra 600, mai sopra Passo senza un tempo
      expect(a.storicoRating[0]!).toBeLessThanOrEqual(600);
      if (a.gruppo === "non_lo_so" || a.gruppo === "salta") expect(a.storicoRating[0]!).toBeLessThan(500);
      // la lega non è mai più di una retrocessione mancata sotto quella del rating
      if (a.stato.lega !== legaPer(a.stato.rating, R)) expect(R.leagues[a.stato.lega]).toBeGreaterThan(a.stato.rating);
    }
    for (const p of s.partecipazioni) {
      if (p.classificati < R.rating.min_classified || p.esito === "dns") expect(p.variazione).toBe(0);
      if (p.esito === "dns") expect(p.xp).toBe(0);
    }
  });

  it("ci si iscrive solo nella partenza della propria lega", () => {
    expect(s.partenze.every((p) => p.leghe.length === 1)).toBe(true);
    const unite = simulaStagione({ ...parametri, ipotesi: { ...IPOTESI, unisciSotto: 8 } });
    expect(unite.partenze.some((p) => p.leghe.length > 1)).toBe(true);
  });

  it("una variante delle regole cambia i risultati ma non gli atleti", () => {
    const v = simulaStagione({ ...parametri, regole: variante(R, { rating: { welcome_points: 0 } }) });
    expect(v.atleti.map((a) => a.tempoVero)).toEqual(s.atleti.map((a) => a.tempoVero));
    const media = (x: typeof s) => x.atleti.reduce((t, a) => t + a.stato.rating, 0) / x.atleti.length;
    expect(media(v)).toBeLessThan(media(s));
  });
});

describe("tabelle del rapporto", () => {
  it("si generano, con i numeri all'italiana", () => {
    const a = eseguiTutto(0.05);
    expect(a.tabelle).toContain("## 1. Quante gare servono");
    expect(a.tabelle).not.toMatch(/NaN|undefined/);
    expect(Object.keys(a.csv)).toEqual(expect.arrayContaining(["convergenza.csv", "leghe.csv", "rating-medio.csv", "partenze.csv", "varianti.csv", "promozioni.csv", "barare.csv", "tappe.csv"]));
    expect(a.csv["leghe.csv"]).toMatch(/;0,\d+/);
  }, 60_000);
});

describe("regole versione 4 nella simulazione", () => {
  it("REGOLE_V4 è la versione 3 con i numeri dell'8 dicembre", () => {
    expect(REGOLE_V4.version).toBe(4);
    expect(REGOLE_V4.xp).toMatchObject({ per_rating_point: 1, rating_cap: 50, promotion: 150 });
    expect(REGOLE_V4.league.relegation_margin).toBe(50);
    expect(REGOLE_V4.rating).toMatchObject({ welcome_points: 5, welcome_races: 5, k: 60, k_first_races: 120, min_classified: 5 });
    expect(variante(REGOLE_V4, DA_V4_A_V3)).toEqual(R);
  });
  it("partenze piccole: con la lega più vicina, a parità quella sopra, finché nessuna è sotto i 5", () => {
    const g = (leghe: Lega[], n: number) => ({ leghe, iscritti: Array.from({ length: n }, (_, i) => i) });
    const nomi = (x: { leghe: Lega[]; iscritti: number[] }[]) => x.map((p) => `${p.leghe.join("+")} ${p.iscritti.length}`);
    // Valle (2) va con Collina; Passo (3) è a 1 da Collina e da Cresta: va sopra.
    expect(nomi(unisciAllaPiuVicina([g(["valle"], 2), g(["collina"], 9), g(["passo"], 3), g(["cresta"], 8)], 5))).toEqual(["valle+collina 11", "passo+cresta 11"]);
    // Collina e Cresta mancano: Valle (3) sale fino a Passo; Vetta (1), senza niente sopra, scende.
    expect(nomi(unisciAllaPiuVicina([g(["valle"], 3), g(["passo"], 7), g(["vetta"], 1)], 5))).toEqual(["valle+passo+vetta 11"]);
    expect(nomi(unisciAllaPiuVicina([g(["valle"], 2)], 5))).toEqual(["valle 2"]);
  });
  it("con le partenze unite quasi tutte le gare muovono il rating anche in una città piccola", () => {
    const senzaRating = (ip: typeof IPOTESI) => {
      const st = simulaStagione({ ...parametri, regole: REGOLE_V4, ipotesi: ip });
      const corse = st.partecipazioni.filter((p) => p.esito === "finished" || p.esito === "dnf");
      return corse.filter((p) => !p.conRating).length / corse.length;
    };
    expect(senzaRating(IPOTESI_V4)).toBeLessThan(senzaRating(IPOTESI) / 4);
  });
});
