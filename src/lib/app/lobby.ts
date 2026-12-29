import { RACE_TZ, type EventDiscipline } from "@/lib/app/events";
import { LEAGUES, type League } from "@/lib/app/rating";
import { rows, rpc, type DbFunction } from "@/lib/app/rpc";

/**
 * The lobby of a race and the check-in code, through the database functions of docs/sql/21-lobby-e-check-in.sql.
 * The lobby is open from 24 hours before the start to 24 hours after, only for who has a spot; the database decides,
 * the times computed here are only for labels ("opens on …"). The functions are newer than the generated types: the
 * casts go away when the types are regenerated.
 */
const fn = (name: string) => name as DbFunction;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const asLeague = (l: string | null | undefined): League | null => ((LEAGUES as readonly string[]).includes(l ?? "") ? (l as League) : null);

/** Hours before and after the start during which the lobby is open (the same number is in the database functions). */
export const LOBBY_HOURS = 24;
/** Longest message an athlete can write (the database refuses more). */
export const MESSAGE_MAX = 500;

/**
 * Where the lobby is for me: no spot in the race, before it opens, open, closed, or the race was cancelled while I was in.
 */
export type LobbyPhase = "not_registered" | "before" | "open" | "closed" | "cancelled";
export type LobbyState = {
  phase: LobbyPhase; title: string; discipline: EventDiscipline;
  /** null while the date is to be announced. */
  startsAt: string | null; location: string | null; city: string | null; meetingPoint: string | null;
  opensAt: string | null; closesAt: string | null; capacity: number | null; taken: number;
  /** Cancelled race: true when I paid and the fee goes back to me. */
  refund: boolean;
  my: {
    status: string; league: League | null; checkedInAt: string | null;
    /** When my league starts, if the race has start times. */
    startAt: string | null;
    /** What the QR shows to the staff; only while the lobby is open and I have no result yet. */
    code: string | null;
  } | null;
};
export type LobbyStateDb = {
  phase: string; title: string; discipline: string; starts_at: string | null; location: string | null; city: string | null; meeting_point: string | null;
  opens_at: string | null; closes_at: string | null; capacity: number | null; taken: number | null; refund: boolean | null;
  my: { status: string; league: string | null; checked_in_at: string | null; start_at: string | null; code: string | null } | null;
};
const PHASES: readonly LobbyPhase[] = ["not_registered", "before", "open", "closed", "cancelled"];
export const toLobbyState = (d: LobbyStateDb): LobbyState => ({
  phase: PHASES.includes(d.phase as LobbyPhase) ? (d.phase as LobbyPhase) : "closed",
  title: d.title, discipline: d.discipline as EventDiscipline, startsAt: d.starts_at, location: d.location, city: d.city, meetingPoint: d.meeting_point,
  opensAt: d.opens_at, closesAt: d.closes_at, capacity: d.capacity, taken: d.taken ?? 0, refund: d.refund === true,
  my: d.my ? { status: d.my.status, league: asLeague(d.my.league), checkedInAt: d.my.checked_in_at, startAt: d.my.start_at, code: d.my.code } : null,
});

/** A message as I can read it. An announcement is from the organiser: it has no author. */
export type LobbyMessage = {
  id: string; authorId: string | null; username: string | null; bib: number | null; league: League | null; body: string;
  announcement: boolean; pinned: boolean; at: string; mine: boolean;
  /** I have reported it and the report is still open. */
  reported: boolean;
};
export type LobbyMessageDb = {
  id: string; author_id: string | null; username: string | null; bib_number: number | null; league: string | null; body: string;
  is_announcement: boolean; pinned: boolean; created_at: string; mine: boolean | null; reported: boolean | null;
};
export const toLobbyMessage = (m: LobbyMessageDb): LobbyMessage => ({
  id: m.id, authorId: m.author_id, username: m.username, bib: m.bib_number, league: asLeague(m.league), body: m.body,
  announcement: m.is_announcement, pinned: m.pinned, at: m.created_at, mine: m.mine === true, reported: m.reported === true,
});

/** One start of the race with the athletes I can see in it (hidden profiles and blocks are counted in `total` only). */
/**
 * `position`: the place on the grid inside the start (docs/sql/30: highest rating in front, on a tie the lowest bib),
 * counted over everyone in the start, hidden profiles too. Null in a race with a single start (the pilot), for who has
 * no start, and before docs/sql/30 is in the database.
 */
