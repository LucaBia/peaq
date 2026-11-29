import { describe, expect, it } from "vitest";
import { newestFirst, summarize, toAthleteStats, type RaceResult, type RatingPoint } from "./stats";

const res = (position: number | null, status = "finished", distanceM = 5000, at: string | null = null): RaceResult => ({ sport: "run", status, position, distanceM, timeMs: null, eventTitle: "Gara", at });
const pt = (rating: number, delta: number, eventTitle = "Gara"): RatingPoint => ({ at: "2027-01-30T18:30:00Z", rating, delta, eventTitle });

describe("summarize", () => {
  it("is all empty before the first race", () => {
    expect(summarize([], [], 300)).toEqual({ races: 0, podiums: 0, km: 0, avgPlace: null, maxRating: null, best: null });
  });
  it("counts finished races, podiums, km, average place, best rating and best race", () => {
    const s = summarize([res(1), res(4), res(null, "dnf"), res(3, "finished", 10000)], [pt(320, 20), pt(378, 58, "Parco Nord 5K"), pt(360, -18)], 360);
    expect([s.races, s.podiums, s.km, s.avgPlace, s.maxRating]).toEqual([3, 2, 20, 3, 378]);
    expect(s.best?.eventTitle).toBe("Parco Nord 5K");
  });
  it("works with one race", () => {
    const s = summarize([res(2, "finished", 3500)], [pt(262, 12, "Gara pilota PEAQ")], 262);
    expect(s).toEqual({ races: 1, podiums: 1, km: 3.5, avgPlace: 2, maxRating: 262, best: pt(262, 12, "Gara pilota PEAQ") });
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
    expect(s).toEqual({ races: 0, podiums: 0, km: 0, avgPlace: null, maxRating: 250, best: null });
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
