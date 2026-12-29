import { describe, expect, it } from "vitest";
import { bibsCsv, canEdit, canRemove, clock, csvMoment, csvPhone, declared5k, type Registration } from "./extra";

describe("canRemove", () => {
  it("takes out who is in the race, has to pay, holds an offer or waits (decision of 9 December); never who has a result or left", () => {
    for (const s of ["confirmed", "checked_in", "pending_payment", "offered", "waiting"]) expect(canRemove(s)).toBe(true);
    for (const s of ["finished", "dnf", "dns", "cancelled_by_user", "cancelled_by_admin", "cancelled_event", "expired"]) expect(canRemove(s)).toBe(false);
    // Check-in and change of league stay for who is in the race.
    expect(canEdit("waiting") || canEdit("pending_payment")).toBe(false);
  });
});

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

describe("cells for Excel in Italian", () => {
  it("a phone of digits only gets a space after the prefix, so Excel keeps it as text; the others stay as they are", () => {
    expect(csvPhone("+393331234567")).toBe("+39 3331234567");
    expect(csvPhone("0491234567")).toBe("049 1234567");
    expect(csvPhone("3331234567")).toBe("333 1234567");
    expect(csvPhone("+39 333 1234567")).toBe("+39 333 1234567");
    expect(csvPhone("049/123456")).toBe("049/123456");
    expect(csvPhone("12345")).toBe("12345");
    expect(csvPhone(null)).toBeNull();
  });
  it("a moment in Italian time, as Excel reads a date (winter and summer)", () => {
    expect(csvMoment("2026-12-10T19:00:00Z")).toBe("10/12/2026 20:00");
    expect(csvMoment("2027-07-01T06:05:00Z")).toBe("01/07/2027 08:05");
    expect(csvMoment(null)).toBeNull();
  });
});

describe("bibsCsv", () => {
  const r = (bib: number, username: string, status: string, km?: number, sec?: number): Registration => ({
    user_id: username, email: `${username}@x.it`, username, bib_number: bib, first_name: "Nome", last_name: "Cognome",
    emergency_contact_name: null, emergency_contact_phone: null, league: "collina", status, source: "app", created_at: "2027-01-01T00:00:00Z",
    checked_in_at: null, photo_consent: true, run_distance_km: km ?? null, run_time_seconds: sec ?? null,
  });
  it("keeps only bib, username, declared time and league, fastest first and the undeclared at the end", () => {
    const list = [r(300, "lento", "confirmed", 5, 1800), r(101, "senza", "confirmed"), r(250, "veloce", "checked_in", 10, 2502), r(400, "via", "cancelled_by_user", 5, 1000)];
    const csv = bibsCsv(list, { league: () => "Collina" });
    expect(csv.replace("﻿", "").split("\r\n")).toEqual([
      "pettorale;nome_utente;tempo_5km_dichiarato;lega",
      '"250";"veloce";"20:00";"Collina"',
      '"300";"lento";"30:00";"Collina"',
      '"101";"senza";"";"Collina"',
    ]);
    expect(csv).not.toContain("Cognome");
  });
  it("with the weekly km (docs/sql/46): one more column for who has no declared time, and who runs more comes first among them", () => {
    const list = [r(300, "lento", "confirmed", 5, 1800), r(101, "poco", "confirmed"), r(102, "tanto", "confirmed"), r(103, "saltato", "confirmed")];
    const bands: Record<string, [string, number]> = { poco: ["< 10", 1], tanto: ["25–50", 3], lento: ["10–25", 2] };
    const csv = bibsCsv(list, { league: () => "Collina" }, { text: (u) => bands[u]?.[0] ?? null, band: (u) => bands[u]?.[1] ?? 0 });
    expect(csv.replace("\uFEFF", "").split("\r\n")).toEqual([
      "pettorale;nome_utente;tempo_5km_dichiarato;km_a_settimana;lega",
      '"300";"lento";"30:00";"";"Collina"',
      '"102";"tanto";"";"25–50";"Collina"',
      '"101";"poco";"";"< 10";"Collina"',
      '"103";"saltato";"";"";"Collina"',
    ]);
  });
});
