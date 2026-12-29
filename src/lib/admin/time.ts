/**
 * Races happen in Italy: the admin writes the day and the time as they read on a clock in Italy, whatever time zone
 * their own computer is in (travelling, or a browser that reports UTC). The database keeps the moment in UTC.
 */
export const RACE_TZ = "Europe/Rome";

const pad = (n: number) => String(n).padStart(2, "0");
const clock = new Intl.DateTimeFormat("en-GB", { timeZone: RACE_TZ, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });

/** Year, month, day, hour and minute of a moment on a clock in Italy. */
function romeParts(ms: number) {
  const parts = clock.formatToParts(new Date(ms));
  const part = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((x) => x.type === type)?.value);
  return { y: part("year"), m: part("month"), d: part("day"), h: part("hour"), mi: part("minute") };
}
/** How far Italy is ahead of UTC at that moment, in milliseconds (1 h in winter, 2 h in summer). */
function romeOffset(ms: number) {
  const r = romeParts(ms);
  return Date.UTC(r.y, r.m - 1, r.d, r.h, r.mi) - Math.floor(ms / 60_000) * 60_000;
}

/** "2027-01-31T16:05" for a datetime-local field: the moment as it reads in Italy. Empty for a date that isn't one. */
export function toRomeInput(iso: string): string {
  const ms = new Date(iso).getTime();
  if (Number.isNaN(ms)) return "";
  const r = romeParts(ms);
  return `${r.y}-${pad(r.m)}-${pad(r.d)}T${pad(r.h)}:${pad(r.mi)}`;
}
/** "16:05": just the time in Italy. */
export const toRomeTime = (iso: string) => toRomeInput(iso).slice(11);

/**
 * The UTC moment of a day and time written as in Italy ("2027-01-31T16:05", seconds allowed), or null when the text is
 * not a real date. On the night the clocks go forward a time that doesn't exist (02:30) moves on by an hour.
 */
export function romeToUtc(local: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(local.trim());
  if (!m) return null;
  const [y, mo, d, h, mi] = [m[1], m[2], m[3], m[4], m[5]].map(Number) as [number, number, number, number, number];
  const wall = Date.UTC(y, mo - 1, d, h, mi);
  const back = new Date(wall);
  if (h > 23 || mi > 59 || back.getUTCFullYear() !== y || back.getUTCMonth() !== mo - 1 || back.getUTCDate() !== d) return null;
  // Guess with the offset of the wall time read as UTC, then correct it once with the offset at the guess (DST days).
  const first = wall - romeOffset(wall);
  return new Date(wall - romeOffset(first)).toISOString();
}
