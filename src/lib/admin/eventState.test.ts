import { describe, expect, it } from "vitest";
import type { AdminEvent } from "./extra";
import { eventState, matchesFilter, type EventStateKey } from "./eventState";

const HOUR = 3_600_000, DAY = 24 * HOUR;
const START = Date.parse("2027-01-31T15:05:00.000Z");
const ev = (patch: Partial<AdminEvent> = {}) => ({
  status: "published", signup_mode: "register", signup_open: true, starts_at: new Date(START).toISOString(), date_tbd: false, capacity: 25,
  registration_opens_at: null, registration_closes_at: null, ...patch,
}) as unknown as AdminEvent;
const key = (e: AdminEvent, taken: number | null, now: number, hasResults = false) => eventState(e, { taken, now, hasResults }).key;

describe("eventState", () => {
  it("draft and cancelled are the race's own status, whatever the date", () => {
    expect(key(ev({ status: "draft" }), 0, START - 10 * DAY)).toBe("draft");
    expect(key(ev({ status: "cancelled" }), 5, START + 10 * DAY)).toBe("cancelled");
  });
  it("full signup: opens at its date, open, sold out, closed 24 hours before the start", () => {
    expect(eventState(ev(), { taken: 0, now: START - 40 * DAY })).toEqual({ key: "opens", at: new Date(START - 28 * DAY).toISOString() });
    expect(key(ev(), 3, START - 10 * DAY)).toBe("open");
    expect(key(ev(), 25, START - 10 * DAY)).toBe("soldout");
    expect(key(ev(), 25, START - 12 * HOUR)).toBe("closed");
  });
  it("signups switched off say closed, also before the window; the free confirmation has no window", () => {
    expect(key(ev({ signup_open: false }), 0, START - 40 * DAY)).toBe("closed");
    expect(key(ev({ signup_mode: "choose_league" }), 3, START - 40 * DAY)).toBe("open");
    expect(key(ev({ signup_mode: "choose_league" }), 25, START - 2 * DAY)).toBe("soldout");
  });
  it("without a number of places or without the count a race is never sold out", () => {
    expect(key(ev({ capacity: null }), 100, START - 10 * DAY)).toBe("open");
    expect(key(ev(), null, START - 10 * DAY)).toBe("open");
  });
  it("athletes added by hand, or a date still to be fixed, is just published", () => {
    expect(key(ev({ signup_mode: "none" }), 0, START - DAY)).toBe("published");
    expect(key(ev({ date_tbd: true, signup_mode: "none" }), 0, START + 30 * DAY)).toBe("published");
  });
  it("running from the start for 6 hours, then finished; published results finish it at once", () => {
    expect(key(ev(), 25, START + HOUR)).toBe("running");
    expect(key(ev(), 25, START + 6 * HOUR)).toBe("finished");
    expect(key(ev(), 25, START + 2 * HOUR, true)).toBe("finished");
  });
  it("the filters: upcoming holds what is not draft, cancelled or finished", () => {
    const all: EventStateKey[] = ["draft", "published", "opens", "open", "soldout", "closed", "running", "finished", "cancelled"];
    expect(all.filter((s) => matchesFilter(s, "upcoming"))).toEqual(["published", "opens", "open", "soldout", "closed", "running"]);
    expect(all.filter((s) => matchesFilter(s, "finished"))).toEqual(["finished"]);
    expect(all.filter((s) => matchesFilter(s, "all"))).toHaveLength(9);
    expect(all.filter((s) => matchesFilter(s, "draft"))).toEqual(["draft"]);
    expect(all.filter((s) => matchesFilter(s, "cancelled"))).toEqual(["cancelled"]);
  });
});
