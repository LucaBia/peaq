import { describe, expect, it } from "vitest";
import { codeState, createError, draftToInput, emptyDraft, eurosToCents } from "./discounts";

const NOW = Date.parse("2026-12-08T12:00:00Z");

describe("discount codes · the admin form", () => {
  it("reads euros with a comma or a dot, never zero or more than two decimals", () => {
    expect(eurosToCents("5")).toBe(500);
    expect(eurosToCents("5,5")).toBe(550);
    expect(eurosToCents(" 12.05 ")).toBe(1205);
    expect(eurosToCents("0")).toBeNull();
    expect(eurosToCents("1,234")).toBeNull();
    expect(eurosToCents("-3")).toBeNull();
  });

  it("says what is missing, in the order of the fields", () => {
    const p = (over: Partial<typeof emptyDraft>) => { const r = draftToInput({ ...emptyDraft, ...over }, NOW); return "problem" in r ? r.problem : null; };
    expect(p({})).toBe("needCode");
    expect(p({ code: "a b" })).toBe("badCode");
    expect(p({ code: "ok" })).toBe("badCode");
    expect(p({ code: "prova10" })).toBe("needPercent");
    expect(p({ code: "prova10", percent: "0" })).toBe("needPercent");
    expect(p({ code: "prova10", percent: "101" })).toBe("needPercent");
    expect(p({ code: "prova10", kind: "amount", euros: "" })).toBe("needAmount");
    expect(p({ code: "prova10", percent: "10", maxUses: "0" })).toBe("badUses");
    expect(p({ code: "prova10", percent: "10", expires: "2026-13-01T10:00" })).toBe("badExpiry");
    expect(p({ code: "prova10", percent: "10", expires: "2026-12-01T10:00" })).toBe("pastExpiry");
    expect(p({ code: "prova10", percent: "10", note: "x".repeat(201) })).toBe("noteTooLong");
  });

  it("turns the form into what the database receives: upper case, cents, the expiry in UTC from the time in Italy", () => {
    expect(draftToInput({ ...emptyDraft, code: " prova-10 ", percent: "10" }, NOW)).toEqual({
      input: { code: "PROVA-10", percentOff: 10, amountOffCents: null, eventId: null, expiresAt: null, maxUses: null, note: null },
    });
    expect(draftToInput({ ...emptyDraft, code: "AMICI", kind: "amount", euros: "5,50", percent: "10", eventId: "ev", expires: "2027-01-31T16:00", maxUses: "20", note: " per gli amici " }, NOW)).toEqual({
      input: { code: "AMICI", percentOff: null, amountOffCents: 550, eventId: "ev", expiresAt: "2027-01-31T15:00:00.000Z", maxUses: 20, note: "per gli amici" },
    });
  });

  it("knows when a code no longer works: off, past its date, or used up", () => {
    const c = { active: true, expires_at: null, max_uses: null, uses: 3 };
    expect(codeState(c, NOW)).toBe("active");
    expect(codeState({ ...c, active: false }, NOW)).toBe("off");
    expect(codeState({ ...c, expires_at: "2026-12-01T00:00:00Z" }, NOW)).toBe("expired");
    expect(codeState({ ...c, max_uses: 3 }, NOW)).toBe("used_up");
    expect(codeState({ ...c, max_uses: 4 }, NOW)).toBe("active");
  });

  it("explains the errors of the database by their exact code", () => {
    expect(createError(new Error("duplicate"))).toBe("duplicate");
    expect(createError(new Error("invalid_expiry"))).toBe("invalid_expiry");
    expect(createError(new Error("something duplicate"))).toBe("generic");
    expect(createError(null)).toBe("generic");
  });
});
