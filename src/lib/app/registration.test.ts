import { describe, expect, it } from "vitest";
import { isMine, startLeagues, type AppEvent } from "./events";
import {
  cancelInfo, canSignUp, emergencyProblem, euros, mineLabel, priceFor, registerError, signupBar, signupState, toRegistration,
  type Registration, type RegistrationDb, type SignupState,
} from "./registration";

// A race on 31 January at 16:05 (Italian time): registrations open on 3 January and close the day before.
const START = "2027-01-31T15:05:00Z";
const race = { signupOpen: true, startsAt: START };
const reg = (over: Partial<Registration> = {}): Registration => ({
  status: null, league: null, taken: 3, capacity: 25, priceCents: 1000, myPriceCents: null, halfCredits: 0, freeCredits: 0,
  opensAt: "2027-01-03T15:05:00Z", closesAt: "2027-01-30T15:05:00Z", refundUntil: "2027-01-29T15:05:00Z", offeredUntil: null, waitingPosition: null,
  paymentStatus: null, paymentUrl: null, emergencyName: null, emergencyPhone: null, ...over,
});
const at = (iso: string) => Date.parse(iso);
const OPEN = at("2027-01-10T10:00:00Z");

describe("signupState: where I stand with a race", () => {
  it("follows the window of the registrations", () => {
    expect(signupState(reg(), race, at("2027-01-02T10:00:00Z"))).toBe("not_open");
    expect(signupState(reg(), race, OPEN)).toBe("open");
    expect(signupState(reg(), race, at("2027-01-30T15:05:00Z"))).toBe("closed");
    expect(signupState(reg(), race, at("2027-01-31T15:05:00Z"))).toBe("started");
  });
  it("is paused while the admin keeps registrations off, or the date is still to be announced", () => {
    expect(signupState(reg(), { signupOpen: false, startsAt: START }, OPEN)).toBe("paused");
    expect(signupState(reg(), { signupOpen: true, startsAt: null }, OPEN)).toBe("paused");
  });
  it("sends to the waiting list when every spot is taken", () => {
    expect(signupState(reg({ taken: 25 }), race, OPEN)).toBe("full");
    expect(signupState(reg({ taken: 40, capacity: null }), race, OPEN)).toBe("open");
  });
  it("puts my own registration before the window", () => {
    expect(signupState(reg({ status: "confirmed" }), race, at("2027-01-30T20:00:00Z"))).toBe("confirmed");
    expect(signupState(reg({ status: "pending_payment" }), { ...race, signupOpen: false }, OPEN)).toBe("pending_payment");
    expect(signupState(reg({ status: "checked_in" }), race, at("2027-01-31T16:00:00Z"))).toBe("checked_in");
    expect(signupState(reg({ status: "dnf" }), race, at("2027-02-01T10:00:00Z"))).toBe("done");
    expect(signupState(reg({ status: "confirmed" }), race, at("2027-01-31T15:05:00Z"))).toBe("started");
  });
  it("lets nobody back in alone after an admin removed them or the race was cancelled", () => {
    expect(signupState(reg({ status: "cancelled_by_admin" }), race, OPEN)).toBe("removed");
    expect(signupState(reg({ status: "cancelled_event" }), race, OPEN)).toBe("removed");
  });
  it("lets me sign up again after I cancelled or my offer ran out", () => {
    expect(signupState(reg({ status: "cancelled_by_user" }), race, OPEN)).toBe("open");
    expect(signupState(reg({ status: "expired", taken: 25 }), race, OPEN)).toBe("full");
  });
  it("keeps an offer only for its 12 hours and only while registrations are open", () => {
    const offer = reg({ status: "offered", taken: 25, offeredUntil: "2027-01-10T20:00:00Z" });
    expect(signupState(offer, race, OPEN)).toBe("offered");
    expect(signupState(offer, race, at("2027-01-10T20:00:00Z"))).toBe("full");
    expect(signupState({ ...offer, offeredUntil: "2027-01-31T00:00:00Z" }, race, at("2027-01-30T16:00:00Z"))).toBe("closed");
  });
  it("says when the waiting list is no longer moving", () => {
    expect(signupState(reg({ status: "waiting", taken: 25 }), race, OPEN)).toBe("waiting");
    expect(signupState(reg({ status: "waiting", taken: 25 }), race, at("2027-01-30T16:00:00Z"))).toBe("waiting_closed");
    expect(signupState(reg({ status: "waiting", taken: 25 }), { ...race, signupOpen: false }, OPEN)).toBe("waiting_closed");
  });
});

