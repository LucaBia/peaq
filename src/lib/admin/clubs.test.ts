import { describe, expect, it } from "vitest";
import { clubHasLogo, clubsCsv, filterClubs, type AdminClub } from "./clubs";

const club = (over: Partial<AdminClub>): AdminClub => ({
  club_id: "k", name: "Whyrun Milano", slug: "whyrun-milano", city: "Milano", sport: "run", entry_mode: "open", status: "active", created_at: "2026-11-15T10:00:00Z",
  captain_id: "u", captain_username: "giometto", members: 18, score: 3206, rank: 3, open_reports: 0, pending_requests: 0, ...over,
});
const list = [
  club({}), club({ club_id: "b", name: "Navigli Cycling", sport: "bike", captain_username: "pietro" }), club({ club_id: "c", name: "Colli Night Crew", sport: "both", members: 2, score: null, rank: null }),
  club({ club_id: "d", name: "Runners Bergamo", open_reports: 1 }), club({ club_id: "e", name: "Test club", status: "closed", members: 1 }), club({ club_id: "f", name: "Sospeso", status: "hidden", members: 5 }),
];
const names = (l: AdminClub[]) => l.map((c) => c.name);

describe("filterClubs", () => {
  it("filters by sport, counting the clubs of both sports in each", () => {
    expect(names(filterClubs(list, "bike", ""))).toEqual(["Navigli Cycling", "Colli Night Crew"]);
    expect(filterClubs(list, "run", "")).toHaveLength(5);
  });
  it("finds the active clubs under the minimum, the reported ones and the ones not active", () => {
    expect(names(filterClubs(list, "under", ""))).toEqual(["Colli Night Crew"]);
    expect(names(filterClubs(list, "reported", ""))).toEqual(["Runners Bergamo"]);
    expect(names(filterClubs(list, "closed", ""))).toEqual(["Test club", "Sospeso"]);
  });
  it("searches the name of the club and of the captain", () => {
    expect(names(filterClubs(list, "all", " NAVIGLI "))).toEqual(["Navigli Cycling"]);
    expect(names(filterClubs(list, "all", "pietro"))).toEqual(["Navigli Cycling"]);
    expect(filterClubs(list, "all", "")).toHaveLength(6);
  });
});

describe("clubsCsv", () => {
  it("writes one line per club for Excel and keeps formulas as text", () => {
    const csv = clubsCsv([club({ name: "=SUM(A1)", score: null })], { sport: (s) => s, entry: (e) => e, status: (s) => s });
    const [head, line] = csv.replace("\uFEFF", "").split("\r\n");
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(head).toBe("club;citta;sport;capitano;membri;punteggio;ingresso;stato;segnalazioni_aperte;creato_il");
    expect(line).toBe('"\'=SUM(A1)";"Milano";"run";"giometto";"18";"";"open";"active";"0";"2026-11-15T10:00:00Z"');
  });
});

describe("clubHasLogo", () => {
  it("since docs/sql/48 the club says so itself, whatever its status and whatever the list of active clubs says", () => {
    expect(clubHasLogo({ logo_path: "k/abc.webp" }, null)).toBe(true);
    expect(clubHasLogo({ logo_path: null }, "https://example.test/club-logos/k/abc.webp")).toBe(false);
    expect(clubHasLogo({ logo_path: "" }, null)).toBe(false);
  });
  it("before the script (no logo_path) the list of the active clubs decides, as it did", () => {
    expect(clubHasLogo({}, "https://example.test/club-logos/k/abc.webp")).toBe(true);
    expect(clubHasLogo({}, null)).toBe(false);
  });
});
