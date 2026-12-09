import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ConfirmHost } from "@/components/admin/confirm";
import { EventRoster } from "@/components/admin/EventRoster";
import type { AdminEvent } from "@/lib/admin/extra";
import { mostraPagina, tra } from "@/test/aiuti";
import { azzeraDb, chiamate, quandoRpc } from "@/test/dbFinto";
import { azzeraRotta } from "@/test/routerFinto";

vi.mock("@/integrations/supabase/client", async () => ({ supabase: (await import("@/test/dbFinto")).supabase }));
vi.mock("@tanstack/react-router", async (vero) => (await import("@/test/routerFinto")).routerFinto(await vero()));
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }));

/**
 * «Iscritti» del pannello dopo il controllo del 9 dicembre:
 *  · P65 (deciso da Giovanni il 9 dicembre): «Togli dalla gara» anche per chi deve pagare, ha un posto offerto o è in
 *    lista d'attesa, sempre con la conferma; nel database serve lo script 44, e senza lo dice invece di tacere.
 *  · P09: «Rimetti in gara» chiede conferma e, nelle gare a pagamento, dice dov'è il pagamento dell'atleta.
 */
const ID = "0b9d3f1e-5a44-4c1e-9c57-1f2e3d4c5b6a";
const gara = (over: Record<string, unknown> = {}) => ({
  id: ID, title: "Night 10K", status: "published", discipline: "run", signup_mode: "register", signup_open: true, starts_at: tra(24 * 10), date_tbd: false,
  capacity: 60, price_cents: 1000, registration_opens_at: null, registration_closes_at: null, event_waves: [], ...over,
}) as unknown as AdminEvent;
const iscritto = (user_id: string, username: string, status: string) => ({
  user_id, username, status, email: `${username}@example.com`, bib_number: null, first_name: null, last_name: null, emergency_contact_name: null, emergency_contact_phone: null,
  league: "collina", source: "app", created_at: "2026-12-05T10:00:00Z", checked_in_at: null,
});
const pagamento = (user_id: string, status: string, registration_status: string) => ({
  id: `p-${user_id}`, registration_id: `r-${user_id}`, event_id: ID, event_title: "Night 10K", user_id, username: null, bib_number: null, email: null,
  amount_cents: 1000, refunded_cents: 0, status, method_label: null, registration_status, created_at: "2026-12-05T10:00:00Z", updated_at: "2026-12-05T10:00:00Z",
});
const riga = (nome: string) => within(screen.getByText(nome).closest("tr")!);
const finestra = () => screen.findByRole("alertdialog");
const testo = async () => (await finestra()).querySelector("p")!.textContent!;
const rispondi = async (nome: string) => fireEvent.click(within(await finestra()).getByRole("button", { name: nome }));
const mostra = (e = gara()) => mostraPagina(<><EventRoster event={e} /><ConfirmHost /></>);

let lista: ReturnType<typeof iscritto>[];
beforeEach(() => {
  azzeraDb(); azzeraRotta();
  lista = [iscritto("u1", "elenab", "confirmed"), iscritto("u2", "marcot", "pending_payment"), iscritto("u3", "giuliar", "offered"), iscritto("u4", "lucap", "waiting")];
  quandoRpc("admin_list_registrations", () => lista.map((r) => ({ ...r })));
  quandoRpc("admin_list_payments", []);
  quandoRpc("admin_event_ratings", []);
  // Il database aggiornato (script 44): toglie chiunque abbia un posto o sia in lista d'attesa.
  quandoRpc("admin_set_registration", ({ _user_id, _status }: Record<string, unknown>) => { lista = lista.map((r) => (r.user_id === _user_id ? { ...r, status: String(_status) } : r)); return null; });
});

