import { supabase } from "@/integrations/supabase/client";
import { rpc, rows, type DbFunction } from "@/lib/app/rpc";
import type { Database } from "@/integrations/supabase/types";
import type { AppDict } from "@/lib/app/i18n";
import { komootTour, normalizeKomootLink } from "@/lib/app/komoot";
import { LEAGUES, type League } from "@/lib/app/rating";
import pilotImg from "@/assets/event-pilot.jpg";
import runImg from "@/assets/sport-run.jpg";
import bikeImg from "@/assets/sport-bike.jpg";

/**
 * A row of `events` (date_tbd, signup_mode and signup_open come from docs/sql/10). `route_url` (docs/sql/14) and
 * `payment_url` (docs/sql/19) are newer than the generated types: they are added here by hand until they are regenerated.
 */
export type EventRow = Database["public"]["Tables"]["events"]["Row"] & { route_url?: string | null; payment_url?: string | null;
  /** Race day schedule and rules of this race (docs/sql/30): free text written by the admin. */
  day_schedule?: string | null; race_rules?: string | null;
  /** Climb in metres and kind of course (docs/sql/40): they may not exist yet, then the page shows no chips. */
  elevation_m?: number | null; terrain?: string | null };
type WaveRow = { number: number; leagues: string[]; starts_at: string | null };
export type EventDiscipline = "run" | "bike" | "both";
export type EventFormat = "classic" | "elimination";
/**
 * How athletes get in from the app: not at all yet, a free confirmation where they pick their start league, or the
 * full signup of docs/sql/19 (price, credits, waiting list: lib/app/registration.ts).
 */
export type SignupMode = "none" | "choose_league" | "register";
export type EventWave = { leagues: League[]; startsAt: string | null };

/** What the Events screens render: a published row of `events` with its starts. */
export type AppEvent = {
  id: string;
  title: string;
  discipline: EventDiscipline;
  /** ISO date, or null while the date is still to be announced. */
  startsAt: string | null;
  location: string | null;
  description: string | null;
  capacity: number | null;
  image: string;
  inviteOnly: boolean;
  free: boolean;
  priceCents: number;
  format: EventFormat;
  lapM: number | null;
  laps: number | null;
  distanceM: number | null;
  meetingPoint: string | null;
  briefing: string | null;
  /** Link of the Komoot tour of the race, already checked (lib/app/komoot.ts); null when there is none. */
  route: string | null;
  signup: SignupMode;
  signupOpen: boolean;
  waves: EventWave[];
  /** The minimum of athletes written by the admin (nothing checks it yet): the lobby says when it is reached. */
  minParticipants?: number | null;
  /** «Programma della giornata» and «Regole di questa gara» (docs/sql/30), free text; null when there is none. */
  daySchedule?: string | null; raceRules?: string | null;
  /** Positive climb in metres and kind of course, for the chips under the map; absent or null when not written. */
  elevationM?: number | null; terrain?: "piatto" | "ondulato" | "salita" | null;
};

/** The pilot race: Sunday 31 January 2027, first leg at 16:05 in Padova (decided on 2 Dec 2026). Only for the landing example; the real race is a row of `events`. */
export const PILOT_DATE = "2027-01-31T15:05:00Z";

/** Default starts proposed by the event form when athletes pick their own league. */
export const PILOT_STARTS = ["valle", "collina", "passo"] as const;

export const EVENT_IMAGES = "event-images";
/** Public address of a race photo uploaded from the admin panel. */
export const eventImageUrl = (path: string) => supabase.storage.from(EVENT_IMAGES).getPublicUrl(path).data.publicUrl;

const asLeagues = (l: string[]) => l.filter((x): x is League => (LEAGUES as readonly string[]).includes(x));
export const toWaves = (w: WaveRow[] | null | undefined): EventWave[] =>
  [...(w ?? [])].sort((a, b) => a.number - b.number).map((x) => ({ leagues: asLeagues(x.leagues), startsAt: x.starts_at }));

