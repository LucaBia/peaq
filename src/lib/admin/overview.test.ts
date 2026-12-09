import { describe, expect, it } from "vitest";
import type { AdminEvent, Registration } from "./extra";
import { quickTargets, attentionCount, cancelEffects, duplicateEvent, eventChecklist, eventDates, eventSteps, publishMissing, sameName, waitingList, type Attention } from "./overview";

const START = "2027-01-31T15:05:00.000Z";
const HOUR = 3_600_000;
const event = (patch: Partial<AdminEvent> = {}): AdminEvent => ({
  id: "e1", title: "Staffetta PEAQ", description: null, discipline: "run", starts_at: START, date_tbd: false, city_id: "it-padova", location: "Le Chiuse",
  meeting_point: null, capacity: null, min_participants: null, invite_only: false, price_cents: 0, format: "classic", distance_m: null, lap_m: null, laps: null,
  briefing: null, image_path: null, signup_mode: "choose_league", signup_open: false, status: "draft", route_url: null, payment_url: null,
  registration_opens_at: null, registration_closes_at: null, event_waves: [], ...patch,
} as unknown as AdminEvent);
const states = (e: AdminEvent, hasResults: boolean, now: number) => eventSteps(e, { hasResults, now }).map((s) => `${s.key}:${s.state}`);

describe("eventSteps", () => {
  const before = Date.parse(START) - 10 * 24 * HOUR;
  it("a draft is at the first step", () => {
    expect(states(event(), false, before)).toEqual(["draft:current", "published:todo", "signup:todo", "lobby:todo", "race:todo", "results:todo"]);
  });
  it("published, then confirmations open", () => {
    expect(states(event({ status: "published" }), false, before).slice(0, 3)).toEqual(["draft:done", "published:current", "signup:todo"]);
    expect(states(event({ status: "published", signup_open: true }), false, before).slice(0, 4)).toEqual(["draft:done", "published:done", "signup:current", "lobby:todo"]);
  });
  it("the lobby opens 24 hours before the start, even with the confirmations closed again", () => {
    const e = event({ status: "published" });
    expect(states(e, false, Date.parse(START) - 25 * HOUR)[3]).toBe("lobby:todo");
    expect(states(e, false, Date.parse(START) - 23 * HOUR)).toEqual(["draft:done", "published:done", "signup:done", "lobby:current", "race:todo", "results:todo"]);
  });
  it("race day and published results", () => {
    const e = event({ status: "published" });
    expect(states(e, false, Date.parse(START) + HOUR)[4]).toBe("race:current");
    expect(states(e, true, Date.parse(START) + 20 * HOUR)).toEqual(["draft:done", "published:done", "signup:done", "lobby:done", "race:done", "results:current"]);
  });
  it("has no signup step when athletes are added by hand, and no dates while the date is to be fixed", () => {
    expect(eventSteps(event({ signup_mode: "none" }), { hasResults: false, now: before }).map((s) => s.key)).toEqual(["draft", "published", "lobby", "race", "results"]);
    const tbd = eventSteps(event({ status: "published", date_tbd: true }), { hasResults: false, now: Date.parse(START) + HOUR });
    expect(tbd.map((s) => s.state)).toEqual(["done", "current", "todo", "todo", "todo", "todo"]);
    expect(tbd.every((s) => s.at === null)).toBe(true);
  });
  it("a cancelled race is back at the first step", () => {
    expect(states(event({ status: "cancelled" }), false, Date.parse(START) + HOUR)[0]).toBe("draft:current");
  });
  it("gives the date registrations open only for a race with full signup", () => {
    const at = (e: AdminEvent) => eventSteps(e, { hasResults: false, now: before }).find((s) => s.key === "signup")!.at;
    expect(at(event())).toBeNull();
    expect(at(event({ signup_mode: "register" }))).toBe(new Date(Date.parse(START) - 28 * 24 * HOUR).toISOString());
  });
});

