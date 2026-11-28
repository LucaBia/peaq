import { describe, expect, it } from "vitest";
import { summarize, type RaceResult, type RatingPoint } from "./stats";

const res = (position: number | null, status = "finished", distanceM = 5000): RaceResult => ({ sport: "run", status, position, distanceM, timeMs: null, eventTitle: "Gara", at: null });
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
});
