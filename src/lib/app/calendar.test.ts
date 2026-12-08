import { describe, expect, it } from "vitest";
import { calendarEntry, calendarStamp, DEFAULT_HOURS, googleCalendarUrl, icsFile, icsName } from "./calendar";
import { activePause, hasName, nameProblem, pauseUntilOf, registerError, toAbsences } from "./registration";

const texts = { details: "Gara PEAQ. Tutti i dettagli: {url}", schedule: "Programma" };
const race = { id: "e1", title: "Night 10K, Milano; sera", startsAt: "2031-01-14T18:15:00Z", location: "Milano", meetingPoint: "Arco della Pace", daySchedule: "15:30 ritrovo\n16:05 via" };

describe("aggiungi al calendario", () => {
  it("dura 2 ore quando la gara non dice quando finisce, e scrive le ore in UTC", () => {
    const c = calendarEntry(race, "https://peaqrace.com", texts)!;
    expect(DEFAULT_HOURS).toBe(2);
    expect(calendarStamp(c.start)).toBe("20310114T181500Z");
    expect(calendarStamp(c.end)).toBe("20310114T201500Z");
    expect(c.place).toBe("Arco della Pace");
    expect(c.details).toBe("Gara PEAQ. Tutti i dettagli: https://peaqrace.com/app/events/e1\n\nProgramma:\n15:30 ritrovo\n16:05 via");
  });
  it("niente calendario per una gara con la data da definire", () => {
    expect(calendarEntry({ ...race, startsAt: null }, "https://peaqrace.com", texts)).toBeNull();
  });
  it("il link di Google Calendar ha titolo, orari e luogo", () => {
    const u = new URL(googleCalendarUrl(calendarEntry(race, "https://peaqrace.com", texts)!));
    expect(u.searchParams.get("action")).toBe("TEMPLATE");
    expect(u.searchParams.get("dates")).toBe("20310114T181500Z/20310114T201500Z");
    expect(u.searchParams.get("location")).toBe("Arco della Pace");
  });
  it("il file .ics: un evento, testi con virgole e a capo protetti, righe lunghe piegate", () => {
    const ics = icsFile(calendarEntry(race, "https://peaqrace.com", texts)!, "e1", Date.parse("2030-01-01T00:00:00Z"));
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics).toContain("UID:e1@peaqrace.com\r\n");
    expect(ics).toContain("DTSTART:20310114T181500Z\r\n");
    expect(ics).toContain("SUMMARY:Night 10K\\, Milano\\; sera\r\n");
    expect(ics.split("\r\n").every((l) => new TextEncoder().encode(l).length <= 75)).toBe(true);
    expect(ics.replace(/\r\n /g, "")).toContain("DESCRIPTION:Gara PEAQ. Tutti i dettagli: https://peaqrace.com/app/events/e1\\n\\nProgramma:\\n15:30 ritrovo\\n16:05 via");
  });
  it("un nome di file corto e senza caratteri strani", () => {
    expect(icsName("Città di Padova — 10K!")).toBe("peaq-citta-di-padova-10k.ics");
  });
});

describe("prima gara e assenze (docs/sql/30)", () => {
  it("riconosce i due errori nuovi del database", () => {
    expect(registerError({ message: "name_required" })).toBe("name_required");
    expect(registerError({ message: "absences_pause" })).toBe("absences_pause");
  });
  it("legge la fine della pausa dal dettaglio dell'errore", () => {
    expect(pauseUntilOf({ message: "absences_pause", details: "2026-12-05T10:00:00Z" })).toBe("2026-12-05T10:00:00Z");
    expect(pauseUntilOf({ message: "absences_pause", details: null })).toBeNull();
    expect(pauseUntilOf({ message: "absences_pause", details: "domani" })).toBeNull();
  });
  it("nome e cognome: tutti e due, al massimo 60 caratteri", () => {
    expect(nameProblem(" ", "Bianchi")).toBe("first");
    expect(nameProblem("Elena", "")).toBe("last");
    expect(nameProblem("Elena", "x".repeat(61))).toBe("last");
    expect(nameProblem("Elena", "Bianchi")).toBeNull();
    expect(hasName({ first_name: "Elena", last_name: " " })).toBe(false);
    expect(hasName({ first_name: "Elena", last_name: "Bianchi" })).toBe(true);
    expect(hasName(undefined)).toBeNull();
  });
  it("la pausa conta solo finché non è finita", () => {
    const a = toAbsences({ count: 2, pause_until: "2030-01-08T00:00:00Z", races: [{ event_id: "e1", title: "Idroscalo 5K", starts_at: "2030-01-01T00:00:00Z" }] });
    expect(a.races).toEqual([{ eventId: "e1", title: "Idroscalo 5K", startsAt: "2030-01-01T00:00:00Z" }]);
    expect(activePause(a, Date.parse("2030-01-07T00:00:00Z"))).toBe("2030-01-08T00:00:00Z");
    expect(activePause(a, Date.parse("2030-01-09T00:00:00Z"))).toBeNull();
    expect(toAbsences(null)).toEqual({ count: 0, pauseUntil: null, races: [] });
  });
});
