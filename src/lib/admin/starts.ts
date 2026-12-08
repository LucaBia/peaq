import { rpc, type DbFunction } from "@/lib/app/rpc";
import { GAME_RULES, LEAGUES, type League } from "@/lib/app/rating";
import { inRace, signupIsOpen, type AdminEvent, type Registration, type WaveRow } from "./extra";
import { signupWindow } from "./payments";

/**
 * The starts of a race with their athletes (Figma «Admin» F4), from what the data holds: the starts written on the
 * race (leagues and time) and the league each athlete is registered with. Small starts can be merged into the
 * nearest one (rules version 4, docs/sql/29): the panel proposes, the admin confirms, the database moves leagues and athletes.
 */
export type StartGroup = { number: number | null; leagues: League[]; starts_at: string | null; athletes: Registration[] };
/** Under this many classified athletes in a start the rating does not move (rules: `rating.min_classified`). */
export const MIN_CLASSIFIED = GAME_RULES.minClassified;
/** A start with fewer athletes than this, once signups are closed, is proposed for merging (rules: `starts.merge_below`). */
export const MERGE_BELOW = GAME_RULES.mergeBelow;

/**
 * Who is in the race, start by start (by bib). An athlete goes to the first start that has their league, as the
 * database does. Those whose league is in no start come last, in a group with `number` null (only when there are any).
 */
export function startGroups(list: Registration[], waves: WaveRow[]): StartGroup[] {
  const inside = list.filter((r) => inRace(r.status)).sort((a, b) => (a.bib_number ?? Number.MAX_SAFE_INTEGER) - (b.bib_number ?? Number.MAX_SAFE_INTEGER));
  const ordered = [...waves].sort((a, b) => a.number - b.number);
  const startOf = (league: League | null) => (league ? ordered.find((w) => w.leagues.includes(league))?.number ?? null : null);
  const groups: StartGroup[] = ordered.map((w) => ({ number: w.number, leagues: w.leagues, starts_at: w.starts_at, athletes: inside.filter((r) => startOf(r.league) === w.number) }));
  const out = inside.filter((r) => startOf(r.league) === null);
  return out.length > 0 ? [...groups, { number: null, leagues: [], starts_at: null, athletes: out }] : groups;
}

/** Signups are over: the app can no longer add anyone by itself (switch off, or past the closing time of a full signup). */
export function signupsClosed(e: Pick<AdminEvent, "status" | "signup_mode" | "signup_open" | "starts_at" | "registration_opens_at" | "registration_closes_at">, now = Date.now()) {
  if (!signupIsOpen(e)) return true;
  return e.signup_mode === "register" && now >= Date.parse(signupWindow(e).closes);
}

export type MergeProposal = { from: number; into: number; leagues: League[] };
const rank = (l: League) => LEAGUES.indexOf(l);
/**
 * The merge proposed for each start with 1 to 4 athletes (rules version 4): with the start of the nearest league;
 * at the same distance, the one above. Empty starts and the group without a start are left alone. Every small start
 * gets its proposal; after one merge the starts change and the proposals are worked out again.
 */
export function mergeProposals(groups: StartGroup[]): MergeProposal[] {
  const starts = groups.filter((g): g is StartGroup & { number: number } => g.number !== null && g.leagues.length > 0);
  if (starts.length < 2) return [];
  return starts.flatMap((g) => {
    if (g.athletes.length === 0 || g.athletes.length >= MERGE_BELOW) return [];
    const hi = Math.max(...g.leagues.map(rank));
    const options = starts.filter((o) => o.number !== g.number).map((o) => {
      const distance = Math.min(...o.leagues.flatMap((l) => g.leagues.map((m) => Math.abs(rank(l) - rank(m)))));
      const above = Math.min(...o.leagues.map(rank)) > hi;
      return { o, distance, above };
    });
    const best = options.sort((a, b) => a.distance - b.distance || Number(b.above) - Number(a.above) || a.o.number - b.o.number)[0]!;
    return [{ from: g.number, into: best.o.number, leagues: best.o.leagues }];
  });
}

export const adminStarts = {
  /**
   * Moves the leagues of start `from` (and its athletes) into start `into`; the starts are numbered again.
   * Newer than the generated types. Fails with "has_results" once results are saved, "invalid" for a wrong start.
   */
  async merge(eventId: string, from: number, into: number): Promise<number> {
    const { data, error } = await rpc("admin_merge_starts" as DbFunction, { _event_id: eventId, _from: from, _into: into });
    if (error) throw error;
    return data as number;
  },
};