export type GridAthlete = { userId: string; username: string; bib: number | null; league: League | null; rating: number | null; me: boolean; following: boolean; position: number | null };
/** `positions`: the start has grid positions (see `GridAthlete.position`). */
export type Grid = { number: number; leagues: League[]; startsAt: string | null; total: number; athletes: GridAthlete[]; positions: boolean };
export type GridDb = {
  number: number; leagues: string[] | null; starts_at: string | null; total: number | null; positions?: boolean | null;
  athletes: { user_id: string; username: string | null; bib_number: number | null; league: string | null; rating: number | null; me: boolean | null; following: boolean | null; position?: number | null }[] | null;
};
/** Starts in order; who is in the race without a start (number 0 in the database) goes last. */
export const toGrids = (list: GridDb[]): Grid[] =>
  list.map((g): Grid => {
    const athletes = (g.athletes ?? []).map((a) => ({ userId: a.user_id, username: a.username ?? "—", bib: a.bib_number, league: asLeague(a.league), rating: a.rating, me: a.me === true, following: a.following === true, position: g.positions && a.position ? a.position : null }));
    return { number: g.number, leagues: (g.leagues ?? []).map(asLeague).filter((l): l is League => l !== null), startsAt: g.starts_at, total: g.total ?? 0, athletes, positions: g.positions === true };
  }).sort((a, b) => (a.number === 0 ? 1 : b.number === 0 ? -1 : a.number - b.number));

/**
 * Athletes per row of the start grid: two, staggered, as drawn in Figma D1 «Griglie» (P1 left, P2 right a little
 * behind, P3 left…). A screen choice, not a rule of the race.
 */
export const GRID_PER_ROW = 2;
/** The row of a grid position: P1 and P2 are row 1, P5 is row 3. */
export const gridRow = (position: number) => Math.ceil(position / GRID_PER_ROW);

/** When the lobby of a race opens and closes (ms), or null while the date is to be announced. */
export function lobbyWindow(startsAt: string | null): { opensAt: number; closesAt: number } | null {
  const start = startsAt ? Date.parse(startsAt) : NaN;
  if (Number.isNaN(start)) return null;
  return { opensAt: start - LOBBY_HOURS * 3_600_000, closesAt: start + LOBBY_HOURS * 3_600_000 };
}
/** Where the lobby is at `now` for who has a spot; null while the date is to be announced. Only for labels: the database decides. */
export function lobbyPhaseAt(startsAt: string | null, now: number): "before" | "open" | "closed" | null {
  const w = lobbyWindow(startsAt);
  return !w ? null : now < w.opensAt ? "before" : now < w.closesAt ? "open" : "closed";
}

/**
 * Race day after the check-in (Figma D3), worked out only from my registration and the time of my start (the start of
 * my league in `event_waves`, else the race): no tap is saved and nothing is sent.
 *  · `checkin`: still to check in (confirmed): the code for the staff;
 *  · `to_start`: checked in, more than READY_MINUTES before my start: go to the start area;
 *  · `ready`: the last READY_MINUTES: line up behind the arch («Pronto al via», then «Tutto pronto» once I tap);
 *  · `running`: my start has gone, for RUNNING_HOURS at most («Gara in corso»);
 *  · `over`: a result is in (finished, dnf, dns) or the race is long over without one yet.
 */
export type RaceDayStep = "checkin" | "to_start" | "ready" | "running" | "over";
/** Minutes before my start from which «Pronto al via» shows: a screen choice, not a rule of the race. */
export const READY_MINUTES = 15;
/** Hours after my start during which «Gara in corso» shows; after that the race is over, results or not. */
export const RUNNING_HOURS = 6;
export function raceDayStep(status: string, startAt: string | null, now: number): RaceDayStep {
  if (status === "confirmed") return "checkin";
  if (status !== "checked_in") return "over";
  const start = startAt ? Date.parse(startAt) : NaN;
  if (Number.isNaN(start)) return "to_start";
  if (now >= start + RUNNING_HOURS * 3_600_000) return "over";
  if (now >= start) return "running";
  return now >= start - READY_MINUTES * 60_000 ? "ready" : "to_start";
}
/** Time since the start, as the three tiles show it («In gara da»). Zero before the start. */
export function elapsed(startsAt: string, now: number): { hours: number; minutes: number; seconds: number } {
  const s = Math.max(0, Math.floor((now - Date.parse(startsAt)) / 1000));
  return { hours: Math.floor(s / 3600), minutes: Math.floor((s % 3600) / 60), seconds: s % 60 };
}

/** The minimum of athletes is reached (only when the race has one): the lobby says so above the tabs. */
export const minReached = (min: number | null | undefined, taken: number) => min != null && min > 0 && taken >= min;

/**
 * A link that opens the meeting point in the maps of the phone, in a new tab (no map inside the app): Apple Maps on an
 * iPhone or iPad, Google Maps elsewhere. The city is added when the place doesn't already name it.
 */
export function mapsUrl(place: string, city: string | null, apple: boolean): string {
  const q = city && !place.toLowerCase().includes(city.toLowerCase()) ? `${place}, ${city}` : place;
  return apple ? `https://maps.apple.com/?q=${encodeURIComponent(q)}` : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
}
export const isAppleDevice = () => typeof navigator !== "undefined" && /iPhone|iPad|iPod/.test(navigator.userAgent);

/** Time left to the start, as the three tiles show it: whole hours (also above 24), minutes, seconds. Zero once started. */
export function countdown(startsAt: string, now: number): { hours: number; minutes: number; seconds: number; started: boolean } {
  const left = Math.max(0, Math.floor((Date.parse(startsAt) - now) / 1000));
  return { hours: Math.floor(left / 3600), minutes: Math.floor((left % 3600) / 60), seconds: left % 60, started: left === 0 };
}

