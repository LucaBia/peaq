import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { EventForm } from "@/components/admin/EventForm";
import { EventRoster } from "@/components/admin/EventRoster";
import type { AdminEvent } from "@/lib/admin/extra";
import { mostraPagina, tra } from "@/test/aiuti";
import { azzeraDb, quandoRpc, scritture } from "@/test/dbFinto";
import { azzeraRotta } from "@/test/routerFinto";

vi.mock("@/integrations/supabase/client", async () => ({ supabase: (await import("@/test/dbFinto")).supabase }));
vi.mock("@tanstack/react-router", async (vero) => (await import("@/test/routerFinto")).routerFinto(await vero()));
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }));

/** Le voci 28 e 34 del 9 dicembre (script 40): dislivello e tipo di percorso nel modulo; Pagato e Rating negli iscritti. */
const pulsante = (name: string | RegExp) => screen.getByRole("button", { name }) as HTMLButtonElement;
const riga = (over: Record<string, unknown> = {}) => ({
  id: "0b9d3f1e-5a44-4c1e-9c57-1f2e3d4c5b6a", title: "Le Chiuse", description: null, discipline: "run", starts_at: tra(10), date_tbd: false, city_id: null, location: null, meeting_point: null,
  format: "classic", distance_m: 5000, lap_m: null, laps: null, capacity: 60, min_participants: null, invite_only: false, price_cents: 0, signup_mode: "none", briefing: null, route_url: null,
  payment_url: null, registration_opens_at: null, registration_closes_at: null, event_waves: [], status: "draft", signup_open: false, ...over,
}) as unknown as AdminEvent;

beforeEach(() => { azzeraDb(); azzeraRotta(); });

describe("modulo della gara · dislivello e tipo di percorso", () => {
  it("con le colonne: si leggono, si cambiano e si mandano al database solo se cambiate", async () => {
    mostraPagina(<EventForm event={riga({ elevation_m: 20, terrain: "piatto" })} onSaved={() => {}} />);
    expect((screen.getByLabelText(/Dislivello \(m\)/) as HTMLInputElement).value).toBe("20");
    expect(screen.getByRole("button", { name: "Piatto" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.change(screen.getByLabelText(/Dislivello \(m\)/), { target: { value: "0" } });
    fireEvent.click(screen.getByRole("button", { name: "Ondulato" }));
    fireEvent.click(pulsante("Salva modifiche"));
    await waitFor(() => expect(scritture("events")).toHaveLength(1));
    const v = scritture("events")[0]!.valori as Record<string, unknown>;
    expect(v["elevation_m"]).toBe(0);
    expect(v["terrain"]).toBe("ondulato");
    cleanup();
  });
  it("senza cambiare niente le colonne non partono; un valore fuori misura blocca il salvataggio", async () => {
    mostraPagina(<EventForm event={riga({ elevation_m: null, terrain: null })} onSaved={() => {}} />);
    fireEvent.change(screen.getByLabelText(/Titolo/), { target: { value: "Le Chiuse 2" } });
    fireEvent.change(screen.getByLabelText(/Dislivello \(m\)/), { target: { value: "9001" } });
    expect(pulsante(/Dislivello/)).toBeDisabled();
    fireEvent.change(screen.getByLabelText(/Dislivello \(m\)/), { target: { value: "" } });
    fireEvent.click(pulsante("Salva modifiche"));
    await waitFor(() => expect(scritture("events")).toHaveLength(1));
    const v = scritture("events")[0]!.valori as Record<string, unknown>;
    expect("elevation_m" in v).toBe(false);
    expect("terrain" in v).toBe(false);
    cleanup();
  });
  it("prima dello script (la riga non ha le colonne) i campi non ci sono", () => {
    mostraPagina(<EventForm event={riga()} onSaved={() => {}} />);
    expect(screen.queryByLabelText(/Dislivello \(m\)/)).toBeNull();
    cleanup();
  });
});

describe("iscritti · Pagato e Rating", () => {
  const iscritti = [
    { user_id: "u1", email: "a@x.it", username: "elenab", bib_number: 236, first_name: null, last_name: null, emergency_contact_name: null, emergency_contact_phone: null, league: null, status: "confirmed", source: "app", created_at: "2026-12-05T10:00:00Z", checked_in_at: null },
    { user_id: "u2", email: "b@x.it", username: "marcot", bib_number: 204, first_name: null, last_name: null, emergency_contact_name: null, emergency_contact_phone: null, league: null, status: "pending_payment", source: "app", created_at: "2026-12-05T11:00:00Z", checked_in_at: null },
  ];
  const pag = (user_id: string, status: string) => ({ id: `p-${user_id}`, registration_id: `r-${user_id}`, event_id: "e", event_title: "x", user_id, username: null, bib_number: null, email: null, amount_cents: 1000, refunded_cents: 0, status, method_label: null, registration_status: "confirmed", created_at: "2026-12-05T10:00:00Z", updated_at: "2026-12-05T10:00:00Z" });
  it("mostra il rating dello sport della gara e se ha pagato", async () => {
    quandoRpc("admin_list_registrations", iscritti);
    quandoRpc("admin_list_payments", [pag("u1", "paid"), pag("u2", "pending")]);
    quandoRpc("admin_event_ratings", [{ user_id: "u1", run_rating: 412, bike_rating: 388 }, { user_id: "u2", run_rating: null, bike_rating: 300 }]);
    mostraPagina(<EventRoster event={riga({ signup_mode: "register", price_cents: 1000, status: "published" })} />);
    expect(await screen.findByRole("columnheader", { name: "Rating" })).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: "Pagato" })).toBeTruthy();
    expect(await screen.findByText("412")).toBeTruthy();
    expect(screen.queryByText("388")).toBeNull();
    expect((await screen.findAllByText("Pagato")).length).toBeGreaterThan(1);
    expect(screen.getAllByText("Da pagare").length).toBeGreaterThan(0);
    cleanup();
  });
  it("prima dello script la colonna Rating non c'è e il resto funziona", async () => {
    quandoRpc("admin_list_registrations", iscritti);
    quandoRpc("admin_list_payments", []);
    mostraPagina(<EventRoster event={riga({ signup_mode: "register", price_cents: 1000, status: "published" })} />);
    expect(await screen.findByText("elenab")).toBeTruthy();
    expect(screen.queryByRole("columnheader", { name: "Rating" })).toBeNull();
    cleanup();
  });
});
