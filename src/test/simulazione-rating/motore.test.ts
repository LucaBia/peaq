/**
 * Prove del motore della simulazione (scripts/simulazione-rating/motore.ts) con casi calcolati a mano
 * sulle regole versione 3 (docs/sql/11 e docs/sql/23).
 */
import { describe, expect, it } from "vitest";
import {
  calcolaGruppo,
  legaPer,
  ratingDiPartenza,
  statoIniziale,
  tappaPerXp,
  xpPerTappa,
  type StatoAtleta,
  type Voce,
} from "../../../scripts/simulazione-rating/motore";
import { REGOLE_V3 as R, variante } from "../../../scripts/simulazione-rating/regole";

const stato = (rating: number, extra: Partial<StatoAtleta> = {}): StatoAtleta => ({
  rating,
  lega: legaPer(rating, R),
  partenza: rating,
  gareConRating: 0,
  protezione: 0,
  xp: 0,
  gareFinite: 0,
  ...extra,
});
const arrivato = (id: number, posto: number, s: StatoAtleta): Voce => ({ id, esito: "finished", posto, stato: s });
const corsa5 = { sport: "run" as const, km: 5 };

describe("rating di partenza", () => {
  it("corsa: 10 km in 35' = 600, 15 punti in meno al minuto, tra 150 e 600", () => {
    expect(ratingDiPartenza("run", { tempoSecondi: 45 * 60, distanzaKm: 10 }, R)).toBe(450);
    expect(ratingDiPartenza("run", { tempoSecondi: 30 * 60, distanzaKm: 10 }, R)).toBe(600);
    expect(ratingDiPartenza("run", { tempoSecondi: 70 * 60, distanzaKm: 10 }, R)).toBe(150);
  });
  it("corsa: un tempo sui 5 km si moltiplica per 2,085", () => {
    // 25' × 2,085 = 52,125' → 600 − 15 × 17,125 = 343,1
    expect(ratingDiPartenza("run", { tempoSecondi: 25 * 60, distanzaKm: 5 }, R)).toBe(343);
  });
  it("bici: 2,0 W/kg = 150, 180 punti per W/kg, tetto a 600", () => {
    expect(ratingDiPartenza("bike", { wkg: 3 }, R)).toBe(330);
    expect(ratingDiPartenza("bike", { wkg: 5 }, R)).toBe(600);
    expect(ratingDiPartenza("bike", { wkg: 1.5 }, R)).toBe(150);
  });
  it("«Non lo so»: 150 / 250 / 350 / 450; chi salta parte da 250", () => {
    expect([1, 2, 3, 4].map((f) => ratingDiPartenza("run", { fasciaSettimanale: f as 1 | 2 | 3 | 4 }, R))).toEqual([150, 250, 350, 450]);
    expect(ratingDiPartenza("run", {}, R)).toBe(250);
    expect(statoIniziale("run", {}, R)).toMatchObject({ rating: 250, lega: "collina", partenza: 250 });
  });
  it("un tempo dichiarato conta più della fascia", () => {
    expect(ratingDiPartenza("run", { tempoSecondi: 45 * 60, distanzaKm: 10, fasciaSettimanale: 1 }, R)).toBe(450);
  });
});

describe("leghe e Tappe", () => {
  it("soglie delle leghe", () => {
    expect([0, 199, 200, 349, 350, 499, 500, 649, 650, 799, 800, 1000].map((r) => legaPer(r, R))).toEqual([
      "valle", "valle", "collina", "collina", "passo", "passo", "cresta", "cresta", "vetta", "vetta", "peaq", "peaq",
    ]);
  });
  it("Tappe: 200 per la 2, 250 per la 3, …", () => {
    expect(tappaPerXp(199, R)).toBe(1);
    expect(tappaPerXp(200, R)).toBe(2);
    expect(tappaPerXp(449, R)).toBe(2);
    expect(tappaPerXp(450, R)).toBe(3);
    expect([2, 3, 5, 10, 20].map((n) => xpPerTappa(n, R))).toEqual([200, 450, 1100, 3600, 12350]);
  });
});

