import { afterEach, describe, expect, it, vi } from "vitest";
import { dateParts, hasStarted, isUpcoming, PILOT_DATE, type AppEvent } from "./events";

// Races are in Italy: what the athlete reads must not depend on the zone of the phone or of the server.
describe("race dates in Italian time", () => {
  afterEach(() => vi.useRealTimers());
  const race = (startsAt: string | null) => ({ id: "x", startsAt }) as AppEvent;

  it("shows the pilot start at 16:05, Italian time", () => {
    expect(dateParts(PILOT_DATE, "it").time).toBe("16:05");
    expect(dateParts(PILOT_DATE, "en").day).toBe("31");
  });
  it("keeps a race upcoming until midnight in Italy", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2027-01-31T22:30:00Z")); // 23:30 in Italy, same day
    expect(isUpcoming(race(PILOT_DATE))).toBe(true);
    vi.setSystemTime(new Date("2027-01-31T23:30:00Z")); // 00:30 in Italy, the day after
    expect(isUpcoming(race(PILOT_DATE))).toBe(false);
  });
  it("knows when a race has started (never with the date to be announced)", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2027-01-31T15:04:00Z"));
    expect(hasStarted(race(PILOT_DATE))).toBe(false);
    vi.setSystemTime(new Date("2027-01-31T15:05:00Z"));
    expect(hasStarted(race(PILOT_DATE))).toBe(true);
    expect(hasStarted(race(null))).toBe(false);
  });
});
