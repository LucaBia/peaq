import { describe, expect, it } from "vitest";
import { bibsCsv, clock, declared5k, type Registration } from "./extra";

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
});
