import { describe, expect, it } from "vitest";
import { paymentByUser, ratingText, restoreMoney, restoreToPay, weeklyBand, weeklyText } from "./roster";

describe("restoreMoney · «Rimetti in gara» e i soldi (docs/sql/45, P09)", () => {
  const paga = (latest: Parameters<typeof restoreMoney>[0]["latest"], priceCents = 2000) => restoreMoney({ register: true, priceCents, paymentsRead: true, latest });
  it("da rimborsare o pagato: torna pagato e confermato", () => {
    expect(paga("toRefund")).toBe("toRefund");
    expect(paga("paid")).toBe("paid");
    expect(restoreToPay("toRefund")).toBe(false);
    expect(restoreToPay("paid")).toBe(false);
  });
  it("rimborsato, mai arrivato o ancora atteso: torna «da pagare»", () => {
    expect(paga("refunded")).toBe("refunded");
    expect(paga("failed")).toBe("unpaid");
    expect(paga("toPay")).toBe("unpaid");
    expect(restoreToPay("refunded")).toBe(true);
    expect(restoreToPay("unpaid")).toBe(true);
  });
  it("senza pagamenti: confermato (gara gratis da un credito o aggiunto a mano); gara gratuita: niente da dire", () => {
    expect(paga(undefined)).toBe("noPayment");
    expect(paga(undefined, 0)).toBe("none");
    expect(restoreMoney({ register: false, priceCents: 0, paymentsRead: true, latest: undefined })).toBe("none");
    expect(restoreMoney({ register: false, priceCents: 1000, paymentsRead: false, latest: "paid" })).toBe("none");
  });
  it("pagamenti non letti: lo dice", () => {
    expect(restoreMoney({ register: true, priceCents: 2000, paymentsRead: false, latest: undefined })).toBe("unknown");
  });
});

describe("ratingText", () => {
  const r = { user_id: "u", run_rating: 412, bike_rating: 388 };
  it("shows the rating of the race's sport", () => {
    expect(ratingText(r, "run")).toBe("412");
    expect(ratingText(r, "bike")).toBe("388");
  });
  it("a race for both sports shows both, with a dash for the missing one", () => {
    expect(ratingText(r, "both")).toBe("412 / 388");
    expect(ratingText({ ...r, bike_rating: null }, "both")).toBe("412 / —");
  });
  it("nothing when the athlete has no row for that sport", () => {
    expect(ratingText({ ...r, run_rating: null }, "run")).toBeNull();
    expect(ratingText({ user_id: "u", run_rating: null, bike_rating: null }, "both")).toBeNull();
    expect(ratingText(undefined, "run")).toBeNull();
  });
});

describe("paymentByUser", () => {
  it("keeps the latest payment of each athlete and skips statuses it doesn't know", () => {
    const m = paymentByUser([
      { user_id: "a", status: "failed", created_at: "2026-12-01T10:00:00Z" },
      { user_id: "a", status: "paid", created_at: "2026-12-02T10:00:00Z" },
      { user_id: "b", status: "pending", created_at: "2026-12-03T10:00:00Z" },
      { user_id: "c", status: "boh", created_at: "2026-12-03T10:00:00Z" },
    ]);
    expect(m.get("a")).toBe("paid");
    expect(m.get("b")).toBe("toPay");
    expect(m.has("c")).toBe(false);
  });
});

describe("weeklyText", () => {
  it("gives the km a week of the race's sport, and nothing for who declared a time or skipped", () => {
    const w = { user_id: "a", run_weekly_band: 2, bike_weekly_band: 4 };
    expect(weeklyText(w, "run")).toBe("10–25");
    expect(weeklyText(w, "bike")).toBe("> 300");
    expect(weeklyText({ user_id: "b", run_weekly_band: null, bike_weekly_band: 1 }, "both")).toBe("< 50");
    expect(weeklyText({ user_id: "c", run_weekly_band: null, bike_weekly_band: null }, "run")).toBeNull();
    expect(weeklyText(undefined, "run")).toBeNull();
    expect(weeklyBand(w, "run")).toBe(2);
    expect(weeklyBand(undefined, "run")).toBe(0);
  });
});
