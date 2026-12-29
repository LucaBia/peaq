import { hasStarted, isUpcoming, RACE_TZ, type AppEvent, type EventSummary, type MyReg } from "@/lib/app/events";
import type { League } from "@/lib/app/rating";
import { CHALLENGES_OPEN } from "@/lib/app/challenges";

/**
 * The Events tab (Figma C1) beyond the posters: the list, the calendar and the search, and the small things the race
 * page says about my place (Figma C2). Only pure logic here: what to show is decided from the races already loaded.
 */

/** How the races are shown when browsing: posters or rows. The athlete's choice is remembered on this phone (decision of 11 Nov). */
export type EventsLayout = "cards" | "list";
const LAYOUT_KEY = "peaq-events-view";
export const savedLayout = (): EventsLayout => { try { return localStorage.getItem(LAYOUT_KEY) === "list" ? "list" : "cards"; } catch { return "cards"; } };
export const saveLayout = (v: EventsLayout) => { try { localStorage.setItem(LAYOUT_KEY, v); } catch { /* no storage: the choice lasts until the app is closed */ } };

/**
 * The calendar and the search are states of the same page, written in its address (`/app/events?view=calendar&m=2027-01`):
 * `m` is the month on screen, `q` the text searched. Without `view` the page shows posters or rows.
 */
export type EventsSearch = { view?: "calendar" | "search" | "challenges"; m?: string; q?: string };
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
/**
 * Keeps only what the page understands: anything else in the address is dropped. «?view=challenges» (Eventi › Sfide)
 * only while the challenges are open (`CHALLENGES_OPEN`): with them off it is dropped, so the page stays as it was.
 */
export function parseEventsSearch(s: Record<string, unknown>): EventsSearch {
  if (s["view"] === "challenges" && CHALLENGES_OPEN) return { view: "challenges" };
  if (s["view"] === "calendar") return typeof s["m"] === "string" && MONTH.test(s["m"]) ? { view: "calendar", m: s["m"] } : { view: "calendar" };
  if (s["view"] === "search") {
    // The router reads "?q=10" as a number.
    const raw = s["q"], q = (typeof raw === "string" || typeof raw === "number" ? String(raw) : "").slice(0, 60);
    return q ? { view: "search", q } : { view: "search" };
  }
  return {};
}
// Where the athlete was in the Events tab, so the back arrow of a race returns there (same month, same search).
const BACK_KEY = "peaq-events-back";
export const rememberEventsSearch = (s: EventsSearch) => { try { sessionStorage.setItem(BACK_KEY, JSON.stringify(s)); } catch { /* no storage: the arrow goes to the posters */ } };
export const lastEventsSearch = (): EventsSearch => { try { return parseEventsSearch(JSON.parse(sessionStorage.getItem(BACK_KEY) ?? "{}") as Record<string, unknown>); } catch { return {}; } };

// ── Search

/** Lower case and without accents, so "citta" finds "Città". */
const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
/** Races whose title or place contains every word typed, in the order given. Nothing typed: nothing found. */
export function searchEvents(list: AppEvent[], query: string): AppEvent[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  return list.filter((e) => { const text = fold(`${e.title} ${e.location ?? ""}`); return words.every((w) => text.includes(w)); });
}

// ── Calendar: days are "2027-01-31" and months "2027-01", always in Italian time (where the races are).

