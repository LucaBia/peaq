import type { ComponentType } from "react";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { correctableSports, InviteScreen, sportsHeldByRaces } from "@/components/app/Account";
import { FaqScreen } from "@/components/app/Settings";
import { Route as RottaPrivacy } from "@/routes/_authenticated/app.privacy";
import { Route as RottaImpostazioni } from "@/routes/_authenticated/app.settings";
import { Route as RottaSport } from "@/routes/_authenticated/app.sports";
import { mostraPagina, tra } from "@/test/aiuti";
import { azzeraDb, cartella, chiamate, erroreDb, fileRimossi, funzioniChiamate, quandoRpc, senzaConnessione, tabella } from "@/test/dbFinto";
import { azzeraRotta, rotta } from "@/test/routerFinto";

vi.mock("@/integrations/supabase/client", async () => ({ supabase: (await import("@/test/dbFinto")).supabase }));
vi.mock("@tanstack/react-router", async (vero) => (await import("@/test/routerFinto")).routerFinto(await vero()));
vi.mock("sonner", async (vero) => ({ ...(await vero<typeof import("sonner")>()), toast: vi.fn() }));

/**
 * Impostazioni: «Elimina account» (routes/_authenticated/app.settings.tsx) e «Scarica i miei dati» in Privacy
 * (routes/_authenticated/app.privacy.tsx), sul database finto.
 */
const Impostazioni = RottaImpostazioni.options.component as ComponentType, Privacy = RottaPrivacy.options.component as ComponentType, Sport = RottaSport.options.component as ComponentType;
const pulsante = (name: string | RegExp) => screen.getByRole("button", { name }) as HTMLButtonElement;

beforeEach(() => {
  azzeraDb(); azzeraRotta();
  tabella("athlete_profiles", [{ user_id: "io", username: "elenab", bib_number: 236, discipline: "run" }]);
  tabella("user_roles", []);
});

