import type { ComponentType } from "react";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { InviteScreen, ReportScreen } from "@/components/app/ClubPage";
import { Route as RottaClub } from "@/routes/_authenticated/app.clubs_.$clubId";
import { Route as RottaPost } from "@/routes/_authenticated/app.clubs_.$clubId_.post";
import { Route as RottaNuovo } from "@/routes/_authenticated/app.clubs_.new";
import { Route as RottaLista } from "@/routes/_authenticated/app.clubs";
import { mostraPagina } from "@/test/aiuti";
import { azzeraDb, chiamate, erroreDb, quandoRpc, tabella } from "@/test/dbFinto";
import { azzeraRotta, rotta } from "@/test/routerFinto";

vi.mock("@/integrations/supabase/client", async () => ({ supabase: (await import("@/test/dbFinto")).supabase }));
vi.mock("@tanstack/react-router", async (vero) => (await import("@/test/routerFinto")).routerFinto(await vero()));

/**
 * Club: le pagine intere (routes/_authenticated/app.clubs*.tsx, con Clubs.tsx e ClubPage.tsx) sul database finto.
 * Crea, entra, bacheca, classifica dei membri, e quello che il capitano può fare. Le schermate ferme (cosa si vede in
 * ogni stato) sono già in components/app/Clubs.test.tsx: qui si toccano i pulsanti e si guarda cosa arriva al database.
 */
const Lista = RottaLista.options.component as ComponentType, Nuovo = RottaNuovo.options.component as ComponentType;
const Club = RottaClub.options.component as ComponentType, Post = RottaPost.options.component as ComponentType;
const pulsante = (name: string | RegExp) => screen.getByRole("button", { name }) as HTMLButtonElement;

const inLista = (over: Record<string, unknown>) =>
  ({ club_id: "k1", name: "Whyrun Milano", slug: "whyrun-milano", color: "blue", sport: "run", entry_mode: "open", members: 18, best: 3066, finishes: 14, score: 3206, rank: 3, mine: false, requested: false, ...over });
const scheda = (over: Record<string, unknown> = {}) => ({
  id: "k1", name: "Whyrun Milano", slug: "whyrun-milano", color: "blue", sport: "run", entry_mode: "open", status: "active", city: "Milano", discipline: "run", my_role: "captain",
  members: 18, best: 3066, finishes: 14, score: 3206, rank: 3, ranked_clubs: 24, min_members: 3, finish_points: 10, best_ratings: 5, above: { name: "Navigli Runners", gap: 41 }, my_place: 2,
  board_open: true, invite_code: "abcdef0123", pending_requests: 2, whatsapp_url: null, ...over,
});
const membri = [
  { user_id: "u1", username: "elisab", role: "vice", league: "vetta", rating: 671, joined_at: "2026-10-01T10:00:00Z", rank: 1 },
  { user_id: "io", username: "elenab", role: "captain", league: "cresta", rating: 612, joined_at: "2026-09-01T10:00:00Z", rank: 2 },
  { user_id: "u3", username: "nuovo", role: "member", league: null, rating: null, joined_at: "2026-11-01T10:00:00Z", rank: null },
];
const post = (over: Record<string, unknown> = {}) =>
  ({ id: "p1", author_id: "io", author_username: "elenab", author_role: "captain", body: "Giovedì 19:00, corsa di gruppo.", pinned: true, created_at: "2026-11-13T10:00:00Z", can_delete: true, ...over });

beforeEach(() => {
  azzeraDb(); azzeraRotta({ params: { clubId: "k1" } });
  tabella("athlete_profiles", [{ user_id: "io", username: "elenab", discipline: "run", city_id: "it-milano" }]);
  tabella("cities", [{ id: "it-milano", name: "Milano", region: "Lombardia", country_code: "IT" }]);
  quandoRpc("my_hidden_clubs", []);
});

