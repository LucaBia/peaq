import { describe, expect, it } from "vitest";
import type { RankEntry } from "./rankings";
import { around, clock, hiddenIn, lastRaceMoves, myGroup, pace, podiumOf, shareFileName, signed, stageAfterRace, stageForXp, toCityMove, toMyResult, toRaceGroups, type MyResultRow, type RankingRowDb } from "./results";

const row = (over: Partial<MyResultRow>): MyResultRow => ({
  event_id: "ev", status: "finished", discipline: "run", position_wave: 1, finish_time_ms: null, km: 5, rating_before: 300, rating_after: 365,
  league_before: "collina", league_after: "passo", xp_earned: 547, published_at: "2027-02-01T08:00:00Z",
  details: { rated: true, classified: 23, promoted: true, stage_after: 3, xp_lines: [{ k: "finished", xp: 100 }, { k: "km", xp: 37 }, { k: "podium", xp: 60 }, { k: "rating", xp: 100 }, { k: "first_race", xp: 100 }, { k: "promotion", xp: 150 }] },
  ...over,
});

describe("stageForXp", () => {
  it("follows 200 + 50 × (n − 1)", () => {
    expect(stageForXp(0)).toEqual({ stage: 1, have: 0, need: 200 });
    expect(stageForXp(199).stage).toBe(1);
    expect(stageForXp(200)).toEqual({ stage: 2, have: 0, need: 250 });
    expect(stageForXp(547)).toEqual({ stage: 3, have: 97, need: 300 });
  });
});

describe("stageAfterRace", () => {
  const first = { xp: 547, publishedAt: "2027-02-01T08:00:00Z" }, second = { xp: 120, publishedAt: "2027-03-01T08:00:00Z" };
  it("says the first race took me to a new Stage, with the XP inside it", () => {
    expect(stageAfterRace([first, second], first, 3)).toEqual({ stage: 3, up: true, progress: { have: 97, need: 300 } });
  });
  it("counts the earlier races, not the later ones", () => {
    // 547 + 120 = 667: still Stage 3 (750 are needed for the 4th), so no new Stage in the second race.
    expect(stageAfterRace([first, second], second, 3)).toEqual({ stage: 3, up: false, progress: { have: 217, need: 300 } });
  });
  it("shows only the Stage when my results don't add up to it", () => {
    expect(stageAfterRace([second], second, 5)).toEqual({ stage: 5, up: false, progress: null });
  });
  it("is nothing without a stored Stage", () => {
    expect(stageAfterRace([first], first, null)).toBeNull();
  });
  // P04: XP from invites. The database saves the XP I had before the race (details → before → xp, docs/sql/29).
  it("starts from the XP saved before the race, which include earlier invites: no false «new Stage»", () => {
    // 200 XP from two invites (Stage 2 already), then the first race with 225: 425 is still Stage 2.
    const race = { xp: 225, publishedAt: "2027-02-01T08:00:00Z" };
    expect(stageAfterRace([race], race, 2, { xpBefore: 200 })).toEqual({ stage: 2, up: false, progress: { have: 225, need: 250 } });
    // A later race: the 100 XP of an invite between the two races count too (the results alone would say 225 + 120 = 345).
    const second = { xp: 120, publishedAt: "2027-03-01T08:00:00Z" };
    expect(stageAfterRace([race, second], second, 2, { xpBefore: 325 })).toEqual({ stage: 2, up: false, progress: { have: 245, need: 250 } });
  });
  it("counts the invite rewarded in the same publication when my XP changed last in it (the pilot: p10 invited p17)", () => {
    const race = { xp: 225, publishedAt: "2027-02-01T08:00:00.123456+00:00" };
    // The database: stage_after 2 from 0 + 225; my XP now 325, changed in the same publication.
    expect(stageAfterRace([race], race, 2, { xpBefore: 0, now: { xp: 325, updatedAt: "2027-02-01T08:00:00.123456+00:00" } }))
      .toEqual({ stage: 2, up: true, progress: { have: 125, need: 250 } });
    // Three friends invited in the same race: 525 XP = Stage 3, as the «Nuova Tappa 3» notice says.
    expect(stageAfterRace([race], race, 2, { xpBefore: 0, now: { xp: 525, updatedAt: "2027-02-01T08:00:00.123456+00:00" } }))
      .toEqual({ stage: 3, up: true, progress: { have: 75, need: 300 } });
  });
  it("ignores my XP now when they changed later (another publication, a correction)", () => {
    const race = { xp: 225, publishedAt: "2027-02-01T08:00:00Z" };
    expect(stageAfterRace([race], race, 2, { xpBefore: 0, now: { xp: 325, updatedAt: "2027-02-20T10:00:00Z" } }))
      .toEqual({ stage: 2, up: true, progress: { have: 25, need: 250 } });
  });
});

