import type { League } from "@/lib/app/rating";
import { rows, rpc, type DbFunction } from "@/lib/app/rpc";

export type RankSport = "run" | "bike";

/** One line of a city ranking. `rank` starts at 1; athletes appear only after their first race. */
export type RankEntry = {
  userId: string; username: string; rating: number; league: League; rank: number;
  /** Lives in another city and raced in this one in the last 6 months (docs/sql/31): in the ranking with the «Ospite» mark. */
  guest?: boolean | undefined;
};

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

/**
 * The colour of a league's name written on white, under an athlete's name (Figma E4, G4, G15): the dark tone of the light
 * leagues (docs/04), so every one reaches 4.5:1 on white. Not on grey: Cresta and Vetta stay under 4.5:1 there.
 */
export const LEAGUE_TEXT: Record<League, string> = { valle: "#3F7F1F", collina: "#8A6D00", passo: "#B35500", cresta: "#E1232D", vetta: "#0B7DB8", peaq: "#0C3EF2" };

/** A row of the `city_ranking` database function (docs/sql/01). */
export type RankingRow = { user_id: string; username: string; rating: number; league: string; rank: number | string; guest?: boolean | null };
export const toRankEntry = (r: RankingRow): RankEntry => ({ userId: r.user_id, username: r.username, rating: r.rating, league: r.league as League, rank: Number(r.rank), ...(r.guest ? { guest: true } : {}) });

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
    // With the guests of the city (docs/sql/31); before that script, the ranking of who lives there.
    const { data, error } = await rpc("city_ranking_guests" as DbFunction, { _discipline: sport, _city_id: cityId });
    if (!error) return ((data ?? []) as RankingRow[]).map(toRankEntry);
    return (await rows<RankingRow>("city_ranking", { _discipline: sport, _city_id: cityId })).map(toRankEntry);
  },
  /** The other cities where the athlete is a guest (raced there in the last 6 months). Never an error: an empty list. */
  async guestCities(): Promise<{ id: string; name: string; region: string | null }[]> {
    const { data, error } = await rpc("my_guest_cities" as DbFunction);
    return error ? [] : ((data ?? []) as { city_id: string; name: string; region: string | null }[]).map((c) => ({ id: c.city_id, name: c.name, region: c.region }));
  },
  /**
   * You and the athletes you follow who are in a ranking, best rating first, with their city. Same rules as the city
   * ranking (one race at least, not hidden, not blocked). The function is newer than the generated types (script 23).
   */
  async following(sport: RankSport): Promise<FollowEntry[]> {
    return (await rows<RankingRow & { city: string | null }>("following_ranking" as DbFunction, { _discipline: sport })).map(toFollowEntry);
  },
};
