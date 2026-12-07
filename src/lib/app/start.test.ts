import { describe, expect, it } from "vitest";
import { isWeeklyBand, leagueFor, startFromRun, startFromWkg, WEEKLY_BANDS, weeklyLabel, weeklyStart } from "./rating";
import { readPerf, startEstimate } from "./validation";
import { ratingGap, toFollowEntry } from "./rankings";
import { buildExport, exportFileName } from "./export";

describe("start rating: «Non lo so» and the estimate shown at sign-up", () => {
  it("gives 150 / 250 / 350 / 450 for the four weekly bands, never above Passo", () => {
    expect(WEEKLY_BANDS.map(weeklyStart)).toEqual([150, 250, 350, 450]);
    expect(WEEKLY_BANDS.map((b) => leagueFor(weeklyStart(b)))).toEqual(["valle", "collina", "passo", "passo"]);
  });
  it("writes the bands as in Figma A9b", () => {
    expect(WEEKLY_BANDS.map((b) => weeklyLabel("run", b))).toEqual(["< 10 km", "10–25 km", "25–50 km", "> 50 km"]);
    expect(WEEKLY_BANDS.map((b) => weeklyLabel("bike", b))).toEqual(["< 50 km", "50–150 km", "150–300 km", "> 300 km"]);
  });
  it("accepts only bands from 1 to 4", () => {
    expect([1, 4].every(isWeeklyBand)).toBe(true);
    expect([0, 5, "2", null, undefined].some(isWeeklyBand)).toBe(false);
  });
  it("finds the league of a rating at the thresholds", () => {
    expect([0, 199, 200, 349, 350, 499, 500, 650, 800, 1000].map(leagueFor)).toEqual(["valle", "valle", "collina", "collina", "passo", "passo", "cresta", "vetta", "peaq", "peaq"]);
  });
  // The same numbers as the database dry run (docs/sql/prove/11-prova-a-secco.sql).
  it("converts a time and the W/kg like the database", () => {
    expect(startFromRun(10, 48 * 60)).toBe(405);
    expect(startFromRun(10, 30 * 60)).toBe(600);
    expect(startFromRun(5, 25 * 60)).toBe(343);
    expect(startFromRun(10, 80 * 60)).toBe(150);
    expect(startFromWkg(3.2)).toBe(366);
    expect(startFromWkg(4.6)).toBe(600);
    expect(startFromWkg(1)).toBe(150);
  });
  it("reads «Non lo so»: the time typed before no longer counts, the band does", () => {
    const p = readPerf({ runMin: "25", runSec: "00", runUnknown: true, runBand: 3, wkg: "3,2" }, true, true);
    expect(p.runEntered).toBe(false);
    expect(p.runErr).toBe(false);
    expect(p.runBand).toBe(3);
    expect(p.bikeEntered).toBe(true);
    expect(p.bikeBand).toBeNull();
  });
  it("ignores the band of a sport not shown, or chosen without «Non lo so»", () => {
    expect(readPerf({ bikeUnknown: true, bikeBand: 2 }, true, false).bikeBand).toBeNull();
    expect(readPerf({ runBand: 2 }, true, false).runBand).toBeNull();
  });
  it("estimates the start rating: time or W/kg first, then the band, then 250", () => {
    expect(startEstimate({ runKm: 10, runMin: "55", runSec: "00" }, "run")).toBe(300);
    expect(startEstimate({ runUnknown: true, runBand: 1 }, "run")).toBe(150);
    expect(startEstimate({ runUnknown: true }, "run")).toBe(250);
    expect(startEstimate({}, "bike")).toBe(250);
    expect(startEstimate({ wkg: "3.2" }, "bike")).toBe(366);
    expect(startEstimate({ wkg: "9" }, "bike")).toBe(250); // not plausible: the baseline, as the database would refuse it
    expect(startEstimate({ bikeUnknown: true, bikeBand: 4, wkg: "3.2" }, "bike")).toBe(450);
  });
});

describe("«Seguiti» ranking", () => {
  it("says how far another athlete is from your rating", () => {
    expect(ratingGap(688, 612)).toEqual({ side: "ahead", n: 76 });
    expect(ratingGap(604, 612)).toEqual({ side: "behind", n: 8 });
    expect(ratingGap(612, 612)).toEqual({ side: "level", n: 0 });
  });
  it("maps a database row, keeping the city", () => {
    expect(toFollowEntry({ user_id: "u1", username: "AndreaG", rating: 688, league: "vetta", rank: "1", city: "Milano" }))
      .toEqual({ userId: "u1", username: "AndreaG", rating: 688, league: "vetta", rank: 1, city: "Milano" });
  });
});

describe("«Scarica i miei dati»", () => {
  const now = new Date("2026-12-07T10:00:00Z");
  it("keeps what was read and names what was not", () => {
    const file = buildExport("u1", "a@b.it", { athlete_profiles: [{ username: "elenab" }], results: new Error("no"), athlete_private: undefined }, now);
    expect(file.data).toEqual({ athlete_profiles: [{ username: "elenab" }], athlete_private: null });
    expect(file.not_read).toEqual(["results"]);
    expect(file.exported_at).toBe("2026-12-07T10:00:00.000Z");
    expect(file.user_id).toBe("u1");
  });
  it("names the file after the username and the day", () => {
    expect(exportFileName("elena.b", now)).toBe("peaq-elena.b-2026-12-07.json");
    expect(exportFileName("../x y", now)).toBe("peaq-..xy-2026-12-07.json");
    expect(exportFileName(null, now)).toBe("peaq-dati-2026-12-07.json");
  });
});