export const toAppEvent = (r: EventRow & { event_waves?: WaveRow[] | null }): AppEvent => ({
  id: r.id, title: r.title, discipline: r.discipline as EventDiscipline, startsAt: r.date_tbd ? null : r.starts_at, location: r.location,
  description: r.description, capacity: r.capacity,
  image: r.image_path ? eventImageUrl(r.image_path) : r.discipline === "bike" ? bikeImg : runImg,
  inviteOnly: r.invite_only, free: r.price_cents === 0, priceCents: r.price_cents,
  format: r.format === "elimination" ? "elimination" : "classic", lapM: r.lap_m, laps: r.laps, distanceM: r.distance_m,
  meetingPoint: r.meeting_point, briefing: r.briefing, route: komootTour(r.route_url) ? normalizeKomootLink(r.route_url!) : null,
  signup: r.signup_mode === "choose_league" || r.signup_mode === "register" ? r.signup_mode : "none", signupOpen: r.signup_open, waves: toWaves(r.event_waves),
  minParticipants: r.min_participants ?? null,
  daySchedule: r.day_schedule?.trim() || null, raceRules: r.race_rules?.trim() || null,
  elevationM: typeof r.elevation_m === "number" && r.elevation_m >= 0 ? r.elevation_m : null,
  terrain: r.terrain === "piatto" || r.terrain === "ondulato" || r.terrain === "salita" ? r.terrain : null,
});

/** My place in a race: the registration status, the league I start with, and how many spots are taken. */
export type Signup = { status: string | null; league: League | null; taken: number };
/** My published result in a race: place among those I started with, rating before and after, XP earned. */
export type MyResult = {
  status: "finished" | "dnf" | "dns" | "dsq"; place: number | null; ratingBefore: number | null; ratingAfter: number | null;
  leagueBefore: League | null; leagueAfter: League | null; xp: number; rated: boolean; promoted: boolean;
};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Statuses that hold a spot. */
export const holdsSpot = (status: string | null | undefined) => status === "confirmed" || status === "checked_in" || status === "finished" || status === "dnf";
/**
 * Statuses that put a race in «Le mie gare»: a spot held, a payment still to make, the waiting list, or an offer of a
 * spot that has not run out (docs/sql/19).
 */
export const isMine = (status: string | null | undefined, offeredUntil?: string | null, now = Date.now()) =>
  holdsSpot(status) || status === "pending_payment" || status === "waiting" || (status === "offered" && (!offeredUntil || Date.parse(offeredUntil) > now));

/** One of my registrations, as the Events tab needs it for its tags: the status and the league I start with. */
export type MyReg = { status: string; league: League | null };
/**
 * The numbers and dates of a published race (events_summary, docs/sql/24): spots taken, athletes on the waiting list and,
 * only for a race with full signup and a date, when signup opens for me (my Tappa's early access counted), when it opens
 * for everyone and when it closes.
 */
export type EventSummary = { taken: number; waiting: number; opensAt: string | null; opensAtAll: string | null; closesAt: string | null };

const SELECT = "*, event_waves(number, leagues, starts_at)";

/**
 * A race with one start only (the pilot): everyone starts together whatever their league, so the app says «Partenza
 * unica» instead of the league the start is filed under (decided on 9 December).
 */
export const singleStart = (e: { waves: unknown[] }) => e.waves.length === 1;
/** Someone I know with a spot in a race: followed by me, in my club, or both (`club` is my club's name). */
export type EventFriend = { userId: string; username: string; bib: number | null; league: League | null; rating: number | null; following: boolean; sameClub: boolean; club: string | null };

