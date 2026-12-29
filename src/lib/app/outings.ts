import { romeToUtc, toRomeInput, RACE_TZ } from "@/lib/admin/time";
import type { ClubColor, ClubRole, ClubSport, RankSport } from "@/lib/app/clubs";
import { komootTour, normalizeKomootLink } from "@/lib/app/komoot";
import type { League } from "@/lib/app/rating";
import { rows, rpc, type DbFunction } from "@/lib/app/rpc";

/**
 * Club outings (Figma G14, G15) and the «next race together» of the board (G3, G6), through the functions of
 * docs/sql/26-uscite-e-club-in-classifica.sql. Only members see an outing; they say «I'm in» or take it back. No rating,
 * no XP. Captain and vice create, edit and cancel. The names are cast because the functions are newer than the
 * generated types: until block 26 runs, every call fails and the pages hide these parts.
 */
export const OUTING_TITLE_MIN = 3, OUTING_TITLE_MAX = 60, OUTING_PLACE_MIN = 3, OUTING_PLACE_MAX = 120, OUTING_DETAILS_MAX = 200;
/** How far ahead an outing can be set (the database refuses later ones). */
export const OUTING_MAX_DAYS = 90;

export type OutingStatus = "scheduled" | "cancelled";
/** An outing in the list of the board. `canManage`: captain or vice, while it is scheduled and has not started. */
export type Outing = {
  id: string; title: string; startsAt: string; meetingPoint: string; details: string | null; sport: RankSport; routeUrl: string | null;
  status: OutingStatus; going: number; meGoing: boolean; canManage: boolean;
};
export type OutingDb = {
  id: string; title: string; starts_at: string; meeting_point: string; details: string | null; sport: string; route_url: string | null;
  status: string; going: number | null; me_going: boolean | null; can_manage: boolean | null;
};
export const toOuting = (r: OutingDb): Outing => ({
  id: r.id, title: r.title, startsAt: r.starts_at, meetingPoint: r.meeting_point, details: r.details ?? null, sport: r.sport === "bike" ? "bike" : "run",
  routeUrl: r.route_url ?? null, status: r.status === "cancelled" ? "cancelled" : "scheduled", going: r.going ?? 0, meGoing: !!r.me_going, canManage: !!r.can_manage,
});

/**
 * An outing in the «Eventi» tab of the club page (docs/sql/52). Who is not a member gets title, day and time, sport,
 * details and route; the meeting point and how many are in stay null, and «I'm in» is not for them.
 */
export type ClubEvent = Omit<Outing, "meetingPoint" | "going"> & { meetingPoint: string | null; going: number | null };
/** The «Eventi» tab: the outings from now on and the last ones gone by (newest first). `member`: the reader is in the club. */
export type ClubEvents = { member: boolean; upcoming: ClubEvent[]; past: ClubEvent[] };
type ClubEventDb = Omit<OutingDb, "meeting_point"> & { meeting_point: string | null };
export type ClubEventsDb = { member?: boolean; upcoming?: ClubEventDb[] | null; past?: ClubEventDb[] | null };
const toClubEvent = (r: ClubEventDb): ClubEvent => ({ ...toOuting({ ...r, meeting_point: r.meeting_point ?? "" }), meetingPoint: r.meeting_point ?? null, going: r.going ?? null });
export const toClubEvents = (d: ClubEventsDb): ClubEvents => ({ member: !!d.member, upcoming: (d.upcoming ?? []).map(toClubEvent), past: (d.past ?? []).map(toClubEvent) });
/** An event as a member's outing card wants it. */
export const eventAsOuting = (e: ClubEvent): Outing => ({ ...e, meetingPoint: e.meetingPoint ?? "", going: e.going ?? 0 });

