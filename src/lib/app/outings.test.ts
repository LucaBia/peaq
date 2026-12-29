import { describe, expect, it } from "vitest";
import { outingArgs, outingDay, outingError, outingInput, outingNeed, outingWhen, toOuting, toOutingDetail, type OutingInput } from "./outings";
import { onlyClub, toRaceClub, toRaceGroups, type RankingRowDb } from "./results";

/** Uscite di club (docs/sql/26): il modulo dice cosa manca con gli stessi limiti del database. */
const now = Date.parse("2026-11-10T12:00:00Z");
const ok: OutingInput = { title: "Corsa di gruppo", when: "2026-11-12T19:00", meetingPoint: "Parco Sempione, Arco della Pace", details: "8 km · passo tranquillo", sport: "run", route: "" };

describe("uscite · il modulo", () => {
  it("dice cosa manca, nell'ordine dei campi", () => {
    expect(outingNeed(ok, now)).toBeNull();
    expect(outingNeed({ ...ok, title: "  a  " }, now)).toBe("title");
    expect(outingNeed({ ...ok, title: "x".repeat(61) }, now)).toBe("title");
    expect(outingNeed({ ...ok, when: "" }, now)).toBe("when");
    expect(outingNeed({ ...ok, when: "2026-11-10T12:30" }, now)).toBe("past"); // 12:30 in Italia sono le 11:30 UTC: già passate
    expect(outingNeed({ ...ok, when: "2027-02-10T10:00" }, now)).toBe("far");
    expect(outingNeed({ ...ok, meetingPoint: " P " }, now)).toBe("place");
    expect(outingNeed({ ...ok, details: "x".repeat(201) }, now)).toBe("details");
    expect(outingNeed({ ...ok, details: "" }, now)).toBeNull();
    expect(outingNeed({ ...ok, route: "https://www.strava.com/routes/1" }, now)).toBe("route");
    expect(outingNeed({ ...ok, route: "https://www.komoot.com/it-IT/tour/123456" }, now)).toBeNull();
  });

  it("al database: l'ora d'Italia in UTC, spazi tolti, campi facoltativi vuoti come null, link Komoot nella forma salvata", () => {
    expect(outingArgs({ ...ok, title: "  Corsa   di gruppo ", details: "  ", route: " https://www.komoot.com/it-IT/tour/123456 " })).toEqual({
      _title: "Corsa di gruppo", _starts_at: "2026-11-12T18:00:00.000Z", _meeting_point: "Parco Sempione, Arco della Pace", _details: null, _sport: "run",
      _route_url: "https://www.komoot.com/it-it/tour/123456",
    });
  });

  it("un'uscita salvata riempie il modulo per modificarla", () => {
    const o = toOuting({ id: "o1", title: "Corsa", starts_at: "2026-07-02T17:00:00Z", meeting_point: "Prato", details: null, sport: "bike", route_url: null, status: "scheduled", going: 3, me_going: true, can_manage: true });
    expect(outingInput(o)).toEqual({ title: "Corsa", when: "2026-07-02T19:00", meetingPoint: "Prato", details: "", sport: "bike", route: "" });
  });

  it("data come in Figma: «gio 12 nov · 19:00»", () => {
    expect(outingWhen("2026-11-12T18:00:00Z", "it")).toBe("gio 12 nov · 19:00");
    expect(outingWhen("2026-11-12T18:00:00Z", "en")).toBe("Thu 12 Nov · 19:00");
    // The day alone, for «Prossima gara insieme» (Figma G3: «mar 10 nov · 5 membri iscritti»).
    expect(outingDay("2026-11-10T18:15:00Z", "it")).toBe("mar 10 nov");
    expect(outingDay("2026-11-10T18:15:00Z", "en")).toBe("Tue 10 Nov");
  });

  it("i rifiuti del database diventano un testo", () => {
    const e = (m: string) => outingError(new Error(m));
    expect([e("forbidden"), e("outing_closed"), e("too_many"), e("club_not_active"), e("invalid_time"), e("invalid_route"), e("not_found"), e("Failed to fetch")])
      .toEqual(["forbidden", "closed", "tooMany", "clubNotActive", "past", "route", "notFound", "generic"]);
  });

  it("la pagina di un'uscita: chi partecipa come lo dà il database", () => {
    const d = toOutingDetail({
      id: "o1", title: "Corsa", starts_at: "2026-11-12T18:00:00Z", meeting_point: "Arco", details: "8 km", sport: "run", route_url: null, status: "cancelled", going: 2, me_going: false, can_manage: false,
      club_id: "k1", club_name: "Whyrun Milano", club_color: "blue", club_sport: "run", my_role: "member", created_by: null, open: false,
      participants: [{ user_id: "u1", username: "elenab", role: "vice", league: "cresta", rating: 598 }],
    });
    expect(d.status).toBe("cancelled");
    expect(d.participants).toEqual([{ userId: "u1", username: "elenab", role: "vice", league: "cresta", rating: 598 }]);
  });
});

describe("classifica della gara · il mio club", () => {
  const riga = (over: Partial<RankingRowDb>): RankingRowDb =>
    ({ user_id: "x", username: "x", bib_number: null, status: "finished", place: null, league: "cresta", wave_number: 1, wave_leagues: ["cresta"], delta: null, classified: 6, is_me: false, ...over });
  const gruppi = toRaceGroups([
    riga({ user_id: "a", username: "a", place: 1 }), riga({ user_id: "b", username: "b", place: 2 }),
    riga({ user_id: "c", username: "c", place: 1, wave_number: 2, wave_leagues: ["passo"] }),
  ]);

  it("tiene solo i membri, ognuno con il posto della sua partenza; le partenze senza membri spariscono", () => {
    const solo = onlyClub(gruppi, ["b", "z"]);
    expect(solo.map((g) => [g.key, g.rows.map((r) => `${r.place} ${r.userId}`)])).toEqual([["1", ["2 b"]]]);
    expect(solo[0]!.classified).toBe(6);
  });

  it("i punti club: gare che contano × punti; null se la gara è di uno sport che non conta per il club", () => {
    const db = { club_id: "k1", name: "Whyrun", color: "blue", sport: "run", members: 18, in_race: 5, counted: 5, finish_points: 10, user_ids: ["a"] };
    expect(toRaceClub(db)).toEqual({ id: "k1", name: "Whyrun", color: "blue", members: 18, inRace: 5, points: 50, finishPoints: 10, userIds: ["a"] });
    expect(toRaceClub({ ...db, counted: null })!.points).toBeNull();
    expect(toRaceClub(null)).toBeNull();
  });
});
