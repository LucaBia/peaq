import { describe, expect, it } from "vitest";
import { proposedOutcome, withdrawError } from "./raceday";

describe("ritirato sul posto (docs/sql/30)", () => {
  it("il modulo dei risultati propone «ritirato» a chi è segnato, ma un esito già salvato vince", () => {
    const ids = new Set(["u1"]);
    expect(proposedOutcome(null, "u1", ids)).toBe("dnf");
    expect(proposedOutcome("finished", "u1", ids)).toBe("finished");
    expect(proposedOutcome(null, "u2", ids)).toBeNull();
    expect(proposedOutcome(undefined, "u1", null)).toBeNull();
  });
  it("spiega gli errori del database", () => {
    expect(withdrawError({ message: "not_checked_in" })).toBe("notCheckedIn");
    expect(withdrawError({ message: "locked" })).toBe("locked");
    expect(withdrawError({ message: "boh" })).toBe("generic");
  });
});
