import { supabase } from "@/integrations/supabase/client";

export type StatSport = "run" | "bike";
/** One race in the rating chart: the rating after it, and how much it moved. */
export type RatingPoint = { at: string; rating: number; delta: number; eventTitle: string | null };
export type RaceResult = { sport: StatSport; status: string; position: number | null; distanceM: number | null; timeMs: number | null; eventTitle: string | null; at: string | null };
export type SportStats = { races: number; podiums: number; km: number; avgPlace: number | null; maxRating: number | null; best: RatingPoint | null };

/** The numbers of the "Gare e risultati" card, from the published results and the rating history of one sport. */
export function summarize(results: RaceResult[], points: RatingPoint[], current: number | null): SportStats {
  const done = results.filter((r) => r.status === "finished");
  const placed = done.filter((r) => r.position != null);
  const best = points.reduce<RatingPoint | null>((b, p) => (p.delta > 0 && (!b || p.delta > b.delta) ? p : b), null);
  const max = Math.max(...points.map((p) => p.rating), ...(current != null && points.length ? [current] : []));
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
      supabase.from("results").select("discipline, status, position_wave, finish_time_ms, events(title, starts_at, distance_m)").eq("user_id", userId).eq("state", "published"),
    ]);
    if (h.error) throw h.error;
    if (r.error) throw r.error;
    const points: Record<StatSport, RatingPoint[]> = { run: [], bike: [] };
    for (const x of h.data ?? []) if (x.discipline === "run" || x.discipline === "bike")
      points[x.discipline].push({ at: x.created_at, rating: x.rating_after, delta: x.rating_after - x.rating_before, eventTitle: x.events?.title ?? null });
    const results = (r.data ?? []).map((x): RaceResult => ({ sport: x.discipline as StatSport, status: x.status, position: x.position_wave, timeMs: x.finish_time_ms, distanceM: x.events?.distance_m ?? null, eventTitle: x.events?.title ?? null, at: x.events?.starts_at ?? null }));
    return { points, results };
  },
};
