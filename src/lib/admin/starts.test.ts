import { describe, expect, it } from "vitest";
import type { Registration, WaveRow } from "./extra";
import { startGroups } from "./starts";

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
