import { useQueries, useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { eventsService, isUpcoming, RACE_TZ, type AppEvent } from "@/lib/app/events";
import { fmt, type AppDict, type AppLang } from "@/lib/app/i18n";
import { lobbyPhaseAt, lobbyWindow } from "@/lib/app/lobby";
import { LEAGUES, type League } from "@/lib/app/rating";
import { registrationService } from "@/lib/app/registration";
import { rpc, type DbFunction } from "@/lib/app/rpc";

export type StatSport = "run" | "bike";
/** One race in the rating chart: the rating after it, and how much it moved. */
export type RatingPoint = { at: string; rating: number; delta: number; eventTitle: string | null };
/** `eventId` only for one's own results (it links the race in «Le mie gare»); another athlete's come without it. */
export type RaceResult = { sport: StatSport; status: string; position: number | null; distanceM: number | null; timeMs: number | null; eventTitle: string | null; at: string | null; eventId?: string | null | undefined };
export type SportStats = { races: number; podiums: number; /** The places of the podiums, best first: [1, 1, 3]. */ podiumPlaces: number[]; km: number; avgPlace: number | null; maxRating: number | null; best: RatingPoint | null };
/** A race of another athlete: how the rating moved instead of the finishing time, which stays private. */
export type PublicResult = RaceResult & { delta: number | null };
/** The public numbers of another athlete, as `athlete_stats` gives them (docs/sql/13-statistiche-atleta.sql). */
export type AthleteStats = {
  memberSince: string | null; followsMe: boolean;
  /** Place in the city ranking, for the sports where the athlete is in it. */
  cityRank: Partial<Record<StatSport, number>>;
  points: Record<StatSport, RatingPoint[]>; results: PublicResult[];
};
export type AthleteStatsDb = {
  member_since: string | null; follows_me: boolean; city_rank: Partial<Record<StatSport, number>> | null;
  points: { discipline: string; at: string; rating: number; delta: number; event_title: string | null }[] | null;
  results: { discipline: string; status: string; position: number | null; km: number | null; delta: number | null; event_title: string | null; at: string | null }[] | null;
};
const isSport = (x: string): x is StatSport => x === "run" || x === "bike";

/** «Prossima gara» of another athlete (Figma B9), as `athlete_next_race` gives it (docs/sql/31). */
export type NextRace = { eventId: string; title: string; startsAt: string; city: string | null };
export type NextRaceDb = { event_id: string; title: string; starts_at: string; city: string | null; discipline?: string | null };
/** The club of another athlete with their role (Figma B9 «Whyrun Milano · Vice»), as `athlete_club` gives it (docs/sql/36). */
export type AthleteClub = { id: string; name: string; color: string; role: "captain" | "vice" | "og" | "member" };
export type AthleteClubDb = { club_id: string; name: string; color: string; role: string };
export const toAthleteClub = (d: AthleteClubDb): AthleteClub => ({ id: d.club_id, name: d.name, color: d.color, role: d.role === "captain" || d.role === "vice" || d.role === "og" ? d.role : "member" });

export const toNextRace = (d: NextRaceDb): NextRace => ({ eventId: d.event_id, title: d.title, startsAt: d.starts_at, city: d.city });

export function toAthleteStats(d: AthleteStatsDb): AthleteStats {
  const points: Record<StatSport, RatingPoint[]> = { run: [], bike: [] };
  for (const x of d.points ?? []) if (isSport(x.discipline)) points[x.discipline].push({ at: x.at, rating: x.rating, delta: x.delta, eventTitle: x.event_title });
  const results = (d.results ?? []).filter((x) => isSport(x.discipline)).map((x): PublicResult => ({
    sport: x.discipline as StatSport, status: x.status, position: x.position, distanceM: x.km != null ? Math.round(x.km * 1000) : null, timeMs: null, eventTitle: x.event_title, at: x.at, delta: x.delta,
  }));
  return { memberSince: d.member_since, followsMe: !!d.follows_me, cityRank: d.city_rank ?? {}, points, results: newestFirst(results) };
}

/** Newest race first; a result without a date (its race is gone) goes last. Returns a new list. */
export function newestFirst<R extends RaceResult>(results: R[]): R[] {
  const time = (r: R) => (r.at ? Date.parse(r.at) || 0 : 0);
  return [...results].sort((a, b) => time(b) - time(a));
}

/** The numbers of the "Gare e risultati" card, from the published results and the rating history of one sport. */
export function summarize(results: RaceResult[], points: RatingPoint[], current: number | null): SportStats {
  const done = results.filter((r) => r.status === "finished");
  const placed = done.filter((r) => r.position != null);
  const best = points.reduce<RatingPoint | null>((b, p) => (p.delta > 0 && (!b || p.delta > b.delta) ? p : b), null);
  // The rating before each race counts too (rating − delta): who only went down had the highest rating at the start.
  const max = Math.max(...points.flatMap((p) => [p.rating, p.rating - p.delta]), ...(current != null && points.length ? [current] : []));
  return {
    races: done.length, podiums: placed.filter((r) => r.position! <= 3).length,
    podiumPlaces: placed.filter((r) => r.position! <= 3).map((r) => r.position!).sort((a, b) => a - b),
    km: Math.round(done.reduce((s, r) => s + (r.distanceM ?? 0), 0) / 100) / 10,
    avgPlace: placed.length ? Math.round(placed.reduce((s, r) => s + r.position!, 0) / placed.length) : null,
    maxRating: points.length ? max : null, best,
  };
}

/**
 * One of my races with a published result, as `my_races` gives it (docs/sql/34): how it moved my rating, the league I
 * started with and the XP it gave. Never the finishing time (that stays in my own row of `results`, see `load`).
 * `ratingBefore` and `ratingAfter` are null for who did not start or was disqualified; `rated` is false when the start
 * had fewer than 5 classified athletes (the rating did not move: before and after are the same).
 */
export type MyRace = {
  eventId: string; sport: StatSport; title: string | null; at: string | null; status: string; place: number | null;
  rated: boolean; ratingBefore: number | null; ratingAfter: number | null; league: League | null; leagueAfter: League | null;
  promoted: boolean; xp: number; km: number | null;
};
export type MyRaceDb = {
  event_id: string; discipline: string; title: string | null; starts_at: string | null; status: string; place: number | null;
  rated: boolean | null; rating_before: number | null; rating_after: number | null; league_before: string | null; league_after: string | null;
  promoted: boolean | null; xp: number | null; km: number | string | null;
};
const asLeague = (l: string | null | undefined): League | null => ((LEAGUES as readonly string[]).includes(l ?? "") ? (l as League) : null);
/** My races by race id; a row of another sport (none today) is left out. */
export function toMyRaces(list: MyRaceDb[]): Record<string, MyRace> {
  return Object.fromEntries(list.filter((d) => isSport(d.discipline)).map((d): [string, MyRace] => [d.event_id, {
    eventId: d.event_id, sport: d.discipline as StatSport, title: d.title, at: d.starts_at, status: d.status, place: d.place,
    rated: d.rated === true, ratingBefore: d.rating_before, ratingAfter: d.rating_after, league: asLeague(d.league_before), leagueAfter: asLeague(d.league_after),
    promoted: d.promoted === true, xp: d.xp ?? 0, km: d.km != null && Number.isFinite(Number(d.km)) ? Number(d.km) : null,
  }]));
}
/** How much a race moved my rating; null when it didn't count for the rating (or I didn't race). */
export const raceDelta = (r: Pick<MyRace, "rated" | "ratingBefore" | "ratingAfter">) =>
  r.rated && r.ratingBefore != null && r.ratingAfter != null ? r.ratingAfter - r.ratingBefore : null;

/**
 * Results by month of the race, in Italian time, as «Le mie gare» shows them (Figma B3: «Ottobre», «Settembre»…), in the
 * order of the list (newest first). Results without a date make the last group, with `at` null.
 */
export function byMonth<R extends { at: string | null }>(list: R[]): { key: string; at: string | null; items: R[] }[] {
  const groups: { key: string; at: string | null; items: R[] }[] = [];
  for (const r of list) {
    const key = r.at ? new Date(r.at).toLocaleDateString("en-CA", { timeZone: RACE_TZ, year: "numeric", month: "2-digit" }) : "";
    const g = groups.find((x) => x.key === key);
    if (g) g.items.push(r); else groups.push({ key, at: r.at, items: [r] });
  }
  return [...groups.filter((g) => g.key), ...groups.filter((g) => !g.key)];
}

/**
 * My registration to a race still to come, as the Profile and «Le mie gare» show it: the status, the league I start with
 * and, on the waiting list, my place in it (from `event_registration`; missing while it is read or if it can't be).
 */
export type MyUpcoming = { status: string; league: League | null; waitingPosition?: number | null | undefined };
/** The statuses of a race of mine still to come: a spot held, a payment to make, the waiting list, a spot offered. */
export const UPCOMING_STATUSES: readonly string[] = ["confirmed", "checked_in", "pending_payment", "waiting", "offered"];
/**
 * My races still to come, in the order of `events` (soonest first, as `listPublished` gives them). A race of today whose
 * results are already out (finished, retired) is not «to come» any more.
 */
export const upcomingMine = (events: AppEvent[], mine: Record<string, { status: string }>): AppEvent[] =>
  events.filter((e) => isUpcoming(e) && UPCOMING_STATUSES.includes(mine[e.id]?.status ?? ""));
/** A spot that is mine (the lobby is for these): only such a race is «La tua prossima gara». */
export const spotHeld = (status: string | null | undefined) => status === "confirmed" || status === "checked_in";

/**
 * My races still to come and my registration to each, for the Profile and «Le mie gare». The same reads as the Events tab
 * (shared, so a signup or a cancellation refreshes them): the published races, my registrations and, only for the races
 * where I am on the waiting list, `event_registration` for my place in it (shown when it comes, never an error).
 * `upcoming` is undefined while they are read; `failed` when one of the first two could not be read; `retry` reads them again.
 */
export function useMyUpcoming(userId: string) {
  const events = useQuery({ queryKey: ["events", "published"], queryFn: eventsService.listPublished });
  const regs = useQuery({ queryKey: ["my-events", userId, "league"], queryFn: () => eventsService.myRegistrations(userId) });
  const upcoming = events.data && regs.data ? upcomingMine(events.data, regs.data) : undefined;
  const waiting = (upcoming ?? []).filter((e) => regs.data?.[e.id]?.status === "waiting").map((e) => e.id);
  const places = useQueries({ queries: waiting.map((id) => ({ queryKey: ["event-registration", id, userId], queryFn: () => registrationService.get(id), retry: false })) });
  const mine: Record<string, MyUpcoming> = {};
  for (const [id, r] of Object.entries(regs.data ?? {})) mine[id] = { status: r.status, league: r.league };
  waiting.forEach((id, i) => { const p = places[i]?.data?.waitingPosition; if (mine[id] && p) mine[id] = { ...mine[id], waitingPosition: p }; });
  return {
    upcoming, mine, loading: events.isLoading || regs.isLoading, failed: [events, regs].some((q) => q.isError && !q.data),
    retry: () => { void events.refetch(); void regs.refetch(); },
  };
}

const dayNumber = (d: Date) => {
  const [y, m, day] = d.toLocaleDateString("en-CA", { timeZone: RACE_TZ, year: "numeric", month: "2-digit", day: "2-digit" }).split("-").map(Number);
  return Date.UTC(y!, m! - 1, day!) / 86_400_000;
};
/** Calendar days from today to the day of the race, in Italian time: 0 today, 1 tomorrow. Null without a date. */
export const daysTo = (startsAt: string | null, now = Date.now()): number | null => (startsAt ? dayNumber(new Date(startsAt)) - dayNumber(new Date(now)) : null);

/**
 * The lobby of a race where I have a spot, said in a few words (Figma B1, B3): «lobby aperta», «la lobby apre alle 16:05»
 * (it opens today), «la lobby apre il 5 dic». Lower case: it follows «Parti con Cresta ·»; use `capital` when it stands
 * alone. Null without a date or once the lobby has closed. Only words: the database decides who gets in.
 */
export function lobbyPhrase(t: AppDict, lang: AppLang, startsAt: string | null, now = Date.now()): string | null {
  const phase = lobbyPhaseAt(startsAt, now), w = lobbyWindow(startsAt);
  if (phase === "open") return t.mieGare.lobbyOpen;
  if (phase !== "before" || !w) return null;
  const opens = new Date(w.opensAt), loc = lang === "it" ? "it-IT" : "en-GB";
  return daysTo(opens.toISOString(), now) === 0
    ? fmt(t.mieGare.lobbyAt, { time: opens.toLocaleTimeString(loc, { hour: "2-digit", minute: "2-digit", timeZone: RACE_TZ }) })
    : fmt(t.mieGare.lobbyOn, { date: opens.toLocaleDateString(loc, { day: "numeric", month: "short", timeZone: RACE_TZ }) });
}
/** «La lobby apre…»: the first letter in upper case, for a phrase that starts the line. */
export const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export const statsService = {
  /** Rating history and published results of the signed-in athlete (both empty until the first race is published). */
  async load(userId: string): Promise<{ points: Record<StatSport, RatingPoint[]>; results: RaceResult[] }> {
    const [h, r] = await Promise.all([
      supabase.from("rating_history").select("discipline, rating_before, rating_after, created_at, events(title)").eq("user_id", userId).eq("reason", "race").order("created_at"),
      supabase.from("results").select("event_id, discipline, status, position_wave, finish_time_ms, km, events(title, starts_at, distance_m)").eq("user_id", userId).eq("state", "published"),
    ]);
    if (h.error) throw h.error;
    if (r.error) throw r.error;
    const points: Record<StatSport, RatingPoint[]> = { run: [], bike: [] };
    for (const x of h.data ?? []) if (x.discipline === "run" || x.discipline === "bike")
      points[x.discipline].push({ at: x.created_at, rating: x.rating_after, delta: x.rating_after - x.rating_before, eventTitle: x.events?.title ?? null });
    const results = (r.data ?? []).map((x): RaceResult => ({ sport: x.discipline as StatSport, status: x.status, position: x.position_wave, timeMs: x.finish_time_ms, distanceM: x.km != null ? Math.round(x.km * 1000) : x.events?.distance_m ?? null, eventTitle: x.events?.title ?? null, at: x.events?.starts_at ?? null, eventId: x.event_id ?? null }));
    // The database gives the results in no order: the lists show the latest race on top.
    return { points, results: newestFirst(results) };
  },
  /**
   * Rating before and after, league and XP of each of my races (`my_races`, docs/sql/34), by race id. Null when they can't
   * be read: before script 34 is in the database «Le mie gare» shows what it showed before, without them. Never an error.
   * The cast is there because the function is newer than the generated types.
   */
  async myRaces(): Promise<Record<string, MyRace> | null> {
    const { data, error } = await rpc("my_races" as DbFunction);
    return error || !Array.isArray(data) ? null : toMyRaces(data as MyRaceDb[]);
  },
  /**
   * The public numbers of another athlete; null when the athlete can't be seen (see `socialService.athlete`).
   * The cast is there because the function is newer than the generated types (script 13): it goes away when they are regenerated.
   */
  async athlete(userId: string): Promise<AthleteStats | null> {
    const { data, error } = await rpc("athlete_stats" as DbFunction, { _user_id: userId });
    if (error) throw error;
    return data ? toAthleteStats(data as AthleteStatsDb) : null;
  },
  /**
   * The next race of another athlete: a published race with a date, not started yet, where they have a confirmed spot;
   * null when there is none or they hid it (Privacy). Never an error: without script 31 the card just isn't there.
   */
  async nextRace(userId: string): Promise<NextRace | null> {
    const { data, error } = await rpc("athlete_next_race" as DbFunction, { _user_id: userId });
    return error || !data ? null : toNextRace(data as NextRaceDb);
  },
  /**
   * The club of another athlete with their role, under the same privacy rules as the club's list of members; null when
   * they have none or are not shown. Never an error: before script 36 the line just isn't there.
   */
  async club(userId: string): Promise<AthleteClub | null> {
    const { data, error } = await rpc("athlete_club" as DbFunction, { _user_id: userId });
    return error || !data ? null : toAthleteClub(data as AthleteClubDb);
  },
};