describe("eventChecklist", () => {
  const done = (e: AdminEvent) => eventChecklist(e).filter((c) => c.done).map((c) => c.key);
  it("starts with only the date; date, places and starts are the required ones", () => {
    expect(done(event())).toEqual(["date"]);
    expect(eventChecklist(event()).map((c) => c.key)).toEqual(["date", "places", "starts", "meeting", "startTimes", "distance", "route", "photo", "briefing"]);
    expect(eventChecklist(event()).filter((c) => c.required).map((c) => c.key)).toEqual(["date", "places", "starts"]);
  });
  it("ticks what the race has", () => {
    const e = event({ meeting_point: "Ponte", route_url: "https://www.komoot.com/tour/1", capacity: 25, image_path: "a.jpg", briefing: "Porta l'acqua", event_waves: [{ number: 1, leagues: ["collina"], starts_at: START }] });
    expect(done(e)).toEqual(["date", "places", "starts", "meeting", "startTimes", "route", "photo", "briefing"]);
  });
  it("the km for the XP: a distance, or lap and laps; a lap alone is not enough (the pilot relay), except with elimination", () => {
    const km = (patch: Partial<AdminEvent>) => eventChecklist(event(patch)).find((c) => c.key === "distance")!.done;
    expect(km({ lap_m: 2370 })).toBe(false);
    expect(km({ lap_m: 2370, laps: 1 })).toBe(true);
    expect(km({ distance_m: 2370 })).toBe(true);
    expect(km({ lap_m: 1200, format: "elimination" })).toBe(true);
    expect(eventChecklist(event({ lap_m: 2370 })).find((c) => c.key === "distance")!.required).toBe(false);
  });
  it("a start without a time is enough to publish; the times stay a piece of advice", () => {
    const e = event({ capacity: 25, event_waves: [{ number: 1, leagues: ["collina"], starts_at: START }, { number: 2, leagues: ["passo"], starts_at: null }] });
    expect(done(e)).toEqual(["date", "places", "starts"]);
    expect(publishMissing(e)).toEqual([]);
  });
  it("«date to be fixed» counts as a date", () => {
    expect(done(event({ date_tbd: true, meeting_point: "Ponte" }))).toEqual(["date", "meeting"]);
  });
  it("says what stops the publication", () => {
    expect(publishMissing(event())).toEqual(["places", "starts"]);
    expect(publishMissing(event({ capacity: 25 }))).toEqual(["starts"]);
  });
  it("asks for the payment link only on a paid race with full signup", () => {
    expect(eventChecklist(event({ signup_mode: "register", price_cents: 1000 })).at(-1)).toEqual({ key: "payLink", done: false, required: false });
    expect(eventChecklist(event({ signup_mode: "register", price_cents: 1000, payment_url: "https://pay.example/x" })).at(-1)).toEqual({ key: "payLink", done: true, required: false });
    expect(eventChecklist(event({ signup_mode: "register", price_cents: 0 })).some((c) => c.key === "payLink")).toBe(false);
  });
});

describe("eventDates", () => {
  it("lobby and start for a free confirmation, registrations too for a full signup, in order", () => {
    expect(eventDates(event()).map((d) => d.key)).toEqual(["lobbyOpens", "start", "lobbyCloses"]);
    const reg = eventDates(event({ signup_mode: "register" }));
    expect(reg.map((d) => d.key)).toEqual(["regOpens", "regCloses", "lobbyOpens", "start", "lobbyCloses"]);
    expect(reg[1]!.at).toBe(new Date(Date.parse(START) - 24 * HOUR).toISOString());
  });
  it("nothing while the date is to be fixed", () => {
    expect(eventDates(event({ date_tbd: true }))).toEqual([]);
  });
});

describe("waitingList", () => {
  it("keeps who waits, offered spots first, then oldest first", () => {
    const reg = (username: string, status: string, created_at: string) => ({ username, status, created_at }) as Registration;
    const list = [reg("a", "waiting", "2027-01-03T10:00:00Z"), reg("b", "confirmed", "2027-01-01T10:00:00Z"), reg("c", "offered", "2027-01-04T10:00:00Z"), reg("d", "waiting", "2027-01-02T10:00:00Z")];
    expect(waitingList(list).map((r) => r.username)).toEqual(["c", "d", "a"]);
  });
});

