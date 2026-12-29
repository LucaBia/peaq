import { rows, type DbFunction } from "@/lib/app/rpc";
import { signupFromApp, signupIsOpen, type AdminEvent } from "./extra";
import { signupWindow } from "./payments";

/**
 * The state of a race in the Events list (Figma «Admin» F1, decision of 9 December): worked out from the data at every
 * opening, nothing of it is saved. Draft and cancelled are the race's own status; for a published race the state
 * follows the clock and the places:
 *  · «opens» (with its date): full signup switched on but its window starts later;
 *  · «open»: confirmations or signups open; «soldout»: open and no place left;
 *  · «closed»: signups switched off or past their closing; «published»: published with no signup from the app yet
 *    (athletes added by hand) or with the date still to be fixed;
 *  · «running»: from the start to 6 hours later (the same window as «Gara in corso» of the app); «finished»: later,
 *    or as soon as results are published.
 * «Confirmed» of Figma is not a state: nothing checks the minimum of participants (decision of 8 December).
 */
export type EventStateKey = "draft" | "published" | "opens" | "open" | "soldout" | "closed" | "running" | "finished" | "cancelled";
export type EventState = { key: EventStateKey; at: string | null };
export const RUNNING_HOURS = 6;

type StateEvent = Pick<AdminEvent, "status" | "signup_mode" | "signup_open" | "starts_at" | "date_tbd" | "capacity" | "registration_opens_at" | "registration_closes_at">;

export function eventState(e: StateEvent, o: { taken: number | null; hasResults?: boolean; now?: number }): EventState {
  const now = o.now ?? Date.now();
  if (e.status === "cancelled") return { key: "cancelled", at: null };
  if (e.status === "draft") return { key: "draft", at: null };
  const start = Date.parse(e.starts_at);
  if (o.hasResults) return { key: "finished", at: null };
  if (!e.date_tbd) {
    if (now >= start + RUNNING_HOURS * 3_600_000) return { key: "finished", at: null };
    if (now >= start) return { key: "running", at: null };
  }
  if (!signupFromApp(e)) return { key: "published", at: null };
  if (!signupIsOpen(e)) return { key: "closed", at: null };
  const full = e.capacity != null && o.taken != null && o.taken >= e.capacity;
  if (e.signup_mode === "register" && !e.date_tbd) {
    const w = signupWindow(e);
    if (now < Date.parse(w.opens)) return { key: "opens", at: w.opens };
    if (now >= Date.parse(w.closes)) return { key: "closed", at: null };
  }
  return { key: full ? "soldout" : "open", at: null };
}

/** The filters of the list: «upcoming» is everything published that is not finished (a race running now included). */
export type EventFilter = "all" | "upcoming" | "finished" | "draft" | "cancelled";
export const matchesFilter = (s: EventStateKey, f: EventFilter) =>
  f === "all" || (f === "upcoming" ? !["draft", "cancelled", "finished"].includes(s) : f === "finished" ? s === "finished" : f === "draft" ? s === "draft" : s === "cancelled");

/** Places taken and published results of every race (docs/sql/40, `admin_events_state`). */
export type EventsStateRow = { event_id: string; taken: number; has_results: boolean };
export const adminEventsState = {
  /** Newer than the generated types. Throws until docs/sql/40 is on the database: the list then falls back to the counts it has. */
  list: () => rows<EventsStateRow>("admin_events_state" as DbFunction),
};
