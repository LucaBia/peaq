import { describe, expect, it } from "vitest";
import { LEAGUE_FLOOR, LEAGUES, leagueInk, leagueRange, nextLeague, xpForNextStage, xpInStage } from "./rating";
import { byRelevance, isUpcoming, matchesSport, signupIsFull, type AppEvent } from "./events";
import { initials, pointsToPass } from "./rankings";

describe("leagues", () => {
  it("has the six leagues in order, with rising thresholds", () => {
    expect(LEAGUES).toEqual(["valle", "collina", "passo", "cresta", "vetta", "peaq"]);
    expect(LEAGUES.map((l) => LEAGUE_FLOOR[l])).toEqual([0, 200, 350, 500, 650, 800]);
  });
  it("knows the next league and stops at PEAQ", () => {
    expect(nextLeague("valle")).toBe("collina");
    expect(nextLeague("vetta")).toBe("peaq");
    expect(nextLeague("peaq")).toBeNull();
  });
  it("writes the rating range of a league", () => {
    expect(leagueRange("valle")).toBe("0–199");
    expect(leagueRange("cresta")).toBe("500–649");
    expect(leagueRange("peaq")).toBe("800+");
  });
  it("uses white text only on Cresta and PEAQ", () => {
    const white = leagueInk("cresta");
    expect(leagueInk("peaq")).toBe(white);
    for (const l of ["valle", "collina", "passo", "vetta"] as const) expect(leagueInk(l)).not.toBe(white);
  });
});

describe("events and rankings helpers", () => {
  const event = (discipline: AppEvent["discipline"]) => ({ discipline }) as AppEvent;
  it("filters events by sport, keeping the ones for both", () => {
    expect(matchesSport(event("run"), "all")).toBe(true);
    expect(matchesSport(event("run"), "run")).toBe(true);
    expect(matchesSport(event("run"), "bike")).toBe(false);
    expect(matchesSport(event("both"), "bike")).toBe(true);
  });
  it("recognises the \"no spots left\" error of a confirmation", () => {
    expect(signupIsFull({ message: "full" })).toBe(true);
    expect(signupIsFull({ message: "invalid_league" })).toBe(false);
    expect(signupIsFull(null)).toBe(false);
  });
  it("keeps a race upcoming until the end of its day, and lists upcoming races before past ones", () => {
    const at = (hours: number, id: string) => ({ id, startsAt: new Date(Date.now() + hours * 3_600_000).toISOString() }) as AppEvent;
    const tbd = { id: "tbd", startsAt: null } as AppEvent;
    expect(isUpcoming(tbd)).toBe(true);
    expect(isUpcoming(at(48, "x"))).toBe(true);
    expect(isUpcoming(at(-48, "x"))).toBe(false);
    // Input sorted by date ascending, as the database returns it.
    expect(byRelevance([at(-72, "old"), at(-48, "recent"), at(48, "next"), at(96, "later")]).map((e) => e.id)).toEqual(["next", "later", "recent", "old"]);
  });
  it("makes two-letter initials from a username", () => {
    expect(initials("giometto")).toBe("GI");
    expect(initials("elena_b")).toBe("EL");
    expect(initials("")).toBe("?");
  });
  // The ranking uses rank(): the same rating is the same place, so passing needs one point more than the lead.
  it("counts the points to pass the athlete above, one more than the lead", () => {
    expect(pointsToPass(315, 310)).toBe(6);
    expect(pointsToPass(262, 255)).toBe(8);
    expect(pointsToPass(300, 299)).toBe(2);
  });
});

// Same numbers as the sheet «PEAQ · Kit gara pilota» (rules version 2): 200 + 50 × (n − 1) XP from Stage n to n + 1.
describe("stages", () => {
  it("asks 200 XP for Stage 2 and 50 more at every Stage", () => {
    expect([1, 2, 3, 7].map(xpForNextStage)).toEqual([200, 250, 300, 500]);
  });
  it("splits the total XP into the XP of the current Stage", () => {
    expect(xpInStage(1, 0)).toBe(0);
    expect(xpInStage(2, 357)).toBe(157);
    expect(xpInStage(3, 527)).toBe(77);
    expect(xpInStage(3, 547)).toBe(97);
  });
});