export type ChatItem = { kind: "day"; day: string; at: string } | { kind: "message"; message: LobbyMessage };
const dayOf = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: RACE_TZ, year: "numeric", month: "2-digit", day: "2-digit" });
/**
 * The chat as it is drawn: the pinned announcement on its own, the other messages in order with a day label where the
 * day changes (days in Italian time, where the races are).
 */
export function chatItems(list: LobbyMessage[]): { pinned: LobbyMessage | null; items: ChatItem[] } {
  const pinned = list.find((m) => m.pinned && m.announcement) ?? null;
  const items: ChatItem[] = [];
  let last = "";
  for (const m of list) {
    if (m === pinned) continue;
    const day = dayOf(m.at);
    if (day !== last) { items.push({ kind: "day", day, at: m.at }); last = day; }
    items.push({ kind: "message", message: m });
  }
  return { pinned, items };
}
/** "today", "yesterday" or null (then the date is written), for the day labels of the chat. */
export function relativeDay(day: string, now: number): "today" | "yesterday" | null {
  return day === dayOf(new Date(now).toISOString()) ? "today" : day === dayOf(new Date(now - 86_400_000).toISOString()) ? "yesterday" : null;
}

/** Two letters for the round mark next to a message. */
export const initials = (username: string | null) => (username ?? "").replace(/[^a-z0-9]/gi, "").slice(0, 2).toUpperCase() || "?";

/** Why a message was not sent, from the error of `lobby_send`. */
export type SendError = "closed" | "tooFast" | "tooLong" | "privateProfile" | "notRegistered" | "blockedWord" | "generic";
export function sendError(e: unknown): SendError {
  const m = (e as { message?: string } | null)?.message ?? "";
  // "blocked_word" (docs/sql/49): the text has a word of the blocked list.
  return /blocked_word/.test(m) ? "blockedWord" : /too_fast/.test(m) ? "tooFast" : /too_long/.test(m) ? "tooLong" : /private_profile/.test(m) ? "privateProfile"
    : /not_registered/.test(m) ? "notRegistered" : /\bclosed\b|not_found/.test(m) ? "closed" : "generic";
}

/** What the QR holds: a prefix, so the scanner can tell a PEAQ code from any other QR, and the code. */
const QR_PREFIX = "PEAQ:";
export const checkinPayload = (code: string) => `${QR_PREFIX}${code}`;
/** The code inside a scanned QR (or typed by hand), lower-case; null when it is not a PEAQ check-in code. */
export function parseCheckinPayload(text: string | null | undefined): string | null {
  const s = (text ?? "").trim();
  const code = s.toUpperCase().startsWith(QR_PREFIX) ? s.slice(QR_PREFIX.length).trim() : s;
  return UUID.test(code) ? code.toLowerCase() : null;
}

export const lobbyService = {
  /** null when the race can't be seen (wrong link, draft, or cancelled and I was not in it). */
  async state(eventId: string): Promise<LobbyState | null> {
    if (!UUID.test(eventId)) return null;
    const { data, error } = await rpc(fn("lobby_state"), { _event_id: eventId });
    if (error) throw error;
    return data ? toLobbyState(data as LobbyStateDb) : null;
  },
  /** The pinned announcement first, then oldest to newest (the last 200). Empty when the lobby is not open for me. */
  async messages(eventId: string): Promise<LobbyMessage[]> {
    return (await rows<LobbyMessageDb>(fn("lobby_read"), { _event_id: eventId })).map(toLobbyMessage);
  },
  /** Throws "closed", "too_fast" (5 messages a minute), "too_long", "private_profile", "not_registered", "blocked_word": see `sendError`. */
  async send(eventId: string, body: string): Promise<void> {
    const { error } = await rpc(fn("lobby_send"), { _event_id: eventId, _body: body });
    if (error) throw error;
  },
  /** Reports a message of another athlete to the PEAQ team (once per message), with the reason (docs/sql/31). */
  async report(messageId: string, reason?: string, details?: string): Promise<void> {
    const args = reason ? { _message_id: messageId, _reason: reason, _details: details?.trim() || null } : { _message_id: messageId };
    const { error } = await rpc(fn("lobby_report"), args);
    if (!error) return;
    // Before script 31 the function takes only the message: the report then goes without its reason.
    if (reason && /schema cache|could not find the function/i.test(error.message)) {
      const again = await rpc(fn("lobby_report"), { _message_id: messageId });
      if (!again.error) return;
      throw again.error;
    }
    throw error;
  },
  /** Who starts with whom; null when the lobby is not open for me. */
  async grids(eventId: string): Promise<Grid[] | null> {
    const { data, error } = await rpc(fn("lobby_grids"), { _event_id: eventId });
    if (error) throw error;
    return Array.isArray(data) ? toGrids(data as GridDb[]) : null;
  },
};
