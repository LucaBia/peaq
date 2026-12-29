import type { ComponentType } from "react";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ConfirmHost } from "@/components/admin/confirm";
import { Route } from "@/routes/_authenticated/admin.events_.$eventId";
import { mostraPagina, tra } from "@/test/aiuti";
import { azzeraDb, chiamate, quandoRpc, scritture, tabella } from "@/test/dbFinto";
import { azzeraRotta } from "@/test/routerFinto";

vi.mock("@/integrations/supabase/client", async () => ({ supabase: (await import("@/test/dbFinto")).supabase }));
// La pagina chiede di non uscire con modifiche non salvate (`useBlocker`), che vuole il router vero: qui non serve.
vi.mock("@tanstack/react-router", async (vero) => ({ ...(await import("@/test/routerFinto")).routerFinto(await vero()), useBlocker: () => undefined }));
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }));

/**
 * La pagina di una gara nel pannello, dopo il controllo del 9 dicembre.
 * «Annulla la gara» (P07 e P15): il database chiude tutte le iscrizioni, manda il messaggio a chi ha un posto e mette
 * i pagamenti arrivati «da rimborsare» (docs/sql/30), e niente di questo torna indietro. La domanda lo dice con i
 * numeri di adesso e, se qualcuno è coinvolto, chiede di scrivere il nome della gara.
 * La scheda Risultati (P47) rilegge presenze e ritiri ogni volta che si riapre.
 */
const Pagina = Route.options.component as ComponentType;
const ID = "0b9d3f1e-5a44-4c1e-9c57-1f2e3d4c5b6a";
const NOME = "Prova generale · staffetta pilota";
const gara = (over: Record<string, unknown> = {}) => ({
  id: ID, title: NOME, status: "published", discipline: "run", format: "relay", signup_mode: "choose_league", signup_open: true, starts_at: tra(48), date_tbd: false,
  capacity: 25, price_cents: 0, invite_only: true, location: "Le Chiuse", updated_at: "2026-12-09T10:00:00Z", event_waves: [{ number: 1, leagues: ["collina"], starts_at: tra(48) }], ...over,
});
const iscritto = (i: number, status: string) => ({ user_id: `u${i}`, username: `atleta${i}`, email: `a${i}@example.com`, status, league: "collina", source: "app", created_at: "2026-12-05T10:00:00Z" });
const finestra = () => screen.findByRole("alertdialog");
const testo = async () => (await finestra()).querySelector("p")!.textContent!;
const mostra = () => mostraPagina(<><Pagina /><ConfirmHost /></>);
const annullamenti = () => scritture("events").filter((s) => (s.valori as { status?: string }).status === "cancelled");

beforeEach(() => {
  azzeraDb(); azzeraRotta({ params: { eventId: ID } });
  tabella("events", [gara()]);
  tabella("results", []);
  quandoRpc("admin_list_payments", []);
});

