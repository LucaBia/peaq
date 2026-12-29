import { describe, expect, it } from "vitest";
import { placeIssues, type PlaceEntry } from "./places";

const row = (name: string, place: number | null, group: number | null = 1): PlaceEntry => ({ group, name, place });

describe("placeIssues", () => {
  it("is quiet when the places go from 1 to N", () => {
    expect(placeIssues([row("A", 1), row("B", 2), row("C", 3)])).toEqual([]);
    expect(placeIssues([row("A", 2), row("B", 1), row("C", null)])).toEqual([]);
    expect(placeIssues([])).toEqual([]);
  });
  it("finds a place typed twice", () => {
    expect(placeIssues([row("A", 1), row("B", 2), row("C", 2)])).toEqual([{ kind: "repeated", group: 1, place: 2, names: ["B", "C"] }]);
  });
  it("finds a place left out, but not the one a tie skips", () => {
    expect(placeIssues([row("A", 1), row("B", 2), row("C", 4)])).toEqual([{ kind: "missing", group: 1, place: 3 }]);
    expect(placeIssues([row("A", 1), row("B", 2), row("C", 2), row("D", 4)])).toEqual([{ kind: "repeated", group: 1, place: 2, names: ["B", "C"] }]);
  });
  it("finds a typo such as 3 for 23", () => {
    const list = Array.from({ length: 25 }, (_, i) => row(`R${i + 1}`, i + 1));
    list[22] = row("R23", 3);
    expect(placeIssues(list)).toEqual([{ kind: "repeated", group: 1, place: 3, names: ["R3", "R23"] }, { kind: "missing", group: 1, place: 23 }]);
  });
  it("checks each start on its own", () => {
    expect(placeIssues([row("A", 1, 1), row("B", 2, 1), row("C", 1, 2), row("D", 2, 2)])).toEqual([]);
    expect(placeIssues([row("A", 1, 1), row("C", 2, 2)])).toEqual([{ kind: "missing", group: 2, place: 1 }]);
  });
});