describe("impostazioni · elimina account", () => {
  it("chiede conferma dicendo cosa resta; poi toglie i documenti, i loro file e l'account, e porta fuori dall'app", async () => {
    cartella("io", ["medical_certificate-1.pdf", "membership_card-2.jpg"]);
    quandoRpc("forget_my_documents", null);
    let fileTolti = -1;
    quandoRpc("delete_my_account", () => { fileTolti = fileRimossi().length; return null; });
    mostraPagina(<Impostazioni />);

    fireEvent.click(await screen.findByRole("button", { name: "Elimina account" }));
    expect(await screen.findByRole("heading", { name: "Eliminare l'account?" })).toBeTruthy();
    expect(screen.getByText("Profilo, pettorale e rating saranno eliminati per sempre. I risultati delle gare restano, senza il tuo nome. Non si può annullare.")).toBeTruthy();
    // «Tieni il mio account» chiude senza toccare niente.
    fireEvent.click(pulsante("Tieni il mio account"));
    expect(funzioniChiamate()).toEqual([]);

    fireEvent.click(await screen.findByRole("button", { name: "Elimina account" }));
    fireEvent.click(await screen.findByRole("button", { name: "Elimina account" }));
    await waitFor(() => expect(rotta.navigazioni).toEqual([{ to: "/welcome", replace: true }]));
    // Prima le righe dei documenti, poi i file, per ultimo l'account: se un passo fallisce l'account resta.
    expect(funzioniChiamate()).toEqual(["forget_my_documents", "delete_my_account"]);
    expect(fileRimossi()).toEqual(["io/medical_certificate-1.pdf", "io/membership_card-2.jpg"]);
    expect(fileTolti).toBe(2);
  });

  it("se un passo fallisce lo dice, l'account resta e si può riprovare", async () => {
    quandoRpc("forget_my_documents", null);
    quandoRpc("delete_my_account", erroreDb("Failed to fetch"));
    mostraPagina(<Impostazioni />);
    fireEvent.click(await screen.findByRole("button", { name: "Elimina account" }));
    fireEvent.click(await screen.findByRole("button", { name: "Elimina account" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/^Connessione assente o errore del server/);
    expect(rotta.navigazioni).toEqual([]);
    expect(pulsante("Elimina account")).not.toBeDisabled();
  });

  it("a un admin il pulsante non viene offerto: al suo posto c'è il perché", async () => {
    tabella("user_roles", [{ role: "admin" }]);
    mostraPagina(<Impostazioni />);
    expect(await screen.findByText("Sei admin: prima va tolto il ruolo, poi potrai eliminare l'account.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Elimina account" })).toBeNull();
    expect(screen.getByRole("link", { name: "Pannello admin" }).getAttribute("href")).toBe("/admin");
  });

  it("le righe del profilo: il pettorale si legge ma non si cambia da qui; il nome utente non è più nella lista (Figma B4)", async () => {
    mostraPagina(<Impostazioni />);
    expect((await screen.findByText("Il mio pettorale")).parentElement!.textContent).toContain("#236");
    expect(screen.getByText("Il mio pettorale").closest("a, button")).toBeNull();
    expect(screen.queryByText("Nome utente")).toBeNull();
    expect(screen.getByRole("link", { name: /Certificato medico.*Non aggiunto/ }).getAttribute("href")).toBe("/app/documents");
  });

  it("uscire chiede conferma e porta alla schermata iniziale", async () => {
    mostraPagina(<Impostazioni />);
    fireEvent.click(await screen.findByRole("button", { name: "Esci" }));
    expect(await screen.findByRole("heading", { name: "Uscire da PEAQ?" })).toBeTruthy();
    fireEvent.click(pulsante("Esci"));
    await waitFor(() => expect(rotta.navigazioni).toEqual([{ to: "/welcome", replace: true }]));
  });
});

/**
 * Prima di eliminare l'account si annullano le iscrizioni alle gare in programma, con le regole di sempre, e si aspetta
 * il rimborso in sospeso (scelta 8 del 9 dicembre, docs/sql/35). L'app lo dice prima; il database lo controlla di nuovo.
 */
describe("impostazioni · elimina account con gare in programma", () => {
  /** Una gara pubblicata come la legge «Le mie gare» (le colonne che servono). */
  const gara = (id: string, title: string, over: Record<string, unknown> = {}) => ({
    id, title, status: "published", discipline: "run", starts_at: tra(24 * 10), date_tbd: false, location: "Milano", capacity: 60,
    image_path: null, invite_only: false, price_cents: 1000, format: "classic", signup_mode: "register", signup_open: true, ...over,
  });
  const iscrizione = (event_id: string, status: string) => ({ event_id, status, offered_until: null });
  const apriFoglio = async () => { fireEvent.click(await screen.findByRole("button", { name: "Elimina account" })); };

  it("con gare in programma lo dice prima di eliminare: ogni gara con il suo link, e il pulsante spento dice cosa manca", async () => {
    cartella("io", ["medical_certificate-1.pdf"]);
    tabella("events", [
      gara("g1", "Night 10K", { starts_at: tra(24 * 10) }),
      gara("g2", "Gravel Crit", { starts_at: tra(24 * 20) }),
      // Data in arrivo: la data scritta è solo indicativa, la gara è comunque in programma.
      gara("g3", "Corsa d'inverno", { date_tbd: true, starts_at: tra(-24 * 30), signup_mode: "choose_league", price_cents: 0 }),
      gara("g4", "Corsa di ieri", { starts_at: tra(-24) }),
    ]);
    tabella("registrations", [iscrizione("g1", "pending_payment"), iscrizione("g2", "waiting"), iscrizione("g3", "confirmed"), iscrizione("g4", "confirmed")]);
    mostraPagina(<Impostazioni />);
    await apriFoglio();

    expect((await screen.findByText("Prima annulla le tue iscrizioni")).parentElement!.textContent).toContain("apri ognuna e annulla l'iscrizione (o esci dalla lista d'attesa)");
    const gare = within(screen.getByRole("list", { name: "Gare da annullare" })).getAllByRole("link");
    expect(gare.map((a) => a.getAttribute("href"))).toEqual(["/app/events/g1", "/app/events/g2", "/app/events/g3"]);
    expect(gare.map((a) => a.textContent)).toEqual([expect.stringMatching(/^Night 10K.* · Da pagare$/), expect.stringMatching(/^Gravel Crit.* · In lista d'attesa$/), "Corsa d'invernoData in arrivo · Confermato"]);
    // La gara di ieri non conta: dopo il via l'iscrizione non si annulla più.
    expect(screen.queryByText("Corsa di ieri")).toBeNull();
    // Nessuna promessa di rimborso: le regole le dice la pagina della gara quando si annulla.
    expect(screen.queryByText(/rimbors/)).toBeNull();

    const spento = pulsante("Prima annulla le iscrizioni");
    expect(spento).toBeDisabled();
    fireEvent.click(spento);
    expect(funzioniChiamate()).toEqual([]);
    expect(fileRimossi()).toEqual([]);
  });

  it("annullate le iscrizioni, la volta dopo l'account si elimina", async () => {
    tabella("events", [gara("g1", "Night 10K")]);
    tabella("registrations", [iscrizione("g1", "confirmed")]);
    quandoRpc("forget_my_documents", null);
    quandoRpc("delete_my_account", null);
    mostraPagina(<Impostazioni />);
    await apriFoglio();
    expect(await screen.findByRole("button", { name: "Prima annulla le iscrizioni" })).toBeDisabled();
    fireEvent.click(pulsante("Tieni il mio account"));

    // L'atleta annulla dalla pagina della gara, poi torna qui.
    tabella("registrations", [iscrizione("g1", "cancelled_by_user")]);
    await apriFoglio();
    fireEvent.click(await screen.findByRole("button", { name: "Elimina account" }));
    await waitFor(() => expect(rotta.navigazioni).toEqual([{ to: "/welcome", replace: true }]));
    expect(funzioniChiamate()).toEqual(["forget_my_documents", "delete_my_account"]);
  });

  it("una gara già partita non ferma l'eliminazione, anche senza risultati", async () => {
    tabella("events", [gara("g4", "Corsa di ieri", { starts_at: tra(-24) })]);
    tabella("registrations", [iscrizione("g4", "confirmed")]);
    quandoRpc("forget_my_documents", null);
    quandoRpc("delete_my_account", null);
    mostraPagina(<Impostazioni />);
    await apriFoglio();
    fireEvent.click(await screen.findByRole("button", { name: "Elimina account" }));
    await waitFor(() => expect(rotta.navigazioni).toEqual([{ to: "/welcome", replace: true }]));
    expect(funzioniChiamate()).toEqual(["forget_my_documents", "delete_my_account"]);
  });

  it("se il database risponde che c'è ancora una gara che qui non si vede, lo dice, spiega a chi scrivere e non tocca niente", async () => {
    cartella("io", ["medical_certificate-1.pdf"]);
    // Per esempio una gara ritirata dal pannello: l'atleta non la legge più, il database sì (docs/sql/35).
    quandoRpc("forget_my_documents", erroreDb("future_registrations"));
    quandoRpc("delete_my_account", null);
    mostraPagina(<Impostazioni />);
    await apriFoglio();
    fireEvent.click(await screen.findByRole("button", { name: "Elimina account" }));

    expect((await screen.findByText(/che qui non compare/)).textContent).toMatch(/^Prima annulla le tue iscrizioni.*Scrivi a peaqrace@gmail\.com/);
    expect(pulsante("Prima annulla le iscrizioni")).toBeDisabled();
    expect(funzioniChiamate()).toEqual(["forget_my_documents"]);
    expect(fileRimossi()).toEqual([]);
    expect(rotta.navigazioni).toEqual([]);
  });

  it("se un'iscrizione arriva da un altro telefono mentre il foglio è aperto, il controllo prima di eliminare la trova", async () => {
    tabella("events", [gara("g1", "Night 10K")]);
    quandoRpc("forget_my_documents", null);
    quandoRpc("delete_my_account", null);
    mostraPagina(<Impostazioni />);
    await apriFoglio();
    const elimina = await screen.findByRole("button", { name: "Elimina account" });
    tabella("registrations", [iscrizione("g1", "offered")]);
    fireEvent.click(elimina);

    const gare = within(await screen.findByRole("list", { name: "Gare da annullare" })).getAllByRole("link");
    expect(gare.map((a) => a.textContent)).toEqual([expect.stringMatching(/^Night 10K.* · Posto offerto$/)]);
    expect(pulsante("Prima annulla le iscrizioni")).toBeDisabled();
    expect(funzioniChiamate()).toEqual([]);
  });

  it("con un rimborso ancora da fare aspetta: lo spiega e il pulsante lo dice", async () => {
    tabella("payments", [{ user_id: "io", status: "to_refund" }]);
    mostraPagina(<Impostazioni />);
    await apriFoglio();
    expect((await screen.findByText("C'è ancora un rimborso da fare")).parentElement!.textContent).toContain("senza l'account non sapremmo a chi mandarlo");
    expect(pulsante("Aspetta il rimborso")).toBeDisabled();
    expect(funzioniChiamate()).toEqual([]);
  });

  it("se il database risponde che c'è un rimborso da fare, dice lo stesso", async () => {
    quandoRpc("forget_my_documents", erroreDb("refund_pending"));
    mostraPagina(<Impostazioni />);
    await apriFoglio();
    fireEvent.click(await screen.findByRole("button", { name: "Elimina account" }));
    expect(await screen.findByRole("button", { name: "Aspetta il rimborso" })).toBeDisabled();
    expect(screen.getByText("C'è ancora un rimborso da fare")).toBeTruthy();
    expect(funzioniChiamate()).toEqual(["forget_my_documents"]);
  });

  it("se il controllo non si legge, non elimina niente: dice l'errore", async () => {
    quandoRpc("forget_my_documents", null);
    quandoRpc("delete_my_account", null);
    mostraPagina(<Impostazioni />);
    await apriFoglio();
    const elimina = await screen.findByRole("button", { name: "Elimina account" });
    senzaConnessione();
    fireEvent.click(elimina);
    expect((await screen.findByRole("alert")).textContent).toMatch(/^Connessione assente o errore del server/);
    expect(funzioniChiamate()).toEqual([]);
    expect(rotta.navigazioni).toEqual([]);
  });
});

describe("privacy · scarica i miei dati", () => {
  let salvato: { nome: string; file: Blob } | null;
  const leggi = (b: Blob) => new Promise<Record<string, unknown>>((ok) => { const r = new FileReader(); r.onload = () => ok(JSON.parse(String(r.result)) as Record<string, unknown>); r.readAsText(b); });
  beforeEach(() => {
    salvato = null;
    let ultimo: Blob | null = null;
    // Il browser vero salva il file nei download: qui si guarda che file sarebbe, con quale nome.
    URL.createObjectURL = vi.fn((b: Blob) => { ultimo = b; return "blob:finto"; });
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) { if (this.download && ultimo) salvato = { nome: this.download, file: ultimo }; });
    quandoRpc("my_privacy", [{ public_profile: true, show_in_rankings: true, accept_followers: true, photo_consent: false }]);
    quandoRpc("list_blocked", []);
    quandoRpc("my_details", [{ first_name: "Elena", last_name: "Bianchi", emergency_contact_name: "Marta Rossi", emergency_contact_phone: "333 1234567" }]);
    quandoRpc("list_following", [{ user_id: "u2", username: "marcot" }]);
    quandoRpc("list_followers", []);
    tabella("athlete_ratings", [{ user_id: "io", discipline: "run", rating: 312, league: "collina" }]);
    tabella("results", [{ user_id: "io", event_id: "g1", status: "finished", position_wave: 3 }]);
  });
  afterEach(() => { vi.restoreAllMocks(); });

  it("salva subito un file con i miei dati: profilo, rating, risultati, dati personali, chi seguo", async () => {
    mostraPagina(<Privacy />);
    fireEvent.click(await screen.findByRole("button", { name: "Scarica i miei dati" }));
    // Dice cosa manca (file dei documenti, chat delle gare, segnalazioni, post dei club lasciati) e a chi chiederlo.
    expect((await screen.findByText(/^File salvato su questo dispositivo/)).textContent).toContain("Non ci sono i file dei documenti, i messaggi nelle chat delle gare e le segnalazioni che hai fatto: per averli scrivi a peaqrace@gmail.com.");
    expect(salvato!.nome).toBe(`peaq-elenab-${new Date().toISOString().slice(0, 10)}.json`);
    const file = await leggi(salvato!.file);
    expect(file).toMatchObject({ app: "PEAQ Race", user_id: "io", email: "elena@example.com", not_read: [] });
    const data = file["data"] as Record<string, unknown>;
    expect(data["athlete_profiles"]).toEqual([{ user_id: "io", username: "elenab", bib_number: 236, discipline: "run" }]);
    expect(data["athlete_ratings"]).toEqual([{ user_id: "io", discipline: "run", rating: 312, league: "collina" }]);
    expect(data["results"]).toHaveLength(1);
    expect(data["athlete_details"]).toMatchObject({ first_name: "Elena", emergency_contact_name: "Marta Rossi" });
    expect(data["following"]).toEqual(["marcot"]);
    // Pagamenti, crediti, iscrizioni: ci sono anche quando sono vuoti, così si vede che sono stati letti.
    for (const parte of ["registrations", "payments", "race_credits", "notifications", "followers", "blocked"]) expect(data[parte]).toEqual([]);
  });

  it("ci sono anche inviti, codici sconto, club, richieste, uscite e post scritti nei club", async () => {
    tabella("invites", [{ inviter_id: "io", invited_user_id: "u2" }, { inviter_id: "u3", invited_user_id: "io" }]);
    tabella("discount_redemptions", [{ user_id: "io", code_id: "c1", discount_cents: 500 }]);
    tabella("club_members", [{ user_id: "io", club_id: "k1", role: "member" }]);
    tabella("club_join_requests", [{ user_id: "io", club_id: "k1", status: "accepted" }]);
    tabella("club_outing_participants", [{ user_id: "io", outing_id: "o1" }]);
    tabella("club_posts", [{ author_id: "io", club_id: "k1", body: "Ci vediamo domenica" }, { author_id: "u2", club_id: "k1", body: "Ok" }]);
    mostraPagina(<Privacy />);
    fireEvent.click(await screen.findByRole("button", { name: "Scarica i miei dati" }));
    await screen.findByText(/^File salvato su questo dispositivo/);
    const data = (await leggi(salvato!.file))["data"] as Record<string, unknown>;
    expect(data["invites_sent"]).toEqual([{ inviter_id: "io", invited_user_id: "u2" }]);
    expect(data["invited_by"]).toEqual([{ inviter_id: "u3", invited_user_id: "io" }]);
    expect(data["discount_redemptions"]).toHaveLength(1);
    expect(data["club_members"]).toHaveLength(1);
    expect(data["club_join_requests"]).toHaveLength(1);
    expect(data["club_outing_participants"]).toHaveLength(1);
    expect(data["club_posts"]).toEqual([{ author_id: "io", club_id: "k1", body: "Ci vediamo domenica" }]);
  });

  it("se una parte non si legge il file si salva lo stesso, la elenca, e la pagina lo dice", async () => {
    quandoRpc("list_followers", erroreDb("Failed to fetch"));
    mostraPagina(<Privacy />);
    fireEvent.click(await screen.findByRole("button", { name: "Scarica i miei dati" }));
    expect(await screen.findByText(/^File salvato, ma alcune parti non si sono potute leggere/)).toBeTruthy();
    const file = await leggi(salvato!.file);
    expect(file["not_read"]).toEqual(["followers"]);
    expect(file["data"]).not.toHaveProperty("followers");
  });

  it("senza connessione non salva un file vuoto: dice l'errore", async () => {
    mostraPagina(<Privacy />);
    const scarica = await screen.findByRole("button", { name: "Scarica i miei dati" });
    senzaConnessione();
    fireEvent.click(scarica);
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(salvato).toBeNull();
  });

  it("gli interruttori della privacy si salvano al tocco, tutti insieme", async () => {
    quandoRpc("save_privacy", null);
    mostraPagina(<Privacy />);
    fireEvent.click(await screen.findByRole("switch", { name: /Foto e video delle gare/ }));
    await waitFor(() => expect(chiamate("save_privacy")).toEqual([{ _public_profile: true, _show_in_rankings: true, _accept_followers: true, _photo_consent: true }]));
    expect(screen.getByRole("switch", { name: /Foto e video delle gare/ }).getAttribute("aria-checked")).toBe("true");
  });

  it("ogni «Sblocca» dice chi sblocca", async () => {
    quandoRpc("list_blocked", [{ user_id: "u3", username: "luciaf", bib_number: 412 }, { user_id: "u4", username: "pietroz", bib_number: null }]);
    quandoRpc("unblock_athlete", null);
    mostraPagina(<Privacy />);
    const sblocca = await screen.findByRole("button", { name: "Sblocca pietroz" });
    expect(sblocca.textContent).toBe("Sblocca");
    expect(screen.getByRole("button", { name: "Sblocca luciaf" })).toBeTruthy();
  });

  it("il consenso alle foto sta da solo, dopo i dati e i testi legali (Figma B4.11)", async () => {
    mostraPagina(<Privacy />);
    const foto = await screen.findByRole("switch", { name: /Foto e video delle gare/ });
    const scarica = screen.getByRole("button", { name: "Scarica i miei dati" });
    expect(scarica.compareDocumentPosition(foto) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getAllByRole("switch").at(-1)).toBe(foto);
  });

  it("se il salvataggio fallisce l'interruttore torna com'era e compare l'errore", async () => {
    quandoRpc("save_privacy", erroreDb("Failed to fetch"));
    mostraPagina(<Privacy />);
    fireEvent.click(await screen.findByRole("switch", { name: /Profilo pubblico/ }));
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.getByRole("switch", { name: /Profilo pubblico/ }).getAttribute("aria-checked")).toBe("true");
  });
});

describe("i miei sport · correggere il tempo dichiarato (fino alla prima gara)", () => {
  const dichiarato = { user_id: "io", run_distance_km: 5, run_time_seconds: 35 * 60, bike_wkg: null, run_weekly_band: null, bike_weekly_band: null };
  const rating = (gare: number) => ({ user_id: "io", discipline: "run", rating: 250, league: "collina", rated_races: gare });

  it("prima della prima gara il tempo si vede e si corregge: si salva solo il tempo, il rating di partenza si ricalcola nel database", async () => {
    tabella("athlete_performance", [dichiarato]);
    tabella("athlete_ratings", [rating(0)]);
    tabella("results", []);
    quandoRpc("save_performance", null);
    mostraPagina(<Sport />);
    expect(await screen.findByText(/si può correggere fino alla tua prima gara in quello sport/)).toBeTruthy();
    expect((screen.getByLabelText("Min") as HTMLInputElement).value).toBe("35");
    expect((screen.getByLabelText("Sec") as HTMLInputElement).value).toBe("00");
    expect(pulsante("Nessuna modifica da salvare")).toBeDisabled();
    // 35' invece di 25' sui 5 km: si corregge.
    fireEvent.change(screen.getByLabelText("Min"), { target: { value: "25" } });
    fireEvent.click(pulsante("Salva"));
    await waitFor(() => expect(chiamate("save_performance")).toEqual([{ _run_distance_km: 5, _run_time_seconds: 25 * 60, _bike_wkg: null }]));
    expect(await screen.findByText("Salvato.")).toBeTruthy();
    // Lo sport non cambia: niente set_discipline, e niente fasce «Non lo so».
    expect(funzioniChiamate()).toEqual(["save_performance"]);
  });

  it("dopo una gara che ha mosso il rating, o una gara corsa e pubblicata in quello sport, il tempo non si corregge più", async () => {
    tabella("athlete_performance", [dichiarato]);
    tabella("athlete_ratings", [rating(1)]);
    tabella("results", []);
    const { unmount } = mostraPagina(<Sport />);
    expect(await screen.findByRole("button", { name: "Nessuna modifica da salvare" })).toBeDisabled();
    expect(screen.queryByLabelText("Min")).toBeNull();
    unmount();

    tabella("athlete_ratings", [rating(0)]);
    tabella("results", [{ user_id: "io", discipline: "run", status: "finished", state: "published" }]);
    mostraPagina(<Sport />);
    expect(await screen.findByRole("button", { name: "Nessuna modifica da salvare" })).toBeDisabled();
    expect(screen.queryByLabelText("Min")).toBeNull();
  });

  it("aggiungere la bici chiede i W/kg come alla registrazione; la corsa, già corsa, tiene il suo tempo", async () => {
    tabella("athlete_performance", [dichiarato]);
    tabella("athlete_ratings", [rating(2)]);
    tabella("results", []);
    quandoRpc("save_performance", null);
    quandoRpc("set_discipline", null);
    mostraPagina(<Sport />);
    fireEvent.click(await screen.findByRole("radio", { name: /Corsa e bici/ }));
    expect(screen.queryByLabelText("Min")).toBeNull();
    fireEvent.change(document.getElementById("wkg")!, { target: { value: "3,5" } });
    fireEvent.click(pulsante("Salva"));
    await waitFor(() => expect(chiamate("set_discipline")).toEqual([{ _discipline: "both" }]));
    expect(chiamate("save_performance")).toEqual([{ _run_distance_km: 5, _run_time_seconds: 35 * 60, _bike_wkg: 3.5 }]);
  });

  it("la regola è quella del database: nessuna gara che ha mosso il rating, nessun risultato pubblicato da arrivato o ritirato", () => {
    const r = [{ discipline: "run", rated_races: 0 }, { discipline: "bike", rated_races: 0 }];
    expect(correctableSports(r, [])).toEqual(["run", "bike"]);
    expect(correctableSports(r, [{ discipline: "bike", status: "dnf" }])).toEqual(["run"]);
    // Non partito o squalificato: il tempo resta correggibile.
    expect(correctableSports(r, [{ discipline: "run", status: "dns" }, { discipline: "run", status: "dsq" }])).toEqual(["run", "bike"]);
    expect(correctableSports([{ discipline: "run", rated_races: 2 }], [])).toEqual([]);
  });
  it("un posto in una gara futura con più partenze tiene ferma la correzione; una gara con una sola partenza (la pilota) o già corsa no", () => {
    const ora = Date.parse("2026-12-10T10:00:00Z");
    const gara = (id: string, discipline: string, startsAt: string | null, partenze: number) => ({ id, discipline, startsAt, waves: Array.from({ length: partenze }, () => ({})) });
    const gare = [gara("crit", "bike", "2027-03-27T09:00:00Z", 4), gara("pilota", "run", "2027-01-31T15:05:00Z", 1), gara("vecchia", "run", "2026-11-01T09:00:00Z", 3), gara("altra", "run", "2027-05-01T09:00:00Z", 3)];
    expect(sportsHeldByRaces(gare, { crit: {}, pilota: {}, vecchia: {} }, ora)).toEqual(["bike"]);
    expect(sportsHeldByRaces(gare, { pilota: {} }, ora)).toEqual([]);
    expect(sportsHeldByRaces([gara("doppia", "both", null, 2)], { doppia: {} }, ora)).toEqual(["run", "bike"]);
  });
});

describe("FAQ (scelta 60 del 9 dicembre)", () => {
  it("ci sono le assenze e le griglie, con le regole di docs/01 e docs/06, senza «onda»", () => {
    mostraPagina(<FaqScreen />);
    const risposta = (domanda: string) => screen.getByText(domanda).closest("details")!.querySelector("p")!.textContent!;
    const assenze = risposta("E se non posso venire a una gara?");
    expect(assenze).toContain("gratis fino a 48 ore prima del via (24 ore dalla Tappa 6)");
    expect(assenze).toContain("dopo due assenze senza annullare in 6 mesi non puoi iscriverti per una settimana");
    const griglie = risposta("Come funzionano le griglie di partenza?");
    expect(griglie).toContain("Dentro ogni partenza la griglia segue il rating: davanti chi ce l'ha più alto");
    expect(griglie).toContain("Nella gara pilota non ci sono posizioni in griglia");
    expect(griglie).not.toMatch(/\bond[ae]\b|due minuti/);
  });
});

describe("invita un amico (Figma B7b)", () => {
  const scrivi = vi.fn(() => Promise.resolve());
  beforeEach(() => {
    vi.mocked(toast).mockClear(); scrivi.mockClear();
    Object.defineProperty(navigator, "clipboard", { value: { writeText: scrivi }, configurable: true });
  });
  afterEach(() => { Reflect.deleteProperty(navigator, "share"); });

  it("dove il browser non condivide, il pulsante grande copia il link e un avviso lo dice", async () => {
    mostraPagina(<InviteScreen code="abc123" />);
    expect(screen.getByText(/^Chi entra dal tuo link ha la prima gara a metà prezzo/)).toBeTruthy();
    const copia = screen.getAllByRole("button", { name: "Copia link" });
    expect(copia).toHaveLength(1);
    fireEvent.click(copia[0]!);
    await waitFor(() => expect(toast).toHaveBeenCalledWith("Link di invito copiato"));
    expect(scrivi).toHaveBeenCalledWith(expect.stringMatching(/\/signup\?invite=abc123$/));
  });

  it("sul telefono: «Copia» accanto al link e «Condividi il link» in basso", () => {
    Object.defineProperty(navigator, "share", { value: vi.fn(() => Promise.resolve()), configurable: true });
    mostraPagina(<InviteScreen code="abc123" />);
    expect(screen.getByRole("button", { name: "Copia link" }).textContent).toBe("Copia");
    fireEvent.click(screen.getByRole("button", { name: "Condividi il link" }));
    expect(navigator.share).toHaveBeenCalledWith({ url: expect.stringMatching(/invite=abc123$/), text: "Gareggia con me su PEAQ" });
  });
});
