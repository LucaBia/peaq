import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AppEvent, EventSummary } from "./events";
import {
  calendarRange, dayLabel, eventBadge, lastEventsSearch, monthLabel, monthWeeks, offerLeft, parseEventsSearch, raceDay, racesByDay,
  rememberEventsSearch, savedLayout, saveLayout, searchEvents, shiftMonth, startMonth, weekdayInitials,
} from "./eventViews";

const race = (over: Partial<AppEvent>): AppEvent => ({ id: "x", title: "Gara", startsAt: null, location: null, capacity: null, signup: "none", signupOpen: false, ...over }) as AppEvent;
const sum = (over: Partial<EventSummary>): EventSummary => ({ taken: 0, waiting: 0, opensAt: null, opensAtAll: null, closesAt: null, ...over });

describe("the view of the Events tab", () => {
  beforeEach(() => { localStorage.clear(); sessionStorage.clear(); });

  it("remembers posters or list on this phone, posters at first", () => {
    expect(savedLayout()).toBe("cards");
    saveLayout("list");
    expect(savedLayout()).toBe("list");
    localStorage.setItem("peaq-events-view", "altro");
    expect(savedLayout()).toBe("cards");
  });
  it("reads calendar and search from the address and drops the rest", () => {
    expect(parseEventsSearch({})).toEqual({});
    expect(parseEventsSearch({ view: "calendar", m: "2027-01", q: "x" })).toEqual({ view: "calendar", m: "2027-01" });
    expect(parseEventsSearch({ view: "calendar", m: "2027-13" })).toEqual({ view: "calendar" });
    expect(parseEventsSearch({ view: "search", q: "night", m: "2027-01" })).toEqual({ view: "search", q: "night" });
    expect(parseEventsSearch({ view: "search", q: 10 })).toEqual({ view: "search", q: "10" });
    expect(parseEventsSearch({ view: "list", q: "night" })).toEqual({});
    expect(parseEventsSearch({ view: "search", q: "a".repeat(80) }).q).toHaveLength(60);
  });
  it("remembers where the athlete was, for the back arrow of a race", () => {
    expect(lastEventsSearch()).toEqual({});
    rememberEventsSearch({ view: "calendar", m: "2027-01" });
    expect(lastEventsSearch()).toEqual({ view: "calendar", m: "2027-01" });
    sessionStorage.setItem("peaq-events-back", "non è json");
    expect(lastEventsSearch()).toEqual({});
  });
});

describe("searching the races", () => {
  const list = [race({ id: "night", title: "Night 10K", location: "Milano" }), race({ id: "navigli", title: "Nightrun Navigli 5K", location: "Milano" }), race({ id: "citta", title: "Giro di città", location: "Padova" })];
  const ids = (q: string) => searchEvents(list, q).map((e) => e.id);

  it("looks in the title and in the place, whatever the case and the accents", () => {
    expect(ids("nig")).toEqual(["night", "navigli"]);
    expect(ids("MILANO")).toEqual(["night", "navigli"]);
    expect(ids("citta")).toEqual(["citta"]);
    expect(ids("padova giro")).toEqual(["citta"]);
  });
  it("finds nothing when nothing is typed or nothing matches", () => {
    expect(ids("  ")).toEqual([]);
    expect(ids("roma")).toEqual([]);
  });
});

describe("the calendar of the races", () => {
  it("puts a race on its day in Italian time", () => {
    expect(raceDay("2027-01-31T15:05:00Z")).toBe("2027-01-31");
    expect(raceDay("2026-12-31T23:30:00Z")).toBe("2027-01-01"); // 00:30 in Italy
  });
  it("draws the weeks of a month from Monday", () => {
    const nov = monthWeeks("2026-11"); // 1 November 2026 is a Sunday
    expect(nov[0]).toEqual([null, null, null, null, null, null, "2026-11-01"]);
    expect(nov).toHaveLength(6);
    expect(nov[5]).toEqual(["2026-11-30", null, null, null, null, null, null]);
    const feb = monthWeeks("2027-02"); // 1 February 2027 is a Monday, 28 days
    expect(feb).toHaveLength(4);
    expect(feb[0]![0]).toBe("2027-02-01");
    expect(feb[3]![6]).toBe("2027-02-28");
  });
  it("moves across the years", () => {
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2027-01", -1)).toBe("2026-12");
    expect(shiftMonth("2026-11", 0)).toBe("2026-11");
  });
  it("names months, days and weekdays in the app language", () => {
    expect(monthLabel("2026-11", "it")).toBe("Novembre 2026");
    expect(monthLabel("2026-11", "en")).toBe("November 2026");
    expect(dayLabel("2026-11-10", "it")).toBe("martedì 10 novembre");
    expect(weekdayInitials("it")).toEqual(["L", "M", "M", "G", "V", "S", "D"]);
    expect(weekdayInitials("en")).toEqual(["M", "T", "W", "T", "F", "S", "S"]);
  });
  it("groups the races by day, earliest first, leaving out those without a date", () => {
    const byDay = racesByDay([race({ id: "sera", startsAt: "2027-01-31T18:00:00Z" }), race({ id: "tbd" }), race({ id: "pomeriggio", startsAt: "2027-01-31T15:05:00Z" }), race({ id: "feb", startsAt: "2027-02-14T09:00:00Z" })]);
    expect(Object.keys(byDay).sort()).toEqual(["2027-01-31", "2027-02-14"]);
    expect(byDay["2027-01-31"]!.map((e) => e.id)).toEqual(["pomeriggio", "sera"]);
  });
  it("opens on the month of the next race and reaches from the first to the last race", () => {
    const now = Date.parse("2026-12-08T10:00:00Z");
    const list = [race({ startsAt: "2026-10-04T08:00:00Z" }), race({ startsAt: "2027-01-31T15:05:00Z" }), race({ startsAt: null })];
    expect(startMonth(list, now)).toBe("2027-01");
    expect(calendarRange(list, now)).toEqual({ min: "2026-10", max: "2027-01" });
    expect(startMonth([race({ startsAt: "2026-10-04T08:00:00Z" })], now)).toBe("2026-12");
    expect(calendarRange([], now)).toEqual({ min: "2026-12", max: "2026-12" });
  });
});