describe("gara pilota (docs/05): 25 atleti a 250, un solo gruppo", () => {
  const voci: Voce[] = Array.from({ length: 25 }, (_, i) => ({
    id: i + 1,
    esito: "finished" as const,
    posto: i + 1,
    legaScelta: "collina" as const,
    stato: stato(400 + i), // il rating dichiarato non conta: vale quello della lega scelta
  }));
  const esiti = calcolaGruppo(voci, { sport: "run", km: 2.37, ratingDallaLegaScelta: true }, R);

  it("il più veloce +65, quello a metà +5, il più lento −55", () => {
    // K 120 / 24 = 5 punti a posto; atteso 12 su 24 confronti; +5 di benvenuto
    expect(esiti[0]).toMatchObject({ ratingPrima: 250, ratingDopo: 315, conRating: true });
    expect(esiti[12]).toMatchObject({ ratingDopo: 255 });
    expect(esiti[24]).toMatchObject({ ratingDopo: 195, legaDopo: "collina", retrocesso: false });
    expect(esiti[24]!.stato.partenza).toBe(250);
  });
  it("XP del primo: 100 + 12 (km) + 60 (podio) + 100 (rating, tetto) + 100 (prima gara) = 372, Tappa 2", () => {
    expect(esiti[0]!.xp).toBe(372);
    expect(esiti[0]!.tappaDopo).toBe(2);
    // l'ultimo: 100 + 12 + 100 = 212, comunque Tappa 2
    expect(esiti[24]!.xp).toBe(212);
    expect(esiti[24]!.tappaDopo).toBe(2);
  });
  it("la somma delle variazioni è solo il benvenuto (25 × 5)", () => {
    expect(esiti.reduce((t, e) => t + e.ratingDopo - e.ratingPrima, 0)).toBe(125);
  });
});

describe("variazione del rating", () => {
  // A a 400 contro quattro atleti a 300: atteso 0,7597 per confronto, 3,039 in tutto.
  const gruppo = (postoA: number, a: StatoAtleta): Voce[] => {
    const altri = [1, 2, 3, 4, 5].filter((p) => p !== postoA);
    return [arrivato(1, postoA, a), ...altri.map((p, i) => arrivato(i + 2, p, stato(300, { gareConRating: 5, gareFinite: 5 })))];
  };
  it("K 60 dopo le prime 3 gare, +5 nelle prime 10", () => {
    const e = calcolaGruppo(gruppo(1, stato(400, { gareConRating: 5, gareFinite: 5 })), corsa5, R)[0]!;
    expect(e.grezzo).toBe(14); // 60 / 4 × (4 − 3,039) = 14,4
    expect(e.ratingDopo).toBe(419);
  });
  it("niente benvenuto dalla undicesima gara", () => {
    const e = calcolaGruppo(gruppo(1, stato(400, { gareConRating: 10, gareFinite: 10 })), corsa5, R)[0]!;
    expect(e.ratingDopo).toBe(414);
  });
  it("K 120 nelle prime 3 gare", () => {
    const e = calcolaGruppo(gruppo(1, stato(400, { gareConRating: 2, gareFinite: 2 })), corsa5, R)[0]!;
    expect(e.grezzo).toBe(29); // 120 / 4 × 0,961 = 28,8
  });
  it("il favorito che arriva ultimo perde 46 (e riprende i 5 di benvenuto)", () => {
    const e = calcolaGruppo(gruppo(5, stato(400, { gareConRating: 5, gareFinite: 5 })), corsa5, R)[0]!;
    expect(e.grezzo).toBe(-46); // 15 × (0 − 3,039) = −45,6
    expect(e.ratingDopo).toBe(359);
  });
  it("meno di 5 classificati: solo XP", () => {
    const voci = [1, 2, 3, 4].map((p) => arrivato(p, p, stato(300)));
    const esiti = calcolaGruppo(voci, corsa5, R);
    expect(esiti.every((e) => !e.conRating && e.ratingDopo === 300 && e.stato.gareConRating === 0)).toBe(true);
    expect(esiti[0]!.xp).toBe(100 + 25 + 60 + 100); // arrivo, km, podio, prima gara
    expect(esiti[3]!.xp).toBe(100 + 25 + 100);
  });
  it("ritirati ultimi e pari tra loro; chi non parte non conta e non cambia", () => {
    const voci: Voce[] = [
      arrivato(1, 1, stato(300)),
      arrivato(2, 2, stato(300)),
      arrivato(3, 3, stato(300)),
      { id: 4, esito: "dnf", km: 2, stato: stato(300) },
      { id: 5, esito: "dnf", stato: stato(300) },
      { id: 6, esito: "dns", stato: stato(300) },
      { id: 7, esito: "dsq", stato: stato(300) },
    ];
    const esiti = calcolaGruppo(voci, corsa5, R);
    expect(esiti[3]).toMatchObject({ posto: 4, classificati: 5, conRating: true, grezzo: -45, ratingDopo: 255 }); // 120 / 4 × (0,5 − 2), niente benvenuto
    expect(esiti[3]!.xp).toBe(30 + 10);
    expect(esiti[4]!.xp).toBe(30);
    expect(esiti[5]).toMatchObject({ conRating: false, ratingDopo: 300, xp: 0, posto: null });
    expect(esiti[6]).toMatchObject({ conRating: false, ratingDopo: 300, xp: 0 });
    expect(esiti[5]!.stato).toEqual(voci[5]!.stato);
    // con due assenti in più il gruppo scende a 4 classificati e nessuno si muove
    const pochi = calcolaGruppo([...voci.slice(0, 4), { id: 5, esito: "dns", stato: stato(300) }], corsa5, R);
    expect(pochi.every((e) => !e.conRating)).toBe(true);
  });
  it("pavimento: mai più di 100 punti sotto la partenza", () => {
    const voci = [
      arrivato(1, 5, stato(205, { partenza: 300, lega: "collina", gareConRating: 12, gareFinite: 12 })),
      ...[1, 2, 3, 4].map((p) => arrivato(p + 1, p, stato(205, { gareConRating: 12, gareFinite: 12 }))),
    ];
    const e = calcolaGruppo(voci, corsa5, R)[0]!;
    expect(e.grezzo).toBe(-30);
    expect(e.ratingDopo).toBe(200);
    expect(e.ridatiDalPavimento).toBe(25);
  });
});

