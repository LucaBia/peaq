import type { ComponentType } from "react";
import { screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { boardFeed, numbersEmpty, toClubNumbers, toClubRecap, type ClubPost } from "@/lib/app/clubs";
import { toNextRaceWho } from "@/lib/app/outings";
import { Route as RottaClub } from "@/routes/_authenticated/app.clubs_.$clubId";
import { mostraPagina } from "@/test/aiuti";
import { azzeraDb, chiamate, funzioniChiamate, quandoRpc } from "@/test/dbFinto";
import { azzeraRotta, rotta } from "@/test/routerFinto";

vi.mock("@/integrations/supabase/client", async () => ({ supabase: (await import("@/test/dbFinto")).supabase }));
vi.mock("@tanstack/react-router", async (vero) => (await import("@/test/routerFinto")).routerFinto(await vero()));

/**
 * La pagina del club «più viva» (docs/sql/53), sul database finto: «I numeri del club», i riepiloghi delle gare in
 * bacheca, «Chi viene?» sulla prossima gara insieme e l'annuncio delle sfide tra club. Regole: mai tempi; dei singoli
 * solo chi è sul podio; l'elenco di chi viene solo per i membri; «Vengo anch'io» apre la gara e non iscrive nessuno;
 * finché lo script 53 non è eseguito la pagina resta com'era.
 */
const Club = RottaClub.options.component as ComponentType;
const scheda = (over: Record<string, unknown> = {}) => ({
  id: "k1", name: "Whyrun Milano", slug: "whyrun-milano", color: "blue", sport: "run", entry_mode: "open", status: "active", city: "Milano", discipline: "run", my_role: "member",
  members: 18, best: 3066, finishes: 14, score: 3206, rank: 3, ranked_clubs: 24, min_members: 3, finish_points: 10, best_ratings: 5, above: null, my_place: 2,
  board_open: true, invite_code: null, pending_requests: null, whatsapp_url: null, ...over,
});
const tra = (giorni: number) => new Date(Date.now() + giorni * 86_400_000).toISOString();
const post = (over: Record<string, unknown> = {}) =>
  ({ id: "p1", author_id: "u1", author_username: "elisab", author_role: "captain", body: "Ci vediamo giovedì.", pinned: false, created_at: tra(-1), can_delete: false, ...over });
const riepilogo = (over: Record<string, unknown> = {}) => ({
  event_id: "e9", title: "Night 10K", starts_at: tra(-20), discipline: "run", finishers: 4, podiums: 3, points: 50,
  podium: [{ user_id: "u1", username: "elisab", place: 1 }, { user_id: "u2", username: "marcot", place: 2 }], ...over,
});
const prossima = (over: Record<string, unknown> = {}) => ({ event_id: "e1", title: "Gravel Crit", starts_at: tra(5), members: 5, me_in: false, ...over });
const chiViene = (over: Record<string, unknown> = {}) => ({
  event_id: "e1", title: "Gravel Crit", starts_at: tra(5), discipline: "run", members: 5, me_in: false, signup_open: true,
  people: [{ user_id: "u1", username: "elisab", bib: 142, league: "cresta", is_me: false }, { user_id: "u2", username: "marcot", bib: null, league: "valle", is_me: false }], ...over,
});

beforeEach(() => {
  azzeraDb(); azzeraRotta({ params: { clubId: "k1" } });
  quandoRpc("my_club", [{ club_id: "k1", name: "Whyrun Milano", slug: "whyrun-milano", color: "blue", sport: "run", role: "member", status: "active", members: 18 }]);
  quandoRpc("club_detail", scheda());
  quandoRpc("club_member_ranking", []);
  quandoRpc("club_board", []);
  quandoRpc("club_next_race", null);
  quandoRpc("club_outing_list", []);
});

describe("club vivo · i numeri del club", () => {
  it("gare finite, km e podi degli ultimi 6 mesi, e chi è «In salita»", async () => {
    quandoRpc("club_numbers", { discipline: "run", window_months: 6, races: 6, km: 40.5, podiums: 4, rising: { user_id: "u2", username: "marcot", gain: 30 } });
    mostraPagina(<Club />);
    expect(await screen.findByText("I numeri del club")).toBeTruthy();
    expect(screen.getByText("Ultimi 6 mesi")).toBeTruthy();
    const numeri = screen.getAllByRole("definition").map((d) => d.textContent);
    expect(numeri).toEqual(expect.arrayContaining(["6", "40,5", "4"]));
    expect(screen.getByText("gare finite")).toBeTruthy();
    expect(screen.getByText("km in gara")).toBeTruthy();
    expect(screen.getByText("podi")).toBeTruthy();
    expect(screen.getByText("In salita")).toBeTruthy();
    expect(screen.getByRole("link", { name: "marcot" }).getAttribute("href")).toBe("/app/athletes/u2");
    expect(screen.getByText("+30 in 30 giorni")).toBeTruthy();
    expect(chiamate("club_numbers")[0]).toEqual({ _club_id: "k1", _discipline: "run" });
  });

  it("tutto a zero: una riga sola, non quattro zeri; senza nessuno in salita la riga non c'è", async () => {
    quandoRpc("club_numbers", { races: 0, km: 0, podiums: 0, rising: null });
    mostraPagina(<Club />);
    expect(await screen.findByText("Ancora nessuna gara insieme")).toBeTruthy();
    expect(screen.queryByText("gare finite")).toBeNull();
    expect(screen.queryByText("In salita")).toBeNull();
  });

  it("una gara e un podio al singolare; in un club di corsa e bici dice lo sport", async () => {
    quandoRpc("club_detail", scheda({ sport: "both", discipline: "bike" }));
    quandoRpc("club_numbers", { races: 1, km: 30, podiums: 1, rising: null });
    mostraPagina(<Club />);
    expect(await screen.findByText("gara finita")).toBeTruthy();
    expect(screen.getByText("podio")).toBeTruthy();
    expect(screen.getByText("Ultimi 6 mesi · Bici")).toBeTruthy();
    expect(screen.queryByText("In salita")).toBeNull();
    expect(chiamate("club_numbers")[0]).toEqual({ _club_id: "k1", _discipline: "bike" });
  });
});

describe("club vivo · riepiloghi delle gare in bacheca", () => {
  it("mescolati ai post per data, sotto quelli fissati; aprono la classifica e non hanno autore né menu", async () => {
    quandoRpc("club_board", [
      post({ id: "p0", body: "Regole del club.", pinned: true, created_at: tra(-60) }),
      post({ id: "p1", body: "Ci vediamo giovedì.", created_at: tra(-1) }),
      post({ id: "p2", body: "Benvenuti!", created_at: tra(-30) }),
    ]);
    quandoRpc("club_race_recaps", [riepilogo(), riepilogo({ event_id: "e8", title: "Prima gara", starts_at: tra(-45), finishers: 1, podiums: 0, points: 0, podium: [] })]);
    mostraPagina(<Club />);
    expect(await screen.findByText("Night 10K")).toBeTruthy();
    const voci = screen.getByText("Regole del club.").closest("ul")!;
    const testi = Array.from(voci.children).map((li) => li.textContent ?? "");
    expect(testi).toHaveLength(5);
    expect(testi[0]).toContain("Regole del club.");
    expect(testi[1]).toContain("Ci vediamo giovedì.");
    expect(testi[2]).toContain("Night 10K");
    expect(testi[3]).toContain("Benvenuti!");
    expect(testi[4]).toContain("Prima gara");
    // Il riepilogo: quanti di noi, podi, punti portati al club e chi è salito sul podio. Mai un tempo.
    expect(testi[2]).toContain("Riepilogo della gara");
    expect(screen.getByText("4 di noi al traguardo · 3 podi · +50 punti club")).toBeTruthy();
    expect(screen.getByText("1° elisab · 2° marcot")).toBeTruthy();
    expect(screen.getByText("1 di noi al traguardo")).toBeTruthy();
    expect(screen.getByRole("link", { name: /Night 10K/ }).getAttribute("href")).toBe("/app/events/e9/ranking");
    // Solo i tre post hanno il «…» (segnala, nascondi, elimina).
    expect(screen.getAllByRole("button", { name: "Opzioni del post" })).toHaveLength(3);
    expect(chiamate("club_race_recaps")[0]).toEqual({ _club_id: "k1", _discipline: null });
  });

  it("senza post ma con una gara la bacheca non è vuota", async () => {
    quandoRpc("club_race_recaps", [riepilogo({ podiums: 1 })]);
    mostraPagina(<Club />);
    expect(await screen.findByText("4 di noi al traguardo · 1 podio · +50 punti club")).toBeTruthy();
    expect(screen.queryByText("Ancora nessun post")).toBeNull();
  });

  it("chi non legge la bacheca non chiede i riepiloghi", async () => {
    quandoRpc("club_detail", scheda({ my_role: null, entry_mode: "request", board_open: false }));
    quandoRpc("my_club", []);
    mostraPagina(<Club />);
    expect(await screen.findByText("Solo per i membri")).toBeTruthy();
    expect(chiamate("club_race_recaps")).toEqual([]);
    expect(chiamate("club_next_race_members")).toEqual([]);
  });
});

describe("club vivo · chi viene alla prossima gara", () => {
  it("un membro non iscritto vede chi viene e «Vengo anch'io», che apre la gara senza iscrivere nessuno", async () => {
    quandoRpc("club_next_race", prossima());
    quandoRpc("club_next_race_members", chiViene());
    mostraPagina(<Club />);
    expect(await screen.findByText("Chi viene?")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Vengo anch'io: Gravel Crit" }).getAttribute("href")).toBe("/app/events/e1");
    expect(screen.getByText(/5 membri iscritti/)).toBeTruthy();
    expect(screen.getByRole("link", { name: /elisab/ }).getAttribute("href")).toBe("/app/athletes/u1");
    expect(screen.getByText("pettorale 142")).toBeTruthy();
    expect(screen.getByText("marcot")).toBeTruthy();
    // 5 iscritti, 2 in elenco: gli altri non compaiono, e la pagina lo dice senza nomi.
    expect(screen.getByText("Non tutti gli iscritti compaiono nell'elenco.")).toBeTruthy();
    expect(chiamate("club_next_race_members")[0]).toEqual({ _club_id: "k1" });
    await waitFor(() => expect(funzioniChiamate()).toContain("club_next_race_members"));
    expect(funzioniChiamate().filter((f) => /register|confirm|signup|claim/.test(f))).toEqual([]);
  });

  it("chi è già iscritto legge «Ci sei anche tu»; con le iscrizioni chiuse resta «Vedi»", async () => {
    quandoRpc("club_next_race", prossima({ me_in: true }));
    quandoRpc("club_next_race_members", chiViene({ me_in: true, members: 2, people: [{ user_id: "io", username: "elenab", bib: 207, league: "passo", is_me: true }, { user_id: "u1", username: "elisab", bib: 142, league: "cresta", is_me: false }] }));
    const { unmount } = mostraPagina(<Club />);
    expect(await screen.findByRole("link", { name: "Ci sei anche tu: Gravel Crit" })).toBeTruthy();
    expect(screen.getByText("elenab (tu)")).toBeTruthy();
    expect(screen.queryByText("Non tutti gli iscritti compaiono nell'elenco.")).toBeNull();
    unmount();
    quandoRpc("club_next_race", prossima());
    quandoRpc("club_next_race_members", chiViene({ signup_open: false }));
    mostraPagina(<Club />);
    expect(await screen.findByText("Chi viene?")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Vedi: Gravel Crit" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: /Vengo anch'io/ })).toBeNull();
  });

  it("chi non è membro vede solo il numero: l'elenco non viene neanche chiesto", async () => {
    quandoRpc("club_detail", scheda({ my_role: null }));
    quandoRpc("my_club", []);
    quandoRpc("club_next_race", prossima());
    quandoRpc("club_next_race_members", chiViene());
    mostraPagina(<Club />);
    expect(await screen.findByRole("link", { name: "Vedi: Gravel Crit" })).toBeTruthy();
    expect(screen.getByText(/5 membri iscritti/)).toBeTruthy();
    expect(screen.queryByText("Chi viene?")).toBeNull();
    expect(chiamate("club_next_race_members")).toEqual([]);
  });

  it("un elenco di un'altra gara non viene mostrato sotto questa", async () => {
    quandoRpc("club_next_race", prossima({ me_in: true }));
    quandoRpc("club_next_race_members", chiViene({ event_id: "e2" }));
    mostraPagina(<Club />);
    expect(await screen.findByRole("link", { name: "Ci sei: Gravel Crit" })).toBeTruthy();
    expect(screen.queryByText("Chi viene?")).toBeNull();
  });
});

describe("club vivo · prima dello script 53 e sfide tra club", () => {
  it("senza le funzioni nuove nel database la bacheca resta com'era, senza errori", async () => {
    quandoRpc("club_board", [post()]);
    quandoRpc("club_next_race", prossima({ me_in: true }));
    mostraPagina(<Club />);
    expect(await screen.findByText("Ci vediamo giovedì.")).toBeTruthy();
    expect(await screen.findByRole("link", { name: "Ci sei: Gravel Crit" })).toBeTruthy();
    await waitFor(() => expect(funzioniChiamate()).toEqual(expect.arrayContaining(["club_numbers", "club_race_recaps", "club_next_race_members"])));
    expect(screen.queryByText("I numeri del club")).toBeNull();
    expect(screen.queryByText("Riepilogo della gara")).toBeNull();
    expect(screen.queryByText("Chi viene?")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("in fondo alla Classifica l'annuncio delle sfide tra club: nessun pulsante", async () => {
    rotta.search = { tab: "ranking" };
    mostraPagina(<Club />);
    const titolo = await screen.findByRole("heading", { name: "Sfide tra club" });
    const card = titolo.closest("section")!;
    expect(card.textContent).toContain("In arrivo");
    expect(card.textContent).toContain("Stiamo preparando le sfide: il tuo club contro un altro, nella stessa gara.");
    expect(card.querySelector("button, a")).toBeNull();
    // Nella Classifica i riquadri della bacheca non si leggono.
    expect(chiamate("club_numbers")).toEqual([]);
  });
});

describe("club vivo · conti", () => {
  const p = (id: string, giorni: number, pinned = false): ClubPost => ({ id, authorId: "u1", author: "elisab", authorRole: "captain", body: id, pinned, createdAt: tra(giorni), canDelete: false });
  it("la bacheca: i fissati in alto, poi post e riepiloghi dal più recente", () => {
    const feed = boardFeed([p("fissato", -90, true), p("ieri", -1), p("vecchio", -40)], [toClubRecap(riepilogo()), toClubRecap(riepilogo({ event_id: "e8", starts_at: tra(-50) }))]);
    expect(feed.map((i) => (i.kind === "post" ? i.post.id : i.recap.eventId))).toEqual(["fissato", "ieri", "e9", "vecchio", "e8"]);
    expect(boardFeed([], [])).toEqual([]);
  });
  it("i numeri come li dà il database: vuoti, con i km scritti come testo, senza un «in salita» che non sale", () => {
    expect(numbersEmpty(toClubNumbers({}))).toBe(true);
    expect(toClubNumbers({ races: 2, km: "12.5", podiums: 1, rising: { user_id: "u1", username: "elisab", gain: 0 } })).toEqual({ races: 2, km: 12.5, podiums: 1, rising: null });
    expect(numbersEmpty(toClubNumbers({ races: 0, km: 0, podiums: 0, rising: { user_id: "u1", username: "elisab", gain: 7 } }))).toBe(false);
  });
  it("un riepilogo e un elenco senza nome utente non mostrano righe vuote", () => {
    expect(toClubRecap(riepilogo({ podium: [{ user_id: "u1", username: null, place: 1 }] })).podium).toEqual([]);
    expect(toNextRaceWho(chiViene({ people: [{ user_id: "u1", username: null, bib: 1, league: null, is_me: false }] })).people).toEqual([]);
  });
});