/** Who said «I'm in», as the reader may see them (never profiles that are not public, nor blocks; captain and vice see all). */
export type OutingPerson = { userId: string; username: string; role: ClubRole; league: League | null; rating: number | null };
/** The page of an outing. `open`: scheduled and not started, so «I'm in» can still change. */
export type OutingDetail = Outing & {
  clubId: string; clubName: string; clubColor: ClubColor; clubSport: ClubSport; myRole: ClubRole; createdBy: string | null; open: boolean; participants: OutingPerson[];
};
export type OutingDetailDb = OutingDb & {
  club_id: string; club_name: string; club_color: string; club_sport: string; my_role: string; created_by: string | null; open: boolean;
  participants: { user_id: string; username: string | null; role: string; league: string | null; rating: number | null }[] | null;
};
export const toOutingDetail = (d: OutingDetailDb): OutingDetail => ({
  ...toOuting(d), clubId: d.club_id, clubName: d.club_name, clubColor: d.club_color as ClubColor, clubSport: d.club_sport as ClubSport,
  myRole: d.my_role as ClubRole, createdBy: d.created_by ?? null, open: !!d.open,
  participants: (d.participants ?? []).map((p) => ({ userId: p.user_id, username: p.username ?? "—", role: p.role as ClubRole, league: (p.league as League | null) ?? null, rating: p.rating ?? null })),
});

/** «Next race together»: the first race ahead where at least 2 members have a place. Only how many, never who. */
export type NextRace = { eventId: string; title: string; startsAt: string; members: number; meIn: boolean };
type NextRaceDb = { event_id: string; title: string; starts_at: string; members: number; me_in: boolean };

/**
 * «Chi viene?» (docs/sql/53), for the members of the club only: who has a place in the next race together, as the other
 * members may see them (never who hid their next race, a profile that is not public, a block, a suspended account), and
 * whether the reader could sign up now. `members` is the same number as `NextRace`: it can be more than the list.
 */
export type RacePerson = { userId: string; username: string; bib: number | null; league: League | null; isMe: boolean };
export type NextRaceWho = { eventId: string; members: number; meIn: boolean; signupOpen: boolean; people: RacePerson[] };
export type NextRaceWhoDb = {
  event_id: string; members?: number | null; me_in?: boolean | null; signup_open?: boolean | null;
  people?: { user_id: string; username: string | null; bib: number | null; league: string | null; is_me: boolean | null }[] | null;
};
export const toNextRaceWho = (d: NextRaceWhoDb): NextRaceWho => ({
  eventId: d.event_id, members: d.members ?? 0, meIn: !!d.me_in, signupOpen: !!d.signup_open,
  people: (d.people ?? []).filter((p) => p.username).map((p) => ({ userId: p.user_id, username: p.username!, bib: p.bib ?? null, league: (p.league as League | null) ?? null, isMe: !!p.is_me })),
});

/** What the form of an outing holds. `when` is the day and time as on a clock in Italy, «2026-11-12T19:00». */
export type OutingInput = { title: string; when: string; meetingPoint: string; details: string; sport: RankSport; route: string };
export type OutingNeed = "title" | "when" | "past" | "far" | "place" | "details" | "route";

const clean = (v: string) => v.trim().replace(/\s+/g, " ");
/** The form as the database will see it: the moment in UTC, null for the empty optional fields, Komoot link in its saved shape. */
export function outingArgs(i: OutingInput) {
  const route = i.route.trim();
  return { _title: clean(i.title), _starts_at: romeToUtc(i.when), _meeting_point: clean(i.meetingPoint), _details: i.details.trim() || null, _sport: i.sport, _route_url: route ? normalizeKomootLink(route) : null };
}
/** What still blocks the form, in the order of the fields; null when it can be sent. The same limits as the database. */
export function outingNeed(i: OutingInput, now = Date.now()): OutingNeed | null {
  const t = clean(i.title).length;
  if (t < OUTING_TITLE_MIN || t > OUTING_TITLE_MAX) return "title";
  const at = romeToUtc(i.when);
  if (!at) return "when";
  const ms = Date.parse(at);
  if (ms <= now) return "past";
  if (ms > now + OUTING_MAX_DAYS * 86_400_000) return "far";
  const p = clean(i.meetingPoint).length;
  if (p < OUTING_PLACE_MIN || p > OUTING_PLACE_MAX) return "place";
  if (i.details.trim().length > OUTING_DETAILS_MAX) return "details";
  if (i.route.trim() && !komootTour(i.route)) return "route";
  return null;
}
/** The form filled with a saved outing (to edit it). */
export const outingInput = (o: Outing): OutingInput => ({ title: o.title, when: toRomeInput(o.startsAt), meetingPoint: o.meetingPoint, details: o.details ?? "", sport: o.sport, route: o.routeUrl ?? "" });

