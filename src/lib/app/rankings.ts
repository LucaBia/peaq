import type { League } from "@/lib/app/rating";
import { rows, type DbFunction } from "@/lib/app/rpc";

export type RankSport = "run" | "bike";

/** One line of a city ranking. `rank` starts at 1; athletes appear only after their first race. */
export type RankEntry = { userId: string; username: string; rating: number; league: League; rank: number };

/** The signed-in athlete, as the Rankings screen needs them. */
export type RankMe = {
  userId: string; username: string; city: string | null; ratings: Partial<Record<RankSport, { rating: number; league: League }>>;
  /** Switched off "show me in the city rankings" (Privacy): not in the list by choice. */
  hidden?: boolean | undefined;
  /** Has already finished a race: not in the list only because no race has moved the rating yet. */
  raced?: boolean | undefined;
};

/**
 * Points to gain to pass the athlete just above. The ranking uses rank(): equal ratings share a place, so matching the
 * lead is only a tie and one more point is needed.
 */
export const pointsToPass = (theirs: number, mine: number) => Math.max(1, theirs - mine + 1);

/** Two letters for an avatar without a photo. */
export const initials = (name: string) => name.replace(/[^a-zA-Z0-9]/g, "").slice(0, 2).toUpperCase() || "?";

/** A row of the `city_ranking` database function (docs/sql/01). */
export type RankingRow = { user_id: string; username: string; rating: number; league: string; rank: number | string };
export const toRankEntry = (r: RankingRow): RankEntry => ({ userId: r.user_id, username: r.username, rating: r.rating, league: r.league as League, rank: Number(r.rank) });

/** One line of the «Seguiti» ranking (docs/sql/23): you and the athletes you follow, from every city. `rank` is the place among them. */
export type FollowEntry = RankEntry & { city: string | null };
export const toFollowEntry = (r: RankingRow & { city: string | null }): FollowEntry => ({ ...toRankEntry(r), city: r.city });

/** How far another athlete is from your rating: "ahead" by n points, "behind" by n, or "level". */
export function ratingGap(theirs: number, mine: number): { side: "ahead" | "behind" | "level"; n: number } {
  return theirs > mine ? { side: "ahead", n: theirs - mine } : theirs < mine ? { side: "behind", n: mine - theirs } : { side: "level", n: 0 };
}

export const rankingsService = {
  /** City ranking for one sport, best rating first: only athletes who have run at least one race, 200 at most. */
  async city(sport: RankSport, cityId: string | null): Promise<RankEntry[]> {
    if (!cityId) return [];
    return (await rows<RankingRow>("city_ranking", { _discipline: sport, _city_id: cityId })).map(toRankEntry);
  },
  /**
   * You and the athletes you follow who are in a ranking, best rating first, with their city. Same rules as the city
   * ranking (one race at least, not hidden, not blocked). The function is newer than the generated types (script 23).
   */
  async following(sport: RankSport): Promise<FollowEntry[]> {
    return (await rows<RankingRow & { city: string | null }>("following_ranking" as DbFunction, { _discipline: sport })).map(toFollowEntry);
  },
};
