import { afterEach, describe, expect, it, vi } from "vitest";
import { decodeUnits, encodeUnits, formatDistance, formatMeters, formatPowerToWeight, formatWeight, getUnits, paceMs, resetUnitsCache, setUnits, UNITS_KEY } from "./units";

const nbsp = (s: string) => s.replace(/[  ]/g, " ");

afterEach(() => { localStorage.clear(); resetUnitsCache(); vi.restoreAllMocks(); });

describe("unità · scelta salvata nel browser", () => {
  it("si parte da km e kg; quello che non si capisce torna ai valori di partenza", () => {
    expect(getUnits()).toEqual({ distance: "km", weight: "kg" });
    expect(decodeUnits("mi-lb")).toEqual({ distance: "mi", weight: "lb" });
    expect(decodeUnits("miglia")).toEqual({ distance: "km", weight: "kg" });
    expect(decodeUnits(null)).toEqual({ distance: "km", weight: "kg" });
    expect(encodeUnits({ distance: "mi", weight: "kg" })).toBe("mi-kg");
  });

  it("la scelta si salva con la chiave peaq-units e si rilegge", () => {
    setUnits({ distance: "mi", weight: "lb" });
    expect(localStorage.getItem(UNITS_KEY)).toBe("mi-lb");
    resetUnitsCache();
    expect(getUnits()).toEqual({ distance: "mi", weight: "lb" });
  });

  it("senza memoria del browser (finestra privata) non si rompe: la scelta vale finché la pagina è aperta", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("SecurityError"); });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("SecurityError"); });
    expect(getUnits()).toEqual({ distance: "km", weight: "kg" });
    setUnits({ distance: "mi", weight: "kg" });
    expect(getUnits().distance).toBe("mi");
  });
});

describe("unità · come si scrivono i numeri", () => {
  it("distanze in km o miglia, con la virgola in italiano e il punto in inglese", () => {
    expect(formatDistance(10, "km", "it")).toBe("10 km");
    expect(formatDistance(10, "mi", "it")).toBe("6,2 mi");
    expect(formatDistance(2.37, "km", "it", 3)).toBe("2,37 km");
    expect(formatMeters(42195, "mi", "en")).toBe("26.2 mi");
    expect(formatMeters(1500, "km", "en")).toBe("1.5 km");
  });

  it("il passo si converte (un miglio è 1,609 km); il calcolo resta in km", () => {
    expect(paceMs(300_000, "km")).toBe(300_000);
    expect(Math.round(paceMs(300_000, "mi"))).toBe(482_803);
  });

  it("peso e watt per chilo, o per libbra", () => {
    expect(nbsp(formatWeight(70, "kg", "it"))).toBe("70 kg");
    expect(formatWeight(70, "lb", "en")).toBe("154.3 lb");
    expect(formatPowerToWeight(3.2, "kg", "it")).toBe("3,2 W/kg");
    expect(formatPowerToWeight(3.2, "lb", "it")).toBe("1,45 W/lb");
  });
});