describe("what a race says in the list", () => {
  const now = Date.parse("2027-01-10T10:00:00Z");
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date(now)); });
  afterEach(() => vi.useRealTimers());
  const open = race({ startsAt: "2027-01-31T15:05:00Z", capacity: 60, signup: "register", signupOpen: true });

  it("says my own place first", () => {
    expect(eventBadge(open, { status: "confirmed", league: "cresta" }, sum({ taken: 60 }))).toEqual({ tag: "in", note: { kind: "league", league: "cresta" } });
    expect(eventBadge(open, { status: "checked_in", league: null }, undefined)).toEqual({ tag: "in", note: null });
    expect(eventBadge(open, { status: "pending_payment", league: "cresta" }, undefined).tag).toBe("toPay");
    expect(eventBadge(open, { status: "waiting", league: "cresta" }, sum({ taken: 60, waiting: 4 }))).toEqual({ tag: "waiting", note: null });
    expect(eventBadge(open, { status: "offered", league: null }, undefined).tag).toBe("offered");
  });
  it("says sold out, with the waiting list, only when the numbers are known", () => {
    expect(eventBadge(open, undefined, sum({ taken: 60, waiting: 4 }))).toEqual({ tag: "full", note: { kind: "waiting", n: 4 } });
    expect(eventBadge(open, undefined, sum({ taken: 60 }))).toEqual({ tag: "full", note: null });
    expect(eventBadge(open, undefined, sum({ taken: 59 }))).toEqual({ tag: null, note: null });
    expect(eventBadge(open, undefined, undefined)).toEqual({ tag: null, note: null });
    expect(eventBadge(race({ ...open, capacity: null }), undefined, sum({ taken: 99 }))).toEqual({ tag: null, note: null });
  });
  it("says when signup opens for me and when it has closed", () => {
    expect(eventBadge(open, undefined, sum({ opensAt: "2027-01-12T15:05:00Z", closesAt: "2027-01-30T15:05:00Z" }))).toEqual({ tag: null, note: { kind: "opens", at: "2027-01-12T15:05:00Z" } });
    expect(eventBadge(open, undefined, sum({ opensAt: "2027-01-03T15:05:00Z", closesAt: "2027-01-09T15:05:00Z" }))).toEqual({ tag: null, note: { kind: "closed" } });
    expect(eventBadge(open, undefined, sum({ opensAt: "2027-01-03T15:05:00Z", closesAt: "2027-01-30T15:05:00Z" }))).toEqual({ tag: null, note: null });
    // The free confirmation has no window: nothing to say.
    expect(eventBadge(race({ ...open, signup: "choose_league" }), undefined, sum({ opensAt: "2027-01-12T15:05:00Z" }))).toEqual({ tag: null, note: null });
  });
  it("says nothing of a past race", () => {
    const past = race({ ...open, startsAt: "2027-01-03T15:05:00Z" });
    expect(eventBadge(past, { status: "finished", league: "cresta" }, sum({ taken: 60 }))).toEqual({ tag: null, note: null });
    expect(eventBadge(past, undefined, sum({ taken: 60 }))).toEqual({ tag: null, note: null });
  });
});

describe("an offered spot", () => {
  const until = "2027-01-10T22:00:00Z";
  it("counts hours and minutes left, and the part of the 12 hours", () => {
    expect(offerLeft(until, Date.parse("2027-01-10T10:18:00Z"))).toEqual({ hours: 11, minutes: 42, fraction: 0.975 });
    expect(offerLeft(until, Date.parse("2027-01-10T21:59:30Z"))).toMatchObject({ hours: 0, minutes: 0 });
  });
  it("stops at zero once the time is over and never shows more than the whole bar", () => {
    expect(offerLeft(until, Date.parse("2027-01-11T08:00:00Z"))).toEqual({ hours: 0, minutes: 0, fraction: 0 });
    expect(offerLeft(until, Date.parse("2027-01-10T08:00:00Z")).fraction).toBe(1);
  });
});
