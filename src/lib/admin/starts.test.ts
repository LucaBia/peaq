import { describe, expect, it } from "vitest";
import type { Registration, WaveRow } from "./extra";
import { mergeProposals, signupsClosed, startGroups } from "./starts";

const reg = (bib: number, league: string | null, status = "confirmed") => ({ user_id: `u${bib}`, bib_number: bib, username: `a${bib}`, league, status }) as Registration;
const waves: WaveRow[] = [{ number: 2, leagues: ["passo"], starts_at: null }, { number: 1, leagues: ["valle", "collina"], starts_at: "2027-01-31T15:05:00Z" }];

describe("startGroups", () => {
  it("puts every athlete in the start of their league, starts in order, athletes by bib", () => {
    const g = startGroups([reg(205, "passo"), reg(103, "collina"), reg(101, "valle", "checked_in"), reg(204, "passo", "finished")], waves);
    expect(g.map((x) => [x.number, x.athletes.map((a) => a.bib_number)])).toEqual([[1, [101, 103]], [2, [204, 205]]]);
  });
  it("leaves out who is not in the race", () => {
    const g = startGroups([reg(101, "valle", "cancelled_by_user"), reg(102, "valle", "waiting"), reg(103, "valle", "dns"), reg(104, "valle", "dnf")], waves);
    expect(g[0]!.athletes.map((a) => a.bib_number)).toEqual([104]);
  });
  it("gathers at the end who has no league or a league outside the starts", () => {
    const g = startGroups([reg(101, "cresta"), reg(102, null), reg(103, "valle")], waves);
    expect(g.map((x) => x.number)).toEqual([1, 2, null]);
    expect(g[2]!.athletes.map((a) => a.bib_number)).toEqual([101, 102]);
  });
  it("with no starts everybody is without a start; with nobody there is no such group", () => {
    expect(startGroups([reg(101, "valle")], []).map((x) => x.number)).toEqual([null]);
    expect(startGroups([], waves).map((x) => x.number)).toEqual([1, 2]);
  });
});

describe("mergeProposals (regole versione 4)", () => {
  const w = (number: number, ...leagues: string[]) => ({ number, leagues, starts_at: null }) as WaveRow;
  const people = (league: string, n: number, from = 100) => Array.from({ length: n }, (_, i) => reg(from + i, league));
  it("a small start goes with the nearest league that has a start; at the same distance, the one above", () => {
    const waves = [w(1, "valle"), w(2, "collina"), w(3, "passo"), w(4, "cresta")];
    const g = startGroups([...people("valle", 2, 100), ...people("collina", 9, 200), ...people("passo", 3, 300), ...people("cresta", 8, 400)], waves);
    // Valle: only Collina is at distance 1. Passo: Collina below and Cresta above, both at 1: Cresta.
    expect(mergeProposals(g)).toEqual([{ from: 1, into: 2, leagues: ["collina"] }, { from: 3, into: 4, leagues: ["cresta"] }]);
  });
  it("the nearest league can be two steps away when the one in between has no start", () => {
    const g = startGroups([...people("valle", 4), ...people("passo", 6, 200), ...people("peaq", 7, 300)], [w(1, "valle"), w(2, "passo"), w(3, "peaq")]);
    expect(mergeProposals(g)).toEqual([{ from: 1, into: 2, leagues: ["passo"] }]);
  });
  it("Vetta alone at the top goes down; a start with more leagues counts from its nearest league", () => {
    const g = startGroups([...people("valle", 6), ...people("collina", 2, 200), ...people("vetta", 1, 300)], [w(1, "valle", "collina"), w(2, "vetta")]);
    expect(mergeProposals(g)).toEqual([{ from: 2, into: 1, leagues: ["valle", "collina"] }]);
  });
  it("nothing for starts with 5 or more, for empty starts, for the group without a start, or with one start only", () => {
    expect(mergeProposals(startGroups([...people("valle", 5), ...people("collina", 5, 200)], [w(1, "valle"), w(2, "collina")]))).toEqual([]);
    expect(mergeProposals(startGroups(people("collina", 6), [w(1, "valle"), w(2, "collina")]))).toEqual([]);
    expect(mergeProposals(startGroups([...people("collina", 6), reg(900, "cresta")], [w(1, "valle"), w(2, "collina")]))).toEqual([]);
    expect(mergeProposals(startGroups(people("collina", 2), [w(1, "collina")]))).toEqual([]);
  });
});

describe("signupsClosed", () => {
  const base = { status: "published", signup_mode: "choose_league", signup_open: true, starts_at: "2027-01-31T15:05:00Z", registration_opens_at: null, registration_closes_at: null } as const;
  it("closed when the switch is off, the race is not published or athletes are added by hand", () => {
    expect(signupsClosed(base)).toBe(false);
    expect(signupsClosed({ ...base, signup_open: false })).toBe(true);
    expect(signupsClosed({ ...base, status: "draft" })).toBe(true);
    expect(signupsClosed({ ...base, signup_mode: "none" })).toBe(true);
  });
  it("a full signup closes by itself 24 hours before the start", () => {
    const e = { ...base, signup_mode: "register" } as const;
    expect(signupsClosed(e, Date.parse("2027-01-30T15:04:00Z"))).toBe(false);
    expect(signupsClosed(e, Date.parse("2027-01-30T15:06:00Z"))).toBe(true);
  });
});
