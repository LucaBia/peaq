import { describe, expect, it } from "vitest";
import { appDict } from "@/lib/app/i18n";
import { registrationStatus, signupIsOpen } from "./extra";
import { filterPayments, isPaymentLink, paymentActions, paymentTotals, rosterCounts, signupWindow, type Payment } from "./payments";

const pay = (status: string, cents: number, over: Partial<Payment> = {}): Payment => ({
  id: `${status}-${cents}`, registration_id: "r", event_id: "e", event_title: "Night 10K", user_id: "u", username: "ElenaB", bib_number: 236, email: "elena@x.it",
  amount_cents: cents, refunded_cents: status === "refunded" ? cents : 0, status, method_label: null, registration_status: "confirmed", created_at: "2027-01-10T10:00:00Z", updated_at: "2027-01-10T10:00:00Z", ...over,
});

describe("paymentTotals", () => {
  it("sums what was collected, what is awaited, what must go back and what went back", () => {
    const t = paymentTotals([pay("paid", 1000), pay("paid", 500), pay("pending", 800), pay("to_refund", 1000), pay("refunded", 1500), pay("failed", 900)]);
    expect(t.collected).toEqual({ cents: 1500, n: 2 });
    expect(t.pending).toEqual({ cents: 800, n: 1 });
    expect(t.toRefund).toEqual({ cents: 1000, n: 1 });
    expect(t.refunded).toEqual({ cents: 1500, n: 1 });
  });
  it("is all zeros without payments", () => {
    expect(paymentTotals([]).collected).toEqual({ cents: 0, n: 0 });
  });
});

describe("paymentActions", () => {
  it("lets an admin mark an awaited payment as arrived or not, and a payment to refund as refunded", () => {
    expect(paymentActions("pending")).toEqual(["paid", "failed"]);
    expect(paymentActions("to_refund")).toEqual(["refunded"]);
  });
  it("a payment marked «non arrivato» that arrives later can still be marked arrived (it goes to refund, docs/sql/44)", () => {
    for (const reg of ["cancelled_by_user", "cancelled_by_admin", "cancelled_event", "expired"]) expect(paymentActions("failed", reg)).toEqual(["paid"]);
  });
  it("but not when the athlete signed up again: the registration is alive and the new payment is the one to mark", () => {
    for (const reg of ["pending_payment", "confirmed", "waiting", null, undefined]) expect(paymentActions("failed", reg)).toEqual([]);
  });
  it("leaves the closed ones alone", () => {
    for (const s of ["paid", "refunded", "boh"]) expect(paymentActions(s)).toEqual([]);
  });
});

describe("filterPayments", () => {
  const list = [pay("paid", 1000), pay("pending", 800, { username: "MarcoT", email: "marco@x.it", bib_number: 101 }), pay("pending", 700, { username: null, email: null, event_title: "Idroscalo 5K", bib_number: null })];
  it("filters by status", () => {
    expect(filterPayments(list, "all", "")).toHaveLength(3);
    expect(filterPayments(list, "pending", "")).toHaveLength(2);
    expect(filterPayments(list, "refunded", "")).toHaveLength(0);
  });
  it("searches athlete, email, bib and race, whatever the case", () => {
    expect(filterPayments(list, "all", " marcot ").map((p) => p.amount_cents)).toEqual([800]);
    expect(filterPayments(list, "all", "idroscalo").map((p) => p.amount_cents)).toEqual([700]);
    expect(filterPayments(list, "all", "236").map((p) => p.amount_cents)).toEqual([1000]);
    expect(filterPayments(list, "pending", "elena")).toEqual([]);
  });
});

describe("athletes of a race with full signup", () => {
  it("counts a spot as taken also for who has to pay or holds an offer, and the waiting list apart", () => {
    const list = ["confirmed", "checked_in", "finished", "pending_payment", "pending_payment", "offered", "waiting", "waiting", "waiting", "expired", "cancelled_by_user", "cancelled_event"].map((status) => ({ status }));
    expect(rosterCounts(list)).toEqual({ confirmed: 3, toPay: 2, waiting: 3, offered: 1, taken: 6 });
  });
  it("names every status of the full signup in Italian and in English", () => {
    const it_ = appDict.it.admin.roster, en = appDict.en.admin.roster;
    expect(["pending_payment", "waiting", "offered", "expired", "cancelled_event"].map((s) => registrationStatus(s, it_)))
      .toEqual(["Da pagare", "In lista d'attesa", "Posto offerto", "Scaduta", "Gara annullata"]);
    expect(registrationStatus("pending_payment", en)).toBe("To pay");
    expect(registrationStatus("confirmed", it_)).toBe("Confermato");
    expect(registrationStatus("nuovo_stato", it_)).toBe("nuovo_stato");
  });
  it("says registrations are open only on a published race athletes get into from the app", () => {
    expect(signupIsOpen({ status: "published", signup_mode: "register", signup_open: true })).toBe(true);
    expect(signupIsOpen({ status: "published", signup_mode: "choose_league", signup_open: true })).toBe(true);
    expect(signupIsOpen({ status: "published", signup_mode: "none", signup_open: true })).toBe(false);
    expect(signupIsOpen({ status: "draft", signup_mode: "register", signup_open: true })).toBe(false);
    expect(signupIsOpen({ status: "published", signup_mode: "register", signup_open: false })).toBe(false);
  });
});

describe("signupWindow", () => {
  const start = "2027-01-31T15:05:00Z";
  it("opens 4 weeks before the start and closes 24 hours before, when no date is written", () => {
    expect(signupWindow({ starts_at: start, registration_opens_at: null, registration_closes_at: null }))
      .toEqual({ opens: "2027-01-03T15:05:00.000Z", closes: "2027-01-30T15:05:00.000Z" });
  });
  it("keeps the dates written on the race", () => {
    expect(signupWindow({ starts_at: start, registration_opens_at: "2027-01-10T08:00:00Z", registration_closes_at: null }))
      .toEqual({ opens: "2027-01-10T08:00:00Z", closes: "2027-01-30T15:05:00.000Z" });
  });
});

describe("isPaymentLink", () => {
  it("accepts only an https address without spaces, 500 characters at most", () => {
    expect(isPaymentLink("https://pagamenti.example/gara")).toBe(true);
    expect(isPaymentLink("http://pagamenti.example/gara")).toBe(false);
    expect(isPaymentLink("https://pagamenti.example/una gara")).toBe(false);
    expect(isPaymentLink("pagamenti.example")).toBe(false);
    expect(isPaymentLink(`https://x.it/${"a".repeat(500)}`)).toBe(false);
  });
});
