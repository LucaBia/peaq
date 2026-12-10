import type { ComponentType } from "react";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanClubSearch, clubsService, rowToDiscover, toClubRow, toDiscoverClub } from "@/lib/app/clubs";
import { Route as RottaRadice } from "@/routes/_authenticated/app.club";
import { Route as RottaScopri } from "@/routes/_authenticated/app.club_.discover";
import { Route as RottaClub } from "@/routes/_authenticated/app.clubs_.$clubId";
import { mostraPagina } from "@/test/aiuti";
import { azzeraDb, chiamate, erroreDb, quandoRpc, tabella } from "@/test/dbFinto";
import { azzeraRotta, rotta } from "@/test/routerFinto";

vi.mock("@/integrations/supabase/client", async () => ({ supabase: (await import("@/test/dbFinto")).supabase }));
vi.mock("@tanstack/react-router", async (vero) => (await import("@/test/routerFinto")).routerFinto(await vero()));

/**
 * La scheda «Club» della barra in basso (decisione di Giovanni del 10 dicembre), sul database finto.
 * - Chi ha un club atterra sulla pagina del suo club (`/app/club`): niente freccia «indietro», «Altri club», e per
 *   capitano e vice le azioni rapide in cima.
 * - Chi non ha un club trova «Scopri i club»: i club della sua città come schede grandi, «Crea il tuo club», «Entra» /
 *   «Chiedi di entrare» come nell'elenco di sempre, e la ricerca per nome (docs/sql/54).
 * - Finché lo script 54 non è eseguito, «Scopri i club» usa l'elenco di sempre e la ricerca non compare.
 */
const Radice = RottaRadice.options.component as ComponentType, Scopri = RottaScopri.options.component as ComponentType, Club = RottaClub.options.component as ComponentType;

const mio = (over: Record<string, unknown> = {}) => ({ club_id: "k1", name: "Whyrun Milano", slug: "whyrun-milano", color: "blue", sport: "run", role: "captain", status: "active", members: 18, ...over });
const scheda = (over: Record<string, unknown> = {}) => ({
  id: "k1", name: "Whyrun Milano", slug: "whyrun-milano", color: "blue", sport: "run", entry_mode: "open", status: "active", city: "Milano", discipline: "run", my_role: "captain",
  members: 18, best: 3066, finishes: 14, score: 3206, rank: 3, ranked_clubs: 24, min_members: 3, finish_points: 10, best_ratings: 5, above: { name: "Navigli Runners", gap: 41 }, my_place: 2,
  board_open: true, invite_code: "abcdef0123", pending_requests: 2, whatsapp_url: null, ...over,
});
/** Un club come lo dà discover_clubs (script 54). */
const trovato = (over: Record<string, unknown> = {}) => ({
  club_id: "a", name: "PEAQ Racing", slug: "peaq-racing", color: "green", sport: "run", entry_mode: "request", city_id: "it-milano", city: "Milano",
  description: "Ripetute il martedì al Parco Sempione, lungo la domenica.", cover_path: "a/cover-abc.webp", discipline: "run", members: 18, score: 3412, rank: 1, mine: false, requested: false, ...over,
});
/** Lo stesso club come lo dà club_ranking (l'elenco di sempre). */
const inLista = (over: Record<string, unknown> = {}) =>
  ({ club_id: "a", name: "PEAQ Racing", slug: "peaq-racing", color: "green", sport: "run", entry_mode: "request", members: 18, best: 3272, finishes: 14, score: 3412, rank: 1, mine: false, requested: false, ...over });
const citta = [
  trovato(),
  trovato({ club_id: "b", name: "Navigli Runners", slug: "navigli-runners", color: "teal", entry_mode: "open", description: null, cover_path: null, members: 9, score: 3247, rank: 2 }),
  trovato({ club_id: "c", name: "Segreti", slug: "segreti", color: "black", entry_mode: "invite", description: null, cover_path: null, members: 2, score: null, rank: null }),
];
const cerca = () => screen.getByRole("searchbox", { name: "Cerca un club" }) as HTMLInputElement;
const azioni = () => screen.queryByRole("navigation", { name: "Azioni rapide" });