describe("admin · annullare una gara", () => {
  it("gara pilota con 25 iscritti: dice chi viene avvisato e che non si torna indietro; il pulsante si accende solo con il nome della gara", async () => {
    quandoRpc("admin_list_registrations", [...Array.from({ length: 25 }, (_, i) => iscritto(i, "confirmed")), iscritto(30, "cancelled_by_user")]);
    mostra();
    fireEvent.click(await screen.findByRole("button", { name: "Annulla la gara" }));
    const domanda = await testo();
    expect(domanda).toContain(`Annullare «${NOME}»? Sparisce dalle gare dell'app e quello che succede agli iscritti non si può disfare.`);
    expect(domanda).toContain("Persone avvisate: 25.");
    expect(domanda).toContain("Le iscrizioni chiuse non tornano, neanche riportando la gara in bozza.");
    expect(domanda).toContain("«Ritira dall'app»");
    // Il vecchio testo diceva il contrario.
    expect(domanda).not.toContain("non vengono avvisati");
    expect(domanda).not.toContain("lista d'attesa:");

    const dialogo = within(await finestra());
    const campo = dialogo.getByLabelText(`Per confermare scrivi il nome della gara: «${NOME}»`);
    expect(document.activeElement).toBe(campo);
    expect(dialogo.getByRole("button", { name: "Scrivi il nome della gara" })).toBeDisabled();
    fireEvent.change(campo, { target: { value: "Prova generale" } });
    expect(dialogo.getByRole("button", { name: "Scrivi il nome della gara" })).toBeDisabled();
    fireEvent.change(campo, { target: { value: "prova generale staffetta pilota" } });
    fireEvent.click(dialogo.getByRole("button", { name: "Annulla la gara" }));
    await waitFor(() => expect(annullamenti()).toHaveLength(1));
  });

  it("«Non annullare» non tocca niente", async () => {
    quandoRpc("admin_list_registrations", [iscritto(1, "confirmed")]);
    mostra();
    fireEvent.click(await screen.findByRole("button", { name: "Annulla la gara" }));
    fireEvent.click(within(await finestra()).getByRole("button", { name: "Non annullare" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(annullamenti()).toHaveLength(0);
  });

  it("gara a pagamento: conta anche la lista d'attesa e i pagamenti che passano «da rimborsare»", async () => {
    tabella("events", [gara({ signup_mode: "register", price_cents: 1000, invite_only: false })]);
    quandoRpc("admin_list_registrations", [iscritto(1, "confirmed"), iscritto(2, "pending_payment"), iscritto(3, "offered"), iscritto(4, "waiting"), iscritto(5, "waiting")]);
    quandoRpc("admin_list_payments", [{ status: "paid", registration_status: "confirmed" }, { status: "pending", registration_status: "pending_payment" }, { status: "to_refund", registration_status: "cancelled_by_user" }]);
    mostra();
    fireEvent.click(await screen.findByRole("button", { name: "Annulla la gara" }));
    const domanda = await testo();
    expect(domanda).toContain("Persone avvisate: 3.");
    expect(domanda).toContain("Si chiude anche la lista d'attesa, senza messaggio. In lista d'attesa: 2.");
    expect(domanda).toContain("I pagamenti arrivati passano a «da rimborsare»: il rimborso lo fai tu da «Pagamenti». Pagamenti: 1.");
  });

  it("senza nessun iscritto basta confermare; se gli iscritti non si leggono lo dice e chiede il nome", async () => {
    quandoRpc("admin_list_registrations", [iscritto(1, "cancelled_by_user")]);
    mostra();
    fireEvent.click(await screen.findByRole("button", { name: "Annulla la gara" }));
    expect(await testo()).toContain("Nessuno ha un posto: nessuno riceve il messaggio.");
    const dialogo = within(await finestra());
    expect(dialogo.queryByRole("textbox")).toBeNull();
    fireEvent.click(dialogo.getByRole("button", { name: "Annulla la gara" }));
    await waitFor(() => expect(annullamenti()).toHaveLength(1));
  });

  it("se gli iscritti non si possono contare lo dice, e il nome serve lo stesso", async () => {
    // Nessuna risposta per admin_list_registrations: il database finto dà un errore.
    mostra();
    fireEvent.click(await screen.findByRole("button", { name: "Annulla la gara" }));
    expect(await testo()).toContain("Non siamo riusciti a contare gli iscritti.");
    expect(within(await finestra()).getByRole("button", { name: "Scrivi il nome della gara" })).toBeDisabled();
  });

  it("«Riporta in bozza» su una gara annullata chiede conferma e dice che le iscrizioni non tornano", async () => {
    tabella("events", [gara({ status: "cancelled", signup_open: false })]);
    quandoRpc("admin_list_registrations", [iscritto(1, "cancelled_event")]);
    mostra();
    expect(await screen.findByText(/Gara annullata: nell'app non si vede e le sue iscrizioni sono chiuse/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Riporta in bozza" }));
    expect(await testo()).toContain("Le iscrizioni chiuse dall'annullamento non tornano: per rimettere un atleta in gara usa «Iscritti» › «Rimetti in gara» sulla sua riga.");
    expect(scritture("events")).toHaveLength(0);
    fireEvent.click(within(await finestra()).getByRole("button", { name: "Conferma" }));
    await waitFor(() => expect(scritture("events").map((s) => (s.valori as { status?: string }).status)).toEqual(["draft"]));
  });
});

describe("admin · la scheda Risultati si rilegge quando si riapre (P47)", () => {
  it("dopo il check-in o un ritiro nel «Giorno di gara», tornando sui Risultati presenze e ritiri sono letti di nuovo", async () => {
    quandoRpc("admin_list_registrations", []);
    quandoRpc("admin_results", []);
    quandoRpc("admin_results_history", { published: false, published_at: null, athletes: 0, blocked_athletes: 0, blocking: [], history: [] });
    quandoRpc("admin_withdrawals", []);
    mostra();
    const scheda = async (nome: string) => fireEvent.click(await screen.findByRole("button", { name: nome }));
    await scheda("Risultati");
    await waitFor(() => expect(chiamate("admin_results")).toHaveLength(1));
    await waitFor(() => expect(chiamate("admin_withdrawals").length).toBeGreaterThan(0));
    const ritiri = chiamate("admin_withdrawals").length;
    await scheda("Giorno di gara");
    await scheda("Risultati");
    await waitFor(() => expect(chiamate("admin_results")).toHaveLength(2));
    await waitFor(() => expect(chiamate("admin_withdrawals").length).toBeGreaterThan(ritiri));
  });
});

describe("admin · panoramica: «Cosa succede da solo» (P15)", () => {
  it("il messaggio di gara annullata e l'avviso «lobby aperta» partono da soli; il testo non dice più il contrario", async () => {
    quandoRpc("admin_list_registrations", []);
    mostra();
    expect(await screen.findByText(/^Succede da solo anche: .*se la gara viene annullata, chi ha un posto riceve subito un messaggio nell'app/)).toBeTruthy();
    expect(screen.getByText("Apre la lobby: chi ha un posto confermato riceve un avviso nell'app")).toBeTruthy();
    expect(screen.getByText("Non succede da solo: aprire conferme o iscrizioni, controllare il minimo di partecipanti, pubblicare i risultati.")).toBeTruthy();
    expect(screen.queryByText(/avvisare gli iscritti se la gara viene annullata/)).toBeNull();
  });
});
