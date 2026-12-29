import { describe, expect, it } from "vitest";
import { fmt, appDict, ordinal } from "./i18n";

describe("ordinal", () => {
  it("in italiano scrive 1°, 2°…", () => {
    expect([1, 2, 3, 4, 11, 21, 101].map((n) => ordinal(n, "it"))).toEqual(["1°", "2°", "3°", "4°", "11°", "21°", "101°"]);
  });
  it("in inglese scrive 1st, 2nd, 3rd, 4th, 11th, 12th, 13th, 21st, 22nd, 101st…", () => {
    expect([1, 2, 3, 4, 10, 11, 12, 13, 21, 22, 23, 24, 100, 101, 102, 111, 112, 113].map((n) => ordinal(n, "en"))).toEqual(
      ["1st", "2nd", "3rd", "4th", "10th", "11th", "12th", "13th", "21st", "22nd", "23rd", "24th", "100th", "101st", "102nd", "111th", "112th", "113th"]);
  });
  it("nei testi il posto arriva già scritto", () => {
    expect(fmt(appDict.it.ev.resultPlace, { n: ordinal(5, "it") })).toBe("5° nella tua partenza");
    expect(fmt(appDict.en.ev.resultPlace, { n: ordinal(5, "en") })).toBe("5th in your start");
    expect(fmt(appDict.it.ev.pillWaitingN, { n: ordinal(5, "it") })).toBe("Sei 5° in lista d'attesa");
    expect(fmt(appDict.en.ev.pillWaitingN, { n: ordinal(22, "en") })).toBe("You are 22nd on the waiting list");
  });
});
