import type { ComponentType } from "react";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { RaceRankingScreen } from "@/components/app/RaceRanking";
import { toRaceClub, toRaceGroups, type RankingRowDb } from "@/lib/app/results";
import { Route as RottaClub } from "@/routes/_authenticated/app.clubs_.$clubId";
import { Route as RottaGestisci } from "@/routes/_authenticated/app.clubs_.$clubId_.manage";
import { Route as RottaNuova } from "@/routes/_authenticated/app.clubs_.$clubId_.outings.new";
import { Route as RottaUscita } from "@/routes/_authenticated/app.clubs_.$clubId_.outings.$outingId";
import { gara, mostra, mostraPagina } from "@/test/aiuti";
import { azzeraDb, chiamate, erroreDb, quandoRpc } from "@/test/dbFinto";
import { azzeraRotta, rotta } from "@/test/routerFinto";

vi.mock("@/integrations/supabase/client", async () => ({ supabase: (await import("@/test/dbFinto")).supabase }));
vi.mock("@tanstack/react-router", async (vero) => (await import("@/test/routerFinto")).routerFinto(await vero()));

/**
 * Uscite di club (Figma G14, G15), «prossima gara insieme» in bacheca (G3) e «Il mio club» nella classifica della gara
 * (E3), sul database finto. Regole: solo i membri vedono le uscite, capitano e vice le creano e le annullano, niente
 * rating; nella classifica del club mai i tempi e ognuno con il posto della sua partenza.
 */
const Club = RottaClub.options.component as ComponentType, Nuova = RottaNuova.options.component as ComponentType;
const Uscita = RottaUscita.options.component as ComponentType, Gestisci = RottaGestisci.options.component as ComponentType;
const pulsante = (name: string | RegExp) => screen.getByRole("button", { name }) as HTMLButtonElement;
const scheda = (over: Record<string, unknown> = {}) => ({
  id: "k1", name: "Whyrun Milano", slug: "whyrun-milano", color: "blue", sport: "run", entry_mode: "open", status: "active", city: "Milano", discipline: "run", my_role: "member",
  members: 18, best: 3066, finishes: 14, score: 3206, rank: 3, ranked_clubs: 24, min_members: 3, finish_points: 10, best_ratings: 5, above: null, my_place: 2,
  board_open: true, invite_code: null, pending_requests: null, whatsapp_url: null, ...over,
});
const tra = (giorni: number) => new Date(Date.now() + giorni * 86_400_000).toISOString();
const uscita = (over: Record<string, unknown> = {}) =>
  ({ id: "o1", title: "Corsa di gruppo", starts_at: tra(2), meeting_point: "Parco Sempione", details: "8 km", sport: "run", route_url: null, status: "scheduled", going: 4, me_going: false, can_manage: false, ...over });

beforeEach(() => {
  azzeraDb(); azzeraRotta({ params: { clubId: "k1", outingId: "o1" } });
  quandoRpc("my_club", [{ club_id: "k1", name: "Whyrun Milano", slug: "whyrun-milano", color: "blue", sport: "run", role: "member", status: "active", members: 18 }]);
  quandoRpc("club_member_ranking", []);
  quandoRpc("club_board", []);
});