export const raceDay = (iso: string | number) => new Date(iso).toLocaleDateString("en-CA", { timeZone: RACE_TZ, year: "numeric", month: "2-digit", day: "2-digit" });
export const monthOf = (day: string) => day.slice(0, 7);
const pad = (n: number) => String(n).padStart(2, "0");
const parts = (month: string) => { const [y, m] = month.split("-").map(Number); return { y: y!, m: m! }; };
export function shiftMonth(month: string, by: number): string {
  const { y, m } = parts(month), d = new Date(Date.UTC(y, m - 1 + by, 1));
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`;
}
/** The weeks of a month, Monday first: a day key for each cell, or null for the cells of another month. */
export function monthWeeks(month: string): (string | null)[][] {
  const { y, m } = parts(month);
  const lead = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7, days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cells: (string | null)[] = [...Array<null>(lead).fill(null), ...Array.from({ length: days }, (_, i) => `${month}-${pad(i + 1)}`)];
  while (cells.length % 7 !== 0) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));
}
const loc = (lang: "it" | "en") => (lang === "it" ? "it-IT" : "en-GB");
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** "Novembre 2026". */
export const monthLabel = (month: string, lang: "it" | "en") => { const { y, m } = parts(month); return cap(new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString(loc(lang), { timeZone: "UTC", month: "long", year: "numeric" })); };
/** "martedì 10 novembre". */
export const dayLabel = (day: string, lang: "it" | "en") => new Date(`${day}T12:00:00Z`).toLocaleDateString(loc(lang), { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" });
/** The seven initials above the calendar, Monday first: L M M G V S D. */
export const weekdayInitials = (lang: "it" | "en") => Array.from({ length: 7 }, (_, i) => new Date(Date.UTC(2024, 0, 1 + i)).toLocaleDateString(loc(lang), { timeZone: "UTC", weekday: "narrow" }).toUpperCase());

/** The races of each day. Those with the date to be announced are on no day. */
export function racesByDay(list: AppEvent[]): Record<string, AppEvent[]> {
  const out: Record<string, AppEvent[]> = {};
  for (const e of list) if (e.startsAt) (out[raceDay(e.startsAt)] ??= []).push(e);
  for (const day of Object.keys(out)) out[day]!.sort((a, b) => Date.parse(a.startsAt!) - Date.parse(b.startsAt!));
  return out;
}
/** The months the calendar can reach: from the first race (or this month) to the last race (or this month). */
export function calendarRange(list: AppEvent[], now = Date.now()): { min: string; max: string } {
  const months = [monthOf(raceDay(now)), ...list.filter((e) => e.startsAt).map((e) => monthOf(raceDay(e.startsAt!)))].sort();
  return { min: months[0]!, max: months[months.length - 1]! };
}
/** The month the calendar opens on: the one of the next race, or this month when nothing is scheduled. */
export function startMonth(list: AppEvent[], now = Date.now()): string {
  const today = raceDay(now);
  const next = list.filter((e) => e.startsAt).map((e) => raceDay(e.startsAt!)).filter((d) => d >= today).sort()[0];
  return monthOf(next ?? today);
}

// ── What a row, a poster or a calendar day says about a race and about me.

export type EventTag = "in" | "toPay" | "waiting" | "offered" | "full";
export type EventNote = { kind: "league"; league: League } | { kind: "waiting"; n: number } | { kind: "opens"; at: string } | { kind: "closed" };
export type EventBadge = { tag: EventTag | null; note: EventNote | null };
const NONE: EventBadge = { tag: null, note: null };
/**
 * My own place comes first (signed up, to pay, waiting list, offered spot); then, for a race still to run, "sold out"
 * and, where signup has a window, when it opens for me or that it has closed. A past race says nothing: its result
 * is on its page. Without the numbers of docs/sql/24 only my own place is said.
 */
export function eventBadge(e: AppEvent, my: MyReg | undefined, s: EventSummary | undefined, now = Date.now()): EventBadge {
  if (!isUpcoming(e)) return NONE;
  const st = my?.status;
  if (st === "confirmed" || st === "checked_in" || st === "finished" || st === "dnf") return { tag: "in", note: my?.league ? { kind: "league", league: my.league } : null };
  if (st === "pending_payment") return { tag: "toPay", note: null };
  if (st === "waiting") return { tag: "waiting", note: null };
  if (st === "offered") return { tag: "offered", note: null };
  if (!s || hasStarted(e)) return NONE;
  if (e.capacity != null && s.taken >= e.capacity) return { tag: "full", note: s.waiting > 0 ? { kind: "waiting", n: s.waiting } : null };
  if (e.signup === "register" && e.signupOpen) {
    if (s.opensAt && now < Date.parse(s.opensAt)) return { tag: null, note: { kind: "opens", at: s.opensAt } };
    if (s.closesAt && now >= Date.parse(s.closesAt)) return { tag: null, note: { kind: "closed" } };
  }
  return NONE;
}
// ── Waiting list: the offered spot (Figma «Posto liberato»).

/** An offered spot lasts 12 hours (docs/sql/19). Only to draw the bar: the deadline itself comes from the database. */
export const OFFER_HOURS = 12;
/** Time left to take an offered spot, in whole hours and minutes, and how much of the 12 hours is left (0 to 1). */
export function offerLeft(offeredUntil: string, now = Date.now()): { hours: number; minutes: number; fraction: number } {
  const ms = Math.max(0, Date.parse(offeredUntil) - now), min = Math.floor(ms / 60_000);
  return { hours: Math.floor(min / 60), minutes: min % 60, fraction: Math.min(1, ms / (OFFER_HOURS * 3_600_000)) };
}
