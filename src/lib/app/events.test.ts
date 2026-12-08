import { afterEach, describe, expect, it, vi } from "vitest";
import { byRelevance, dateParts, hasStarted, isUpcoming, PILOT_DATE, soonestFirst, type AppEvent } from "./events";

// Races are in Italy: what the athlete reads must not depend on the zone of the phone or of the server.
describe("race dates in Italian time", () => {
  afterEach(() => vi.useRealTimers());
  const race = (startsAt: string | null) => ({ id: "x", startsAt }) as AppEvent;

  it("shows the pilot start at 16:05, Italian time", () => {
    expect(dateParts(PILOT_DATE, "it").time).toBe("16:05");
    expect(dateParts(PILOT_DATE, "en").day).toBe("31");
    // The short date of Figma, without the comma that en-GB would add.
    expect(dateParts(PILOT_DATE, "it").short).toBe("dom 31 gen");
    expect(dateParts(PILOT_DATE, "en").short).toBe("Sun 31 Jan");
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

// A race with the date to be announced keeps a placeholder start in the database: it must never pass a race with a real date.
describe("races with the date to be announced", () => {
  afterEach(() => vi.useRealTimers());
  const race = (id: string, startsAt: string | null) => ({ id, startsAt }) as AppEvent;
  const ids = (l: AppEvent[]) => l.map((e) => e.id);

  it("come after the races with a date", () => {
    expect(ids(soonestFirst([race("tbd", null), race("feb", "2027-02-14T09:00:00Z"), race("jan", PILOT_DATE), race("tbd2", null)])))
      .toEqual(["jan", "feb", "tbd", "tbd2"]);
  });
  it("stay after the upcoming races and before the past ones", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2027-01-15T10:00:00Z"));
    const list = [race("old", "2026-12-20T09:00:00Z"), race("tbd", null), race("feb", "2027-02-14T09:00:00Z"), race("older", "2026-11-01T09:00:00Z"), race("jan", PILOT_DATE)];
    expect(ids(byRelevance(list))).toEqual(["jan", "feb", "tbd", "old", "older"]);
  });
});
