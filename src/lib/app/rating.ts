/**
 * Leagues, colours and the few numbers the screens need. Ratings, leagues, XP and Stages are computed by the database
 * (docs/sql/11-sistema-di-punteggio.sql, rules version 2 in `game_rules`): keep the constants here equal to those rules.
 */
export const LEAGUES = ["valle", "collina", "passo", "cresta", "vetta", "peaq"] as const;
export type League = (typeof LEAGUES)[number];

/** Shown only while the athlete has no rating row yet: who skips the pace question starts from 250 (Collina). */
export const PROVISIONAL_BASELINE = { rating: 250, league: "collina" as League, placementRaces: 3 };

export const leagueColorVar = (l: League) => (l === "peaq" ? "var(--gradient-peaq)" : `var(--league-${l})`);

/** Lowest rating of each league: the same thresholds everywhere. The server decides the league; this is only for "points to the next league". */
export const LEAGUE_FLOOR: Record<League, number> = { valle: 0, collina: 200, passo: 350, cresta: 500, vetta: 650, peaq: 800 };
export const nextLeague = (l: League): League | null => LEAGUES[LEAGUES.indexOf(l) + 1] ?? null;
/** Text on a league colour: black on the light ones, white on Cresta and PEAQ. */
export const leagueInk = (l: League) => (l === "cresta" || l === "peaq" ? "oklch(1 0 0)" : "oklch(0.16 0.004 160)");

/** XP needed to go from Stage n to Stage n+1: 200 + 50 × (n − 1). */
export const xpForNextStage = (stage: number) => 200 + 50 * (Math.max(1, stage) - 1);
/** XP earned inside the current Stage, from the total XP the database stores. */
export const xpInStage = (stage: number, totalXp: number) => {
  let rest = totalXp;
  for (let n = 1; n < stage; n++) rest -= xpForNextStage(n);
  return Math.max(0, rest);
};

/** "0–199", "800+": the rating range of a league, for labels. */
export const leagueRange = (l: League) => { const n = nextLeague(l); return n ? `${LEAGUE_FLOOR[l]}–${LEAGUE_FLOOR[n] - 1}` : `${LEAGUE_FLOOR[l]}+`; };
