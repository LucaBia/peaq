import { rows, rpc, type DbFunction } from "@/lib/app/rpc";
import type { League } from "@/lib/app/rating";
import { inRace, type Registration, type WaveRow } from "./extra";

/**
 * Admin side of the lobby and of race day (docs/sql/21-lobby-e-check-in.sql): announcements, pinned message, moderation
 * of the chat, check-in from the athlete's QR. The list of athletes and the check-in by hand stay the ones of the
 * «Iscritti» section (`adminExtra.registrations`, `adminExtra.setRegistration`): nothing is written twice.
 * The functions are newer than the generated types: the casts go away when the types are regenerated.
 */
const fn = (name: string) => name as DbFunction;
const run = async (name: string, args?: Record<string, unknown>) => {
  const { data, error } = await rpc(fn(name), args);
  if (error) throw error;
  return data;
};

/** A message of a lobby as an admin sees it: hidden ones too, with how many reports it has. */
export type AdminLobbyMessage = {
  id: string; event_id: string; event_title: string;
  /** Null for an announcement written by an admin without an athlete profile, or once the author deleted the account. */
  author_id: string | null; username: string | null; bib_number: number | null;
  body: string; is_announcement: boolean; pinned: boolean; hidden: boolean; created_at: string; reports_open: number; reports_total: number;
};
/** Longest announcement (the database refuses more). */
export const ANNOUNCEMENT_MAX = 1000;

export type LobbyFilter = "all" | "announcements" | "reported" | "hidden";
export const filterMessages = (list: AdminLobbyMessage[], f: LobbyFilter) =>
  list.filter((m) => (f === "announcements" ? m.is_announcement : f === "reported" ? m.reports_open > 0 : f === "hidden" ? m.hidden : true));

/** The athlete a scanned code belongs to, after the check-in. `already`: the check-in had been done before (not an error). */
export type CheckIn = {
  user_id: string; username: string | null; bib_number: number | null; league: League | null; start_at: string | null;
  checked_in_at: string | null; already: boolean;
};
/** Why a scanned code did not check anyone in, from the error of `admin_check_in_code`. */
export type CheckInError = "invalidCode" | "otherEvent" | "notInRace" | "locked" | "noStart" | "generic";
export function checkInError(e: unknown): CheckInError {
  const m = (e as { message?: string } | null)?.message ?? "";
  return /invalid_code/.test(m) ? "invalidCode" : /other_event/.test(m) ? "otherEvent" : /not_in_race/.test(m) ? "notInRace"
    : /\blocked\b/.test(m) ? "locked" : /invalid_league/.test(m) ? "noStart" : "generic";
}

/** An athlete of the race-day list: the registration plus when their league starts. */
export type RaceDayRow = Registration & { start_at: string | null };
export type RaceDayFilter = "all" | "missing" | "present";
const startOf = (league: League | null, waves: WaveRow[]) => (league ? waves.find((w) => w.leagues.includes(league))?.starts_at ?? null : null);
const norm = (s: string | number | null | undefined) => String(s ?? "").toLowerCase();

/**
 * Who is in the race, for the staff at the check-in desk: those still to check in first, then the others, by bib.
 * `q` looks in bib (with or without "#"), username, first and last name.
 */
export function raceDayRows(list: Registration[], waves: WaveRow[], filter: RaceDayFilter = "all", q = ""): RaceDayRow[] {
  const s = q.trim().toLowerCase().replace(/^#/, "");
  return list
    .filter((r) => inRace(r.status))
    .filter((r) => (filter === "missing" ? r.status === "confirmed" : filter === "present" ? r.status !== "confirmed" : true))
    .filter((r) => !s || norm(r.bib_number).startsWith(s) || [r.username, r.first_name, r.last_name, `${r.first_name ?? ""} ${r.last_name ?? ""}`].some((v) => norm(v).includes(s)))
    .map((r) => ({ ...r, start_at: startOf(r.league, waves) }))
    .sort((a, b) => Number(a.status !== "confirmed") - Number(b.status !== "confirmed") || (a.bib_number ?? Number.MAX_SAFE_INTEGER) - (b.bib_number ?? Number.MAX_SAFE_INTEGER));
}
/** In the race, already checked in (or with a result), still to check in. */
export function raceDayStats(list: Registration[]): { total: number; present: number; missing: number } {
  const inside = list.filter((r) => inRace(r.status));
  const missing = inside.filter((r) => r.status === "confirmed").length;
  return { total: inside.length, present: inside.length - missing, missing };
}
/** The earliest start time among the starts, else the start of the race. */
export function firstStart(waves: WaveRow[], fallback: string | null): string | null {
  const times = waves.map((w) => w.starts_at).filter((x): x is string => !!x).sort((a, b) => Date.parse(a) - Date.parse(b));
  return times[0] ?? fallback;
}

export const adminLobby = {
  /** The messages of a race, newest first. Without a race: only those with an open report, of every race. */
  messages: (eventId?: string) => rows<AdminLobbyMessage>(fn("admin_lobby"), eventId ? { _event_id: eventId } : {}),
  /** An announcement of the organiser; pinning it takes the pin off the one before. Throws "empty", "too_long", "not_found". */
  async announce(eventId: string, body: string, pin: boolean): Promise<void> {
    await run("admin_lobby_announce", { _event_id: eventId, _body: body, _pin: pin });
  },
  /** Only announcements can be pinned, one at a time. */
  async pin(messageId: string, pinned: boolean): Promise<void> {
    await run("admin_lobby_pin", { _message_id: messageId, _pinned: pinned });
  },
  /** Hiding also closes the open reports on the message as handled. */
  async hide(messageId: string, hidden: boolean): Promise<void> {
    await run("admin_lobby_hide", { _message_id: messageId, _hidden: hidden });
  },
  /** The message is fine: its open reports are dismissed and it stays. */
  async dismissReports(messageId: string): Promise<void> {
    await run("admin_lobby_dismiss_reports", { _message_id: messageId });
  },
  /** Checks in the athlete of a scanned code (see `parseCheckinPayload`). Errors: see `checkInError`. */
  async checkInCode(eventId: string, code: string): Promise<CheckIn> {
    return (await run("admin_check_in_code", { _event_id: eventId, _code: code })) as CheckIn;
  },
};
