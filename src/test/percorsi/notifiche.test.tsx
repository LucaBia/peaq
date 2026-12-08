import type { ComponentType } from "react";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NotificationsScreen, type NotifPrefs } from "@/components/app/Settings";
import { InboxScreen } from "@/components/app/Stats";
import { Route } from "@/routes/_authenticated/app.inbox";
import { mostraPagina } from "@/test/aiuti";
import { azzeraDb, chiamate, erroreDb, funzioniChiamate, quandoRpc } from "@/test/dbFinto";
import { azzeraRotta } from "@/test/routerFinto";

vi.mock("@/integrations/supabase/client", async () => ({ supabase: (await import("@/test/dbFinto")).supabase }));
vi.mock("@tanstack/react-router", async (vero) => (await import("@/test/routerFinto")).routerFinto(await vero()));

/**
 * Notifiche: la campanella (routes/_authenticated/app.inbox.tsx con InboxScreen di Stats.tsx), compreso il messaggio
 * di PEAQ agli iscritti di una gara (`event_message`), e gli interruttori in Impostazioni › Notifiche.
 */
const Campanella = Route.options.component as ComponentType;
const GARA = "0b9d3f1e-5a44-4c1e-9c57-1f2e3d4c5b6a";
const avviso = (id: string, kind: string, over: Record<string, unknown> = {}) =>
  ({ id, kind, actor_id: null, actor_username: null, event_id: null, event_title: null, unread: false, created_at: "2026-12-06T09:00:00Z", ...over });

beforeEach(() => { azzeraDb(); azzeraRotta(); });