describe("toMyResult", () => {
  it("is null while my result is not out", () => {
    expect(toMyResult([row({ event_id: "other" })], "ev")).toBeNull();
  });
  it("reads place, rating, league change, XP lines and Stage of a promotion", () => {
    const r = toMyResult([row({})], "ev")!;
    expect([r.status, r.sport, r.place, r.classified, r.ratingBefore, r.ratingAfter, r.leagueBefore, r.leagueAfter, r.rated, r.move, r.xp]).toEqual(["finished", "run", 1, 23, 300, 365, "collina", "passo", true, "up", 547]);
    expect(r.xpLines.map((l) => l.k)).toEqual(["finished", "km", "podium", "rating", "first_race", "promotion"]);
    expect(r.stage).toEqual({ stage: 3, up: true, progress: { have: 97, need: 300 } });
  });
  it("reads the XP saved before the race and my XP now for the Stage (P04)", () => {
    const at = "2027-02-01T08:00:00Z";
    const r = toMyResult([row({ xp_earned: 225, published_at: at, details: { stage_after: 2, before: { xp: 0 } } })], "ev", { xp: 325, updatedAt: at })!;
    expect(r.stage).toEqual({ stage: 2, up: true, progress: { have: 125, need: 250 } });
    // Without my XP now: the race alone, from the XP saved before it.
    expect(toMyResult([row({ xp_earned: 225, published_at: at, details: { stage_after: 2, before: { xp: 200 } } })], "ev")!.stage)
      .toEqual({ stage: 2, up: false, progress: { have: 225, need: 250 } });
  });
  it("sees a relegation, and no league change when the league stays", () => {
    expect(toMyResult([row({ league_before: "cresta", league_after: "passo" })], "ev")!.move).toBe("down");
    expect(toMyResult([row({ league_before: "passo", league_after: "passo" })], "ev")!.move).toBeNull();
  });
  it("gives no place to who did not finish, and survives empty or odd details", () => {
    const r = toMyResult([row({ status: "dnf", position_wave: 24, details: { xp_lines: [{ k: "dnf", xp: 30 }, { k: "boh", xp: 5 }, null, "x"] } })], "ev")!;
    expect([r.place, r.rated, r.classified, r.stage]).toEqual([null, false, null, null]);
    expect(r.xpLines).toEqual([{ k: "dnf", xp: 30 }]);
    expect(toMyResult([row({ details: null, league_before: null, league_after: "boh" })], "ev")).toMatchObject({ rated: false, xpLines: [], move: null, leagueAfter: null });
  });
});

const db = (username: string, place: number | null, over: Partial<RankingRowDb> = {}): RankingRowDb => ({
  user_id: username, username, bib_number: 101, status: "finished", place, league: "cresta", wave_number: 2, wave_leagues: ["cresta"], delta: 5, classified: 4, is_me: false, ...over,
});

describe("toRaceGroups", () => {
  const groups = toRaceGroups([
    db("carla", 2), db("dario", null, { status: "dnf", place: 7 }), db("anna", 1, { is_me: true }),
    db("vera", 1, { wave_number: 1, wave_leagues: ["vetta", "peaq", "boh"], league: "vetta", classified: 1 }),
    db("zeno", null, { status: "dns" }),
  ]);
  it("puts the starts in order, finishers by place and who did not finish last, without a place", () => {
    expect(groups.map((g) => [g.key, g.leagues, g.rows.map((r) => [r.username, r.place])])).toEqual([
      ["1", ["vetta", "peaq"], [["vera", 1]]],
      ["2", ["cresta"], [["anna", 1], ["carla", 2], ["dario", null]]],
    ]);
  });
  it("never lists who did not start", () => {
    expect(groups.flatMap((g) => g.rows).some((r) => r.username === "zeno")).toBe(false);
  });
  it("finds my start, its podium and how many athletes I can't see", () => {
    const mine = myGroup(groups)!;
    expect(mine.key).toBe("2");
    expect(podiumOf(mine).map((step) => step.map((r) => r.username))).toEqual([["anna"], ["carla"], []]);
    expect(hiddenIn(mine)).toBe(1);
    expect(hiddenIn(groups[0]!)).toBe(0);
  });
  it("puts everyone tied on the same step of the podium: places 1, 2, 2, 4 give two second and no third (P36)", () => {
    const tie = myGroup(toRaceGroups([db("anna", 1, { is_me: true }), db("bea", 2), db("carla", 2), db("dario", 4)]))!;
    expect(podiumOf(tie).map((step) => step.map((r) => r.username))).toEqual([["anna"], ["bea", "carla"], []]);
    const first = myGroup(toRaceGroups([db("anna", 1, { is_me: true }), db("bea", 1), db("carla", 3)]))!;
    expect(podiumOf(first).map((step) => step.map((r) => r.username))).toEqual([["anna", "bea"], [], ["carla"]]);
  });
  it("is one group for a race without starts", () => {
    const one = toRaceGroups([db("anna", 1, { wave_number: null, wave_leagues: null, classified: null })]);
    expect(one).toHaveLength(1);
    expect([one[0]!.key, one[0]!.leagues, hiddenIn(one[0]!)]).toEqual(["all", [], 0]);
    expect(myGroup(one)).toBeUndefined();
  });
});