describe("iscritti · «Togli dalla gara» per tutti quelli con un posto o in lista d'attesa (P65)", () => {
  it("il pulsante c'è anche per chi deve pagare, ha un posto offerto o aspetta; chiede conferma e dice che il posto passa al prossimo", async () => {
    mostra();
    await screen.findByText("lucap");
    for (const nome of ["elenab", "marcot", "giuliar", "lucap"]) expect(riga(nome).getByRole("button", { name: "Togli dalla gara" })).toBeTruthy();

    fireEvent.click(riga("marcot").getByRole("button", { name: "Togli dalla gara" }));
    expect(await testo()).toBe("Togliere marcot dalla gara? Non potrà più iscriversi da solo. Se aveva pagato, il pagamento passa «da rimborsare»; il suo posto passa al prossimo in lista d'attesa, se c'è.");
    await rispondi("Annulla");
    expect(chiamate("admin_set_registration")).toHaveLength(0);

    fireEvent.click(riga("giuliar").getByRole("button", { name: "Togli dalla gara" }));
    await rispondi("Conferma");
    await waitFor(() => expect(chiamate("admin_set_registration")).toEqual([{ _event_id: ID, _user_id: "u3", _status: "cancelled_by_admin" }]));
    expect(await screen.findByText("giuliar")).toBeTruthy();
    await waitFor(() => expect(riga("giuliar").getByRole("button", { name: "Rimetti in gara" })).toBeTruthy());
  });

  it("chi è in lista d'attesa: la domanda parla della lista, non del posto", async () => {
    mostra();
    await screen.findByText("lucap");
    fireEvent.click(riga("lucap").getByRole("button", { name: "Togli dalla gara" }));
    expect(await testo()).toBe("Togliere lucap dalla lista d'attesa? Non potrà più iscriversi da solo.");
    await rispondi("Conferma");
    await waitFor(() => expect(chiamate("admin_set_registration")).toEqual([{ _event_id: ID, _user_id: "u4", _status: "cancelled_by_admin" }]));
  });

  it("con il database di prima (senza lo script 44) non finge che abbia funzionato", async () => {
    quandoRpc("admin_set_registration", null);
    mostra();
    await screen.findByText("lucap");
    fireEvent.click(riga("lucap").getByRole("button", { name: "Togli dalla gara" }));
    await rispondi("Conferma");
    expect(await screen.findByText(/^Il database non l'ha tolto/)).toBeTruthy();
  });

  it("chi ha già un risultato non si toglie", async () => {
    lista = [iscritto("u1", "elenab", "finished"), iscritto("u2", "marcot", "cancelled_by_user")];
    mostra();
    await screen.findByText("marcot");
    expect(screen.queryByRole("button", { name: "Togli dalla gara" })).toBeNull();
  });
});

describe("iscritti · «Rimetti in gara» chiede conferma e dice dov'è il pagamento (P09)", () => {
  beforeEach(() => {
    lista = [iscritto("u1", "elenab", "cancelled_by_user"), iscritto("u2", "marcot", "cancelled_by_admin"), iscritto("u3", "giuliar", "cancelled_by_admin"), iscritto("u4", "lucap", "cancelled_by_user")];
    quandoRpc("admin_list_payments", [pagamento("u1", "to_refund", "cancelled_by_user"), pagamento("u2", "refunded", "cancelled_by_admin"), pagamento("u4", "paid", "cancelled_by_user")]);
  });

  it("pagamento «da rimborsare»: avvisa che resta così, e senza conferma non cambia niente", async () => {
    mostra();
    await screen.findByText("elenab");
    await waitFor(() => expect(riga("elenab").getByText("Da rimborsare")).toBeTruthy());
    fireEvent.click(riga("elenab").getByRole("button", { name: "Rimetti in gara" }));
    const domanda = await testo();
    expect(domanda).toContain("Rimettere elenab in gara? Torna tra i confermati, con la lega che aveva.");
    expect(domanda).toContain("il suo pagamento è «da rimborsare» e resta così anche se torna in gara. Se lo rimborsi, corre senza aver pagato");
    await rispondi("Annulla");
    expect(chiamate("admin_set_registration")).toHaveLength(0);
    fireEvent.click(riga("elenab").getByRole("button", { name: "Rimetti in gara" }));
    await rispondi("Rimetti in gara");
    await waitFor(() => expect(chiamate("admin_set_registration")).toEqual([{ _event_id: ID, _user_id: "u1", _status: "confirmed" }]));
  });

  it("già rimborsato, mai pagato, pagamento ancora valido: ognuno il suo testo", async () => {
    mostra();
    await screen.findByText("marcot");
    await waitFor(() => expect(riga("marcot").getByText("Rimborsato")).toBeTruthy());
    fireEvent.click(riga("marcot").getByRole("button", { name: "Rimetti in gara" }));
    expect(await testo()).toContain("è già stato rimborsato. Torna in gara senza pagare");
    await rispondi("Annulla");
    fireEvent.click(riga("giuliar").getByRole("button", { name: "Rimetti in gara" }));
    expect(await testo()).toContain("non ha un pagamento arrivato. Torna in gara senza pagare");
    await rispondi("Annulla");
    fireEvent.click(riga("lucap").getByRole("button", { name: "Rimetti in gara" }));
    expect(await testo()).toBe("Rimettere lucap in gara? Torna tra i confermati, con la lega che aveva.");
  });

  it("gara con la conferma gratuita: solo la domanda, senza parlare di pagamenti", async () => {
    mostra(gara({ signup_mode: "choose_league", price_cents: 0 }));
    await screen.findByText("elenab");
    fireEvent.click(riga("elenab").getByRole("button", { name: "Rimetti in gara" }));
    expect(await testo()).toBe("Rimettere elenab in gara? Torna tra i confermati, con la lega che aveva.");
  });
});