describe("uscite · in bacheca", () => {
  it("un membro vede la prossima gara insieme e la prossima uscita, e dice «Partecipo»", async () => {
    quandoRpc("club_detail", scheda());
    quandoRpc("club_next_race", { event_id: "e1", title: "Night 10K", starts_at: tra(5), members: 5, me_in: true });
    quandoRpc("club_outing_list", [uscita(), uscita({ id: "o2", title: "Uscita annullata", status: "cancelled" })]);
    quandoRpc("set_outing_going", null);
    mostraPagina(<Club />);

    expect(await screen.findByText("Night 10K")).toBeTruthy();
    expect(screen.getByText(/5 membri iscritti/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Ci sei: Night 10K" }).getAttribute("href")).toBe("/app/events/e1");
    expect(screen.getByText("Prossima uscita · solo soci")).toBeTruthy();
    // In bacheca resta solo la prossima uscita (docs/sql/52): le altre, e quella annullata, sono nella scheda «Eventi».
    expect(screen.queryByText("Nuova uscita")).toBeNull();
    expect(screen.queryByText("Uscita annullata")).toBeNull();
    expect(screen.queryByText("Annullata")).toBeNull();
    fireEvent.click(pulsante("Partecipo: Corsa di gruppo"));
    await waitFor(() => expect(chiamate("set_outing_going")).toEqual([{ _outing_id: "o1", _going: true }]));
    // Il rimando alla scheda Eventi; la bacheca non la legge finché non si apre.
    expect(chiamate("club_events")).toEqual([]);
    fireEvent.click(pulsante("Tutti gli eventi"));
    expect(rotta.navigazioni).toEqual([{ to: "/app/clubs/$clubId", params: { clubId: "k1" }, search: { tab: "events" }, replace: true }]);
  });

  it("in bacheca la prossima uscita è la prima ancora in programma, non una annullata", async () => {
    quandoRpc("club_detail", scheda());
    quandoRpc("club_next_race", null);
    quandoRpc("club_outing_list", [uscita({ id: "o0", title: "Saltata", status: "cancelled", starts_at: tra(1) }), uscita()]);
    mostraPagina(<Club />);
    expect(await screen.findByText("Corsa di gruppo")).toBeTruthy();
    expect(screen.queryByText("Saltata")).toBeNull();
  });

  it("il capitano senza uscite: la bacheca non dice niente, la scheda Eventi ha «Nuova uscita»", async () => {
    quandoRpc("club_detail", scheda({ my_role: "captain", invite_code: "abcdef0123", pending_requests: 0 }));
    quandoRpc("club_next_race", null);
    quandoRpc("club_outing_list", []);
    quandoRpc("club_events", { member: true, can_create: true, upcoming: [], past: [] });
    mostraPagina(<Club />);
    // «Scrivi» e «Nuova uscita» sono tra le azioni rapide in cima (10 dicembre): la bacheca non ha più la riga «Scrivi al tuo club…».
    expect((await screen.findByRole("link", { name: "Scrivi" })).getAttribute("href")).toBe("/app/clubs/k1/post");
    expect(screen.queryByText("Nessuna uscita in programma")).toBeNull();
    cleanup();
    rotta.search = { tab: "events" };
    mostraPagina(<Club />);
    expect(await screen.findByText("Nessuna uscita in programma")).toBeTruthy();
    expect(screen.getByText("Organizza un'uscita: partecipano solo i membri e non vale per il rating.")).toBeTruthy();
    // Due strade per la stessa pagina: l'azione rapida in cima e il pulsante della scheda Eventi.
    expect(screen.getAllByRole("link", { name: /Nuova uscita/ }).map((a) => a.getAttribute("href"))).toEqual(["/app/clubs/k1/outings/new", "/app/clubs/k1/outings/new"]);
  });

  it("senza il blocco 26 nel database la bacheca si apre lo stesso, senza uscite", async () => {
    quandoRpc("club_detail", scheda());
    quandoRpc("club_board", [{ id: "p1", author_id: "u1", author_username: "elisab", author_role: "captain", body: "Ci vediamo giovedì.", pinned: false, created_at: tra(-1), can_delete: false }]);
    mostraPagina(<Club />);
    expect(await screen.findByText("Ci vediamo giovedì.")).toBeTruthy();
    expect(screen.queryByText("Prossima uscita · solo soci")).toBeNull();
    expect(screen.queryByText("Prossima gara insieme")).toBeNull();
  });

  it("chi visita un club aperto vede la prossima gara insieme ma non le uscite (non le chiede neanche)", async () => {
    quandoRpc("club_detail", scheda({ my_role: null }));
    quandoRpc("my_club", []);
    quandoRpc("club_next_race", { event_id: "e1", title: "Night 10K", starts_at: tra(5), members: 14, me_in: false });
    mostraPagina(<Club />);
    expect(await screen.findByRole("link", { name: "Vedi: Night 10K" })).toBeTruthy();
    expect(chiamate("club_outing_list")).toEqual([]);
  });
});

describe("uscite · la scheda Eventi (docs/sql/52)", () => {
  const evento = (over: Record<string, unknown> = {}) => uscita({ route_url: "https://www.komoot.com/tour/123456", ...over });
  const passata = (n: number, over: Record<string, unknown> = {}) => uscita({ id: `p${n}`, title: `Lungo numero ${n}`, starts_at: tra(-n), details: null, ...over });
  beforeEach(() => { rotta.search = { tab: "events" }; quandoRpc("club_next_race", null); });

  it("un membro: le uscite in programma con «Partecipo», e sotto quelle passate che portano alla loro pagina", async () => {
    quandoRpc("club_detail", scheda());
    quandoRpc("club_outing_list", [uscita()]);
    quandoRpc("club_events", { member: true, can_create: false, upcoming: [evento(), evento({ id: "o2", title: "Uscita annullata", status: "cancelled" })], past: [passata(1), passata(2, { status: "cancelled" })] });
    quandoRpc("set_outing_going", null);
    mostraPagina(<Club />);

    expect(await screen.findByText("In programma")).toBeTruthy();
    expect(chiamate("club_events")[0]).toEqual({ _club_id: "k1" });
    expect(screen.getAllByText(/Parco Sempione/).length).toBeGreaterThan(0);
    // Un membro non crea uscite; quella annullata resta, senza pulsante.
    expect(screen.queryByRole("link", { name: /Nuova uscita/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Uscita annullata/ })).toBeNull();
    expect(screen.getAllByText("Annullata")).toHaveLength(2);
    expect(screen.getByText("Passate")).toBeTruthy();
    expect(screen.getByRole("link", { name: /Lungo numero 1/ }).getAttribute("href")).toBe("/app/clubs/k1/outings/p1");
    expect(screen.queryByText("Entra nel club per partecipare")).toBeNull();
    fireEvent.click(pulsante("Partecipo: Corsa di gruppo"));
    await waitFor(() => expect(chiamate("set_outing_going")).toEqual([{ _outing_id: "o1", _going: true }]));
  });

  it("chi non è membro: titolo, data, sport, dettagli e percorso; mai il ritrovo né «Partecipo», e «Entra nel club per partecipare»", async () => {
    quandoRpc("club_detail", scheda({ my_role: null, entry_mode: "request", board_open: false }));
    quandoRpc("my_club", []);
    // Il database non manda ritrovo, numero dei partecipanti e «ci sono» a chi non è membro.
    quandoRpc("club_events", { member: false, can_create: false,
      upcoming: [evento({ meeting_point: null, going: null }), evento({ id: "o2", title: "Uscita annullata", status: "cancelled", meeting_point: null, going: null, route_url: null, details: null })],
      past: [passata(3, { meeting_point: null, going: null, details: "21 km" })] });
    mostraPagina(<Club />);

    expect(await screen.findByRole("heading", { name: "Corsa di gruppo" })).toBeTruthy();
    expect(screen.getByText("8 km")).toBeTruthy();
    expect(screen.getAllByText(/· Corsa$/).length).toBeGreaterThan(0);
    const percorso = screen.getByRole("link", { name: "Apri il percorso su Komoot: Corsa di gruppo" });
    expect(percorso.getAttribute("href")).toContain("komoot.com");
    expect(percorso.getAttribute("rel")).toBe("noopener noreferrer");
    // Una riga al posto del pulsante, solo sull'uscita ancora in programma.
    expect(screen.getAllByText("Entra nel club per partecipare")).toHaveLength(1);
    expect(screen.queryByRole("button", { name: /Partecipo|Ci sei/ })).toBeNull();
    expect(document.body.textContent).not.toContain("Parco Sempione");
    // Nessun rimando alla pagina dell'uscita (è solo per i membri) e nessuna lettura riservata ai membri.
    expect(document.querySelector('a[href*="/outings/"]')).toBeNull();
    expect(screen.getByText(/Lungo numero 3/).closest("a")).toBeNull();
    expect(screen.getByText(/21 km/)).toBeTruthy();
    expect(screen.getByText("Ritrovo e partecipanti li vedono solo i membri. Le uscite non valgono per il rating.")).toBeTruthy();
    expect(chiamate("club_outing_list")).toEqual([]);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("chi non è membro e nessuna uscita: uno stato vuoto chiaro", async () => {
    quandoRpc("club_detail", scheda({ my_role: null }));
    quandoRpc("my_club", []);
    quandoRpc("club_events", { member: false, can_create: false, upcoming: [], past: [] });
    mostraPagina(<Club />);
    expect(await screen.findByText("Nessuna uscita in programma")).toBeTruthy();
    expect(screen.getByText("Quando il club ne organizza una, la vedi qui.")).toBeTruthy();
    expect(screen.queryByText("Passate")).toBeNull();
  });

  it("senza lo script 52 nel database: un membro vede le uscite di sempre, chi non lo è una riga, e nessun errore", async () => {
    quandoRpc("club_detail", scheda());
    quandoRpc("club_outing_list", [uscita()]);
    mostraPagina(<Club />);
    expect(await screen.findByRole("button", { name: "Partecipo: Corsa di gruppo" })).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
    cleanup();
    quandoRpc("club_detail", scheda({ my_role: null }));
    quandoRpc("my_club", []);
    mostraPagina(<Club />);
    expect(await screen.findByText("Eventi non disponibili adesso")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("le tre schede: Bacheca, Eventi, Classifica", async () => {
    quandoRpc("club_detail", scheda());
    quandoRpc("club_events", { member: true, can_create: false, upcoming: [], past: [] });
    mostraPagina(<Club />);
    const schede = await screen.findByRole("group", { name: "Bacheca, eventi o classifica" });
    expect(within(schede).getAllByRole("button").map((b) => b.textContent)).toEqual(["Bacheca", "Eventi", "Classifica"]);
    expect(within(schede).getByRole("button", { name: "Eventi" }).getAttribute("aria-pressed")).toBe("true");
  });
});

describe("uscite · nuova (G14)", () => {
  it("il pulsante dice cosa manca; pubblicata, si torna alla scheda Eventi", async () => {
    quandoRpc("club_detail", scheda({ my_role: "vice" }));
    quandoRpc("create_club_outing", "o9");
    mostraPagina(<Nuova />);
    expect(await screen.findByRole("button", { name: "Scrivi cosa fate (almeno 3 lettere)" })).toBeDisabled();
    fireEvent.change(document.getElementById("outing-title")!, { target: { value: "  Corsa di gruppo " } });
    expect(pulsante("Scegli giorno e ora")).toBeDisabled();
    fireEvent.change(document.getElementById("outing-when")!, { target: { value: "2020-01-01T19:00" } });
    expect(pulsante("Scegli un momento nel futuro")).toBeDisabled();
    const quando = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10) + "T19:00";
    fireEvent.change(document.getElementById("outing-when")!, { target: { value: quando } });
    expect(pulsante("Scrivi il ritrovo")).toBeDisabled();
    fireEvent.change(document.getElementById("outing-where")!, { target: { value: "Arco della Pace" } });
    fireEvent.change(document.getElementById("outing-route")!, { target: { value: "strava.com/x" } });
    expect(pulsante("Controlla il link di Komoot")).toBeDisabled();
    fireEvent.change(document.getElementById("outing-route")!, { target: { value: "" } });
    expect(screen.getByText("Solo per i membri del club. Non vale per il rating.")).toBeTruthy();
    fireEvent.click(pulsante("Pubblica uscita"));
    await waitFor(() => expect(rotta.navigazioni).toEqual([{ to: "/app/clubs/$clubId", params: { clubId: "k1" }, search: { tab: "events" } }]));
    const args = chiamate("create_club_outing")[0]!;
    expect({ ...args, _starts_at: undefined }).toEqual({ _title: "Corsa di gruppo", _starts_at: undefined, _meeting_point: "Arco della Pace", _details: null, _sport: "run", _route_url: null });
    expect(typeof args["_starts_at"]).toBe("string");
  });

  it("titolo, ritrovo o dettagli con una parola vietata (docs/sql/49): il rifiuto è spiegato e si resta sul modulo", async () => {
    quandoRpc("club_detail", scheda({ my_role: "captain" }));
    quandoRpc("create_club_outing", erroreDb("blocked_word"));
    mostraPagina(<Nuova />);
    fireEvent.change(await waitFor(() => { const el = document.getElementById("outing-title"); if (!el) throw new Error("manca"); return el; }), { target: { value: "Titolo non ammesso" } });
    fireEvent.change(document.getElementById("outing-when")!, { target: { value: new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10) + "T19:00" } });
    fireEvent.change(document.getElementById("outing-where")!, { target: { value: "Arco della Pace" } });
    fireEvent.click(pulsante("Pubblica uscita"));
    expect((await screen.findByRole("alert")).textContent).toBe("Questo testo contiene una parola non ammessa. Cambialo e riprova.");
    expect(rotta.navigazioni).toEqual([]);
  });

  it("un membro qualsiasi non trova il modulo", async () => {
    quandoRpc("club_detail", scheda());
    mostraPagina(<Nuova />);
    expect(await screen.findByText("Solo capitano e vice possono farlo.")).toBeTruthy();
  });
});

describe("uscite · la pagina (G15)", () => {
  const pagina = (over: Record<string, unknown> = {}) => ({
    ...uscita(), club_id: "k1", club_name: "Whyrun Milano", club_color: "blue", club_sport: "run", my_role: "member", created_by: "elisab", open: true, going: 3, me_going: true,
    participants: [{ user_id: "io", username: "elenab", role: "member", league: "cresta", rating: 598 }, { user_id: "u2", username: "lucaf", role: "vice", league: "passo", rating: 470 }],
    ...over,
  });

  it("chi partecipa (chi ha il profilo non pubblico è solo contato), e «Non ci sono più»", async () => {
    quandoRpc("club_outing_detail", pagina());
    quandoRpc("set_outing_going", null);
    mostraPagina(<Uscita />);
    expect(await screen.findByText("Ci sono · 3")).toBeTruthy();
    expect(screen.getByText("elenab (tu)")).toBeTruthy();
    expect(screen.getByText("Passo · 470")).toBeTruthy();
    expect(screen.getByText("1 altro membro partecipa ma ha il profilo non pubblico.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Opzioni dell'uscita" })).toBeNull();
    fireEvent.click(pulsante("Non ci sono più"));
    await waitFor(() => expect(chiamate("set_outing_going")).toEqual([{ _outing_id: "o1", _going: false }]));
  });

  it("il capitano annulla dopo una conferma", async () => {
    quandoRpc("club_outing_detail", pagina({ my_role: "captain", can_manage: true }));
    quandoRpc("cancel_club_outing", null);
    mostraPagina(<Uscita />);
    fireEvent.click(await screen.findByRole("button", { name: "Opzioni dell'uscita" }));
    expect((await screen.findByRole("link", { name: "Modifica l'uscita" })).getAttribute("href")).toBe("/app/clubs/k1/outings/o1/edit");
    fireEvent.click(pulsante("Annulla l'uscita"));
    fireEvent.click(await screen.findByRole("button", { name: "Sì, annulla" }));
    await waitFor(() => expect(chiamate("cancel_club_outing")).toEqual([{ _outing_id: "o1" }]));
  });

  it("annullata o già cominciata: niente «Ci sono»", async () => {
    quandoRpc("club_outing_detail", pagina({ status: "cancelled", open: false }));
    mostraPagina(<Uscita />);
    expect(await screen.findByText("Questa uscita è stata annullata.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Ci sono|Non ci sono più/ })).toBeNull();
  });

  it("chi non è nel club non vede niente", async () => {
    quandoRpc("club_outing_detail", null);
    mostraPagina(<Uscita />);
    expect(await screen.findByText("Questa uscita non c'è più, oppure non sei nel club.")).toBeTruthy();
  });

  it("il rifiuto del database resta sulla pagina", async () => {
    quandoRpc("club_outing_detail", pagina({ me_going: false }));
    quandoRpc("set_outing_going", erroreDb("outing_closed"));
    mostraPagina(<Uscita />);
    fireEvent.click(await screen.findByRole("button", { name: "Ci sono" }));
    expect((await screen.findByRole("alert")).textContent).toBe("L'uscita è già cominciata o è stata annullata.");
  });
});

describe("gestisci club · lascia il club (G8)", () => {
  it("il capitano con altri membri legge che deve prima passare il ruolo, e non trova il pulsante", async () => {
    quandoRpc("club_detail", scheda({ my_role: "captain", invite_code: "abcdef0123", pending_requests: 0 }));
    mostraPagina(<Gestisci />);
    fireEvent.click(await screen.findByRole("button", { name: /Lascia il club/ }));
    const foglio = await screen.findByRole("dialog");
    expect(within(foglio).getByText("Prima passa il ruolo di capitano a un altro membro.")).toBeTruthy();
    expect(within(foglio).queryByRole("button", { name: "Lascia il club" })).toBeNull();
  });

  it("il vice esce e torna alla scheda Club, che senza un club è «Scopri i club»", async () => {
    quandoRpc("club_detail", scheda({ my_role: "vice", pending_requests: 0 }));
    quandoRpc("leave_club", null);
    mostraPagina(<Gestisci />);
    fireEvent.click(await screen.findByRole("button", { name: /Lascia il club/ }));
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Lascia il club" }));
    await waitFor(() => expect(rotta.navigazioni).toEqual([{ to: "/app/club" }]));
    expect(chiamate("leave_club")).toEqual([undefined]);
  });
});

describe("classifica della gara · il mio club (E3)", () => {
  const riga = (over: Partial<RankingRowDb>): RankingRowDb =>
    ({ user_id: "x", username: "x", bib_number: null, status: "finished", place: null, league: "cresta", wave_number: 1, wave_leagues: ["cresta"], delta: null, classified: 8, is_me: false, ...over });
  const gruppi = toRaceGroups([
    riga({ user_id: "io", username: "giometto", bib_number: 236, place: 1, delta: 21, is_me: true }),
    riga({ user_id: "u1", username: "marcor", bib_number: 117, place: 2, delta: 15 }),
    riga({ user_id: "u2", username: "elenab", bib_number: 204, place: 3, delta: 12 }),
    riga({ user_id: "u3", username: "irenel", bib_number: 311, place: 2, league: "passo", wave_number: 2, wave_leagues: ["passo"], delta: 9 }),
  ]);
  const club = toRaceClub({ club_id: "k1", name: "Whyrun Milano", color: "blue", sport: "run", members: 18, in_race: 4, counted: 3, finish_points: 10, user_ids: ["io", "u2", "u3"] });

  it("«Il mio club» tiene solo i membri, ognuno con il posto della sua partenza, e dice i punti club; mai i tempi", async () => {
    await mostra(<RaceRankingScreen event={gara({ startsAt: "2026-11-10T18:15:00Z" })} groups={gruppi} athleteLinks club={club} />);
    expect(screen.getByText("marcor")).toBeTruthy();
    fireEvent.click(pulsante("Il mio club"));
    expect(pulsante("Il mio club").getAttribute("aria-pressed")).toBe("true");
    expect(screen.queryByText("marcor")).toBeNull();
    expect(screen.getByText("Whyrun Milano · 4 su 18 in gara · +30 punti club")).toBeTruthy();
    expect(screen.getByText("elenab").closest("li")!.textContent).toMatch(/^3elenab/);
    expect(screen.getByText("irenel").closest("li")!.textContent).toMatch(/^2irenel/);
    expect(screen.getByRole("heading", { name: "Partenza Passo" })).toBeTruthy();
    expect(screen.getByText("1 membro del club non compare: ha il profilo non pubblico.")).toBeTruthy();
    expect(screen.getByText("Ogni membro che finisce dà 10 punti al club, se era già nel club il giorno della gara.")).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/\d+:\d{2}/);
  });

  it("senza club il pulsante non c'è", async () => {
    await mostra(<RaceRankingScreen event={gara()} groups={gruppi} athleteLinks club={null} />);
    expect(screen.queryByRole("button", { name: "Il mio club" })).toBeNull();
  });
});
