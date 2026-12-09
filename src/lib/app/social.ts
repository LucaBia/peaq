import type { League } from "@/lib/app/rating";
import { rows, rpc, type DbFunction } from "@/lib/app/rpc";

/**
 * Following, athlete search and other athletes' profiles, through the database functions of docs/sql/02-seguire-atleti.sql.
 * The tables can't be read by the app: everything goes through those functions, which return public information only.
 * On since 28 Nov 2026 (Giovanni's choice): the reads were tried live with a real account, follow / block / report
 * only in the database dry run, because there was one athlete. Set to false to hide lists, search and links again.
 */
export const SOCIAL_OPEN = true;

/** An athlete as the others see them in a list: only public information. */
export type AthleteRow = {
  userId: string; username: string; bib: number | null; league: League | null; discipline: "run" | "bike" | "both" | null; city: string | null;
  /** Whether the signed-in athlete follows them. */
  following: boolean;
};

/** The public profile of another athlete. */
export type AthletePublic = AthleteRow & {
  ratings: Partial<Record<"run" | "bike", { rating: number; league: League }>>;
  level: number; xp: number; racesDone: number; followers: number; followingCount: number;
};

export type FollowCounts = { followers: number; following: number };

/** A row of the list / search functions, and the extra columns of `athlete_public`. */
export type AthleteRowDb = { user_id: string; username: string; bib_number: number | null; league: string | null; discipline: string | null; city: string | null; following: boolean };
export type AthletePublicDb = AthleteRowDb & { run_rating: number | null; run_league: string | null; bike_rating: number | null; bike_league: string | null; level: number; xp: number; races_done: number; followers: number; following_count: number };

export const toAthleteRow = (r: AthleteRowDb): AthleteRow => ({
  userId: r.user_id, username: r.username, bib: r.bib_number, league: r.league as League | null, discipline: r.discipline as AthleteRow["discipline"], city: r.city, following: r.following,
});
export const toAthletePublic = (r: AthletePublicDb): AthletePublic => ({
  ...toAthleteRow(r), level: r.level, xp: r.xp, racesDone: r.races_done, followers: r.followers, followingCount: r.following_count,
  ratings: {
    ...(r.run_rating != null && r.run_league && { run: { rating: r.run_rating, league: r.run_league as League } }),
    ...(r.bike_rating != null && r.bike_league && { bike: { rating: r.bike_rating, league: r.bike_league as League } }),
  },
});

/**
 * Why a follow or unfollow did not go through, to say it clearly: `refused` = the athlete doesn't accept new followers,
 * `tooMany` = the daily limit of docs/sql/31 (50 «segui» a day), `failed` = anything else (try again).
 */
export type FollowError = "refused" | "tooMany" | "failed";
export function followErrorOf(e: unknown): FollowError {
  const m = String((e as { message?: unknown } | null | undefined)?.message ?? "");
  return m.includes("not_accepting") ? "refused" : m.includes("too_many_follows") ? "tooMany" : "failed";
}

const call = async (fn: DbFunction, userId: string) => { const { error } = await rpc(fn, { _user_id: userId }); if (error) throw error; };

export const socialService = {
  async counts(userId: string): Promise<FollowCounts> { return (await rows<FollowCounts>("follow_counts", { _user_id: userId }))[0] ?? { followers: 0, following: 0 }; },
  async followers(userId: string): Promise<AthleteRow[]> { return (await rows<AthleteRowDb>("list_followers", { _user_id: userId })).map(toAthleteRow); },
  async following(userId: string): Promise<AthleteRow[]> { return (await rows<AthleteRowDb>("list_following", { _user_id: userId })).map(toAthleteRow); },
  /** Athletes whose username contains `q` (two characters at least), 20 at most, never the one who searches. */
  async search(q: string): Promise<AthleteRow[]> { return q.trim().length < 2 ? [] : (await rows<AthleteRowDb>("search_athletes", { _q: q })).map(toAthleteRow); },
  /** null when the athlete doesn't exist, hasn't finished signing up, or one of the two has blocked the other. */
  async athlete(userId: string): Promise<AthletePublic | null> { const r = (await rows<AthletePublicDb>("athlete_public", { _user_id: userId }))[0]; return r ? toAthletePublic(r) : null; },
  follow: (userId: string): Promise<void> => call("follow_athlete", userId),
  unfollow: (userId: string): Promise<void> => call("unfollow_athlete", userId),
  /**
   * With the reason and the optional details (docs/sql/31). Until script 31 is in the database the function takes only
   * the athlete: the report then goes without its reason rather than not at all.
   */
  async report(userId: string, reason?: string, details?: string): Promise<void> {
    if (!reason) return call("report_athlete", userId);
    const { error } = await rpc("report_athlete", { _user_id: userId, _reason: reason, _details: details?.trim() || null });
    if (!error) return;
    if (/schema cache|could not find the function/i.test(error.message)) return call("report_athlete", userId);
    throw error;
  },
  /** Blocking also removes the two "follow" between them. */
  block: (userId: string): Promise<void> => call("block_athlete", userId),
  unblock: (userId: string): Promise<void> => call("unblock_athlete", userId),
  /** Who the signed-in athlete has blocked (docs/sql/06). */
  async blocked(): Promise<{ userId: string; username: string; bib: number | null }[]> {
    return (await rows<{ user_id: string; username: string; bib_number: number | null }>("list_blocked")).map((r) => ({ userId: r.user_id, username: r.username, bib: r.bib_number }));
  },
};
