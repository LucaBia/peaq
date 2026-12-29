import { describe, expect, it } from "vitest";
import { creditState, numberState, searchable } from "./people";

describe("creditState", () => {
  const now = Date.parse("2026-12-08T10:00:00Z");
  it("used wins over expired; without a date a credit never expires", () => {
    expect(creditState({ used_at: "2026-11-01T10:00:00Z", expires_at: "2026-11-30T10:00:00Z" }, now)).toBe("used");
    expect(creditState({ used_at: null, expires_at: "2026-11-30T10:00:00Z" }, now)).toBe("expired");
    expect(creditState({ used_at: null, expires_at: "2027-11-30T10:00:00Z" }, now)).toBe("active");
    expect(creditState({ used_at: null, expires_at: null }, now)).toBe("active");
  });
});

describe("searchable", () => {
  it("needs two characters, or a number", () => {
    expect(searchable("")).toBe(false);
    expect(searchable(" m ")).toBe(false);
    expect(searchable("ma")).toBe(true);
    expect(searchable("7")).toBe(true);
    expect(searchable("@m")).toBe(false);
    expect(searchable("@ma")).toBe(true);
  });
  it("with # wants the number of a bib", () => {
    expect(searchable("#236")).toBe(true);
    expect(searchable("#")).toBe(false);
    expect(searchable("#marco")).toBe(false);
    expect(searchable("#12345")).toBe(false);
  });
});

describe("numberState", () => {
  it("given when an athlete has it, held with only a note, else free", () => {
    expect(numberState({ user_id: "u1", reason: "premio" })).toBe("given");
    expect(numberState({ user_id: null, reason: "per Betty" })).toBe("held");
    expect(numberState({ user_id: null, reason: null })).toBe("free");
  });
});
