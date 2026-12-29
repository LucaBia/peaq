/** Pure validation rules shared by forms and tests. Server functions enforce the same rules. */
import { isWeeklyBand, PROVISIONAL_BASELINE, startFromRun, startFromWkg, weeklyStart, type WeeklyBand } from "./rating";

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const isEmail = (v: string) => EMAIL_RE.test(v.trim());

export const isStrongPassword = (v: string) => v.length >= 8 && /[a-z]/.test(v) && /[A-Z]/.test(v) && /\d/.test(v);

export const USERNAME_RE = /^[a-z0-9_.]{3,20}$/;
export const isValidUsername = (v: string) => USERNAME_RE.test(v);

export function ageOn(dob: string, today = new Date()): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dob);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  let age = today.getFullYear() - y;
  const md = today.getMonth() + 1 - mo || today.getDate() - d;
  if (md < 0) age--;
  return age;
}
export const isAdult = (dob: string, today = new Date()) => {
  const a = ageOn(dob, today);
  return a !== null && a >= 18 && a < 120;
};

export type BibStatus = "available" | "taken" | "reserved" | "invalid";
/**
 * The numbers an athlete can choose: three digits, 101–999 (Giovanni, 30 Nov 2026: the bibs of the pilot race are
 * printed with three digits). The database (claim_bib, Luca's) still accepts up to 9999: the limit is here and in
 * `pickBib`. An admin can still give any free number from Admin › Users.
 */
export const BIB_MIN = 101, BIB_MAX = 999;
/** Local range check only; availability is always confirmed by the database. */
export function bibRangeStatus(n: number): BibStatus | null {
  if (!Number.isInteger(n) || n < 1 || n > BIB_MAX) return "invalid";
  if (n <= 100) return "reserved";
  return null;
}

/** Plausible pace window: 2:30/km to 10:00/km. */
export function isPlausibleRun(distanceKm: 5 | 10, totalSeconds: number) {
  return totalSeconds >= distanceKm * 150 && totalSeconds <= distanceKm * 600;
}
export const isPlausibleWkg = (v: number) => Number.isFinite(v) && v >= 0.5 && v <= 7.5;

/**
 * What the athlete gives for the start rating: a recent time on 5 or 10 km and the watts per kilo, or «Non lo so»
 * (`runUnknown`, `bikeUnknown`) with the km done in a week (`runBand`, `bikeBand`: 1–4, see WEEKLY_KM in rating.ts).
 */
export type PerfInput = {
  runKm?: 5 | 10 | undefined; runMin?: string | undefined; runSec?: string | undefined; wkg?: string | undefined;
  runUnknown?: boolean | undefined; runBand?: WeeklyBand | undefined; bikeUnknown?: boolean | undefined; bikeBand?: WeeklyBand | undefined;
};

/**
 * Reads the values of the sports shown (sign-up, or a sport added later): what was entered, the numbers to save and
 * what is wrong. With «Non lo so» the time or W/kg typed before doesn't count: only the weekly band does (null = not said).
 */
export function readPerf(v: PerfInput, showRun: boolean, showBike: boolean) {
  const km = v.runKm ?? 5;
  const min = v.runMin ?? "", sec = v.runSec ?? "", wkg = v.wkg ?? "";
  const runUnknown = showRun && !!v.runUnknown, bikeUnknown = showBike && !!v.bikeUnknown;
  const runEntered = showRun && !runUnknown && (min !== "" || sec !== "");
  const totalSec = Number(min || 0) * 60 + Number(sec || 0);
  const runErr = runEntered && (Number(sec || 0) > 59 || !isPlausibleRun(km, totalSec));
  const wkgNum = Number(wkg.replace(",", "."));
  const bikeEntered = showBike && !bikeUnknown && wkg !== "";
  const bikeErr = bikeEntered && !isPlausibleWkg(wkgNum);
  const runBand = runUnknown && isWeeklyBand(v.runBand) ? v.runBand : null, bikeBand = bikeUnknown && isWeeklyBand(v.bikeBand) ? v.bikeBand : null;
  return { km, totalSec, wkgNum, runEntered, runErr, bikeEntered, bikeErr, runUnknown, bikeUnknown, runBand, bikeBand };
}

/** The start rating the athlete will get for one sport, as an estimate to show before saving: time or W/kg, else the weekly band, else the baseline. */
export function startEstimate(v: PerfInput, sport: "run" | "bike"): number {
  const p = readPerf(v, sport === "run", sport === "bike");
  if (sport === "run") return p.runEntered && !p.runErr ? startFromRun(p.km, p.totalSec) : p.runBand ? weeklyStart(p.runBand) : PROVISIONAL_BASELINE.rating;
  return p.bikeEntered && !p.bikeErr ? startFromWkg(p.wkgNum) : p.bikeBand ? weeklyStart(p.bikeBand) : PROVISIONAL_BASELINE.rating;
}

/**
 * A page to open after login, only if it is one of the app's own (/app or /admin, same site): never another address,
 * so a link can't send the athlete elsewhere. Anything else gives null.
 */
export function safeNext(v: unknown): string | null {
  if (typeof v !== "string" || v.length > 500 || /[\s\\]/.test(v)) return null;
  return /^\/(app|admin)(?:[/?#]|$)/.test(v) ? v : null;
}
