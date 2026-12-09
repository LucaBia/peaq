import { supabase } from "@/integrations/supabase/client";
import type { RankEntry } from "@/lib/app/rankings";
import { LEAGUES, xpForNextStage, type League } from "@/lib/app/rating";
import { rows, rpc, type DbFunction } from "@/lib/app/rpc";
import { raceDelta, type MyRace } from "@/lib/app/stats";

/**
 * The results screens of the athlete (Figma E1, E1b/c, E2, E3, E5): my full result in a race, the race ranking by start,
 * and my place in the city ranking before and after the race. My own row of `results` is read directly (only when
 * published, docs/sql/16); everything about other athletes comes from the functions of docs/sql/20, which never give
 * race times, nor who did not start or was disqualified.
 */
export type ResultStatus = "finished" | "dnf" | "dns" | "dsq";
export type XpLineKey = "finished" | "dnf" | "km" | "podium" | "rating" | "first_race" | "promotion";
/** One line of the XP earned in a race, as admin_publish_results writes them in `details.xp_lines` (docs/sql/11). */
export type XpLine = { k: XpLineKey; xp: number };
/** The Stage after a race: `up` when the race took me to a new one; `progress` are the XP inside it, null when they can't be told. */
export type StageInfo = { stage: number; up: boolean; progress: { have: number; need: number } | null };

export type MyRaceResult = {
  status: ResultStatus; sport: "run" | "bike";
  /** Place among those I started with (finished only) and how many were classified there. */
  place: number | null; classified: number | null;
  km: number | null; timeMs: number | null;
  ratingBefore: number | null; ratingAfter: number | null; leagueBefore: League | null; leagueAfter: League | null;
  /** False when the start had fewer than 5 classified athletes: the rating did not move. */
  rated: boolean;
  /** How the league changed in this race. */
  move: "up" | "down" | null;
  xp: number; xpLines: XpLine[]; stage: StageInfo | null; publishedAt: string | null;
};

/** The columns of my own rows of `results` that the result page reads. */
export type MyResultRow = {
  event_id: string; status: string; discipline: string; position_wave: number | null; finish_time_ms: number | null; km: number | null;
  rating_before: number | null; rating_after: number | null; league_before: string | null; league_after: string | null;
  xp_earned: number | null; details: unknown; published_at: string | null;
};
const MY_COLUMNS = "event_id, status, discipline, position_wave, finish_time_ms, km, rating_before, rating_after, league_before, league_after, xp_earned, details, published_at";

const XP_KEYS: readonly string[] = ["finished", "dnf", "km", "podium", "rating", "first_race", "promotion"];
const asLeague = (l: string | null | undefined): League | null => ((LEAGUES as readonly string[]).includes(l ?? "") ? (l as League) : null);
const time = (s: string | null) => (s ? Date.parse(s) || 0 : 0);

/** The Stage reached with a total of XP: from Stage n to n+1 it takes 200 + 50 × (n − 1) XP (same rule as the database). */
export function stageForXp(totalXp: number): { stage: number; have: number; need: number } {
  let stage = 1, rest = Math.max(0, totalXp);
  while (stage < 500 && rest >= xpForNextStage(stage)) { rest -= xpForNextStage(stage); stage++; }
  return { stage, have: rest, need: xpForNextStage(stage) };
}

/** My XP now (`athlete_progression`): `updatedAt` is when they last changed. */
export type XpNow = { xp: number; updatedAt: string | null };

/**
 * The Stage after one of my races. The XP I had before it are the ones the database saved when it published the race
 * (`details.before.xp`, docs/sql/29): they include the XP of earlier invites. Results published before block 29 don't
 * have them: then they are the sum of my results published before that race.
 * An invite rewarded by the same publication (who I invited finished their first race in it, docs/sql/29) adds its XP
 * after the race was worked out, so neither `before.xp` nor `details.stage_after` count it. My XP now (`now`) do: when
 * they last changed in the very publication of this race (same moment, the database's now() of that transaction),
 * they are my XP right after it, invites included, and they win.
 * Otherwise, when the XP don't give the stored Stage (an old result gone, a correction) only the Stage is shown,
 * without "new Stage" and without progress.
 */
