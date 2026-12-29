/**
 * Leagues, colours and the few numbers the screens need. Ratings, leagues, XP and Stages are computed by the database
 * (docs/sql/11-sistema-di-punteggio.sql, now with rules version 5 in `game_rules`: for races the numbers of version 4,
 * docs/sql/29, plus those of the challenges, docs/sql/55): keep the constants here equal to those rules. A new version
 * of `game_rules` does not update the app by itself.
 */
export const LEAGUES = ["valle", "collina", "passo", "cresta", "vetta", "peaq"] as const;
export type League = (typeof LEAGUES)[number];

/**
 * The numbers of rules version 4 (8 December 2026, the same for races in version 5) that the texts and the panel
 * repeat. The copy in the database wins; src/test/percorsi/regole4.test.tsx checks that the guide, the Stage page and
 * the tutorial say these numbers.
 */
export const GAME_RULES = {
  version: 4,
  /** Starts: under this many classified (finished or retired) the rating doesn't move, only XP. */
  minClassified: 5,
  /** The first races that move the rating move it faster (K 120 instead of 60). */
  firstRaces: 3,
  /** +5 to who finishes, in the first 5 races that move the rating. */
  welcomePoints: 5, welcomeRaces: 5,
  /** Never more than 100 below the start rating. */
  floorBelowStart: 100,
  /** After a promotion 3 races without relegation; then relegated only 50 below the league threshold. */
  protectedRaces: 3, relegationMargin: 50,
  /** XP: 1 per rating point gained, at most 50 a race; promotion +150; finished 100, retired 30, first race 100. */
  xpPerRatingPoint: 1, ratingXpCap: 50, promotionXp: 150, finishedXp: 100, dnfXp: 30, firstRaceXp: 100,
  /** A start with fewer athletes than this, at closing, is proposed for merging with the nearest league. */
  mergeBelow: 5,
  /** Invites: a free race (at most 3 a calendar year) and 100 XP to who invites, when the friend finishes their first race. */
  inviteFreeRacesPerYear: 3, inviteXp: 100,
} as const;

/** Shown only while the athlete has no rating row yet: who skips the pace question starts from 250 (Collina). */
export const PROVISIONAL_BASELINE = { rating: 250, league: "collina" as League, placementRaces: 3 };

export const leagueColorVar = (l: League) => (l === "peaq" ? "var(--gradient-peaq)" : `var(--league-${l})`);

/** Lowest rating of each league: the same thresholds everywhere. The server decides the league; this is only for "points to the next league". */
export const LEAGUE_FLOOR: Record<League, number> = { valle: 0, collina: 200, passo: 350, cresta: 500, vetta: 650, peaq: 800 };
export const nextLeague = (l: League): League | null => LEAGUES[LEAGUES.indexOf(l) + 1] ?? null;
/** Text on a league colour: black on the light ones, white on Cresta and PEAQ. */
export const leagueInk = (l: League) => (l === "cresta" || l === "peaq" ? "oklch(1 0 0)" : "oklch(0.16 0.004 160)");
/** Text in the colour of a league on white (4.5:1 at least): the dark shade of the light leagues (docs/04-design.md). */
export const LEAGUE_TEXT: Record<League, string> = { valle: "#3f7f1f", collina: "#8a6d00", passo: "#b35500", cresta: "#e1232d", vetta: "#0b7db8", peaq: "#0c3ef2" };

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

/** The league of a rating, from the thresholds above. */
export const leagueFor = (rating: number): League => [...LEAGUES].reverse().find((l) => rating >= LEAGUE_FLOOR[l]) ?? "valle";

/**
 * «Non lo so» (Figma A9b, docs/sql/23): who has no time or W/kg says how many km a week, in four bands. The km are the
 * edges of the bands (run: under 10, 10–25, 25–50, over 50), the start rating is 150 / 250 / 350 / 450 (never above Passo).
 * Mirror of `start.weekly` in `game_rules`: the database decides, this is the estimate shown before saving.
 */
export const WEEKLY_KM = { run: [10, 25, 50], bike: [50, 150, 300] } as const;
export const WEEKLY_START = [150, 250, 350, 450] as const;
export const WEEKLY_BANDS = [1, 2, 3, 4] as const;
export type WeeklyBand = (typeof WEEKLY_BANDS)[number];
export const isWeeklyBand = (v: unknown): v is WeeklyBand => v === 1 || v === 2 || v === 3 || v === 4;
export const weeklyStart = (band: WeeklyBand) => WEEKLY_START[band - 1]!;
/** "< 10 km", "10–25 km", "> 50 km". */
export function weeklyLabel(sport: "run" | "bike", band: WeeklyBand) {
  const km = WEEKLY_KM[sport];
  return band === 1 ? `< ${km[0]} km` : band === 4 ? `> ${km[2]} km` : `${km[band - 2]}–${km[band - 1]} km`;
}

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, Math.floor(v + 0.5)));
/** Start rating from a time on 5 or 10 km: 10 km in 35' = 600, 15 less for each minute more, between 150 and 600 (rules version 2, `start.run`). */
export const startFromRun = (km: 5 | 10, seconds: number) => clamp(600 - 15 * ((seconds / 60) * (km === 5 ? 2.085 : 1) - 35), 150, 600);
/** Start rating from the watts per kilo: 2.0 W/kg = 150, 180 more for each W/kg, between 150 and 600 (`start.bike`). */
export const startFromWkg = (wkg: number) => clamp(150 + 180 * (wkg - 2), 150, 600);
