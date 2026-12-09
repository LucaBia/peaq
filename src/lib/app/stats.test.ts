import { describe, expect, it } from "vitest";
import { appDict } from "./i18n";
import type { AppEvent } from "./events";
import { byMonth, daysTo, lobbyPhrase, newestFirst, raceDelta, summarize, toAthleteStats, toMyRaces, upcomingMine, type MyRaceDb, type RaceResult, type RatingPoint } from "./stats";

const res = (position: number | null, status = "finished", distanceM = 5000, at: string | null = null): RaceResult => ({ sport: "run", status, position, distanceM, timeMs: null, eventTitle: "Gara", at });
const pt = (rating: number, delta: number, eventTitle = "Gara"): RatingPoint => ({ at: "2027-01-30T18:30:00Z", rating, delta, eventTitle });

describe("summarize", () => {
  it("is all empty before the first race", () => {
    expect(summarize([], [], 300)).toEqual({ races: 0, podiums: 0, podiumPlaces: [], km: 0, avgPlace: null, maxRating: null, best: null });
  });
  it("counts finished races, podiums, km, average place, best rating and best race", () => {
    const s = summarize([res(1), res(4), res(null, "dnf"), res(3, "finished", 10000)], [pt(320, 20), pt(378, 58, "Parco Nord 5K"), pt(360, -18)], 360);
    expect([s.races, s.podiums, s.km, s.avgPlace, s.maxRating]).toEqual([3, 2, 20, 3, 378]);
    expect(s.podiumPlaces).toEqual([1, 3]);
    expect(s.best?.eventTitle).toBe("Parco Nord 5K");
  });
  it("works with one race", () => {
    const s = summarize([res(2, "finished", 3500)], [pt(262, 12, "Gara pilota PEAQ")], 262);
    expect(s).toEqual({ races: 1, podiums: 1, podiumPlaces: [2], km: 3.5, avgPlace: 2, maxRating: 262, best: pt(262, 12, "Gara pilota PEAQ") });
  });
  it("after one race that went down, the highest rating is the one before it", () => {
    const s = summarize([res(9)], [pt(238, -12)], 238);
    expect([s.maxRating, s.best]).toEqual([250, null]);
  });
  it("with only negative changes there is no best race and the highest rating is the starting one", () => {
    const s = summarize([res(8), res(11)], [pt(330, -20), pt(315, -15)], 315);
    expect([s.races, s.podiums, s.maxRating, s.best]).toEqual([2, 0, 350, null]);
  });
  it("a race that only did not finish counts for the rating, not for races, km and places", () => {
    const s = summarize([res(null, "dnf")], [pt(240, -10)], 240);
    expect(s).toEqual({ races: 0, podiums: 0, podiumPlaces: [], km: 0, avgPlace: null, maxRating: 250, best: null });
  });
});

describe("newestFirst", () => {
  it("puts the latest race on top and a result without a date last, without touching the list it was given", () => {
    const list = [res(1, "finished", 5000, "2027-01-30T18:30:00+00:00"), res(2, "finished", 5000, null), res(3, "finished", 5000, "2027-03-14T09:00:00+00:00"), res(4, "finished", 5000, "2026-12-01T18:30:00+00:00")];
    expect(newestFirst(list).map((r) => r.position)).toEqual([3, 1, 4, 2]);
    expect(list.map((r) => r.position)).toEqual([1, 2, 3, 4]);
  });
});

describe("toAthleteStats", () => {
  it("splits the rating history by sport, turns km into metres and puts the latest race on top", () => {
    const s = toAthleteStats({
      member_since: "2026-11-12T10:00:00Z", follows_me: true, city_rank: { run: 2 },
      points: [{ discipline: "run", at: "2027-01-30T18:30:00Z", rating: 430, delta: 30, event_title: "Gara pilota PEAQ" }, { discipline: "bike", at: "2027-02-14T09:00:00Z", rating: 310, delta: -8, event_title: null }],
      results: [
        { discipline: "run", status: "finished", position: 4, km: 3.5, delta: 30, event_title: "Gara pilota PEAQ", at: "2027-01-30T18:30:00Z" },
        { discipline: "run", status: "dnf", position: null, km: null, delta: null, event_title: "Brenta River 5K", at: "2027-03-14T09:00:00Z" },
      ],
    });
    expect([s.followsMe, s.cityRank, s.points.run.map((p) => p.delta), s.points.bike.map((p) => p.rating)]).toEqual([true, { run: 2 }, [30], [310]]);
    expect(s.results.map((r) => [r.eventTitle, r.distanceM, r.delta, r.timeMs])).toEqual([["Brenta River 5K", null, null, null], ["Gara pilota PEAQ", 3500, 30, null]]);
  });
  it("is empty, not broken, for an athlete with no races", () => {
    expect(toAthleteStats({ member_since: null, follows_me: false, city_rank: null, points: null, results: null })).toEqual({ memberSince: null, followsMe: false, cityRank: {}, points: { run: [], bike: [] }, results: [] });
  });
});