describe("club · crea", () => {
  it("nome, chi può entrare e un link: il club nasce nella mia città e per il mio sport, e io sono il capitano", async () => {
    const copia = vi.fn(async (_t: string) => {});
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: copia } });
    quandoRpc("create_club", "k9");
    quandoRpc("club_detail", scheda({ id: "k9", name: "Corsa Navigli", slug: "corsa-navigli", members: 1, score: null, rank: null, above: null, entry_mode: "request" }));
    mostraPagina(<Nuovo />);

    // La città è già la mia; manca il nome, e il pulsante lo dice.
    expect(await screen.findByRole("button", { name: "Scrivi il nome del club (almeno 3 lettere)" })).toBeDisabled();
    expect(document.getElementById("club-city")!.textContent).toContain("Milano, Lombardia");
    fireEvent.change(document.getElementById("club-name")!, { target: { value: "  Corsa   Navigli " } });
    fireEvent.click(pulsante("Su richiesta"));
    fireEvent.change(document.getElementById("club-instagram")!, { target: { value: "@corsanavigli" } });
    fireEvent.click(pulsante("Crea club"));

    expect(await screen.findByRole("heading", { name: "Corsa Navigli è online" })).toBeTruthy();
    expect(chiamate("create_club")).toEqual([{ _name: "Corsa Navigli", _city_id: "it-milano", _sport: "run", _entry_mode: "request", _color: "blue", _whatsapp: null, _instagram: "https://instagram.com/corsanavigli", _strava: null }]);
    // Il club entra in classifica da 3 membri: dice quanti ne mancano, in quale classifica (Figma G7b), e dà il link di invito.
    expect(screen.getByText("Sei il capitano. Invita altri 2 membri per entrare nella classifica di Milano.")).toBeTruthy();
    expect(screen.getByText("1 / 3")).toBeTruthy();
    fireEvent.click(pulsante("Condividi il link di invito"));
    await waitFor(() => expect(copia).toHaveBeenCalledTimes(1));
    expect(copia.mock.calls[0]![0]).toMatch(/\/club\/corsa-navigli\/abcdef0123$/);
    expect(await screen.findByText("Link copiato")).toBeTruthy();
  });

  it("un link sbagliato ferma il modulo; un nome già preso viene detto sotto il campo", async () => {
    quandoRpc("create_club", erroreDb("name_taken"));
    mostraPagina(<Nuovo />);
    fireEvent.change(await waitFor(() => { const el = document.getElementById("club-name"); if (!el) throw new Error("manca"); return el; }), { target: { value: "Whyrun Milano" } });
    fireEvent.change(document.getElementById("club-strava")!, { target: { value: "example.com/whyrun" } });
    expect(pulsante("Controlla i link")).toBeDisabled();
    fireEvent.change(document.getElementById("club-strava")!, { target: { value: "" } });
    fireEvent.click(pulsante("Crea club"));
    expect((await screen.findByRole("alert")).textContent).toBe("Questo nome è già preso. Provane un altro.");
  });

  it("un nome con una parola vietata (docs/sql/49): il rifiuto del database è spiegato e il club non nasce", async () => {
    quandoRpc("create_club", erroreDb("blocked_word"));
    mostraPagina(<Nuovo />);
    fireEvent.change(await waitFor(() => { const el = document.getElementById("club-name"); if (!el) throw new Error("manca"); return el; }), { target: { value: "Nome non ammesso" } });
    fireEvent.click(pulsante("Crea club"));
    expect((await screen.findByRole("alert")).textContent).toBe("Questo testo contiene una parola non ammessa. Cambialo e riprova.");
    expect(rotta.navigazioni).toEqual([]);
  });
});