describe("toCityMove", () => {
  it("counts the places gained", () => {
    expect(toCityMove({ city_id: "it-padova", city: "Padova", discipline: "run", rank_before: 128, rank_after: 107, total_after: 300 })).toEqual({ city: "Padova", before: 128, after: 107, total: 300, gained: 21 });
  });
  it("has no 'before' at the first race, and is nothing when the database answers nothing", () => {
    expect(toCityMove({ city_id: "it-padova", city: "Padova", discipline: "run", rank_before: null, rank_after: 4, total_after: 7 })).toEqual({ city: "Padova", before: null, after: 4, total: 7, gained: null });
    expect(toCityMove(null)).toBeNull();
  });
});

describe("around", () => {
  const e = (userId: string, rating: number, rank: number): RankEntry => ({ userId, username: userId, rating, league: "cresta", rank });
  const list = [e("a", 640, 1), e("b", 636, 2), e("c", 634, 3), e("me", 633, 4), e("d", 633, 4), e("f", 630, 6), e("g", 600, 7)];
  it("takes two above and two below, and the next to beat", () => {
    const x = around(list, "me")!;
    expect(x.near.map((n) => n.userId)).toEqual(["b", "c", "me", "d", "f"]);
    expect(x.ahead?.userId).toBe("c");
  });
  it("has nobody to beat at the top, and is null when I am not in the ranking", () => {
    expect(around(list, "a")).toMatchObject({ ahead: undefined, near: [{ userId: "a" }, { userId: "b" }, { userId: "c" }] });
    expect(around(list, "nobody")).toBeNull();
  });
});

describe("lastRaceMoves (P42)", () => {
  const gara = (sport: "run" | "bike", at: string, rated: boolean, before: number | null, after: number | null, status = "finished") => ({ sport, status, at, rated, ratingBefore: before, ratingAfter: after });
  it("takes my last race run in each sport, also when it did not move the rating (null: «invariato»)", () => {
    // Pilot +30, then a start with 4 classified: the Profile says «invariato», not «+30».
    expect(lastRaceMoves([gara("run", "2027-01-31T15:05:00Z", true, 250, 280), gara("run", "2027-03-14T09:00:00Z", false, 280, 280)])).toEqual({ run: null });
    expect(lastRaceMoves([gara("run", "2027-03-14T09:00:00Z", false, 280, 280), gara("run", "2027-04-02T09:00:00Z", true, 280, 268, "dnf"), gara("bike", "2027-02-01T09:00:00Z", true, 300, 321)]))
      .toEqual({ run: -12, bike: 21 });
  });
  it("skips who did not start or was disqualified, and leaves out a sport without races", () => {
    expect(lastRaceMoves([gara("run", "2027-01-31T15:05:00Z", true, 250, 280), gara("run", "2027-03-14T09:00:00Z", false, null, null, "dns")])).toEqual({ run: 30 });
    expect(lastRaceMoves([])).toEqual({});
  });
});

describe("small formats", () => {
  it("writes changes with their sign", () => {
    expect([signed(21), signed(-6), signed(0)]).toEqual(["+21", "−6", "0"]);
  });
  it("writes times and pace", () => {
    expect([clock(2332000), clock(3727000), pace(2332000, 10), pace(2332000, null)]).toEqual(["38:52", "1:02:07", "3:53", null]);
  });
  it("makes a file name from the race title", () => {
    expect([shareFileName("Night 10K · Città"), shareFileName("···")]).toEqual(["peaq-night-10k-citta.png", "peaq-gara.png"]);
  });
});