describe("campanella", () => {
  it("ogni tipo di avviso ha il suo testo e porta alla pagina giusta; aprirla le segna come lette", async () => {
    quandoRpc("my_notifications", [
      avviso("n1", "event_message", { event_id: GARA, event_title: "Night 10K", unread: true }),
      avviso("n2", "race_result", { event_id: GARA, event_title: "Night 10K" }),
      avviso("n3", "waitlist_offer", { event_id: GARA, event_title: "Night 10K" }),
      avviso("n4", "new_stage"),
      avviso("n5", "new_follower", { actor_id: "u2", actor_username: "marcot" }),
      // Un tipo che questa versione dell'app non conosce non deve comparire come qualcos'altro.
      avviso("n6", "club_post", { event_title: "Whyrun Milano" }),
    ]);
    quandoRpc("my_event_messages", [{ id: "n1", body: "Ritrovo spostato all'Arco della Pace.\nPortate una luce." }]);
    quandoRpc("mark_notifications_read", null);
    mostraPagina(<Campanella />);

    const messaggio = await screen.findByRole("link", { name: /Messaggio da PEAQ · Night 10K/ });
    expect(messaggio.textContent).toContain("Ritrovo spostato all'Arco della Pace.\nPortate una luce.");
    expect(messaggio.textContent).toContain("Non letta");
    expect(messaggio.getAttribute("href")).toBe(`/app/events/${GARA}`);
    expect(screen.getByRole("link", { name: /Risultati pubblicati: Night 10K/ }).getAttribute("href")).toBe(`/app/events/${GARA}/result`);
    expect(screen.getByRole("link", { name: /Si è liberato un posto in Night 10K: hai 12 ore/ }).getAttribute("href")).toBe(`/app/events/${GARA}`);
    expect(screen.getByRole("link", { name: /Hai raggiunto una nuova Tappa/ }).getAttribute("href")).toBe("/app/stage");
    expect(screen.getByRole("link", { name: /marcot ha iniziato a seguirti/ }).getAttribute("href")).toBe("/app/athletes/u2");
    expect(screen.getAllByRole("listitem")).toHaveLength(5);
    expect(screen.queryByText(/Whyrun Milano/)).toBeNull();
    await waitFor(() => expect(chiamate("mark_notifications_read")).toHaveLength(1));
  });

  it("senza il testo (database non ancora aggiornato) il messaggio di PEAQ non compare vuoto: il resto si legge lo stesso", async () => {
    quandoRpc("my_notifications", [avviso("n1", "event_message", { event_id: GARA, event_title: "Night 10K" }), avviso("n2", "race_result", { event_id: GARA, event_title: "Night 10K" })]);
    quandoRpc("my_event_messages", erroreDb("function my_event_messages() does not exist"));
    mostraPagina(<Campanella />);
    expect(await screen.findByRole("link", { name: /Risultati pubblicati: Night 10K/ })).toBeTruthy();
    expect(screen.queryByText(/Messaggio da PEAQ/)).toBeNull();
    // Niente di non letto: non c'è niente da segnare.
    expect(funzioniChiamate()).not.toContain("mark_notifications_read");
  });

  it("nessun avviso: «Ancora niente» e la strada per trovare una gara", async () => {
    quandoRpc("my_notifications", []);
    quandoRpc("my_event_messages", []);
    mostraPagina(<Campanella />);
    expect(await screen.findByRole("heading", { name: "Ancora niente" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Trova una gara" }).getAttribute("href")).toBe("/app/events");
  });

  it("se non si riesce a leggere non dice «Ancora niente»: dice l'errore e offre di riprovare", async () => {
    quandoRpc("my_notifications", erroreDb("Failed to fetch"));
    quandoRpc("my_event_messages", []);
    mostraPagina(<Campanella />);
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.queryByText("Ancora niente")).toBeNull();
    quandoRpc("my_notifications", [avviso("n4", "new_stage")]);
    fireEvent.click(screen.getByRole("button", { name: "Riprova" }));
    expect(await screen.findByRole("link", { name: /Hai raggiunto una nuova Tappa/ })).toBeTruthy();
  });

  it("un avviso senza la sua gara (cancellata) resta leggibile e porta a «Le mie gare»", () => {
    mostraPagina(<InboxScreen items={[avviso("n1", "event_message", { body: "Grazie a tutti." }), avviso("n2", "race_result"), avviso("n3", "waitlist_offer")]} />);
    expect(screen.getByText("Messaggio da PEAQ").closest("a")).toBeNull();
    expect(screen.getByText("Grazie a tutti.")).toBeTruthy();
    expect(screen.getByRole("link", { name: /^Risultati pubblicati/ }).getAttribute("href")).toBe("/app/races");
    expect(screen.getByRole("link", { name: /Si è liberato un posto in una gara: hai 12 ore/ }).getAttribute("href")).toBe("/app/races");
  });
});

describe("impostazioni · notifiche", () => {
  const scelte: NotifPrefs = { new_events: true, lobby_opening: true, results: true, new_followers: true, rank_passes: false, friends_signup: false, weekly_summary: false, news_offers: false };

  it("otto interruttori: i quattro nuovi partono spenti, e ogni tocco chiede di salvare tutta la scelta", () => {
    const cambia = vi.fn();
    mostraPagina(<NotificationsScreen prefs={scelte} error={false} onChange={cambia} />);
    const acceso = (name: string) => screen.getByRole("switch", { name }).getAttribute("aria-checked");
    expect(screen.getAllByRole("switch")).toHaveLength(8);
    for (const voce of ["Nuove gare", "Apertura della lobby", "Risultati disponibili", "Nuovi follower"]) expect(acceso(voce)).toBe("true");
    for (const voce of ["Sorpassi in classifica", "Amici iscritti a una gara", "Riepilogo del lunedì", "Novità e offerte PEAQ"]) expect(acceso(voce)).toBe("false");
    fireEvent.click(screen.getByRole("switch", { name: "Risultati disponibili" }));
    expect(cambia).toHaveBeenLastCalledWith({ ...scelte, results: false });
    fireEvent.click(screen.getByRole("switch", { name: "Riepilogo del lunedì" }));
    expect(cambia).toHaveBeenLastCalledWith({ ...scelte, weekly_summary: true });
  });

  it("mentre salva gli interruttori sono fermi, e un errore si vede", () => {
    mostraPagina(<NotificationsScreen prefs={scelte} error saving onChange={() => {}} />);
    for (const s of screen.getAllByRole("switch")) expect(s).toBeDisabled();
    expect(screen.getByRole("alert")).toBeTruthy();
  });
});