export const eventsService = {
  /**
   * Published events from the database, soonest first and those with the date to be announced last (their `starts_at` is
   * only a placeholder). Races by invitation are returned only to signed-in athletes (docs/sql/05).
   */
  async listPublished(): Promise<AppEvent[]> {
    const { data, error } = await supabase.from("events").select(SELECT).eq("status", "published").order("starts_at", { ascending: true });
    if (error) throw error;
    return soonestFirst((data ?? []).map(toAppEvent));
  },
  async getPublished(id: string): Promise<AppEvent | null> {
    // An old or mistyped link (the pilot race used to be "/gara-pilota") is "not found", not a database error.
    if (!UUID.test(id)) return null;
    const { data, error } = await supabase.from("events").select(SELECT).eq("status", "published").eq("id", id).maybeSingle();
    if (error) throw error;
    return data ? toAppEvent(data) : null;
  },

  // Confirming a spot, through the database functions of docs/sql/10 (open or closed is decided there, from the admin panel).
  async signup(eventId: string): Promise<Signup> {
    const r = (await rows<{ my_status: string | null; my_league: string | null; taken: number }>("event_signup", { _event_id: eventId }))[0];
    return { status: r?.my_status ?? null, league: asLeagues(r?.my_league ? [r.my_league] : [])[0] ?? null, taken: r?.taken ?? 0 };
  },
  /** Confirms, or changes the start league if already confirmed. Fails with "full" when the spots are gone, "closed" when confirmations are closed. */
  async confirm(eventId: string, league: League): Promise<void> {
    const { error } = await rpc("confirm_presence", { _event_id: eventId, _league: league });
    if (error) throw error;
  },
  /** My choice on race photos and videos (docs/sql/17), asked when confirming a race and also in Privacy. */
  async setPhotoConsent(on: boolean): Promise<void> {
    const { error } = await rpc("set_photo_consent" as DbFunction, { _on: on });
    if (error) throw error;
  },
  async cancel(eventId: string): Promise<void> {
    const { error } = await rpc("cancel_presence", { _event_id: eventId });
    if (error) throw error;
  },
  /** My published result in a race, or null while results are not out. */
  async myResult(eventId: string, userId: string): Promise<MyResult | null> {
    const { data, error } = await supabase.from("results").select("*").eq("event_id", eventId).eq("user_id", userId).eq("state", "published").maybeSingle();
    if (error) throw error;
    if (!data) return null;
    const r = data;
    // `details` is free JSON written by admin_publish_results (docs/sql/11).
    const details = (r.details ?? {}) as { rated?: boolean; promoted?: boolean };
    return {
      status: r.status as MyResult["status"], place: r.position_wave, ratingBefore: r.rating_before, ratingAfter: r.rating_after,
      leagueBefore: asLeagues(r.league_before ? [r.league_before] : [])[0] ?? null, leagueAfter: asLeagues(r.league_after ? [r.league_after] : [])[0] ?? null,
      xp: r.xp_earned ?? 0, rated: details.rated === true, promoted: details.promoted === true,
    };
  },
  /** The races that are mine (see `isMine`), each with the status of my registration. (The filter matters for admins, who can read everyone's rows.) */
  async myEvents(userId: string): Promise<Record<string, string>> {
    const { data, error } = await supabase.from("registrations").select("event_id, status, offered_until").eq("user_id", userId);
    if (error) throw error;
    return Object.fromEntries((data ?? []).filter((r) => isMine(r.status, r.offered_until)).map((r) => [r.event_id, r.status]));
  },
  /** The same races as `myEvents`, each with the league I start with: for the tags of the Events tab (list, calendar, search). */
  async myRegistrations(userId: string): Promise<Record<string, MyReg>> {
    const { data, error } = await supabase.from("registrations").select("event_id, status, offered_until, league_snapshot").eq("user_id", userId);
    if (error) throw error;
    return Object.fromEntries((data ?? []).filter((r) => isMine(r.status, r.offered_until))
      .map((r) => [r.event_id, { status: r.status, league: asLeagues(r.league_snapshot ? [r.league_snapshot] : [])[0] ?? null }]));
  },
  /**
   * «Chi partecipa» (Figma C2b, docs/sql/30): who I follow and the members of my club with a spot in the race, never a
   * hidden profile or a block. Throws when the function is missing (script not run yet): the page then hides the row.
   */
  async friends(eventId: string): Promise<EventFriend[]> {
    if (!UUID.test(eventId)) return [];
    const list = await rows<{ user_id: string; username: string | null; bib_number: number | null; league: string | null; rating: number | null; following: boolean | null; same_club: boolean | null; club_name: string | null }>("event_friends" as DbFunction, { _event_id: eventId });
    return list.map((r) => ({ userId: r.user_id, username: r.username ?? "—", bib: r.bib_number, league: asLeagues(r.league ? [r.league] : [])[0] ?? null, rating: r.rating, following: r.following === true, sameClub: r.same_club === true, club: r.club_name }));
  },
  /** Spots taken, waiting list and signup dates of every published race (docs/sql/24), by race id. */
  async summaries(): Promise<Record<string, EventSummary>> {
    const list = await rows<{ event_id: string; taken: number | null; waiting: number | null; opens_at: string | null; opens_at_all: string | null; closes_at: string | null }>("events_summary" as DbFunction);
    return Object.fromEntries(list.map((r) => [r.event_id, { taken: r.taken ?? 0, waiting: r.waiting ?? 0, opensAt: r.opens_at, opensAtAll: r.opens_at_all, closesAt: r.closes_at }]));
  },
};
/** True when a confirmation failed because every spot is taken. */
export const signupIsFull = (e: unknown) => /\bfull\b/.test((e as { message?: string } | null)?.message ?? "");

/** Races are in Italy: dates, times and "end of the race day" follow Italian time, whatever the zone of the phone (or of the server). */
export const RACE_TZ = "Europe/Rome";
const dayKey = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: RACE_TZ, year: "numeric", month: "2-digit", day: "2-digit" });

