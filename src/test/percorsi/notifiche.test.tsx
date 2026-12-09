import type { ComponentType } from "react";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NotificationsScreen, type NotifPrefs } from "@/components/app/Settings";
import { InboxScreen } from "@/components/app/Stats";
import { StageNoticeScreen } from "@/components/app/StageNotice";
import { accountService } from "@/lib/app/account";
import { Route } from "@/routes/_authenticated/app.inbox";
import { mostraPagina } from "@/test/aiuti";
import { azzeraDb, chiamate, erroreDb, funzioniChiamate, quandoRpc, tabella } from "@/test/dbFinto";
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
    expect(screen.getByRole("link", { name: /Si è liberato un posto in Night 10K: hai fino a 12 ore/ }).getAttribute("href")).toBe(`/app/events/${GARA}`);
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

  it("«lobby aperta» e «nuova gara» (script 37): testo, gara e strada giusta; senza la gara portano all'elenco", () => {
    mostraPagina(<InboxScreen items={[avviso("n1", "lobby_open", { event_id: GARA, event_title: "Night 10K", unread: true }), avviso("n2", "new_race", { event_id: GARA, event_title: "Night 10K" }),
      avviso("n3", "new_race")]} />);
    expect(screen.getByRole("link", { name: /La lobby di Night 10K è aperta/ }).getAttribute("href")).toBe(`/app/events/${GARA}`);
    expect(screen.getByRole("link", { name: /Nuova gara: Night 10K\. Iscrizioni aperte/ }).getAttribute("href")).toBe(`/app/events/${GARA}`);
    expect(screen.getByRole("link", { name: /Nuova gara: iscrizioni aperte/ }).getAttribute("href")).toBe("/app/events");
  });

  it("nessun avviso: «Ancora niente» con il testo di Figma e la strada per trovare una gara", async () => {
    quandoRpc("my_notifications", []);
    quandoRpc("my_event_messages", []);
    mostraPagina(<Campanella />);
    expect(await screen.findByRole("heading", { name: "Ancora niente" })).toBeTruthy();
    expect(screen.getByText("Qui trovi aperture delle lobby, risultati e promozioni.")).toBeTruthy();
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
    expect(screen.getByRole("link", { name: /Si è liberato un posto in una gara: hai fino a 12 ore/ }).getAttribute("href")).toBe("/app/races");
  });
});

describe("impostazioni · notifiche", () => {
  const scelte: NotifPrefs = { new_events: true, new_races: true, lobby_opening: true, results: true, new_followers: true, rank_passes: false, friends_signup: false, weekly_summary: false, news_offers: false, chat_messages: false, club_posts: false };

  it("undici interruttori nell'ordine di Figma («Nuove gare» acceso in partenza, i sei nuovi spenti), e ogni tocco chiede di salvare tutta la scelta", () => {
    const cambia = vi.fn();
    mostraPagina(<NotificationsScreen prefs={scelte} error={false} onChange={cambia} />);
    // Nome e stato di ogni interruttore letti una volta sola: cercarli uno a uno per nome (dieci) è lento.
    const tutti = screen.getAllByRole("switch"), nomi = tutti.map((s) => s.closest("label")!.textContent);
    expect(nomi).toEqual(["Nuove gare del tuo livello", "Nuove gare", "Apertura lobby e promemoria gare", "Messaggi in chat", "Risultati e rating",
      "Nuovi follower", "Novità e offerte PEAQ", "Post e richieste del club", "Sorpassi in classifica", "Amici iscritti a una gara", "Riepilogo del lunedì"]);
    const accesi = Object.fromEntries(tutti.map((s, i) => [nomi[i], s.getAttribute("aria-checked")]));
    for (const voce of ["Nuove gare del tuo livello", "Nuove gare", "Apertura lobby e promemoria gare", "Risultati e rating", "Nuovi follower"]) expect(accesi[voce]).toBe("true");    for (const voce of ["Sorpassi in classifica", "Amici iscritti a una gara", "Riepilogo del lunedì", "Novità e offerte PEAQ", "Messaggi in chat", "Post e richieste del club"]) expect(accesi[voce]).toBe("false");
    const tocca = (voce: string) => fireEvent.click(tutti[nomi.indexOf(voce)]!);
    tocca("Nuove gare");
    expect(cambia).toHaveBeenLastCalledWith({ ...scelte, new_races: false });
    tocca("Risultati e rating");
    expect(cambia).toHaveBeenLastCalledWith({ ...scelte, results: false });
    tocca("Riepilogo del lunedì");
    expect(cambia).toHaveBeenLastCalledWith({ ...scelte, weekly_summary: true });
    tocca("Messaggi in chat");
    expect(cambia).toHaveBeenLastCalledWith({ ...scelte, chat_messages: true });
  });

  it("la nota in fondo dice che gli interruttori valgono solo per il telefono: dentro l'app gli avvisi compaiono sempre (deciso il 9 dicembre)", () => {
    mostraPagina(<NotificationsScreen prefs={scelte} error={false} onChange={() => {}} />);
    expect(screen.getByText("Gli interruttori valgono solo per le notifiche sul telefono, che arriveranno con l'app per telefono. Dentro l'app gli avvisi compaiono sempre.")).toBeTruthy();
  });

  it("mentre salva gli interruttori sono fermi, e un errore si vede", () => {
    mostraPagina(<NotificationsScreen prefs={scelte} error saving onChange={() => {}} />);
    for (const s of screen.getAllByRole("switch")) expect(s).toBeDisabled();
    expect(screen.getByRole("alert")).toBeTruthy();
  });
});

describe("«Nuova Tappa» con XP, gara e premio (script 37)", () => {
  it("dice gli XP presi e la gara, e descrive il premio della Tappa", () => {
    mostraPagina(<StageNoticeScreen stage={3} level={3} xp={500} earned={252} race="Night 10K" onDone={() => {}} />);
    expect(screen.getByText("+252 XP da Night 10K")).toBeTruthy();
    expect(screen.getByText("Iscrizione anticipata di 24 h")).toBeTruthy();
    expect(screen.getByText("Ti iscrivi alle gare un giorno prima degli altri.")).toBeTruthy();
  });

  it("senza la gara dice solo gli XP; senza XP non dice niente; una Tappa senza premio non ha descrizione", () => {
    const { unmount } = mostraPagina(<StageNoticeScreen stage={4} level={4} xp={900} earned={100} onDone={() => {}} />);
    expect(screen.getByText("+100 XP")).toBeTruthy();
    expect(screen.queryByText("Sbloccato")).toBeNull();
    unmount();
    mostraPagina(<StageNoticeScreen stage={3} level={3} xp={500} onDone={() => {}} />);
    expect(screen.queryByText(/XP da/)).toBeNull();
  });

  it("legge XP e gara dall'avviso; prima dello script 37 (colonne assenti) legge solo la Tappa", async () => {
    tabella("notifications", [{ id: "s1", stage: 3, xp_gained: 252, event_id: GARA, kind: "new_stage", read_at: null }]);
    tabella("events", [{ id: GARA, title: "Night 10K" }]);
    expect(await accountService.stageNotice("io")).toEqual({ id: "s1", stage: 3, xp: 252, race: "Night 10K" });
    tabella("notifications", [{ id: "s2", stage: 2, kind: "new_stage", read_at: null }]);
    expect(await accountService.stageNotice("io")).toEqual({ id: "s2", stage: 2 });
  });
});