describe("duplicateEvent", () => {
  it("copies fields and starts, renames, and drops the registration dates", () => {
    const e = event({ signup_mode: "register", price_cents: 1500, payment_url: "https://pay.example/x", registration_opens_at: START, capacity: 60, event_waves: [{ number: 1, leagues: ["valle", "collina"], starts_at: START }] });
    const copy = duplicateEvent(e, "(copia)");
    expect(copy.input.title).toBe("Staffetta PEAQ (copia)");
    expect(copy.input).toMatchObject({ capacity: 60, price_cents: 1500, payment_url: "https://pay.example/x", registration_opens_at: null, registration_closes_at: null, signup_mode: "register" });
    expect(copy.waves).toEqual([{ leagues: ["valle", "collina"], starts_at: START }]);
    expect("status" in copy.input || "signup_open" in copy.input || "id" in copy.input).toBe(false);
  });
  it("copies the programme of the day and the rules of the race when the race has them (docs/sql/30)", () => {
    const copy = duplicateEvent({ ...event(), day_schedule: "15:30 ritrovo\n16:05 via", race_rules: "Cambio nella zona prima della linea." } as AdminEvent, "(copia)");
    expect(copy.input).toMatchObject({ day_schedule: "15:30 ritrovo\n16:05 via", race_rules: "Cambio nella zona prima della linea." });
    // Without them (empty, or before the script) the copy doesn't send the two columns.
    const plain = duplicateEvent({ ...event(), day_schedule: null } as AdminEvent, "(copia)");
    expect("day_schedule" in plain.input || "race_rules" in plain.input).toBe(false);
  });
  it("keeps the title within 120 characters and leaves payment fields alone on a free confirmation", () => {
    const copy = duplicateEvent(event({ title: "x".repeat(120) }), "(copia)");
    expect(copy.input.title).toHaveLength(120);
    expect(copy.input.title.endsWith(" (copia)")).toBe(true);
    expect("payment_url" in copy.input).toBe(false);
  });
});

describe("cancelEffects", () => {
  it("counts as the database does: a spot gets the message, the waiting list only closes, received payments go to refund", () => {
    const regs = ["confirmed", "checked_in", "pending_payment", "offered", "waiting", "waiting", "cancelled_by_user", "cancelled_by_admin", "expired"].map((status) => ({ status }));
    const pays = [
      { status: "paid", registration_status: "confirmed" }, { status: "paid", registration_status: "waiting" }, { status: "pending", registration_status: "pending_payment" },
      // Already closed before: their payments are already «da rimborsare» or refunded, or belong to who left.
      { status: "to_refund", registration_status: "cancelled_by_user" }, { status: "paid", registration_status: "cancelled_by_admin" }, { status: "paid", registration_status: null },
    ];
    expect(cancelEffects(regs, pays)).toEqual({ notified: 4, waiting: 2, toRefund: 2 });
    expect(cancelEffects([], [])).toEqual({ notified: 0, waiting: 0, toRefund: 0 });
  });
});

describe("sameName", () => {
  it("ignores capitals, accents, spaces and signs; an empty name never matches", () => {
    expect(sameName("prova generale staffetta pilota", "Prova generale · staffetta pilota")).toBe(true);
    expect(sameName("  CITTA DI PADOVA ", "Città di Padova")).toBe(true);
    expect(sameName("Prova generale", "Prova generale · staffetta pilota")).toBe(false);
    expect(sameName("", "·")).toBe(false);
  });
});

describe("attentionCount", () => {
  it("counts one line per kind of thing waiting and one per race line", () => {
    const a: Attention = {
      payments_pending: { n: 2, cents: 2000 }, payments_to_refund: { n: 0, cents: 0 }, collected_month_cents: 0, documents_pending: { n: 1, oldest: null }, documents_to_delete: 0,
      reports_athletes: 0, reports_lobby: 3, reports_clubs: 0, events: [{ event_id: "e1", title: "A", starts_at: START, kind: "no_start", n: 1, of: null }],
    };
    expect(attentionCount(a)).toBe(4);
  });
});

describe("quickTargets", () => {
  const now = Date.parse("2027-01-31T16:00:00Z");
  const e = (id: string, startsAt: string, patch: Record<string, unknown> = {}) => ({ id, status: "published", starts_at: startsAt, date_tbd: false, ...patch }) as Pick<AdminEvent, "id" | "status" | "starts_at" | "date_tbd">;
  it("points only at what exists", () => {
    expect(quickTargets(undefined, [], now)).toEqual({ results: null, raceDay: null, toRefund: 0 });
  });
  it("race day: the race running now, else the next published one with a date", () => {
    const list = [e("old", "2027-01-20T10:00:00Z"), e("now", "2027-01-31T15:05:00Z"), e("next", "2027-02-10T10:00:00Z"), e("draft", "2027-02-01T10:00:00Z", { status: "draft" }), e("tbd", "2027-02-02T10:00:00Z", { date_tbd: true })];
    expect(quickTargets(undefined, list, now).raceDay).toBe("now");
    expect(quickTargets(undefined, list, now + 10 * HOUR).raceDay).toBe("next");
  });
  it("results: the first race of «Cose da sistemare» waiting for them; refunds from the count", () => {
    const a = { events: [{ event_id: "x", kind: "no_start" }, { event_id: "y", kind: "results_preview" }], payments_to_refund: { n: 2, cents: 500 } } as unknown as Attention;
    expect(quickTargets(a, [], now)).toEqual({ results: "y", raceDay: null, toRefund: 2 });
  });
});
