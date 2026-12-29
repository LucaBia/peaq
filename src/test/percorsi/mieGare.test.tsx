import type { ComponentType } from "react";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Route as RottaProfilo } from "@/routes/_authenticated/app.index";
import { Route as RottaGare } from "@/routes/_authenticated/app.races";
import { mostraPagina, tra } from "@/test/aiuti";
import { azzeraDb, chiamate, erroreDb, quandoRpc, tabella } from "@/test/dbFinto";
import { azzeraRotta } from "@/test/routerFinto";

vi.mock("@/integrations/supabase/client", async () => ({ supabase: (await import("@/test/dbFinto")).supabase }));
vi.mock("@tanstack/react-router", async (vero) => (await import("@/test/routerFinto")).routerFinto(await vero()));

/**
 * Le due scelte del 9 dicembre sulle mie gare, con le pagine vere e il database finto: «Prossime gare» nel Profilo
 * (routes/_authenticated/app.index.tsx, Figma B1) e «Le mie gare» (app.races.tsx, Figma B3) con variazione del rating
 * e XP da `my_races` (docs/sql/34), anche prima che lo script sia nel database.
 */
const Profilo = RottaProfilo.options.component as ComponentType;
const LeMieGare = RottaGare.options.component as ComponentType;
const NIGHT = "0b9d3f1e-5a44-4c1e-9c57-1f2e3d4c5b6a", GRAPPA = "1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f", ALTRA = "2d3e4f5a-6b7c-4d8e-9f0a-1b2c3d4e5f6a", IERI = "3e4f5a6b-7c8d-4e9f-0a1b-2c3d4e5f6a7b";

const rigaGara = (id: string, title: string, starts_at: string, over: Record<string, unknown> = {}) => ({
  id, status: "published", title, discipline: "run", starts_at, date_tbd: false, location: "Milano", description: null, capacity: 60,
  image_path: null, invite_only: false, price_cents: 1000, format: "classic", lap_m: null, laps: null, distance_m: 10000, meeting_point: null, briefing: null, route_url: null,
  signup_mode: "register", signup_open: true, event_waves: [], ...over,
});
const risultato = (event_id: string, title: string, starts_at: string, over: Record<string, unknown> = {}) => ({
  event_id, user_id: "io", state: "published", discipline: "run", status: "finished", position_wave: 3, finish_time_ms: 2_478_000, km: 10,
  events: { title, starts_at, distance_m: 10000 }, ...over,
});

beforeEach(() => {
  azzeraDb(); azzeraRotta();
  tabella("athlete_profiles", [{ user_id: "io", username: "elenab", bib_number: 236, discipline: "run" }]);
  tabella("athlete_ratings", [{ user_id: "io", discipline: "run", rating: 612, league: "cresta", provisional: false, placement_races_completed: 3, placement_races_required: 3 }]);
  tabella("athlete_progression", [{ user_id: "io", level: 7, xp: 2310, events_completed: 20 }]);
  tabella("rating_history", []);
  tabella("results", []);
  tabella("events", [
    rigaGara(NIGHT, "Night 10K", tra(30)),
    rigaGara(GRAPPA, "Monte Grappa Hill Run", "2031-11-15T08:00:00Z", { location: "Bassano" }),
    rigaGara(ALTRA, "Gara di un altro", "2031-11-20T08:00:00Z"),
    rigaGara(IERI, "Gara di ieri", tra(-30)),
  ]);
  tabella("registrations", [
    { user_id: "io", event_id: NIGHT, status: "confirmed", offered_until: null, league_snapshot: "cresta" },
    { user_id: "io", event_id: GRAPPA, status: "waiting", offered_until: null, league_snapshot: null },
    { user_id: "io", event_id: IERI, status: "finished", offered_until: null, league_snapshot: "cresta" },
  ]);
  quandoRpc("my_notifications", []);
  quandoRpc("my_event_messages", []);
  quandoRpc("follow_counts", [{ followers: 9, following: 5 }]);
  quandoRpc("my_club", []);
  quandoRpc("event_registration", (a) => (a["_event_id"] === GRAPPA ? { status: "waiting", league: null, taken: 60, capacity: 60, waiting_position: 4 } : null));
});

