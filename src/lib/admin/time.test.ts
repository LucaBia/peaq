import { describe, expect, it } from "vitest";
import { romeToUtc, toRomeInput, toRomeTime } from "./time";

describe("romeToUtc", () => {
  it("reads the time as on a clock in Italy, winter and summer", () => {
    // Pilot race: Sunday 31 January 2027, start at 16:05 Italian time (UTC+1).
    expect(romeToUtc("2027-01-31T16:05")).toBe("2027-01-31T15:05:00.000Z");
    expect(romeToUtc("2027-07-10T09:30")).toBe("2027-07-10T07:30:00.000Z");
    expect(romeToUtc("2027-01-31T00:15")).toBe("2027-01-30T23:15:00.000Z");
    expect(romeToUtc("2027-01-31T16:05:00")).toBe("2027-01-31T15:05:00.000Z");
  });
  it("gets the days the clocks change right", () => {
    // 28 March 2027: 02:00 → 03:00. 31 October 2027: 03:00 → 02:00.
    expect(romeToUtc("2027-03-28T01:30")).toBe("2027-03-28T00:30:00.000Z");
    expect(romeToUtc("2027-03-28T03:30")).toBe("2027-03-28T01:30:00.000Z");
    expect(romeToUtc("2027-10-31T12:00")).toBe("2027-10-31T11:00:00.000Z");
  });
  it("refuses what is not a date", () => {
    for (const bad of ["", "2027-02-30T10:00", "2027-13-01T10:00", "2027-01-31T24:00", "2027-01-31", "31/01/2027 16:05"]) expect(romeToUtc(bad)).toBeNull();
  });
});

describe("toRomeInput", () => {
  it("shows a UTC moment as it reads in Italy", () => {
    expect(toRomeInput("2027-01-31T15:05:00.000Z")).toBe("2027-01-31T16:05");
    expect(toRomeInput("2027-07-10T22:30:00+00:00")).toBe("2027-07-11T00:30");
    expect(toRomeTime("2027-01-31T15:30:00.000Z")).toBe("16:30");
    expect(toRomeInput("not a date")).toBe("");
  });
  it("goes back and forth without moving", () => {
    for (const s of ["2027-01-31T16:05", "2027-06-21T23:59", "2027-03-28T01:30", "2027-12-31T00:00"]) expect(toRomeInput(romeToUtc(s)!)).toBe(s);
  });
});