export function stageAfterRace(mine: { xp: number; publishedAt: string | null }[], race: { xp: number; publishedAt: string | null }, stageAfter: number | null,
  more: { xpBefore?: number | null | undefined; now?: XpNow | null | undefined } = {}): StageInfo | null {
  if (stageAfter == null || stageAfter < 1) return null;
  const before = typeof more.xpBefore === "number" && more.xpBefore >= 0 ? more.xpBefore
    : mine.filter((r) => time(r.publishedAt) < time(race.publishedAt)).reduce((s, r) => s + r.xp, 0);
  let total = before + race.xp;
  const at = time(race.publishedAt);
  const samePublication = !!more.now && at > 0 && time(more.now.updatedAt) === at;
  if (samePublication && more.now!.xp > total) total = more.now!.xp;
  const after = stageForXp(total);
  if (!race.publishedAt || (!samePublication && after.stage !== stageAfter)) return { stage: stageAfter, up: false, progress: null };
  return { stage: after.stage, up: stageForXp(before).stage < after.stage, progress: { have: after.have, need: after.need } };
}

/**
 * My result in one race, from my published rows of `results` (all of them: the earlier ones give the XP I had before
 * block 29) and my XP now (for the invites rewarded in the same publication). Null when it is not out.
 */
export function toMyResult(all: MyResultRow[], eventId: string, now?: XpNow | null): MyRaceResult | null {
  const r = all.find((x) => x.event_id === eventId);
  if (!r) return null;
  // `details` is free JSON written by admin_publish_results (docs/sql/11 and 29): every field is checked before use.
  const d = (r.details && typeof r.details === "object" ? r.details : {}) as { rated?: unknown; classified?: unknown; xp_lines?: unknown; stage_after?: unknown; before?: unknown };
  const xpBefore = d.before && typeof d.before === "object" ? (d.before as { xp?: unknown }).xp : undefined;
  const lines = (Array.isArray(d.xp_lines) ? d.xp_lines : []).filter((l): l is XpLine => !!l && XP_KEYS.includes((l as XpLine).k) && typeof (l as XpLine).xp === "number");
  const before = asLeague(r.league_before), after = asLeague(r.league_after);
  const step = before && after ? LEAGUES.indexOf(after) - LEAGUES.indexOf(before) : 0;
  const xp = r.xp_earned ?? 0;
  return {
    status: r.status as ResultStatus, sport: r.discipline === "bike" ? "bike" : "run",
    place: r.status === "finished" ? r.position_wave : null, classified: typeof d.classified === "number" ? d.classified : null,
    km: r.km, timeMs: r.finish_time_ms,
    ratingBefore: r.rating_before, ratingAfter: r.rating_after, leagueBefore: before, leagueAfter: after,
    rated: d.rated === true, move: step > 0 ? "up" : step < 0 ? "down" : null,
    xp, xpLines: lines, publishedAt: r.published_at,
    stage: stageAfterRace(all.map((x) => ({ xp: x.xp_earned ?? 0, publishedAt: x.published_at })), { xp, publishedAt: r.published_at }, typeof d.stage_after === "number" ? d.stage_after : null,
      { xpBefore: typeof xpBefore === "number" ? xpBefore : null, now }),
  };
}

/** A row of the `event_ranking` database function (docs/sql/20). */
export type RankingRowDb = {
  user_id: string; username: string | null; bib_number: number | null; status: string; place: number | null; league: string | null;
  wave_number: number | null; wave_leagues: string[] | null; delta: number | null; classified: number | null; is_me: boolean;
};
/** One athlete in the race ranking. No place for who did not finish; no rating change when the start was too small to move it. */
export type RaceRow = { userId: string; username: string; bib: number | null; status: "finished" | "dnf"; place: number | null; league: League | null; delta: number | null; me: boolean };
/** Those who started together (a start, with its leagues), in finishing order: the group where places and rating are decided. */
export type RaceGroup = { key: string; leagues: League[]; classified: number | null; rows: RaceRow[] };

