import { useSyncExternalStore } from "react";

/**
 * Units (Figma B4.7): km or miles, kg or pounds. Only how numbers are shown changes: ratings, thresholds and every
 * calculation stay in km and kg, and the sign-up keeps its «5 or 10 km» question (a rule of the game).
 * The choice lives in this browser only, like the language: key "peaq-units" (listed in the Cookie Policy).
 */
export type DistanceUnit = "km" | "mi";
export type WeightUnit = "kg" | "lb";
export type Units = { distance: DistanceUnit; weight: WeightUnit };
type Lang = "it" | "en";

export const UNITS_KEY = "peaq-units";
export const DEFAULT_UNITS: Units = { distance: "km", weight: "kg" };
export const KM_PER_MILE = 1.609344;
export const KG_PER_POUND = 0.45359237;

/** "km-kg", "mi-lb", …: what is saved. Anything else reads as the default. */
export const encodeUnits = (u: Units) => `${u.distance}-${u.weight}`;
export function decodeUnits(s: string | null | undefined): Units {
  const [d, w] = (s ?? "").split("-");
  return { distance: d === "mi" ? "mi" : "km", weight: w === "lb" ? "lb" : "kg" };
}

// One store for the whole app: every screen that shows a distance changes at once when the choice changes.
let current: Units | null = null;
const listeners = new Set<() => void>();
function read(): Units {
  if (current) return current;
  try { current = decodeUnits(localStorage.getItem(UNITS_KEY)); } catch { current = DEFAULT_UNITS; }
  return current;
}
export function getUnits(): Units { return read(); }
export function setUnits(u: Units) {
  current = u;
  try { localStorage.setItem(UNITS_KEY, encodeUnits(u)); } catch { /* private window: the choice lasts until the page is closed */ }
  listeners.forEach((l) => l());
}
/** For tests: forget the choice read from the browser. */
export function resetUnitsCache() { current = null; }
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

const loc = (lang: Lang) => (lang === "it" ? "it-IT" : "en-GB");
const num = (n: number, lang: Lang, digits: number) => n.toLocaleString(loc(lang), { maximumFractionDigits: digits, useGrouping: false });

/** A distance in km as a number in the chosen unit. */
export const distanceValue = (km: number, unit: DistanceUnit) => (unit === "mi" ? km / KM_PER_MILE : km);
/** "10 km" / "6,2 mi": `digits` decimals at most (1 by default). */
export const formatDistance = (km: number, unit: DistanceUnit, lang: Lang, digits = 1) => `${num(distanceValue(km, unit), lang, digits)} ${unit}`;
/** The same from metres, as distances of races are saved. */
export const formatMeters = (m: number, unit: DistanceUnit, lang: Lang, digits = 1) => formatDistance(m / 1000, unit, lang, digits);
/** A pace given in milliseconds per km, as milliseconds per km or per mile. */
export const paceMs = (msPerKm: number, unit: DistanceUnit) => (unit === "mi" ? msPerKm * KM_PER_MILE : msPerKm);
/** "/km" or "/mi", after a pace. */
export const paceSuffix = (unit: DistanceUnit) => `/${unit}`;
/** A weight in kg: "70 kg" / "154,3 lb". */
export const formatWeight = (kg: number, unit: WeightUnit, lang: Lang, digits = 1) => `${num(unit === "lb" ? kg / KG_PER_POUND : kg, lang, digits)} ${unit}`;
/** Watts per kilo, or per pound: "3,2 W/kg" / "1,45 W/lb". */
export const formatPowerToWeight = (wkg: number, unit: WeightUnit, lang: Lang) =>
  unit === "lb" ? `${num(wkg * KG_PER_POUND, lang, 2)} W/lb` : `${num(wkg, lang, 1)} W/kg`;

/** The chosen units and the formatters bound to them and to the language. */
export function useUnits(lang: Lang) {
  const units = useSyncExternalStore(subscribe, read, () => DEFAULT_UNITS);
  return {
    units, setUnits,
    distance: (km: number, digits?: number) => formatDistance(km, units.distance, lang, digits),
    meters: (m: number, digits?: number) => formatMeters(m, units.distance, lang, digits),
    /** Just the number, for labels that carry the unit elsewhere. */
    distanceNumber: (km: number, digits = 1) => num(distanceValue(km, units.distance), lang, digits),
    pace: (msPerKm: number) => paceMs(msPerKm, units.distance),
    weight: (kg: number) => formatWeight(kg, units.weight, lang),
    powerToWeight: (wkg: number) => formatPowerToWeight(wkg, units.weight, lang),
  };
}
