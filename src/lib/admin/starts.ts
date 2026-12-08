import type { League } from "@/lib/app/rating";
import { inRace, type Registration, type WaveRow } from "./extra";

/**
 * The starts of a race with their athletes (Figma «Admin» F4), from what the data holds: the starts written on the
 * race (leagues and time) and the league each athlete is registered with. Nothing is created or merged here:
 * creating starts by themselves and merging the small ones are not decided.
 */
export type StartGroup = { number: number | null; leagues: League[]; starts_at: string | null; athletes: Registration[] };
/** Under this many classified athletes in a start the rating does not move (rules: `rating.min_classified`). */
export const MIN_CLASSIFIED = 5;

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
