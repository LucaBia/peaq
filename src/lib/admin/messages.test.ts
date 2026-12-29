import { describe, expect, it } from "vitest";
import { messageError, messageProblem, messageRecipients, MESSAGE_MAX } from "./messages";

describe("messageRecipients", () => {
  it("counts who holds a spot, not who waits or cancelled", () => {
    const list = ["confirmed", "checked_in", "pending_payment", "finished", "dnf", "dns", "waiting", "offered", "expired", "cancelled_by_user", "cancelled_by_admin", "cancelled_event"].map((status) => ({ status }));
    expect(messageRecipients(list)).toBe(6);
    expect(messageRecipients([])).toBe(0);
  });
});

describe("messageProblem", () => {
  it("says what is missing, in order", () => {
    expect(messageProblem(null, "", null)).toBe("needEvent");
    expect(messageProblem("e1", "   ", 3)).toBe("needText");
    expect(messageProblem("e1", "x".repeat(MESSAGE_MAX + 1), 3)).toBe("tooLong");
    expect(messageProblem("e1", "Ritrovo alle 15:30", 0)).toBe("needRecipients");
  });
  it("lets the message go, also while the athletes are still being counted", () => {
    expect(messageProblem("e1", ` ${"x".repeat(MESSAGE_MAX)} `, 3)).toBeNull();
    expect(messageProblem("e1", "Ritrovo alle 15:30", null)).toBeNull();
  });
});

describe("messageError", () => {
  it("reads the error of the database", () => {
    expect(messageError({ message: "no_recipients" })).toBe("noRecipients");
    expect(messageError({ message: "too_long" })).toBe("tooLong");
    expect(messageError({ message: "empty" })).toBe("empty");
    expect(messageError({ message: "not_found" })).toBe("notFound");
    expect(messageError(new Error("network"))).toBe("generic");
    expect(messageError(null)).toBe("generic");
  });
});