/** «gio 12 nov» in Italian, «Thu 12 Nov» in English, in Italy (the day of an outing or of the next race together, Figma G3). */
export function outingDay(iso: string, lang: "it" | "en"): string {
  return new Date(iso).toLocaleDateString(lang === "it" ? "it-IT" : "en-GB", { timeZone: RACE_TZ, weekday: "short", day: "numeric", month: "short" }).replace(/[.,]/g, "");
}
/** «gio 12 nov · 19:00» in Italian, «Thu 12 Nov · 19:00» in English, on a clock in Italy. */
export function outingWhen(iso: string, lang: "it" | "en"): string {
  const time = new Date(iso).toLocaleTimeString(lang === "it" ? "it-IT" : "en-GB", { timeZone: RACE_TZ, hour: "2-digit", minute: "2-digit" });
  return `${outingDay(iso, lang)} · ${time}`;
}

export type OutingErrorKey = "forbidden" | "notFound" | "closed" | "tooMany" | "clubNotActive" | "past" | "route" | "blockedWord" | "generic";
/** The refusals of the database → a text of `t.outing.err`. */
export function outingError(e: unknown): OutingErrorKey {
  const m = String((e as { message?: unknown } | null | undefined)?.message ?? "");
  // docs/sql/49: title, meeting point or details have a word of the blocked list.
  if (m.includes("blocked_word")) return "blockedWord";
  if (m.includes("forbidden")) return "forbidden";
  if (m.includes("outing_closed")) return "closed";
  if (m.includes("too_many")) return "tooMany";
  if (m.includes("club_not_active")) return "clubNotActive";
  if (m.includes("invalid_time")) return "past";
  if (m.includes("invalid_route")) return "route";
  if (m.includes("not_found")) return "notFound";
  return "generic";
}

const fn = (name: string) => name as DbFunction;
const run = async (name: string, args?: Record<string, unknown>) => { const { data, error } = await rpc(fn(name), args); if (error) throw error; return data; };

export const outingsService = {
  /** The outings of a club from now on (cancelled ones included, with their mark). Members only: empty for the others. */
  async list(clubId: string): Promise<Outing[]> { return (await rows<OutingDb>(fn("club_outing_list"), { _club_id: clubId })).map(toOuting); },
  /**
   * The «Eventi» tab of the club page (docs/sql/52): whoever can open the page of the club reads it. null when the club
   * is not active. Before script 52 the call fails: the page falls back to the members' list above.
   */
  async events(clubId: string): Promise<ClubEvents | null> {
    const d = await run("club_events", { _club_id: clubId });
    return d ? toClubEvents(d as ClubEventsDb) : null;
  },
  /** null when the outing doesn't exist, the reader is not in the club, or the club is not active. */
  async detail(outingId: string): Promise<OutingDetail | null> {
    const d = await run("club_outing_detail", { _outing_id: outingId });
    return d ? toOutingDetail(d as OutingDetailDb) : null;
  },
  async create(i: OutingInput): Promise<string> { return (await run("create_club_outing", outingArgs(i))) as string; },
  async update(outingId: string, i: OutingInput): Promise<void> { await run("update_club_outing", { _outing_id: outingId, ...outingArgs(i) }); },
  async cancel(outingId: string): Promise<void> { await run("cancel_club_outing", { _outing_id: outingId }); },
  /** «I'm in» (true) or take it back (false). */
  async setGoing(outingId: string, going: boolean): Promise<void> { await run("set_outing_going", { _outing_id: outingId, _going: going }); },
  /** null when no race ahead has 2 members, or the reader may not read the board. */
  async nextRace(clubId: string): Promise<NextRace | null> {
    const d = (await run("club_next_race", { _club_id: clubId })) as NextRaceDb | null;
    return d ? { eventId: d.event_id, title: d.title, startsAt: d.starts_at, members: d.members, meIn: !!d.me_in } : null;
  },
  /** «Chi viene?» (docs/sql/53): null for who is not a member, or with no race together. Before script 53 the call fails and the card stays as it was. */
  async nextRaceWho(clubId: string): Promise<NextRaceWho | null> {
    const d = await run("club_next_race_members", { _club_id: clubId });
    return d ? toNextRaceWho(d as NextRaceWhoDb) : null;
  },
};
