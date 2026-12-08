/** Prove della simulazione (scripts/simulazione-rating/simulazione.ts): ripetibile, coerente con le regole. */
import { describe, expect, it } from "vitest";
import { IPOTESI, SEME } from "../../../scripts/simulazione-rating/ipotesi";
import { legaPer } from "../../../scripts/simulazione-rating/motore";
import { REGOLE_V3 as R, variante } from "../../../scripts/simulazione-rating/regole";
import { eseguiTutto } from "../../../scripts/simulazione-rating/misure";
import { simulaStagione } from "../../../scripts/simulazione-rating/simulazione";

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
