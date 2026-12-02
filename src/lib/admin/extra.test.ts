import { describe, expect, it } from "vitest";
import { clock, declared5k } from "./extra";

describe("declared5k", () => {
  it("brings a 10 km time to 5 km and keeps a 5 km time", () => {
    expect(declared5k({ run_distance_km: 5, run_time_seconds: 1320 })).toBe(1320);
    expect(declared5k({ run_distance_km: 10, run_time_seconds: 2752 })).toBe(1320);
    expect(declared5k({ run_distance_km: null, run_time_seconds: null })).toBeNull();
    expect(declared5k({})).toBeNull();
  });
  it("writes minutes and seconds", () => {
    expect(clock(1320)).toBe("22:00");
    expect(clock(1265)).toBe("21:05");
  });
});
