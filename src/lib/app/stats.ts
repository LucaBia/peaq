import { supabase } from "@/integrations/supabase/client";
import { rpc, type DbFunction } from "@/lib/app/rpc";

export type StatSport = "run" | "bike";
/** One race in the rating chart: the rating after it, and how much it moved. */
export type RatingPoint = { at: string; rating: number; delta: number; eventTitle: string | null };
export type RaceResult = { sport: StatSport; status: string; position: number | null; distanceM: number | null; timeMs: number | null; eventTitle: string | null; at: string | null };
export type SportStats = { races: number; podiums: number; km: number; avgPlace: number | null; maxRating: number | null; best: RatingPoint | null };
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
    km: Math.round(done.reduce((s, r) => s + (r.distanceM ?? 0), 0) / 100) / 10,
    avgPlace: placed.length ? Math.round(placed.reduce((s, r) => s + r.position!, 0) / placed.length) : null,
    maxRating: points.length ? max : null, best,
  };
}

export const statsService = {
  /** Rating history and published results of the signed-in athlete (both empty until the first race is published). */
  async load(userId: string): Promise<{ points: Record<StatSport, RatingPoint[]>; results: RaceResult[] }> {
    const [h, r] = await Promise.all([
      supabase.from("rating_history").select("discipline, rating_before, rating_after, created_at, events(title)").eq("user_id", userId).eq("reason", "race").order("created_at"),
      supabase.from("results").select("discipline, status, position_wave, finish_time_ms, km, events(title, starts_at, distance_m)").eq("user_id", userId).eq("state", "published"),
    ]);
    if (h.error) throw h.error;
    if (r.error) throw r.error;
    const points: Record<StatSport, RatingPoint[]> = { run: [], bike: [] };
    for (const x of h.data ?? []) if (x.discipline === "run" || x.discipline === "bike")
      points[x.discipline].push({ at: x.created_at, rating: x.rating_after, delta: x.rating_after - x.rating_before, eventTitle: x.events?.title ?? null });
    const results = (r.data ?? []).map((x): RaceResult => ({ sport: x.discipline as StatSport, status: x.status, position: x.position_wave, timeMs: x.finish_time_ms, distanceM: x.km != null ? Math.round(x.km * 1000) : x.events?.distance_m ?? null, eventTitle: x.events?.title ?? null, at: x.events?.starts_at ?? null }));
    // The database gives the results in no order: the lists show the latest race on top.
    return { points, results: newestFirst(results) };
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
};