describe("my races (docs/sql/34)", () => {
  const row = (over: Partial<MyRaceDb>): MyRaceDb => ({
    event_id: "e1", discipline: "run", title: "Gara pilota PEAQ", starts_at: "2027-01-31T15:05:00Z", status: "finished", place: 4, rated: true,
    rating_before: 250, rating_after: 296, league_before: "collina", league_after: "collina", promoted: false, xp: 271, km: "2.37", ...over,
  });

  it("toMyRaces: one race per id, leagues checked, km as a number; a row of another sport is left out", () => {
    const m = toMyRaces([row({}), row({ event_id: "e2", discipline: "both" }), row({ event_id: "e3", status: "dns", place: null, rated: false, rating_before: null, rating_after: null, league_after: null, xp: 0, km: null, league_before: "boh" })]);
    expect(Object.keys(m)).toEqual(["e1", "e3"]);
    expect(m["e1"]).toEqual({ eventId: "e1", sport: "run", title: "Gara pilota PEAQ", at: "2027-01-31T15:05:00Z", status: "finished", place: 4, rated: true,
      ratingBefore: 250, ratingAfter: 296, league: "collina", leagueAfter: "collina", promoted: false, xp: 271, km: 2.37 });
    expect([m["e3"]!.league, m["e3"]!.ratingAfter, m["e3"]!.km]).toEqual([null, null, null]);
  });

  it("raceDelta: the change only for a race that moved the rating", () => {
    const m = toMyRaces([row({}), row({ event_id: "e2", rated: false, rating_after: 250 }), row({ event_id: "e3", status: "dns", rated: false, rating_before: null, rating_after: null })]);
    expect([raceDelta(m["e1"]!), raceDelta(m["e2"]!), raceDelta(m["e3"]!)]).toEqual([46, null, null]);
  });

  it("byMonth: one group per month in Italian time, in the order of the list; races without a date last", () => {
    const g = byMonth([{ at: "2026-10-31T23:30:00Z" }, { at: "2026-10-12T08:00:00Z" }, { at: null }, { at: "2026-09-28T18:00:00Z" }]);
    // 31 October 23:30 UTC is already 1 November in Italy.
    expect(g.map((x) => [x.key, x.items.length])).toEqual([["2026-11", 1], ["2026-10", 1], ["2026-09", 1], ["", 1]]);
  });

  it("upcomingMine: only races to come where I have a spot, a payment, the waiting list or an offer", () => {
    const e = (id: string, startsAt: string | null) => ({ id, startsAt }) as AppEvent;
    const races = [e("past", "2020-01-01T10:00:00Z"), e("mine", "2031-01-01T10:00:00Z"), e("other", "2031-02-01T10:00:00Z"), e("done", "2031-03-01T10:00:00Z"), e("waiting", null)];
    const mine = { past: { status: "confirmed" }, mine: { status: "confirmed" }, done: { status: "finished" }, waiting: { status: "waiting" } };
    expect(upcomingMine(races, mine).map((x) => x.id)).toEqual(["mine", "waiting"]);
  });

  it("daysTo: calendar days in Italy (0 today, 1 tomorrow even two hours away), null without a date", () => {
    const now = Date.parse("2026-12-09T22:30:00Z"); // 23:30 in Rome
    expect([daysTo("2026-12-09T05:00:00Z", now), daysTo("2026-12-10T00:30:00Z", now), daysTo("2026-12-21T18:00:00Z", now), daysTo(null, now)]).toEqual([0, 1, 12, null]);
  });

  it("lobbyPhrase: open, opens today at a time, opens another day; nothing after it closed or without a date", () => {
    const t = appDict.it, now = Date.parse("2026-12-09T10:00:00Z"); // 11:00 in Rome
    expect(lobbyPhrase(t, "it", "2026-12-10T05:00:00Z", now)).toBe("lobby aperta");
    expect(lobbyPhrase(t, "it", "2026-12-10T15:05:00Z", now)).toBe("la lobby apre alle 16:05");
    expect(lobbyPhrase(t, "it", "2026-12-20T09:00:00Z", now)).toBe("la lobby apre il 19 dic");
    expect(lobbyPhrase(appDict.en, "en", "2026-12-20T09:00:00Z", now)).toBe("lobby opens 19 Dec");
    expect(lobbyPhrase(t, "it", "2026-12-07T10:00:00Z", now)).toBeNull();
    expect(lobbyPhrase(t, "it", null, now)).toBeNull();
  });
});