beforeEach(() => {
  azzeraDb(); azzeraRotta();
  tabella("athlete_profiles", [{ user_id: "io", username: "elenab", discipline: "run", city_id: "it-milano" }]);
  tabella("cities", [{ id: "it-milano", name: "Milano", region: "Lombardia", country_code: "IT" }]);
  quandoRpc("club_member_ranking", []);
  quandoRpc("club_board", []);
  quandoRpc("club_next_race", null);
  quandoRpc("club_outing_list", []);
});

describe("scheda Club · chi ha un club atterra sul suo club", () => {
  beforeEach(() => { quandoRpc("my_club", [mio()]); quandoRpc("club_detail", scheda()); });

  it("il capitano: nessuna freccia indietro, «Altri club», e le azioni rapide con le richieste in attesa", async () => {
    const copia = vi.fn(async (_t: string) => {});
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: copia } });
    mostraPagina(<Radice />);
    expect(await screen.findByRole("heading", { level: 2, name: "Whyrun Milano" })).toBeTruthy();
    // È la pagina del MIO club, letta con la stessa funzione di sempre.
    expect(chiamate("club_detail")[0]).toEqual({ _club_id: "k1", _discipline: null });
    expect(screen.getByRole("heading", { level: 1, name: "Club" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Indietro" })).toBeNull();
    expect(screen.getByRole("link", { name: "Altri club" }).getAttribute("href")).toBe("/app/club/discover");

    const rapide = within(azioni()!);
    expect(rapide.getByRole("link", { name: "Scrivi" }).getAttribute("href")).toBe("/app/clubs/k1/post");
    expect(rapide.getByRole("link", { name: "Nuova uscita" }).getAttribute("href")).toBe("/app/clubs/k1/outings/new");
    // Le richieste in attesa, con il numero, portano alla pagina delle richieste.
    const richieste = rapide.getByRole("link", { name: "2 richieste di ingresso in attesa" });
    expect(richieste.getAttribute("href")).toBe("/app/clubs/k1/requests");
    // «Invita» condivide il link di invito (qui, senza la condivisione del telefono, lo copia).
    fireEvent.click(rapide.getByRole("button", { name: "Invita" }));
    await waitFor(() => expect(copia).toHaveBeenCalledTimes(1));
    expect(copia.mock.calls[0]![0]).toMatch(/\/club\/whyrun-milano\/abcdef0123$/);
    expect(await screen.findByText("Link copiato")).toBeTruthy();
    // Un solo «Invita» sulla pagina, e la bacheca non ripete «Scrivi».
    expect(screen.getAllByRole("button", { name: "Invita" })).toHaveLength(1);
    expect(screen.getAllByRole("link", { name: "Scrivi" })).toHaveLength(1);
  });

  it("le schede della pagina (Bacheca, Eventi, Classifica) restano sull'indirizzo della radice", async () => {
    mostraPagina(<Radice />);
    fireEvent.click(await screen.findByRole("button", { name: "Classifica" }));
    expect(rotta.navigazioni).toEqual([{ to: "/app/club", search: { tab: "ranking" }, replace: true }]);
    expect(await screen.findByText("migliori 5 rating")).toBeTruthy();
  });

  it("il vice ha le stesse azioni rapide (scrive, crea uscite, invita); con una sola richiesta il testo è al singolare", async () => {
    quandoRpc("my_club", [mio({ role: "vice" })]);
    quandoRpc("club_detail", scheda({ my_role: "vice", pending_requests: 1 }));
    mostraPagina(<Radice />);
    await screen.findByRole("heading", { level: 2, name: "Whyrun Milano" });
    const rapide = within(azioni()!);
    expect(rapide.getAllByRole("link").map((a) => a.textContent)).toEqual(["1richiesta di ingresso in attesa", "Scrivi", "Nuova uscita"]);
    expect(rapide.getByRole("button", { name: "Invita" })).toBeTruthy();
  });

  it("senza richieste in attesa la riga delle richieste non c'è; senza indirizzo del club non c'è «Invita»", async () => {
    quandoRpc("club_detail", scheda({ pending_requests: 0, slug: null }));
    mostraPagina(<Radice />);
    await screen.findByRole("heading", { level: 2, name: "Whyrun Milano" });
    const rapide = within(azioni()!);
    expect(rapide.getAllByRole("link").map((a) => a.textContent)).toEqual(["Scrivi", "Nuova uscita"]);
    expect(rapide.queryByRole("button", { name: "Invita" })).toBeNull();
  });

  it("un membro: niente azioni rapide, il suo «Invita» di sempre, e «Altri club»", async () => {
    quandoRpc("my_club", [mio({ role: "member" })]);
    quandoRpc("club_detail", scheda({ my_role: "member", invite_code: null, pending_requests: null }));
    mostraPagina(<Radice />);
    await screen.findByRole("heading", { level: 2, name: "Whyrun Milano" });
    expect(azioni()).toBeNull();
    expect(screen.queryByRole("link", { name: "Scrivi" })).toBeNull();
    expect(screen.queryByRole("link", { name: /richiest/ })).toBeNull();
    expect(screen.getAllByRole("button", { name: "Invita" })).toHaveLength(1);
    expect(screen.queryByRole("link", { name: "Gestisci club" })).toBeNull();
    expect(screen.getByRole("link", { name: "Altri club" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Indietro" })).toBeNull();
  });

  it("un membro lascia il club dalla radice: resta sulla scheda, che ora è «Scopri i club»", async () => {
    let dentro = true;
    quandoRpc("my_club", () => (dentro ? [mio({ role: "member" })] : []));
    quandoRpc("club_detail", () => scheda({ my_role: dentro ? "member" : null, invite_code: null, pending_requests: null }));
    quandoRpc("leave_club", () => { dentro = false; return null; });
    quandoRpc("discover_clubs", citta);
    mostraPagina(<Radice />);
    fireEvent.click(await screen.findByRole("button", { name: "Opzioni del club" }));
    fireEvent.click(await screen.findByRole("button", { name: "Lascia il club" }));
    fireEvent.click(await screen.findByRole("button", { name: "Lascia il club" }));
    await waitFor(() => expect(rotta.navigazioni).toEqual([{ to: "/app/club", replace: true }]));
    expect(await screen.findByRole("heading", { level: 1, name: "Scopri i club" })).toBeTruthy();
  });

  it("club sospeso: quello che la pagina del club mostra già (nome, perché, «Lascia il club»), senza freccia", async () => {
    quandoRpc("my_club", [mio({ role: "member", status: "hidden" })]);
    quandoRpc("club_detail", { id: "k1", name: "Whyrun Milano", color: "blue", sport: "run", status: "hidden", my_role: "member" });
    mostraPagina(<Radice />);
    expect(await screen.findByText("Questo club è stato sospeso dal team PEAQ.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Lascia il club" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Indietro" })).toBeNull();
    expect(screen.getByRole("link", { name: "Altri club" }).getAttribute("href")).toBe("/app/club/discover");
  });

  it("senza connessione: lo dice, con «Riprova»", async () => {
    quandoRpc("my_club", erroreDb("Failed to fetch"));
    mostraPagina(<Radice />);
    expect((await screen.findByRole("alert")).textContent).toContain("Connessione assente");
    quandoRpc("my_club", [mio()]);
    fireEvent.click(screen.getByRole("button", { name: "Riprova" }));
    expect(await screen.findByRole("heading", { level: 2, name: "Whyrun Milano" })).toBeTruthy();
  });
});

describe("scheda Club · la pagina di un club aperta da altre parti", () => {
  beforeEach(() => { rotta.params = { clubId: "k1" }; });

  it("il mio club è la radice anche da un link di sempre (/app/clubs/<id>): niente freccia, «Altri club», azioni rapide", async () => {
    quandoRpc("my_club", [mio()]); quandoRpc("club_detail", scheda());
    mostraPagina(<Club />);
    await screen.findByRole("heading", { level: 2, name: "Whyrun Milano" });
    expect(screen.queryByRole("link", { name: "Indietro" })).toBeNull();
    expect(screen.getByRole("link", { name: "Altri club" })).toBeTruthy();
    expect(azioni()).not.toBeNull();
  });

  it("il club di un altro tiene la freccia: alla classifica dei club, oppure a «Scopri i club» se si arriva da lì", async () => {
    quandoRpc("club_detail", scheda({ my_role: null, invite_code: null, pending_requests: null }));
    quandoRpc("my_club", []);
    const { unmount } = mostraPagina(<Club />);
    expect((await screen.findByRole("link", { name: "Indietro" })).getAttribute("href")).toBe("/app/clubs");
    expect(screen.queryByRole("link", { name: "Altri club" })).toBeNull();
    expect(azioni()).toBeNull();
    unmount();
    // Da «Scopri i club», che per chi non ha un club è la radice della scheda…
    rotta.search = { from: "discover" };
    const secondo = mostraPagina(<Club />);
    expect((await screen.findByRole("link", { name: "Indietro" })).getAttribute("href")).toBe("/app/club");
    // …e cambiando scheda della pagina il «da dove» resta nell'indirizzo.
    fireEvent.click(screen.getByRole("button", { name: "Eventi" }));
    expect(rotta.navigazioni.at(-1)).toEqual({ to: "/app/clubs/$clubId", params: { clubId: "k1" }, search: { tab: "events", from: "discover" }, replace: true });
    secondo.unmount();
    // …e per chi ha già un club è la pagina aperta da «Altri club».
    rotta.search = { from: "discover" };
    quandoRpc("my_club", [mio({ club_id: "altro", name: "Altro Club" })]);
    mostraPagina(<Club />);
    await waitFor(() => expect(screen.getByRole("link", { name: "Indietro" }).getAttribute("href")).toBe("/app/club/discover"));
    expect((screen.getByRole("button", { name: "Sei già in un altro club" }) as HTMLButtonElement).disabled).toBe(true);
  });
});

describe("scheda Club · chi non ha un club trova «Scopri i club»", () => {
  beforeEach(() => { quandoRpc("my_club", []); quandoRpc("discover_clubs", (a: Record<string, unknown>) => (a["_query"] ? [] : citta)); });

  it("i club della sua città come schede grandi: copertina, descrizione, membri, sport, come si entra, posizione", async () => {
    mostraPagina(<Radice />);
    expect(await screen.findByRole("heading", { level: 1, name: "Scopri i club" })).toBeTruthy();
    expect(await screen.findByText("Club a Milano · 3")).toBeTruthy();
    expect(chiamate("discover_clubs")[0]).toEqual({ _discipline: "run", _city_id: "it-milano", _query: null });
    // È una radice: nessuna freccia.
    expect(screen.queryByRole("link", { name: "Indietro" })).toBeNull();
    expect(screen.getByText("Milano")).toBeTruthy();

    const schede = screen.getAllByRole("listitem");
    expect(schede).toHaveLength(3);
    const prima = within(schede[0]!);
    // Il nome è il link che apre la pagina del club (tutta la scheda si tocca); la copertina ha il suo testo alternativo.
    expect(prima.getByRole("link", { name: "PEAQ Racing" }).getAttribute("href")).toBe("/app/clubs/a");
    expect(prima.getByRole("img", { name: "Immagine di copertina di PEAQ Racing" }).getAttribute("src")).toContain("a/cover-abc.webp");
    expect(prima.getByText("Ripetute il martedì al Parco Sempione, lungo la domenica.").className).toContain("line-clamp-2");
    expect(prima.getByText("18 membri · Club di corsa")).toBeTruthy();
    expect(prima.getByText("#1")).toBeTruthy();
    expect(prima.getByText("in classifica")).toBeTruthy();
    expect(prima.getByText("Su richiesta")).toBeTruthy();
    expect(prima.getByRole("button", { name: "Chiedi di entrare: PEAQ Racing" })).toBeTruthy();
    // Senza copertina la scheda ha il colore del club, senza immagine; un club aperto ha «Entra».
    const seconda = within(schede[1]!);
    expect(seconda.queryByRole("img")).toBeNull();
    expect(seconda.getByText("Aperto")).toBeTruthy();
    expect(seconda.getByRole("button", { name: "Entra: Navigli Runners" })).toBeTruthy();
    // «Solo su invito»: l'etichetta e nessun pulsante; sotto il minimo di membri nessuna posizione.
    const terza = within(schede[2]!);
    expect(terza.getByText("Solo su invito")).toBeTruthy();
    expect(terza.queryByRole("button")).toBeNull();
    expect(terza.queryByText(/^#/)).toBeNull();
    // In cima «Crea il tuo club»; in fondo la classifica dei club, che resta in Classifiche.
    expect(screen.getByRole("link", { name: /^Crea il tuo club/ }).getAttribute("href")).toBe("/app/clubs/new");
    expect(screen.getByRole("link", { name: "Vedi la classifica dei club" }).getAttribute("href")).toBe("/app/clubs");
  });

  it("«Entra» in un club aperto porta alla radice (ora è il mio club); «Chiedi di entrare» resta in attesa", async () => {
    let chiesto = false;
    quandoRpc("discover_clubs", () => [trovato({ requested: chiesto }), citta[1]]);
    quandoRpc("join_club", (a: Record<string, unknown>) => (a["_club_id"] === "a" ? ((chiesto = true), "requested") : "joined"));
    mostraPagina(<Radice />);
    fireEvent.click(await screen.findByRole("button", { name: "Chiedi di entrare: PEAQ Racing" }));
    expect(await screen.findByText("Richiesta inviata")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /PEAQ Racing/ })).toBeNull();
    expect(rotta.navigazioni).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: "Entra: Navigli Runners" }));
    await waitFor(() => expect(rotta.navigazioni).toEqual([{ to: "/app/club", replace: true }]));
    expect(chiamate("join_club")).toEqual([{ _club_id: "a", _code: null }, { _club_id: "b", _code: null }]);
  });

  it("gli stessi errori dell'elenco: si sta in un club alla volta", async () => {
    quandoRpc("join_club", erroreDb("already_in_club"));
    mostraPagina(<Radice />);
    fireEvent.click(await screen.findByRole("button", { name: "Entra: Navigli Runners" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Sei già in un club: per entrare in un altro, esci prima dal tuo.");
    expect(rotta.navigazioni).toEqual([]);
  });

  it("Corsa / Bici: l'interruttore cambia lo sport nell'indirizzo e l'elenco", async () => {
    mostraPagina(<Radice />);
    fireEvent.click(await screen.findByRole("button", { name: "Bici" }));
    expect(rotta.navigazioni).toEqual([{ to: "/app/club", search: { sport: "bike" }, replace: true }]);
    await waitFor(() => expect(chiamate("discover_clubs").at(-1)).toEqual({ _discipline: "bike", _city_id: "it-milano", _query: null }));
  });

  it("mentre legge mostra le sagome delle schede, non un cerchio su pagina vuota", async () => {
    quandoRpc("discover_clubs", () => new Promise(() => {}));
    mostraPagina(<Radice />);
    expect(await screen.findByRole("heading", { level: 1, name: "Scopri i club" })).toBeTruthy();
    const attesa = screen.getByRole("status");
    expect(attesa.textContent).toBe("Caricamento…");
    expect(attesa.querySelectorAll(".animate-pulse").length).toBeGreaterThan(3);
    expect(screen.queryAllByRole("listitem")).toHaveLength(0);
  });

  it("nessun club in città: lo dice, con il pulsante per creare il primo", async () => {
    quandoRpc("discover_clubs", []);
    mostraPagina(<Radice />);
    expect(await screen.findByRole("heading", { level: 2, name: "Qui non c'è ancora nessun club." })).toBeTruthy();
    expect(screen.getByText("Crea il primo: entra in classifica da 3 membri.")).toBeTruthy();
    const crea = screen.getAllByRole("link", { name: /Crea il tuo club/ });
    expect(crea).toHaveLength(1);
    expect(crea[0]!.getAttribute("href")).toBe("/app/clubs/new");
  });

  it("elenco non leggibile: errore con «Riprova», mai «nessun club»", async () => {
    quandoRpc("discover_clubs", erroreDb("Failed to fetch"));
    quandoRpc("club_ranking", erroreDb("Failed to fetch"));
    mostraPagina(<Radice />);
    expect((await screen.findByRole("alert")).textContent).toContain("Connessione assente");
    expect(screen.queryByText("Qui non c'è ancora nessun club.")).toBeNull();
    quandoRpc("discover_clubs", citta);
    fireEvent.click(screen.getByRole("button", { name: "Riprova" }));
    expect(await screen.findByRole("link", { name: "PEAQ Racing" })).toBeTruthy();
  });
});

describe("scheda Club · cerca un club per nome", () => {
  const altrove = trovato({ club_id: "p", name: "Whyrun Padova", slug: "whyrun-padova", color: "wine", entry_mode: "open", city_id: "it-padova", city: "Padova", description: "Argini e Prato della Valle.", cover_path: null, members: 12, score: 2980, rank: 2 });
  beforeEach(() => {
    quandoRpc("my_club", []);
    quandoRpc("discover_clubs", (a: Record<string, unknown>) => (a["_query"] == null ? citta : String(a["_query"]).toLowerCase().startsWith("why") ? [altrove] : []));
  });

  it("da 2 lettere, dopo un attimo, l'elenco diventa i risultati di tutte le città, con la città di ogni club", async () => {
    mostraPagina(<Radice />);
    await screen.findByRole("link", { name: "PEAQ Racing" });
    fireEvent.change(cerca(), { target: { value: "  Why  " } });
    // Mentre cerca: le sagome, non l'elenco di prima né «nessun risultato».
    expect(screen.getByRole("status").textContent).toBe("Ricerca in corso…");
    expect(screen.queryByText("Nessun club trovato")).toBeNull();
    expect(await screen.findByRole("link", { name: "Whyrun Padova" })).toBeTruthy();
    // Una sola richiesta, con il testo ripulito: niente chiamata a ogni lettera.
    expect(chiamate("discover_clubs").filter((c) => c!["_query"] != null)).toEqual([{ _discipline: "run", _city_id: "it-milano", _query: "Why" }]);
    expect(screen.getByRole("status").textContent).toBe("1 club trovato");
    const scheda1 = within(screen.getByRole("listitem"));
    expect(scheda1.getByText("12 membri · Club di corsa · Padova")).toBeTruthy();
    expect(scheda1.getByText("#2")).toBeTruthy();
    expect(scheda1.getByText("a Padova")).toBeTruthy();
    expect(scheda1.getByRole("button", { name: "Entra: Whyrun Padova" })).toBeTruthy();
    // I club della città e «Crea il tuo club» lasciano il posto ai risultati.
    expect(screen.queryByRole("link", { name: "PEAQ Racing" })).toBeNull();
    expect(screen.queryByText("Club a Milano · 3")).toBeNull();

    // «Annulla» svuota il campo: torna l'elenco della città.
    fireEvent.click(screen.getByRole("button", { name: "Annulla" }));
    expect(cerca().value).toBe("");
    expect(await screen.findByRole("link", { name: "PEAQ Racing" })).toBeTruthy();
    expect(screen.getByText("Club a Milano · 3")).toBeTruthy();
  });

  it("con una sola lettera non cerca: dice cosa manca e lascia l'elenco della città", async () => {
    mostraPagina(<Radice />);
    await screen.findByRole("link", { name: "PEAQ Racing" });
    fireEvent.change(cerca(), { target: { value: "w" } });
    expect(screen.getByText("Scrivi almeno 2 lettere.")).toBeTruthy();
    expect(cerca().getAttribute("aria-describedby")).toBe("club-search-hint");
    await new Promise((r) => setTimeout(r, 450));
    expect(chiamate("discover_clubs").filter((c) => c!["_query"] != null)).toEqual([]);
    expect(screen.getByRole("link", { name: "PEAQ Racing" })).toBeTruthy();
  });

  it("nessun risultato: lo dice e propone di creare il club", async () => {
    mostraPagina(<Radice />);
    await screen.findByRole("link", { name: "PEAQ Racing" });
    fireEvent.change(cerca(), { target: { value: "zzz" } });
    expect(await screen.findByRole("heading", { level: 2, name: "Nessun club trovato" })).toBeTruthy();
    expect(screen.getByText("Controlla il nome: la ricerca guarda i club di tutte le città.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Crea il tuo club" }).getAttribute("href")).toBe("/app/clubs/new");
    expect(screen.queryAllByRole("listitem")).toHaveLength(0);
  });

  it("ricerca non riuscita: errore con «Riprova», e l'elenco della città non è perso", async () => {
    let rotto = true;
    quandoRpc("discover_clubs", (a: Record<string, unknown>) => { if (a["_query"] == null) return citta; if (rotto) throw new Error("Failed to fetch"); return [altrove]; });
    mostraPagina(<Radice />);
    await screen.findByRole("link", { name: "PEAQ Racing" });
    fireEvent.change(cerca(), { target: { value: "why" } });
    expect((await screen.findByRole("alert")).textContent).toContain("Connessione assente");
    rotto = false;
    fireEvent.click(screen.getByRole("button", { name: "Riprova" }));
    expect(await screen.findByRole("link", { name: "Whyrun Padova" })).toBeTruthy();
  });
});

describe("scheda Club · finché lo script 54 non è eseguito", () => {
  beforeEach(() => {
    quandoRpc("my_club", []);
    quandoRpc("discover_clubs", erroreDb("Could not find the function public.discover_clubs(_city_id, _discipline, _query) in the schema cache"));
    quandoRpc("club_ranking", [inLista(), inLista({ club_id: "b", name: "Navigli Runners", slug: "navigli-runners", color: "teal", entry_mode: "open", members: 9, score: 3247, rank: 2 })]);
  });

  it("«Scopri i club» usa l'elenco di sempre: schede senza copertina né descrizione, e la ricerca non compare", async () => {
    quandoRpc("join_club", "joined");
    mostraPagina(<Radice />);
    expect(await screen.findByRole("link", { name: "PEAQ Racing" })).toBeTruthy();
    expect(chiamate("club_ranking")[0]).toEqual({ _discipline: "run", _city_id: "it-milano" });
    expect(screen.queryByRole("searchbox")).toBeNull();
    expect(screen.queryByRole("img")).toBeNull();
    const schede = screen.getAllByRole("listitem");
    expect(within(schede[0]!).getByText("18 membri · Club di corsa")).toBeTruthy();
    expect(within(schede[0]!).getByText("#1")).toBeTruthy();
    expect(screen.getByRole("link", { name: /^Crea il tuo club/ })).toBeTruthy();
    // «Entra» funziona come prima.
    fireEvent.click(screen.getByRole("button", { name: "Entra: Navigli Runners" }));
    await waitFor(() => expect(chiamate("join_club")).toEqual([{ _club_id: "b", _code: null }]));
    await waitFor(() => expect(rotta.navigazioni).toEqual([{ to: "/app/club", replace: true }]));
  });

  it("le letture: con lo script le schede complete, senza l'elenco di sempre; la ricerca ripulisce il testo e non parte sotto le 2 lettere", async () => {
    expect(await clubsService.discover("run", "it-milano")).toEqual({ ready: false, clubs: [inLista(), inLista({ club_id: "b", name: "Navigli Runners", slug: "navigli-runners", color: "teal", entry_mode: "open", members: 9, score: 3247, rank: 2 })].map((r) => rowToDiscover(toClubRow(r))) });
    quandoRpc("discover_clubs", citta);
    const pieno = await clubsService.discover("run", "it-milano");
    expect(pieno.ready).toBe(true);
    expect(pieno.clubs[0]).toEqual({ id: "a", name: "PEAQ Racing", slug: "peaq-racing", color: "green", sport: "run", entry: "request", cityId: "it-milano", city: "Milano",
      description: "Ripetute il martedì al Parco Sempione, lungo la domenica.", coverPath: "a/cover-abc.webp", members: 18, score: 3412, rank: 1, mine: false, requested: false });
    // La posizione arriva dal database anche come testo (bigint): diventa un numero.
    expect(toDiscoverClub(trovato({ rank: "12" })).rank).toBe(12);
    expect(cleanClubSearch("  Whyrun   Milano ")).toBe("Whyrun Milano");
    const prima = chiamate("discover_clubs").length;
    expect(await clubsService.search("run", "it-milano", " w ")).toEqual([]);
    expect(chiamate("discover_clubs")).toHaveLength(prima);
    await clubsService.search("bike", null, "  Whyrun   Milano ");
    expect(chiamate("discover_clubs").at(-1)).toEqual({ _discipline: "bike", _city_id: null, _query: "Whyrun Milano" });
  });
});

describe("scheda Club · «Altri club» per chi un club ce l'ha già", () => {
  beforeEach(() => {
    quandoRpc("my_club", [mio()]);
    quandoRpc("discover_clubs", [trovato({ club_id: "k1", name: "Whyrun Milano", slug: "whyrun-milano", color: "blue", entry_mode: "open", mine: true, rank: 3, score: 3206 }), citta[1], citta[2]]);
  });

  it("la stessa pagina, con la freccia che torna al proprio club: nessun «Entra» né «Crea il tuo club»", async () => {
    mostraPagina(<Scopri />);
    expect(await screen.findByRole("heading", { level: 1, name: "Scopri i club" })).toBeTruthy();
    expect(await screen.findByRole("link", { name: "Navigli Runners" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Indietro" }).getAttribute("href")).toBe("/app/club");
    // Si sta in un club alla volta: come nell'elenco di sempre, a chi è già in un club non si offre di entrare.
    expect(screen.queryByRole("button", { name: /^Entra/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Chiedi/ })).toBeNull();
    expect(screen.queryByRole("link", { name: /Crea il tuo club/ })).toBeNull();
    // Il proprio club è segnato; degli altri resta scritto come si entra.
    const schede = screen.getAllByRole("listitem");
    expect(within(schede[0]!).getByText("Il tuo club")).toBeTruthy();
    expect(within(schede[1]!).getByText("Aperto")).toBeTruthy();
    expect(screen.getByRole("searchbox", { name: "Cerca un club" })).toBeTruthy();
  });

  it("lo sport si cambia restando su questa pagina", async () => {
    mostraPagina(<Scopri />);
    fireEvent.click(await screen.findByRole("button", { name: "Bici" }));
    expect(rotta.navigazioni).toEqual([{ to: "/app/club/discover", search: { sport: "bike" }, replace: true }]);
  });

  it("chi non ha un club e apre questo indirizzo vede la radice: nessuna freccia, e può entrare", async () => {
    quandoRpc("my_club", []);
    quandoRpc("discover_clubs", citta);
    mostraPagina(<Scopri />);
    expect(await screen.findByRole("button", { name: "Entra: Navigli Runners" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Indietro" })).toBeNull();
  });
});
