import type { AppEvent } from "@/lib/app/events";

/**
 * «Aggiungi al calendario» (docs/06, decided on 8 Dec 2026): a Google Calendar link and an .ics file made in the
 * browser for the iPhone calendar. Nothing goes through PEAQ's servers. Times are written in UTC ("…Z"): the calendar
 * shows them in the phone's own zone, so a race at 16:05 in Italy is at 16:05 for a phone in Italy.
 * The race lasts `DEFAULT_HOURS` because nothing in the race says when it ends.
 */
export const DEFAULT_HOURS = 2;

/** "20270131T150500Z": the date-time format of Google Calendar links and of .ics files. */
export const calendarStamp = (ms: number) => new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

export type CalendarEntry = { title: string; start: number; end: number; place: string | null; details: string; url: string };

/** What goes in the calendar: the race, its start (null with the date to be announced), the place, the link to its page. */
export function calendarEntry(e: Pick<AppEvent, "id" | "title" | "startsAt" | "location" | "meetingPoint" | "daySchedule">, origin: string, texts: { details: string; schedule: string }): CalendarEntry | null {
  if (!e.startsAt) return null;
  const start = Date.parse(e.startsAt);
  if (Number.isNaN(start)) return null;
  const url = `${origin}/app/events/${e.id}`;
  const details = [texts.details.replace("{url}", url), e.daySchedule ? `${texts.schedule}:\n${e.daySchedule}` : null].filter(Boolean).join("\n\n");
  return { title: e.title, start, end: start + DEFAULT_HOURS * 3_600_000, place: e.meetingPoint ?? e.location ?? null, details, url };
}

/** A link that opens Google Calendar with the race already filled in. */
export function googleCalendarUrl(c: CalendarEntry): string {
  const q = new URLSearchParams({ action: "TEMPLATE", text: c.title, dates: `${calendarStamp(c.start)}/${calendarStamp(c.end)}`, details: c.details, ctz: "Europe/Rome" });
  if (c.place) q.set("location", c.place);
  return `https://calendar.google.com/calendar/render?${q.toString()}`;
}

/** Text of an .ics field: backslash, comma, semicolon and new lines escaped (RFC 5545). */
const icsText = (s: string) => s.replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/[,;]/g, (m) => `\\${m}`);
/** Lines longer than 75 octets are folded with a space at the start of the next line (RFC 5545). */
function fold(line: string): string {
  const bytes = new TextEncoder();
  if (bytes.encode(line).length <= 75) return line;
  const out: string[] = [];
  let cur = "";
  for (const ch of line) {
    if (bytes.encode(cur + ch).length > (out.length ? 74 : 75)) { out.push(cur); cur = ""; }
    cur += ch;
  }
  out.push(cur);
  return out.join("\r\n ");
}

/** The .ics file of the race: one event, with a stable id so adding it twice updates the same entry. */
export function icsFile(c: CalendarEntry, id: string, now = Date.now()): string {
  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//PEAQ Race//IT", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    "BEGIN:VEVENT", `UID:${id}@peaqrace.com`, `DTSTAMP:${calendarStamp(now)}`, `DTSTART:${calendarStamp(c.start)}`, `DTEND:${calendarStamp(c.end)}`,
    `SUMMARY:${icsText(c.title)}`, ...(c.place ? [`LOCATION:${icsText(c.place)}`] : []), `DESCRIPTION:${icsText(c.details)}`, `URL:${c.url}`,
    "END:VEVENT", "END:VCALENDAR",
  ];
  return lines.map(fold).join("\r\n") + "\r\n";
}

/** A short, safe file name: "peaq-night-10k.ics". */
export const icsName = (title: string) => `peaq-${title.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "gara"}.ics`;

/** Saves the .ics file: the iPhone opens it in Calendar, other phones and computers download it. */
export function downloadIcs(c: CalendarEntry, id: string): void {
  const blob = new Blob([icsFile(c, id)], { type: "text/calendar;charset=utf-8" });
  const href = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = href; a.download = icsName(c.title);
  document.body.appendChild(a); a.click(); a.remove();
  window.setTimeout(() => URL.revokeObjectURL(href), 10_000);
}
