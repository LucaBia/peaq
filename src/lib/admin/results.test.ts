import { describe, expect, it } from "vitest";
import { splitResults, takenByDeleted, type DeletedResultRow, type ResultRow } from "./results";

const athlete = (id: string, over: Partial<ResultRow> = {}): ResultRow => ({
  user_id: id, username: id, bib_number: 200, start_league: "collina", wave_number: 1, registration_status: "checked_in", status: "finished", entered_place: 1, eliminated_lap: null,
  place: 1, km: 10, classified: 6, rated: true, rating_before: 250, rating_after: 262, league_before: "collina", league_after: "collina", promoted: false, xp: 150, xp_lines: null, stage_after: 1, published: true, ...over,
});
const deleted = (over: Partial<DeletedResultRow> = {}): DeletedResultRow => ({
  ...athlete("x"), user_id: null, username: null, bib_number: null, start_league: null, registration_status: null, entered_place: 3, place: 3, ...over,
});

describe("splitResults", () => {
  it("keeps the athletes apart from the results of deleted accounts (docs/sql/48)", () => {
    const { athletes, deleted: gone } = splitResults([athlete("a"), deleted(), athlete("b")]);
    expect(athletes.map((r) => r.user_id)).toEqual(["a", "b"]);
    expect(gone).toHaveLength(1);
    expect(gone[0]!.entered_place).toBe(3);
  });
  it("before the script there are only athletes", () => {
    expect(splitResults([athlete("a")])).toEqual({ athletes: [athlete("a")], deleted: [] });
    expect(splitResults([])).toEqual({ athletes: [], deleted: [] });
  });
});

describe("takenByDeleted", () => {
  const typed = (name: string, place: number | null, group: number | null = 1) => ({ group, name, place });
  it("finds the athlete given the place of a deleted account of the same start", () => {
    expect(takenByDeleted([typed("a", 1), typed("b", 3)], [deleted()])?.name).toBe("b");
  });
  it("is quiet for another start, another place, no place, or a deleted account that did not finish", () => {
    expect(takenByDeleted([typed("a", 3, 2)], [deleted()])).toBeNull();
    expect(takenByDeleted([typed("a", 2), typed("b", null)], [deleted()])).toBeNull();
    expect(takenByDeleted([typed("a", 3)], [deleted({ status: "dnf", entered_place: null })])).toBeNull();
    expect(takenByDeleted([typed("a", 3)], [])).toBeNull();
  });
});
