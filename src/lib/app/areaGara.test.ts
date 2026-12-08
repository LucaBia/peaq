import { describe, expect, it } from "vitest";
import { socialLinks } from "./contacts";
import { elapsed, mapsUrl, minReached, raceDayStep, READY_MINUTES, RUNNING_HOURS } from "./lobby";
import { cancelInfo, isCodeShape, normalizeCode, toCodeCheck, toRegistration, type RegistrationDb } from "./registration";
import { coverRect } from "./shareImage";

/** Area gara dell'8 dicembre: codice sconto, giorno di gara dopo il check-in, briefing, immagine con la foto. */
const START = "2027-01-31T15:05:00Z";
const T = Date.parse(START), MIN = 60_000, H = 3_600_000;

describe("race day after the check-in", () => {
  it("follows the clock of my start: to the start, ready in the last minutes, running, then over", () => {
    expect(raceDayStep("confirmed", START, T + H)).toBe("checkin");
    expect(raceDayStep("checked_in", START, T - 2 * H)).toBe("to_start");
    expect(raceDayStep("checked_in", START, T - READY_MINUTES * MIN - 1)).toBe("to_start");
    expect(raceDayStep("checked_in", START, T - READY_MINUTES * MIN)).toBe("ready");
    expect(raceDayStep("checked_in", START, T - 1)).toBe("ready");
    expect(raceDayStep("checked_in", START, T)).toBe("running");
    expect(raceDayStep("checked_in", START, T + RUNNING_HOURS * H - 1)).toBe("running");
    expect(raceDayStep("checked_in", START, T + RUNNING_HOURS * H)).toBe("over");
  });
  it("is over as soon as a result is in, and waits at the start area without a start time", () => {
    for (const s of ["finished", "dnf", "dns"]) expect(raceDayStep(s, START, T - 2 * H)).toBe("over");
    expect(raceDayStep("checked_in", null, T)).toBe("to_start");
  });
  it("counts the time in race", () => {
    expect(elapsed(START, T + 12 * MIN + 40_000)).toEqual({ hours: 0, minutes: 12, seconds: 40 });
    expect(elapsed(START, T - MIN)).toEqual({ hours: 0, minutes: 0, seconds: 0 });
  });
});

describe("lobby briefing", () => {
  it("opens the meeting point in the maps of the phone, adding the city only when missing", () => {
    expect(mapsUrl("Negozio Whyrun, Corso Garibaldi 72", "Milano", false)).toBe("https://www.google.com/maps/search/?api=1&query=Negozio%20Whyrun%2C%20Corso%20Garibaldi%2072%2C%20Milano");
    expect(mapsUrl("Le Chiuse, Padova", "Padova", true)).toBe("https://maps.apple.com/?q=Le%20Chiuse%2C%20Padova");
  });
  it("says the minimum is reached only when the race has one", () => {
    expect(minReached(20, 34)).toBe(true);
    expect(minReached(20, 20)).toBe(true);
    expect(minReached(40, 34)).toBe(false);
    expect(minReached(null, 34)).toBe(false);
  });
  it("shows the PEAQ profiles that have an https address, in the order of Figma", () => {
    expect(socialLinks().map((l) => l.network)).toEqual(["instagram", "tiktok", "strava"]);
    expect(socialLinks({ instagram: "", tiktok: "http://x", strava: " https://www.strava.com/clubs/peaqrace " })).toEqual([{ network: "strava", url: "https://www.strava.com/clubs/peaqrace" }]);
  });
});

describe("discount code in the signup", () => {
  it("is written as the database stores it, and only a possible code is sent", () => {
    expect(normalizeCode("  prova-10 ")).toBe("PROVA-10");
    expect(isCodeShape("prova_10")).toBe(true);
    expect(isCodeShape("ab")).toBe(false);
    expect(isCodeShape("a b c")).toBe(false);
    expect(isCodeShape("-ABC")).toBe(false);
  });
  it("reads the answer of check_discount_code", () => {
    expect(toCodeCheck({ status: "ok", code: "PROVA-10", price_cents: 2000, code_cents: 1800, final_cents: 1000, applied: "half_price" }))
      .toEqual({ status: "ok", code: "PROVA-10", priceCents: 2000, codeCents: 1800, finalCents: 1000, applied: "half_price" });
    expect(toCodeCheck({ status: "strano" }).status).toBe("not_found");
  });
  it("knows the codes are on only when event_registration sends the key of docs/sql/27", () => {
    const base = { status: null, league: null, taken: 0, capacity: null, price_cents: 1000, my_price_cents: null, half_credits: 0, free_credits: 0, opens_at: START, closes_at: START,
      refund_until: START, offered_until: null, waiting_position: null, payment_status: null, payment_url: null, emergency_name: null, emergency_phone: null } satisfies RegistrationDb;
    expect(toRegistration(base).codesOn).toBe(false);
    expect(toRegistration({ ...base, code: null, code_cents: null }).codesOn).toBe(true);
    expect(toRegistration({ ...base, code: "PROVA-10", code_cents: 200 })).toMatchObject({ code: "PROVA-10", codeCents: 200 });
  });
  it("cancelling speaks of the code, not of a credit, when a code set the price", () => {
    const r = { status: "pending_payment", priceCents: 1000, myPriceCents: 900, paymentStatus: "pending", refundUntil: new Date(T).toISOString() };
    expect(cancelInfo({ ...r, code: "PROVA-10" }, T - H)).toEqual({ kind: "unpaid", credit: null, inTime: true, code: "back" });
    expect(cancelInfo({ ...r, status: "confirmed", paymentStatus: "paid", code: "PROVA-10" }, T + H)).toEqual({ kind: "no_refund", credit: null, inTime: false, code: "lost" });
    expect(cancelInfo(r, T - H)).toEqual({ kind: "unpaid", credit: "back", inTime: true });
  });
});

describe("share image with a photo", () => {
  it("fills the story without stretching the photo, cutting the edges", () => {
    expect(coverRect(4000, 3000, 1080, 1920)).toEqual({ x: -740, y: 0, w: 2560, h: 1920 });
    expect(coverRect(1080, 4000, 1080, 1920)).toEqual({ x: 0, y: -1040, w: 1080, h: 4000 });
  });
});
