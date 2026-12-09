import { describe, expect, it } from "vitest";
import { paymentByUser, ratingText } from "./roster";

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