describe("signupBar: what the bottom bar offers", () => {
  const bar = (s: SignupState) => signupBar(s);
  it("has one main action and one way out", () => {
    expect(bar("open")).toEqual({ primary: "signup", secondary: null, off: null });
    expect(bar("full")).toEqual({ primary: "waitlist", secondary: null, off: null });
    expect(bar("offered")).toEqual({ primary: "accept", secondary: "decline", off: null });
    expect(bar("pending_payment")).toEqual({ primary: "pay", secondary: "cancel", off: null });
    expect(bar("confirmed")).toEqual({ primary: null, secondary: "cancel", off: null });
    expect(bar("waiting")).toEqual({ primary: null, secondary: "leave", off: null });
    expect(bar("waiting_closed")).toEqual({ primary: null, secondary: "leave", off: null });
  });
  it("is switched off, saying why, when nothing can be done", () => {
    for (const s of ["not_open", "closed", "paused", "started", "removed"] as const) expect(bar(s)).toEqual({ primary: null, secondary: null, off: s });
  });
  it("disappears once I am checked in or have a result", () => {
    expect(bar("checked_in")).toBeNull();
    expect(bar("done")).toBeNull();
  });
  it("opens the form only for a free spot, the waiting list or an offer", () => {
    expect((["open", "full", "offered", "confirmed", "closed", "waiting"] as const).filter(canSignUp)).toEqual(["open", "full", "offered"]);
  });
});

describe("priceFor: the price after my credits", () => {
  it("is the full price without credits, and nothing for a free race", () => {
    expect(priceFor(1000, { half: 0, free: 0 }, false)).toEqual({ cents: 1000, credit: null });
    expect(priceFor(0, { half: 2, free: 1 }, true)).toEqual({ cents: 0, credit: null });
  });
  it("applies the half-price credit by itself, rounding up to the cent", () => {
    expect(priceFor(1000, { half: 1, free: 0 }, false)).toEqual({ cents: 500, credit: "half_price" });
    expect(priceFor(1255, { half: 1, free: 0 }, false)).toEqual({ cents: 628, credit: "half_price" });
  });
  it("uses a free race only when I ask for it, and only if I have one", () => {
    expect(priceFor(1000, { half: 1, free: 1 }, false)).toEqual({ cents: 500, credit: "half_price" });
    expect(priceFor(1000, { half: 1, free: 1 }, true)).toEqual({ cents: 0, credit: "free" });
    expect(priceFor(1000, { half: 0, free: 0 }, true)).toEqual({ cents: 1000, credit: null });
  });
});

describe("cancelInfo: what cancelling means before I confirm it", () => {
  const before = at("2027-01-20T10:00:00Z"), after = at("2027-01-30T10:00:00Z");
  it("refunds a paid registration only within the deadline", () => {
    const paid = reg({ status: "confirmed", myPriceCents: 1000, paymentStatus: "paid" });
    expect(cancelInfo(paid, before)).toEqual({ kind: "refund", credit: null, inTime: true });
    expect(cancelInfo(paid, after)).toEqual({ kind: "no_refund", credit: null, inTime: false });
  });
  it("gives the credit back within the deadline and keeps it spent after", () => {
    const half = reg({ status: "confirmed", myPriceCents: 500, paymentStatus: "paid" });
    expect(cancelInfo(half, before)).toEqual({ kind: "refund", credit: "back", inTime: true });
    expect(cancelInfo(half, after)).toEqual({ kind: "no_refund", credit: "lost", inTime: false });
    const free = reg({ status: "confirmed", myPriceCents: 0 });
    expect(cancelInfo(free, before)).toEqual({ kind: "nothing", credit: "back", inTime: true });
    expect(cancelInfo(free, after)).toEqual({ kind: "nothing", credit: "lost", inTime: false });
  });
  it("owes nothing before the payment, whatever the day", () => {
    expect(cancelInfo(reg({ status: "pending_payment", myPriceCents: 500, paymentStatus: "pending" }), after)).toEqual({ kind: "unpaid", credit: "back", inTime: true });
  });
  it("has nothing to refund in a free race", () => {
    expect(cancelInfo(reg({ status: "confirmed", priceCents: 0, myPriceCents: 0 }), after)).toEqual({ kind: "nothing", credit: null, inTime: false });
  });
  it("leaves the waiting list or gives up an offer", () => {
    expect(cancelInfo(reg({ status: "waiting" }), after).kind).toBe("leave");
    expect(cancelInfo(reg({ status: "offered" }), after).kind).toBe("decline");
  });
});