/** The ranking by start: starts in their order, inside each the finishers by place and then those who did not finish. */
export function toRaceGroups(list: RankingRowDb[]): RaceGroup[] {
  const groups = new Map<string, RaceGroup & { n: number }>();
  for (const r of list) {
    if (r.status !== "finished" && r.status !== "dnf") continue;
    const key = r.wave_number != null ? String(r.wave_number) : "all";
    let g = groups.get(key);
    if (!g) groups.set(key, (g = { key, n: r.wave_number ?? Infinity, leagues: (r.wave_leagues ?? []).map(asLeague).filter((l): l is League => !!l), classified: r.classified, rows: [] }));
    g.rows.push({ userId: r.user_id, username: r.username ?? "—", bib: r.bib_number, status: r.status, place: r.status === "finished" ? r.place : null, league: asLeague(r.league), delta: r.delta, me: !!r.is_me });
  }
  const order = (r: RaceRow) => (r.status === "dnf" ? Infinity : r.place ?? Number.MAX_SAFE_INTEGER);
  return [...groups.values()].sort((a, b) => a.n - b.n).map((g) => ({ key: g.key, leagues: g.leagues, classified: g.classified, rows: [...g.rows].sort((a, b) => order(a) - order(b) || a.username.localeCompare(b.username)) }));
}
/** The group I raced in, if I am in the ranking. */
export const myGroup = (groups: RaceGroup[]): RaceGroup | undefined => groups.find((g) => g.rows.some((r) => r.me));
/**
 * First, second and third of a group: everyone with that place, because a tie keeps the same place (1, 2, 2, 4: two
 * second and no third, as the database gives the podium XP). Empty where nobody has that place or the athlete can't be shown.
 */
export const podiumOf = (g: RaceGroup): [RaceRow[], RaceRow[], RaceRow[]] => [1, 2, 3].map((p) => g.rows.filter((r) => r.place === p)) as [RaceRow[], RaceRow[], RaceRow[]];
/** Classified athletes of a group that the viewer can't see (profile not public, a block, a suspension, an account deleted). */
export const hiddenIn = (g: RaceGroup) => (g.classified != null ? Math.max(0, g.classified - g.rows.length) : 0);

/** What `event_my_club` answers (docs/sql/26). */
export type RaceClubDb = {
  club_id: string; name: string; color: string; sport: string; members: number; in_race: number; counted: number | null; finish_points: number | null; user_ids: string[] | null;
};
/**
 * «My club» in the race ranking (Figma E3): which athletes of the ranking are in my club, how many of us raced (also
 * those I can't see), and the club points the race gave. `points` is null when the race's sport doesn't count for the club.
 */
export type RaceClub = { id: string; name: string; color: string; members: number; inRace: number; points: number | null; finishPoints: number; userIds: string[] };
export function toRaceClub(d: RaceClubDb | null | undefined): RaceClub | null {
  if (!d || !d.club_id) return null;
  const pts = d.finish_points ?? 10;
  return { id: d.club_id, name: d.name, color: d.color, members: d.members ?? 0, inRace: d.in_race ?? 0, points: d.counted == null ? null : d.counted * pts, finishPoints: pts, userIds: d.user_ids ?? [] };
}
/** The ranking with only the athletes of my club: each start keeps its own places; starts without anyone of the club go away. */
export function onlyClub(groups: RaceGroup[], userIds: readonly string[]): RaceGroup[] {
  const ids = new Set(userIds);
  return groups.map((g) => ({ ...g, rows: g.rows.filter((r) => ids.has(r.userId)) })).filter((g) => g.rows.length > 0);
}

/** What `event_city_move` answers (docs/sql/20). */
export type CityMoveDb = { city_id: string | null; city: string | null; discipline: string; rank_before: number | null; rank_after: number | null; total_after: number | null };
/** My place in the city ranking right before and right after a race. `before` is null when that race put me in the ranking. */
export type CityMove = { city: string | null; before: number | null; after: number; total: number; /** Places gained (negative: lost); null at the first entry. */ gained: number | null };
export function toCityMove(d: CityMoveDb | null | undefined): CityMove | null {
  if (!d || typeof d.rank_after !== "number") return null;
  const before = typeof d.rank_before === "number" ? d.rank_before : null;
  return { city: d.city, before, after: d.rank_after, total: d.total_after ?? d.rank_after, gained: before == null ? null : before - d.rank_after };
}

/** Today's city ranking around me: up to `span` athletes above and below, and the first athlete with a better place (the next to beat). */
export function around(entries: RankEntry[], userId: string, span = 2): { near: RankEntry[]; mine: RankEntry; ahead: RankEntry | undefined } | null {
  const i = entries.findIndex((e) => e.userId === userId);
  const mine = entries[i];
  if (!mine) return null;
  return { near: entries.slice(Math.max(0, i - span), i + span + 1), mine, ahead: entries.filter((e) => e.rank < mine.rank).at(-1) };
}