describe("Profilo · Prossime gare (Figma B1)", () => {
  it("solo le mie gare a venire: la prossima nella card blu, la lista d'attesa con il mio posto; né le gare di altri né quelle già corse", async () => {
    mostraPagina(<Profilo />);
    expect(await screen.findByText("La tua prossima gara")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Night 10K" }).getAttribute("href")).toBe(`/app/events/${NIGHT}`);
    expect(screen.getByText(/^Parti con Cresta · la lobby apre/)).toBeTruthy();
    // Il posto in lista arriva da event_registration, chiesto solo per le gare in lista d'attesa.
    await waitFor(() => expect(screen.getByRole("link", { name: /Monte Grappa Hill Run/ }).textContent).toContain("In lista d'attesa · 4°"));
    expect(chiamate("event_registration")).toEqual([{ _event_id: GRAPPA }]);
    expect(screen.queryByText("Gara di un altro")).toBeNull();
    expect(screen.queryByText("Gara di ieri")).toBeNull();
  });

  it("«nell'ultima gara» è l'ultima corsa (da my_races), anche quando non ha mosso il rating (P42)", async () => {
    const gara = (event_id: string, starts_at: string, rated: boolean, before: number, after: number) =>
      ({ event_id, discipline: "run", title: event_id, starts_at, status: "finished", place: 2, rated, rating_before: before, rating_after: after, league_before: "cresta", league_after: "cresta", promoted: false, xp: 150, km: 5 });
    quandoRpc("my_races", [gara("a", "2026-10-12T08:00:00Z", true, 588, 612), gara("b", "2026-11-20T08:00:00Z", false, 612, 612)]);
    mostraPagina(<Profilo />);
    expect(await screen.findByText("invariato nell'ultima gara")).toBeTruthy();
    expect(screen.queryByText("▲ +24 nell'ultima gara")).toBeNull();
  });

  it("senza gare a venire e senza gare fatte: «Ancora nessuna gara» e la strada per Eventi", async () => {
    tabella("registrations", []);
    tabella("athlete_progression", [{ user_id: "io", level: 1, xp: 0, events_completed: 0 }]);
    mostraPagina(<Profilo />);
    expect(await screen.findByText("Ancora nessuna gara")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Trova la tua prima gara" }).getAttribute("href")).toBe("/app/events");
  });
});

describe("Le mie gare (Figma B3)", () => {
  const corsa = { event_id: "r1", discipline: "run", title: "Colli Euganei 10K", starts_at: "2025-10-12T08:00:00Z", status: "finished", place: 3, rated: true,
    rating_before: 588, rating_after: 612, league_before: "cresta", league_after: "cresta", promoted: false, xp: 223, km: 10 };

  it("prima dello script 34 (my_races non c'è) mostra le gare come prima, senza errori", async () => {
    tabella("results", [risultato("r1", "Colli Euganei 10K", "2025-10-12T08:00:00Z")]);
    // L'errore che il database dà oggi per una funzione che non esiste.
    quandoRpc("my_races", erroreDb("Could not find the function public.my_races without parameters in the schema cache"));
    mostraPagina(<LeMieGare />);
    // Prossime: la mia gara confermata e quella in lista d'attesa, con il posto in lista.
    expect(await screen.findByRole("link", { name: /Night 10K/ })).toBeTruthy();
    await waitFor(() => expect(screen.getByText("Sei 4° in lista")).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: "Fatte" }));
    expect(screen.getByText("12 ott · 10 km · 41:18")).toBeTruthy();
    expect(screen.queryByText("Rating")).toBeNull();
    // Il riepilogo senza XP: senza lo script non si possono contare.
    expect(screen.getAllByRole("term").map((x) => x.textContent)).toEqual(["Gare", "Podi"]);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(chiamate("my_races")).toHaveLength(1);
  });

  it("con lo script 34 ogni gara dice come ha mosso il rating e quanti XP ha dato", async () => {
    tabella("results", [risultato("r1", "Colli Euganei 10K", "2025-10-12T08:00:00Z")]);
    quandoRpc("my_races", [corsa]);
    mostraPagina(<LeMieGare />);
    fireEvent.click(await screen.findByRole("button", { name: "Fatte" }));
    expect(screen.getByText("+24")).toBeTruthy();
    expect(screen.getByText("Cresta · 588 › 612")).toBeTruthy();
    expect(screen.getByText("12 ott · 10 km · 41:18 · +223 XP")).toBeTruthy();
    expect(screen.getAllByRole("definition").map((x) => x.textContent)).toEqual(["1", "1", "223"]);
    expect(screen.getByRole("link", { name: /Colli Euganei 10K/ }).getAttribute("href")).toBe("/app/events/r1/result");
  });
});