/** Races still to come (or with the date to be announced). A race stays "upcoming" until the end of its day, in Italian time. */
export const isUpcoming = (e: AppEvent) => e.startsAt === null || dayKey(new Date(e.startsAt)) >= dayKey(new Date());
/** True once the start time has passed (never for a race with the date to be announced): the database then refuses to confirm or cancel (docs/sql/12). */
export const hasStarted = (e: AppEvent) => e.startsAt !== null && Date.parse(e.startsAt) <= Date.now();
/** Races with a date, soonest first, then those with the date to be announced (in the order they came). */
export const soonestFirst = (list: AppEvent[]): AppEvent[] => [
  ...list.filter((e) => e.startsAt !== null).sort((a, b) => Date.parse(a.startsAt!) - Date.parse(b.startsAt!)),
  ...list.filter((e) => e.startsAt === null),
];
/** Upcoming races first (soonest on top, the date to be announced after them), then the past ones (latest on top). */
export const byRelevance = (list: AppEvent[]): AppEvent[] => {
  const past = soonestFirst(list.filter((e) => !isUpcoming(e))).reverse();
  return [...soonestFirst(list.filter(isUpcoming)), ...past];
};

/**
 * An example race for the landing page and the local preview, which have no signed-in athlete to read the database with.
 * The real pilot race is a row of `events`, created from the admin panel.
 */
export function sampleEvent(t: AppDict): AppEvent {
  return {
    id: "esempio", title: t.pilot.title, discipline: "run", startsAt: PILOT_DATE, location: t.pilot.place, description: t.pilot.info.join("\n\n"),
    capacity: 25, image: pilotImg, inviteOnly: true, free: true, priceCents: 0, format: "classic", lapM: 2370, laps: null, distanceM: null,
    meetingPoint: null, briefing: null, route: null, signup: "choose_league", signupOpen: false,
    waves: [{ leagues: ["collina"], startsAt: PILOT_DATE }],
  };
}

/** The league of a race that has a single one (nothing to choose when confirming), otherwise null. */
export const onlyLeague = (e: AppEvent): League | null => {
  const all = [...new Set(e.waves.flatMap((w) => w.leagues))];
  return all.length === 1 ? all[0]! : null;
};
/**
 * The leagues I can start with: only my own among the starts of the race (docs/sql/18), except in a race with a
 * single start, which takes everyone (the pilot). Empty when the race has no start for my league.
 */
export const startLeagues = (e: AppEvent, own: League[]): League[] => {
  const single = onlyLeague(e);
  return single ? [single] : [...new Set(e.waves.flatMap((w) => w.leagues))].filter((l) => own.includes(l));
};

/**
 * The pilot race, a row of `events` created from the admin panel. Only to link its rules page («Regolamento», texts in
 * i18n `pilot.rules`) until the rules become a field of the race.
 */
export const PILOT_EVENT_ID = "431dd231-6d5a-4d22-99e7-b68c03f0eb5f";
/**
 * True when the signup asks to accept the rules: every race (9 December decision; before, only the pilot relay). The
 * acceptance is a box that turns the button on: nothing is saved (the pilot never saved it either). The general rules
 * page (`/app/rules`, docs/sql/30) is linked from every race; the pilot has its own section in it.
 */
export const hasRules = (_e?: Pick<AppEvent, "id">) => true;
/**
 * The pilot relay (docs/05-gara-pilota.md): one start, and the individual ranking follows the time of each lap, not the
 * finishing order of the relay. Only the words of the ranking change: places and rating come from the database.
 */
export const isPilotRelay = (e: Pick<AppEvent, "id">) => e.id === PILOT_EVENT_ID;

export const matchesSport = (e: AppEvent, sport: "all" | "run" | "bike") => sport === "all" || e.discipline === "both" || e.discipline === sport;

/** Parts of the date for posters and tickets, in the app language and in Italian time (where the races are). */
export function dateParts(iso: string, lang: "it" | "en") {
  const d = new Date(iso), loc = lang === "it" ? "it-IT" : "en-GB", timeZone = RACE_TZ;
  const day = d.toLocaleDateString(loc, { timeZone, day: "numeric" }), month = d.toLocaleDateString(loc, { timeZone, month: "short" }).replace(".", "");
  return {
    day, month,
    weekday: d.toLocaleDateString(loc, { timeZone, weekday: "long" }),
    /** "mar 10 nov", "Tue 10 Nov": the short date of Figma (ticket, search, signup, deadlines). Built by hand: en-GB would add a comma. */
    short: `${d.toLocaleDateString(loc, { timeZone, weekday: "short" }).replace(".", "")} ${day} ${month}`,
    full: d.toLocaleDateString(loc, { timeZone, weekday: "short", day: "numeric", month: "long", year: "numeric" }),
    time: d.toLocaleTimeString(loc, { timeZone, hour: "2-digit", minute: "2-digit" }),
  };
}