describe("promozione e retrocessione", () => {
  const vecchi = (rating: number, posti: number[]) => posti.map((p, i) => arrivato(i + 2, p, stato(rating, { gareConRating: 20, gareFinite: 20 })));
  it("promozione subito, +150 XP e 3 gare protette; poi si retrocede solo 25 punti sotto la soglia", () => {
    let a = stato(345, { gareConRating: 20, gareFinite: 20 });
    let e = calcolaGruppo([arrivato(1, 1, a), ...vecchi(345, [2, 3, 4, 5])], corsa5, R)[0]!;
    expect(e).toMatchObject({ ratingDopo: 375, legaDopo: "passo", promosso: true });
    expect(e.righeXp.find((r) => r.k === "promotion")?.xp).toBe(150);
    expect(e.stato.protezione).toBe(3);
    a = e.stato;
    // tre gare perse male: resta in Passo anche molto sotto la soglia
    for (let i = 0; i < 3; i++) {
      e = calcolaGruppo([arrivato(1, 5, a), ...vecchi(a.rating, [1, 2, 3, 4])], corsa5, R)[0]!;
      a = e.stato;
      expect(a.lega).toBe("passo");
    }
    expect(a.rating).toBe(285);
    expect(a.protezione).toBe(0);
    // quarta gara: 255 < 325, retrocede nella lega del suo rating
    e = calcolaGruppo([arrivato(1, 5, a), ...vecchi(a.rating, [1, 2, 3, 4])], corsa5, R)[0]!;
    expect(e).toMatchObject({ ratingDopo: 255, legaDopo: "collina", retrocesso: true });
  });
  it("senza protezione, sotto la soglia ma entro il margine si resta", () => {
    const a = stato(350, { gareConRating: 20, gareFinite: 20 });
    const e = calcolaGruppo([arrivato(1, 4, a), ...vecchi(350, [1, 2, 3, 5])], corsa5, R)[0]!;
    expect(e).toMatchObject({ ratingDopo: 335, legaDopo: "passo", retrocesso: false });
  });
});

describe("varianti delle regole", () => {
  it("cambia solo il numero indicato", () => {
    const v = variante(R, { rating: { k: 40 }, start: { run: { max: 700 } } });
    expect(v.rating.k).toBe(40);
    expect(v.rating.k_first_races).toBe(120);
    expect(v.start.run).toMatchObject({ max: 700, min: 150 });
    expect(R.rating.k).toBe(60);
    expect(ratingDiPartenza("run", { tempoSecondi: 30 * 60, distanzaKm: 10 }, v)).toBe(675);
  });
});