describe("labels and small rules", () => {
  it("labels in «Le mie gare» only what is not a confirmed spot yet", () => {
    expect(mineLabel("pending_payment")).toBe("toPay");
    expect(mineLabel("waiting")).toBe("waiting");
    expect(mineLabel("offered")).toBe("offered");
    expect(mineLabel("confirmed")).toBeNull();
    expect(mineLabel(undefined)).toBeNull();
  });
  it("counts as mine a spot, a payment to make, the waiting list and an offer still valid", () => {
    const now = at("2027-01-10T10:00:00Z");
    expect(["confirmed", "checked_in", "pending_payment", "waiting"].every((s) => isMine(s, null, now))).toBe(true);
    expect(isMine("offered", "2027-01-10T20:00:00Z", now)).toBe(true);
    expect(isMine("offered", "2027-01-10T09:00:00Z", now)).toBe(false);
    expect(["expired", "cancelled_by_user", "cancelled_by_admin", "cancelled_event", "dns", null].some((s) => isMine(s, null, now))).toBe(false);
  });
  it("writes amounts in euros, in the language of the app", () => {
    expect(euros(1000, "it").replace(/\s/g, " ")).toBe("10,00 €");
    expect(euros(1250, "en")).toBe("€12.50");
    expect(euros(0, "it").replace(/\s/g, " ")).toBe("0,00 €");
  });
  it("wants a name and a phone the database accepts for the emergency contact", () => {
    expect(emergencyProblem("", "+39 333 1234567")).toBe("name");
    expect(emergencyProblem("Mamma", " ")).toBe("phone");
    expect(emergencyProblem("Mamma", "333/1234567")).toBe("phoneFormat");
    expect(emergencyProblem("Mamma", "12345")).toBe("phoneFormat");
    expect(emergencyProblem("Mamma", "+39 333 1234567")).toBeNull();
    expect(emergencyProblem("x".repeat(121), "3331234567")).toBe("name");
  });
  it("reads the code of a database error, and nothing from a longer message", () => {
    expect(registerError({ message: "not_your_league" })).toBe("not_your_league");
    expect(registerError({ message: "closed" })).toBe("closed");
    expect(registerError({ message: "duplicate key value: already exists" })).toBe("generic");
    expect(registerError(null)).toBe("generic");
  });
  it("keeps the payment link only when it is an https address", () => {
    const db: RegistrationDb = {
      status: "pending_payment", league: "cresta", taken: 2, capacity: 2, price_cents: 2000, my_price_cents: 1000, half_credits: 0, free_credits: 0,
      opens_at: "2027-01-03T15:05:00Z", closes_at: "2027-01-30T15:05:00Z", refund_until: "2027-01-29T15:05:00Z", offered_until: null, waiting_position: null,
      payment_status: "pending", payment_url: "https://pagamenti.example/gara", emergency_name: "Mamma", emergency_phone: "+39 333 1234567",
    };
    expect(toRegistration(db)).toMatchObject({ league: "cresta", myPriceCents: 1000, paymentUrl: "https://pagamenti.example/gara" });
    expect(toRegistration({ ...db, payment_url: "javascript:alert(1)", league: "onda" })).toMatchObject({ league: null, paymentUrl: null });
  });
});

describe("startLeagues: the leagues I can start with", () => {
  const event = (waves: AppEvent["waves"]) => ({ waves }) as AppEvent;
  it("takes everyone in a race with a single start", () => {
    expect(startLeagues(event([{ leagues: ["collina"], startsAt: null }]), ["cresta"])).toEqual(["collina"]);
  });
  it("keeps only my own league among the starts", () => {
    const e = event([{ leagues: ["valle", "collina"], startsAt: null }, { leagues: ["passo", "cresta"], startsAt: null }]);
    expect(startLeagues(e, ["cresta"])).toEqual(["cresta"]);
    expect(startLeagues(e, ["collina", "passo"])).toEqual(["collina", "passo"]);
    expect(startLeagues(e, ["peaq"])).toEqual([]);
  });
});

describe("cancelInfo · gara con la data da definire (docs/sql/47)", () => {
  it("senza un termine il rimborso c'è sempre, anche per un posto confermato e pagato", () => {
    expect(cancelInfo({ status: "confirmed", priceCents: 2000, myPriceCents: 2000, paymentStatus: "paid", refundUntil: null }).kind).toBe("refund");
  });
});