/**
 * «▲ +24 nell'ultima gara» of the Profile (Figma B1), for each sport: how my last race run (arrived or retired, from
 * `my_races`, docs/sql/34) moved my rating. Null when it did not move it (fewer than 5 classified: «invariato»); a sport
 * without races is left out. The rating history alone would give the last race that moved the rating, not the last one.
 */
export function lastRaceMoves(races: Pick<MyRace, "sport" | "status" | "at" | "rated" | "ratingBefore" | "ratingAfter">[]): Partial<Record<"run" | "bike", number | null>> {
  const out: Partial<Record<"run" | "bike", number | null>> = {};
  const raced = races.filter((r) => r.status === "finished" || r.status === "dnf").sort((a, b) => time(b.at) - time(a.at));
  for (const r of raced) if (!(r.sport in out)) out[r.sport] = raceDelta(r);
  return out;
}

/** "+21", "−6", "0": a change of rating or of place, with a real minus sign. */
export const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "0");
/** "38:52", "1:02:07". */
export const clock = (ms: number) => { const s = Math.round(ms / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); return `${h ? `${h}:${String(m).padStart(2, "0")}` : m}:${String(s % 60).padStart(2, "0")}`; };
/** Pace of a run, "4:25" per km; null without a distance. */
export const pace = (ms: number, km: number | null) => (km && km > 0 ? clock(ms / km) : null);

/** League colours as plain values, for the canvas of the shared image (the screens use the CSS variables of `.theme-athlete`: keep them equal). */
export const LEAGUE_HEX: Record<League, string> = { valle: "#82d25a", collina: "#f5c800", passo: "#f58214", cresta: "#e1232d", vetta: "#3cb4f0", peaq: "#0c3ef2" };

/** "peaq-night-10k.png": a file name for the shared image, from the race title. */
export const shareFileName = (title: string) => `peaq-${title.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "gara"}.png`;

/** Whether I have already seen the promotion (or relegation) screen of a race on this phone. */
const seenKey = (eventId: string) => `peaq-league-seen-${eventId}`;
export const leagueChangeSeen = (eventId: string) => { try { return localStorage.getItem(seenKey(eventId)) === "1"; } catch { return true; } };
export const markLeagueChangeSeen = (eventId: string) => { try { localStorage.setItem(seenKey(eventId), "1"); } catch { /* private mode: it shows again next time */ } };

export const resultsService = {
  /**
   * My published result in a race, with the XP lines and the Stage; null while results are not out. My XP now (the same
   * row the Stage page reads) only fix the Stage when an invite was rewarded in the same publication: if they can't be
   * read the result is shown all the same.
   */
  async mine(eventId: string, userId: string): Promise<MyRaceResult | null> {
    const [res, prog] = await Promise.all([
      supabase.from("results").select(MY_COLUMNS).eq("user_id", userId).eq("state", "published"),
      supabase.from("athlete_progression").select("xp, updated_at").eq("user_id", userId).maybeSingle(),
    ]);
    if (res.error) throw res.error;
    const p = prog.error ? null : (prog.data as { xp: number | null; updated_at: string | null } | null);
    return toMyResult((res.data ?? []) as MyResultRow[], eventId, p && typeof p.xp === "number" ? { xp: p.xp, updatedAt: p.updated_at } : null);
  },
  /** The ranking of a race with published results, start by start (empty until they are out). The cast goes away when the types are regenerated. */
  async ranking(eventId: string): Promise<RaceGroup[]> {
    return toRaceGroups(await rows<RankingRowDb>("event_ranking" as DbFunction, { _event_id: eventId }));
  },
  /** My club in this race (docs/sql/26); null when I am in no club. Fails until block 26 runs: the page then hides «My club». */
  async myClub(eventId: string): Promise<RaceClub | null> {
    const { data, error } = await rpc("event_my_club" as DbFunction, { _event_id: eventId });
    if (error) throw error;
    return toRaceClub(data as RaceClubDb | null);
  },
  /** My place in the city ranking before and after a race; null when the race did not move my rating or I am not in the ranking. */
  async cityMove(eventId: string): Promise<CityMove | null> {
    const { data, error } = await rpc("event_city_move" as DbFunction, { _event_id: eventId });
    if (error) throw error;
    return toCityMove(data as CityMoveDb | null);
  },
};