describe("club · entra", () => {
  it("dalla classifica dei club della mia città: in un club aperto si entra subito, a uno su richiesta si chiede", async () => {
    let chiesto = false;
    quandoRpc("my_club", []);
    quandoRpc("club_ranking", () => [inLista({ club_id: "a", name: "PEAQ Racing", rank: 1, score: 3412, entry_mode: "request", requested: chiesto }), inLista({ club_id: "b", name: "Navigli Runners", rank: 2, score: 3247 })]);
    quandoRpc("join_club", (a) => (a!["_club_id"] === "a" ? ((chiesto = true), "requested") : "joined"));
    mostraPagina(<Lista />);

    fireEvent.click(await screen.findByRole("button", { name: "Chiedi: PEAQ Racing" }));
    expect(await screen.findByText("In attesa")).toBeTruthy();
    expect(chiamate("club_ranking")[0]).toEqual({ _discipline: "run", _city_id: "it-milano" });
    // Una richiesta non porta da nessuna parte: si aspetta la risposta di capitano e vice.
    expect(rotta.navigazioni).toEqual([]);

    fireEvent.click(pulsante("Entra: Navigli Runners"));
    await waitFor(() => expect(rotta.navigazioni).toEqual([{ to: "/app/clubs/$clubId", params: { clubId: "b" }, search: { sport: "run" } }]));
    expect(chiamate("join_club")).toEqual([{ _club_id: "a", _code: null }, { _club_id: "b", _code: null }]);
  });

  it("si sta in un club alla volta: il rifiuto del database è spiegato", async () => {
    quandoRpc("my_club", []);
    quandoRpc("club_ranking", [inLista({ club_id: "b", name: "Navigli Runners", rank: 2 })]);
    quandoRpc("join_club", erroreDb("already_in_club"));
    mostraPagina(<Lista />);
    fireEvent.click(await screen.findByRole("button", { name: "Entra: Navigli Runners" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Sei già in un club: per entrare in un altro, esci prima dal tuo.");
  });

  it("da visitatore sulla pagina di un club aperto: «Entra nel club»", async () => {
    quandoRpc("club_detail", scheda({ my_role: null, invite_code: null, pending_requests: null }));
    quandoRpc("my_club", []);
    quandoRpc("club_member_ranking", membri);
    quandoRpc("club_board", [post({ can_delete: false })]);
    quandoRpc("join_club", "joined");
    mostraPagina(<Club />);
    fireEvent.click(await screen.findByRole("button", { name: "Entra nel club" }));
    await waitFor(() => expect(chiamate("join_club")).toEqual([{ _club_id: "k1", _code: null }]));
    // La bacheca di un club aperto la legge anche chi non è membro, ma non ci scrive.
    expect(screen.getByText("Giovedì 19:00, corsa di gruppo.")).toBeTruthy();
    expect(screen.queryByText("Scrivi al tuo club…")).toBeNull();
  });

  it("dal link di invito: chi è già in un altro club trova il pulsante spento, che dice perché", () => {
    const invito = { id: "k1", name: "Whyrun Milano", color: "blue" as const, sport: "run" as const, city: "Milano", members: 18, captain: "elenab", myClubId: "altro" };
    mostraPagina(<InviteScreen invite={invito} onJoin={() => {}} />);
    expect(pulsante("Sei già in un altro club")).toBeDisabled();
    cleanup();
    const entra = vi.fn();
    mostraPagina(<InviteScreen invite={{ ...invito, myClubId: null }} onJoin={entra} />);
    fireEvent.click(pulsante("Entra nel club"));
    expect(entra).toHaveBeenCalledTimes(1);
  });
});

describe("club · bacheca", () => {
  beforeEach(() => {
    quandoRpc("club_detail", scheda());
    quandoRpc("my_club", [{ club_id: "k1", name: "Whyrun Milano", slug: "whyrun-milano", color: "blue", sport: "run", role: "captain", status: "active", members: 18 }]);
    quandoRpc("club_member_ranking", membri);
    quandoRpc("club_board", [post(), post({ id: "p2", author_id: "u1", author_username: "elisab", author_role: "vice", body: "Domenica lungo al Parco Nord.", pinned: false, can_delete: true })]);
  });

  it("il capitano toglie un post dall'alto e ne elimina uno, dal «…» del post", async () => {
    quandoRpc("set_club_post_pinned", null);
    quandoRpc("delete_club_post", null);
    mostraPagina(<Club />);
    expect(await screen.findByText("Giovedì 19:00, corsa di gruppo.")).toBeTruthy();
    expect(screen.getByText("Fissato")).toBeTruthy();
    expect(chiamate("club_board")[0]).toEqual({ _club_id: "k1" });
    const menu = screen.getAllByRole("button", { name: "Opzioni del post" });
    fireEvent.click(menu[0]!);
    fireEvent.click(await screen.findByRole("button", { name: "Togli da in alto" }));
    await waitFor(() => expect(chiamate("set_club_post_pinned")).toEqual([{ _post_id: "p1", _pinned: false }]));

    fireEvent.click((await screen.findAllByRole("button", { name: "Opzioni del post" }))[1]!);
    // Il post di un altro si può anche segnalare o nascondere; il proprio no.
    expect(await screen.findByRole("link", { name: "Segnala il post" })).toBeTruthy();
    fireEvent.click(pulsante("Elimina il post"));
    await waitFor(() => expect(chiamate("delete_club_post")).toEqual([{ _post_id: "p2" }]));
  });

  it("nuovo post: il pulsante dice cosa manca; pubblicato e fissato, si torna alla bacheca", async () => {
    quandoRpc("post_to_club", null);
    mostraPagina(<Post />);
    expect(pulsante("Scrivi il testo del post")).toBeDisabled();
    const testo = screen.getByLabelText("Nuovo post");
    fireEvent.change(testo, { target: { value: "x".repeat(501) } });
    expect(pulsante("Il testo è troppo lungo")).toBeDisabled();
    fireEvent.change(testo, { target: { value: "  Sabato 9:00 all'Arco della Pace.  " } });
    fireEvent.click(screen.getByRole("switch", { name: "Fissa in alto" }));
    fireEvent.click(pulsante("Pubblica"));
    await waitFor(() => expect(rotta.navigazioni).toEqual([{ to: "/app/clubs/$clubId", params: { clubId: "k1" }, search: { tab: "board" } }]));
    expect(chiamate("post_to_club")).toEqual([{ _body: "Sabato 9:00 all'Arco della Pace.", _pinned: true }]);
  });

  it("solo capitano e vice scrivono in bacheca: il rifiuto del database resta sulla pagina", async () => {
    quandoRpc("post_to_club", erroreDb("forbidden"));
    mostraPagina(<Post />);
    fireEvent.change(screen.getByLabelText("Nuovo post"), { target: { value: "Ciao" } });
    fireEvent.click(pulsante("Pubblica"));
    expect((await screen.findByRole("alert")).textContent).toBe("Non hai i permessi per farlo.");
    expect(rotta.navigazioni).toEqual([]);
  });

  it("un post con una parola vietata (docs/sql/49): resta sulla pagina con il testo da correggere", async () => {
    quandoRpc("post_to_club", erroreDb("blocked_word"));
    mostraPagina(<Post />);
    fireEvent.change(screen.getByLabelText("Nuovo post"), { target: { value: "Testo con una parola non ammessa" } });
    fireEvent.click(pulsante("Pubblica"));
    expect((await screen.findByRole("alert")).textContent).toBe("Questo testo contiene una parola non ammessa. Cambialo e riprova.");
    expect((screen.getByLabelText("Nuovo post") as HTMLTextAreaElement).value).toBe("Testo con una parola non ammessa");
    expect(rotta.navigazioni).toEqual([]);
  });
});

describe("club · classifica dei membri e ruoli", () => {
  beforeEach(() => {
    rotta.search = { tab: "ranking" };
    quandoRpc("club_detail", scheda());
    quandoRpc("my_club", [{ club_id: "k1", name: "Whyrun Milano", slug: "whyrun-milano", color: "blue", sport: "run", role: "captain", status: "active", members: 18 }]);
    quandoRpc("club_member_ranking", membri);
    quandoRpc("club_board", []);
  });

  it("il punteggio del club: migliori 5 rating più 10 punti per ogni gara finita, e i membri in ordine di rating", async () => {
    mostraPagina(<Club />);
    expect(await screen.findByText("migliori 5 rating")).toBeTruthy();
    expect(screen.getByText("14 arrivi × 10")).toBeTruthy();
    expect(screen.getByText("140")).toBeTruthy();
    // 3.066 + 140 = 3.206: compare nella testata e nel conto.
    expect(screen.getAllByText("3.206")).toHaveLength(2);
    expect(await screen.findByText("elisab")).toBeTruthy();
    expect(chiamate("club_member_ranking")[0]).toEqual({ _club_id: "k1", _discipline: "run" });
    const righe = screen.getAllByRole("listitem").map((li) => li.textContent);
    expect(righe[0]).toContain("elisab");
    // La mia riga, come in Figma G4: il nome e sotto «Cresta · tu».
    expect(righe[1]).toContain("elenab");
    expect(righe[1]).toContain("Cresta · tu");
    expect(righe[2]).toContain("senza rating");
  });

  it("il capitano rimuove un membro solo dopo una conferma, e dà un titolo con un tocco", async () => {
    quandoRpc("remove_club_member", null);
    quandoRpc("set_club_role", null);
    mostraPagina(<Club />);
    fireEvent.click(await screen.findByRole("button", { name: "Azioni su nuovo" }));
    fireEvent.click(await screen.findByRole("button", { name: "Dai il titolo di membro storico" }));
    await waitFor(() => expect(chiamate("set_club_role")).toEqual([{ _user_id: "u3", _role: "og" }]));

    fireEvent.click(await screen.findByRole("button", { name: "Azioni su nuovo" }));
    fireEvent.click(await screen.findByRole("button", { name: "Rimuovi dal club" }));
    expect(await screen.findByText("Rimuovere nuovo dal club? Le gare che ha finito restano nel punteggio.")).toBeTruthy();
    expect(chiamate("remove_club_member")).toEqual([]);
    fireEvent.click(pulsante("Sì, conferma"));
    await waitFor(() => expect(chiamate("remove_club_member")).toEqual([{ _user_id: "u3" }]));
  });

  it("un solo vice: finché c'è, agli altri non si può dare il ruolo", async () => {
    mostraPagina(<Club />);
    fireEvent.click(await screen.findByRole("button", { name: "Azioni su nuovo" }));
    expect(await screen.findByRole("button", { name: "Rimuovi dal club" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Nomina vice-capitano" })).toBeNull();
  });

  it("il capitano non può lasciare il club con altri membri dentro: prima passa il ruolo", async () => {
    mostraPagina(<Club />);
    fireEvent.click(await screen.findByRole("button", { name: "Opzioni del club" }));
    fireEvent.click(await screen.findByRole("button", { name: "Lascia il club" }));
    expect(await screen.findByText("Prima passa il ruolo di capitano a un altro membro.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Lascia il club" })).toBeNull();
    expect(pulsante("Resto")).toBeTruthy();
  });

  it("un membro lascia il club e torna alla scheda Club, che senza un club è «Scopri i club»", async () => {
    quandoRpc("club_detail", scheda({ my_role: "member", invite_code: null, pending_requests: null }));
    quandoRpc("leave_club", null);
    mostraPagina(<Club />);
    fireEvent.click(await screen.findByRole("button", { name: "Opzioni del club" }));
    fireEvent.click(await screen.findByRole("button", { name: "Lascia il club" }));
    expect(await screen.findByText("I punti che hai fatto restano al club. Puoi entrare subito in un altro club.")).toBeTruthy();
    fireEvent.click(pulsante("Lascia il club"));
    await waitFor(() => expect(rotta.navigazioni).toEqual([{ to: "/app/club" }]));
    expect(chiamate("leave_club")).toHaveLength(1);
  });
});

describe("club · segnala", () => {
  it("serve un motivo (il pulsante lo dice); poi parte con motivo e dettagli, e ringrazia", () => {
    const invia = vi.fn();
    mostraPagina(<ReportScreen clubId="k1" clubName="Whyrun Milano" isPost={false} sent={false} onSend={invia} />);
    expect(screen.getByText("Cosa non va in Whyrun Milano?")).toBeTruthy();
    expect(pulsante("Scegli un motivo")).toBeDisabled();
    fireEvent.click(screen.getByRole("radio", { name: "Spam o truffa" }));
    fireEvent.change(screen.getByLabelText("Aggiungi dettagli (facoltativo)"), { target: { value: "Vendono pettorali." } });
    fireEvent.click(pulsante("Invia segnalazione"));
    expect(invia).toHaveBeenCalledWith("spam", "Vendono pettorali.");
    cleanup();
    mostraPagina(<ReportScreen clubId="k1" clubName="Whyrun Milano" isPost={false} sent onSend={invia} />);
    expect(screen.getByRole("status").textContent).toBe("Grazie, segnalazione inviata");
  });
});
