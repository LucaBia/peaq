import { useState, type ReactNode } from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BibStep } from "@/components/app/onboarding/BibStep";
import { ClosingStep } from "@/components/app/onboarding/ClosingStep";
import { OnboardingCtx, type Ctx, type Draft, type OnboardingData } from "@/components/app/onboarding/context";
import { DisciplineStep } from "@/components/app/onboarding/DisciplineStep";
import { NotificationsStep } from "@/components/app/onboarding/NotificationsStep";
import { NumberStep } from "@/components/app/onboarding/NumberStep";
import { PerformanceStep } from "@/components/app/onboarding/PerformanceStep";
import { PersonalStep } from "@/components/app/onboarding/PersonalStep";
import { Tutorial } from "@/components/app/Tutorial";
import { AppLangProvider } from "@/lib/app/i18n";
import { LEGAL_VERSION } from "@/lib/app/legalVersion";
import { mostra } from "@/test/aiuti";
import { azzeraDb, chiamate, erroreDb, funzioniChiamate, quandoRpc, scritture, tabella } from "@/test/dbFinto";

vi.mock("@/integrations/supabase/client", async () => ({ supabase: (await import("@/test/dbFinto")).supabase }));

/**
 * Registrazione: i passi dell'onboarding uno per uno, come li vede un nuovo atleta, con il database finto.
 * La pagina vera (routes/_authenticated/onboarding.tsx) dà a ogni passo la bozza, «vai al passo n» e «rileggi»:
 * qui lo fa `Passo`, che tiene la bozza come la pagina.
 */
const vaiA = vi.fn(async (_n: number) => {}), rileggi = vi.fn(async () => {});
const dati = (profile: Record<string, unknown> | null, altro: Partial<Record<keyof OnboardingData, unknown>> = {}) =>
  ({ profile, priv: null, perf: null, ratings: [], progression: null, progress: null, documents: [], ...altro }) as unknown as OnboardingData;

/** `termini`: la versione di Termini e Privacy spuntata alla registrazione (di solito quella di adesso). */
function Passo({ data, bozza, termini = LEGAL_VERSION, children }: { data: OnboardingData; bozza?: Draft; termini?: string | null; children: ReactNode }) {
  const [draft, setDraft] = useState<Draft>(bozza ?? {});
  const ctx: Ctx = { userId: "io", data, legalAtSignup: termini, draft, setDraft: (p) => setDraft((d) => ({ ...d, ...p })), goTo: vaiA, back: () => {}, refresh: rileggi };
  return <OnboardingCtx.Provider value={ctx}>{children}</OnboardingCtx.Provider>;
}
const pulsante = (name: string | RegExp) => screen.getByRole("button", { name }) as HTMLButtonElement;
const campo = (id: string) => document.getElementById(id) as HTMLInputElement;
/** Il campo, appena la schermata è disegnata. */
const campoPronto = (id: string) => waitFor(() => { const el = campo(id); if (!el) throw new Error(`manca il campo ${id}`); return el; });

beforeEach(() => { azzeraDb(); vaiA.mockClear(); rileggi.mockClear(); });

describe("registrazione · passo 1: nome utente e dati personali", () => {
  it("il pulsante dice cosa manca, una cosa alla volta, e alla fine salva nome utente, nascita, genere e città", async () => {
    quandoRpc("username_available", true);
    quandoRpc("save_personal_info", null);
    quandoRpc("accept_legal", null);
    tabella("cities", [{ id: "it-padova", name: "Padova", region: "Veneto", country_code: "IT" }, { id: "it-milano", name: "Milano", region: "Lombardia", country_code: "IT" }]);
    await mostra(<Passo data={dati(null)}><PersonalStep /></Passo>, { pagina: false });

    expect(await screen.findByRole("button", { name: "Scegli un nome utente" })).toBeDisabled();
    // Il nome utente si scrive come viene: l'app toglie maiuscole e spazi, poi chiede al database se è libero.
    fireEvent.change(campo("username"), { target: { value: "Elena B" } });
    expect(campo("username").value).toBe("elenab");
    expect(await screen.findByText("Disponibile")).toBeTruthy();
    expect(chiamate("username_available")).toEqual([{ _username: "elenab" }]);
    expect(pulsante("Inserisci la data di nascita")).toBeDisabled();

    // Età minima 18 anni: con una data troppo recente il pulsante lo dice.
    fireEvent.change(campo("dob"), { target: { value: `${new Date().getFullYear() - 10}-01-01` } });
    expect(pulsante("Devi avere almeno 18 anni")).toBeDisabled();
    fireEvent.change(campo("dob"), { target: { value: "1995-05-20" } });
    expect(pulsante("Scegli il genere")).toBeDisabled();

    fireEvent.click(campo("gender"));
    fireEvent.click(await screen.findByRole("option", { name: "Donna" }));
    expect(await screen.findByRole("button", { name: "Scegli la città" })).toBeDisabled();

    fireEvent.click(campo("city"));
    fireEvent.click(await screen.findByRole("option", { name: /Padova/ }));
    const avanti = await screen.findByRole("button", { name: "Avanti" });
    expect(avanti).not.toBeDisabled();
    fireEvent.click(avanti);

    await waitFor(() => expect(vaiA).toHaveBeenCalledWith(2));
    expect(chiamate("save_personal_info")).toEqual([{ _username: "elenab", _dob: "1995-05-20", _gender: "female", _nationality: null, _city_id: "it-padova" }]);
    // Termini e Privacy accettati alla registrazione: salvati con la versione, una volta.
    expect(chiamate("accept_legal")).toEqual([{ _version: LEGAL_VERSION }]);
  });

  it("un nome utente già preso o con caratteri non ammessi si vede subito, e il pulsante resta spento", async () => {
    quandoRpc("username_available", false);
    await mostra(<Passo data={dati(null)}><PersonalStep /></Passo>, { pagina: false });
    fireEvent.change(await campoPronto("username"), { target: { value: "marcot" } });
    expect(await screen.findByText("Già preso")).toBeTruthy();
    expect(pulsante("Scegli un nome utente")).toBeDisabled();
    fireEvent.change(campo("username"), { target: { value: "è!" } });
    expect(screen.getByText("Caratteri non validi")).toBeTruthy();
  });

  it("un nome utente con una parola vietata (docs/sql/49): il database lo rifiuta al salvataggio e l'app dice di sceglierne un altro", async () => {
    quandoRpc("username_available", true); quandoRpc("save_personal_info", erroreDb("blocked_word"));
    await mostra(<Passo data={dati(null)} bozza={{ username: "nomenonammesso", dob: "1995-05-20", gender: "female", cityId: "it-padova", cityLabel: "Padova" }}><PersonalStep /></Passo>, { pagina: false });
    fireEvent.click(await screen.findByRole("button", { name: "Avanti" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Questo nome utente contiene una parola non ammessa. Scegline un altro.");
    expect(vaiA).not.toHaveBeenCalled();
  });

  it("chi si era registrato con un testo più vecchio dei Termini (il sito vecchio) non viene segnato sulla versione nuova: glielo chiede l'app dopo", async () => {
    // null: un account del sito vecchio, senza versione; "2026-12-02": una casella spuntata prima del cambio di versione.
    for (const termini of [null, "2026-12-02"]) {
      azzeraDb(); vaiA.mockClear();
      quandoRpc("username_available", true); quandoRpc("save_personal_info", null); quandoRpc("accept_legal", null);
      const { unmount } = await mostra(<Passo data={dati(null)} termini={termini} bozza={{ username: "elenab", dob: "1995-05-20", gender: "female", cityId: "it-padova", cityLabel: "Padova" }}><PersonalStep /></Passo>, { pagina: false });
      fireEvent.click(await screen.findByRole("button", { name: "Avanti" }));
      await waitFor(() => expect(vaiA).toHaveBeenCalledWith(2));
      expect(chiamate("save_personal_info")).toHaveLength(1);
      expect(chiamate("accept_legal")).toEqual([]);
      unmount();
    }
  });

  it("se la verifica del nome utente non riesce lo dice, con «Riprova», invece di chiedere un nome già scritto", async () => {
    quandoRpc("username_available", erroreDb("Failed to fetch"));
    await mostra(<Passo data={dati(null)}><PersonalStep /></Passo>, { pagina: false });
    fireEvent.change(await campoPronto("username"), { target: { value: "elenab" } });
    expect((await screen.findByRole("alert")).textContent).toMatch(/^Connessione assente o errore del server/);
    expect(pulsante("Nome utente da verificare")).toBeDisabled();
    quandoRpc("username_available", true);
    fireEvent.click(pulsante("Riprova"));
    expect(await screen.findByText("Disponibile")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(chiamate("username_available")).toEqual([{ _username: "elenab" }, { _username: "elenab" }]);
  });
});

describe("registrazione · passo 2: sport", () => {
  it("senza scelta il pulsante dice «Scegli uno sport»; con la scelta salva e va avanti", async () => {
    quandoRpc("set_discipline", null);
    await mostra(<Passo data={dati({ username: "elenab", discipline: null })}><DisciplineStep /></Passo>, { pagina: false });
    expect(await screen.findByRole("button", { name: "Scegli uno sport" })).toBeDisabled();
    fireEvent.click(screen.getByRole("radio", { name: /Corsa e bici/ }));
    fireEvent.click(pulsante("Avanti"));
    await waitFor(() => expect(vaiA).toHaveBeenCalledWith(3));
    expect(chiamate("set_discipline")).toEqual([{ _discipline: "both" }]);
    expect(rileggi).toHaveBeenCalled();
  });
});

describe("registrazione · passo 3: pettorale", () => {
  const senzaNumero = dati({ username: "elenab", discipline: "run", bib_number: null });

  it("da 1 a 100 è riservato, un numero libero da 101 a 999 si conferma e diventa il pettorale", async () => {
    quandoRpc("bib_status", "available");
    quandoRpc("claim_bib", 236);
    await mostra(<Passo data={senzaNumero}><NumberStep /></Passo>, { pagina: false });
    expect(await screen.findByRole("button", { name: "Scegli un numero libero" })).toBeDisabled();

    fireEvent.change(campo("bib"), { target: { value: "50" } });
    expect(screen.getByText("Numeri 1–100 riservati ai riconoscimenti")).toBeTruthy();
    expect(pulsante("Scegli un numero libero")).toBeDisabled();
    // I numeri riservati non arrivano nemmeno al database.
    expect(chiamate("bib_status")).toEqual([]);

    fireEvent.change(campo("bib"), { target: { value: "236" } });
    expect(await screen.findByText("Disponibile")).toBeTruthy();
    expect(chiamate("bib_status")).toEqual([{ _number: 236 }]);
    fireEvent.click(pulsante("Conferma numero"));
    await waitFor(() => expect(vaiA).toHaveBeenCalledWith(4));
    expect(chiamate("claim_bib")).toEqual([{ _number: 236 }]);
  });

  it("solo cifre, al massimo quattro: oltre 999 il numero resta scritto e il messaggio dice quali si possono scegliere", async () => {
    await mostra(<Passo data={senzaNumero}><NumberStep /></Passo>, { pagina: false });
    fireEvent.change(await campoPronto("bib"), { target: { value: "12a345" } });
    // Una quarta cifra non sparisce senza dirlo: 1234 non diventa 123 (il numero è per sempre).
    expect(campo("bib").value).toBe("1234");
    expect(screen.getByText("Scegli un numero da 101 a 999")).toBeTruthy();
    expect(pulsante("Scegli un numero libero")).toBeDisabled();
    expect(chiamate("bib_status")).toEqual([]);
  });

  it("se qualcuno lo prende un attimo prima, lo dice e non va avanti", async () => {
    quandoRpc("bib_status", "available");
    quandoRpc("claim_bib", erroreDb("taken"));
    await mostra(<Passo data={senzaNumero} bozza={{ bibInput: "404" }}><NumberStep /></Passo>, { pagina: false });
    fireEvent.click(await screen.findByRole("button", { name: "Conferma numero" }));
    expect(await screen.findByText("Qualcuno ha appena preso questo numero. Scegline un altro.")).toBeTruthy();
    expect(vaiA).not.toHaveBeenCalled();
    expect(pulsante("Scegli un numero libero")).toBeDisabled();
  });

  it("«Sceglilo tu per me» propone un numero libero di tre cifre", async () => {
    quandoRpc("bib_status", "available");
    await mostra(<Passo data={senzaNumero}><NumberStep /></Passo>, { pagina: false });
    fireEvent.click(await screen.findByRole("button", { name: "Sceglilo tu per me" }));
    await waitFor(() => expect(campo("bib").value).toMatch(/^\d{3}$/));
    expect(Number(campo("bib").value)).toBeGreaterThanOrEqual(101);
  });

  it("un numero già salvato (la risposta di prima si era persa): «Conferma» rilegge il profilo e mostra il numero assegnato", async () => {
    quandoRpc("bib_status", "available");
    quandoRpc("claim_bib", erroreDb("already_assigned"));
    const conNumero = dati({ username: "elenab", discipline: "run", bib_number: 236 });
    // Come la pagina vera: «rileggi» porta i dati nuovi del profilo e li restituisce.
    function Rilegge({ dopo }: { dopo: OnboardingData }) {
      const [data, setData] = useState(senzaNumero);
      const [draft, setDraft] = useState<Draft>({ bibInput: "404" });
      const ctx: Ctx = { userId: "io", data, draft, setDraft: (p) => setDraft((d) => ({ ...d, ...p })), goTo: vaiA, back: () => {}, refresh: async () => { setData(dopo); return { data: dopo }; } };
      return <OnboardingCtx.Provider value={ctx}><NumberStep /></OnboardingCtx.Provider>;
    }
    const { unmount } = await mostra(<Rilegge dopo={conNumero} />, { pagina: false });
    fireEvent.click(await screen.findByRole("button", { name: "Conferma numero" }));
    expect(await screen.findByText("Il tuo numero è assegnato.")).toBeTruthy();
    expect(screen.getByText("236")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
    fireEvent.click(pulsante("Avanti"));
    await waitFor(() => expect(vaiA).toHaveBeenCalledWith(4));
    unmount();

    // Se nemmeno la rilettura riesce, lo dice invece di restare in silenzio.
    await mostra(<Rilegge dopo={senzaNumero} />, { pagina: false });
    fireEvent.click(await screen.findByRole("button", { name: "Conferma numero" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/^Connessione assente o errore del server/);
  });

  it("se la verifica del numero non riesce lo dice, con «Riprova», e il pulsante non chiede un numero già scritto", async () => {
    quandoRpc("bib_status", erroreDb("Failed to fetch"));
    await mostra(<Passo data={senzaNumero}><NumberStep /></Passo>, { pagina: false });
    fireEvent.change(await campoPronto("bib"), { target: { value: "404" } });
    expect((await screen.findByRole("alert")).textContent).toMatch(/^Connessione assente o errore del server/);
    expect(pulsante("Numero da verificare")).toBeDisabled();
    quandoRpc("bib_status", "available");
    fireEvent.click(pulsante("Riprova"));
    expect(await screen.findByText("Disponibile")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(pulsante("Conferma numero")).not.toBeDisabled();
  });

  it("chi ha già il numero lo vede assegnato e va solo avanti", async () => {
    await mostra(<Passo data={dati({ username: "elenab", discipline: "run", bib_number: 236 })}><NumberStep /></Passo>, { pagina: false });
    expect(await screen.findByText("Il tuo numero è assegnato.")).toBeTruthy();
    fireEvent.click(pulsante("Avanti"));
    await waitFor(() => expect(vaiA).toHaveBeenCalledWith(4));
    expect(funzioniChiamate()).toEqual([]);
  });
});

describe("registrazione · passo 4: tempo dichiarato e «Non lo so»", () => {
  const corsa = dati({ username: "elenab", discipline: "run", bib_number: 236 });
  const tutti = dati({ username: "elenab", discipline: "both", bib_number: 236 });

  it("un tempo sui 5 km dà la stima del rating di partenza e viene salvato in secondi", async () => {
    quandoRpc("save_performance", null);
    await mostra(<Passo data={corsa}><PerformanceStep /></Passo>, { pagina: false });
    // Senza niente si parte da 250, in Collina: il riquadro lo dice come Figma A9b «vuoto».
    expect(await screen.findByText("Se salti parti da 250, in Collina. Il rating trova il tuo livello nelle prime gare.")).toBeTruthy();
    expect(screen.queryByText("Corsa 250 · Collina")).toBeNull();
    fireEvent.change(screen.getByLabelText("Min"), { target: { value: "22" } });
    fireEvent.change(screen.getByLabelText("Sec"), { target: { value: "30" } });
    // 22:30 sui 5 km ≈ 46:55 sui 10 km: 600 − 15 × (46,9 − 35) = 421.
    expect(screen.getByText("Corsa 421 · Passo")).toBeTruthy();
    fireEvent.click(pulsante("Avanti"));
    await waitFor(() => expect(vaiA).toHaveBeenCalledWith(5));
    expect(chiamate("save_performance")).toEqual([{ _run_distance_km: 5, _run_time_seconds: 1350, _bike_wkg: null }]);
    expect(chiamate("save_weekly_volume")).toEqual([]);
  });

  it("un tempo impossibile spegne il pulsante, che dice di correggerlo", async () => {
    await mostra(<Passo data={corsa}><PerformanceStep /></Passo>, { pagina: false });
    fireEvent.change(await screen.findByLabelText("Min"), { target: { value: "5" } });
    expect(screen.getByRole("alert").textContent).toBe("Inserisci un tempo plausibile.");
    expect(pulsante("Correggi il tempo")).toBeDisabled();
  });

  it("«Non lo so»: le quattro fasce di km a settimana danno 150, 250, 350, 450 (mai sopra Passo) e si salva la fascia", async () => {
    quandoRpc("save_performance", null);
    quandoRpc("save_weekly_volume", null);
    await mostra(<Passo data={corsa}><PerformanceStep /></Passo>, { pagina: false });
    fireEvent.click(await screen.findByRole("radio", { name: "Non lo so" }));
    const fasce = screen.getByRole("group", { name: "Quanto corri di solito in una settimana?" });
    expect([...fasce.querySelectorAll("button")].map((b) => b.textContent)).toEqual(["< 10 km", "10–25 km", "25–50 km", "> 50 km"]);
    const attese = [["< 10 km", "Corsa 150 · Valle"], ["10–25 km", "Corsa 250 · Collina"], ["25–50 km", "Corsa 350 · Passo"], ["> 50 km", "Corsa 450 · Passo"]] as const;
    for (const [fascia, stima] of attese) {
      fireEvent.click(screen.getByRole("button", { name: fascia }));
      expect(screen.getByText(stima)).toBeTruthy();
    }
    fireEvent.click(pulsante("Avanti"));
    await waitFor(() => expect(vaiA).toHaveBeenCalledWith(5));
    expect(chiamate("save_performance")).toEqual([{ _run_distance_km: null, _run_time_seconds: null, _bike_wkg: null }]);
    expect(chiamate("save_weekly_volume")).toEqual([{ _run_band: 4, _bike_band: null }]);
  });

  it("corsa e bici: i W/kg danno la stima della bici, con le sue fasce (50, 150, 300 km)", async () => {
    quandoRpc("save_performance", null);
    await mostra(<Passo data={tutti}><PerformanceStep /></Passo>, { pagina: false });
    fireEvent.change(await campoPronto("wkg"), { target: { value: "3,5" } });
    // 2,0 W/kg = 150 e 180 punti per ogni W/kg in più.
    expect(screen.getByText("Bici 420 · Passo")).toBeTruthy();
    fireEvent.click(pulsante("Avanti"));
    await waitFor(() => expect(chiamate("save_performance")).toEqual([{ _run_distance_km: null, _run_time_seconds: null, _bike_wkg: 3.5 }]));
  });

  it("le fasce della bici sono quelle delle regole versione 3", async () => {
    await mostra(<Passo data={tutti} bozza={{ bikeUnknown: true }}><PerformanceStep /></Passo>, { pagina: false });
    const fasce = await screen.findByRole("group", { name: "Quanto vai in bici di solito in una settimana?" });
    expect([...fasce.querySelectorAll("button")].map((b) => b.textContent)).toEqual(["< 50 km", "50–150 km", "150–300 km", "> 300 km"]);
  });

  it("«Salta per ora» non salva niente: si parte da 250", async () => {
    await mostra(<Passo data={corsa}><PerformanceStep /></Passo>, { pagina: false });
    fireEvent.click(await screen.findByRole("button", { name: "Salta per ora" }));
    await waitFor(() => expect(vaiA).toHaveBeenCalledWith(5));
    expect(funzioniChiamate()).toEqual([]);
  });
});

describe("registrazione · pettorale, notifiche e chiusura", () => {
  const pronto = dati({ username: "elenab", discipline: "run", bib_number: 236, bib_variant: "classic" }, { ratings: [{ discipline: "run", rating: 421, league: "passo" }] });

  it("il pettorale ha numero, nome utente e il colore della lega del rating di partenza", async () => {
    await mostra(<Passo data={pronto}><BibStep /></Passo>, { pagina: false });
    expect(await screen.findByRole("img", { name: "PEAQ 236 — elenab — Corsa — Passo" })).toBeTruthy();
    // Il pettorale fisico si stampa per ogni gara nel colore della lega di quel giorno (docs/06, 8 dicembre).
    expect(screen.getByText("Il numero è tuo per sempre. Lo ritiri al ritrovo di ogni gara, stampato nel colore della tua lega.")).toBeTruthy();
    fireEvent.click(pulsante("Avanti"));
    expect(vaiA).toHaveBeenCalledWith(7);
  });

  it("«Attiva le notifiche» accende le tre della registrazione e passa alla chiusura", async () => {
    await mostra(<Passo data={pronto}><NotificationsStep /></Passo>, { pagina: false });
    for (const voce of ["aprono nuove gare", "apre la lobby della tua gara", "escono i risultati"]) expect(await screen.findByText(voce)).toBeTruthy();
    // La scelta vale per le notifiche sul telefono; dentro l'app gli avvisi si vedono sempre (deciso il 9 dicembre).
    expect(screen.getByText("Le notifiche sul telefono arriveranno con l'app per telefono. Dentro l'app gli avvisi compaiono sempre.")).toBeTruthy();
    fireEvent.click(pulsante("Attiva le notifiche"));
    await waitFor(() => expect(vaiA).toHaveBeenCalledWith(9));
    expect(scritture("notification_preferences")).toHaveLength(1);
    expect(scritture("notification_preferences")[0]!.valori).toMatchObject({ user_id: "io", new_events: true, lobby_opening: true, results: true });
  });

  it("«Non ora» le lascia spente, ma la scelta viene salvata lo stesso", async () => {
    await mostra(<Passo data={pronto}><NotificationsStep /></Passo>, { pagina: false });
    fireEvent.click(await screen.findByRole("button", { name: "Non ora" }));
    await waitFor(() => expect(vaiA).toHaveBeenCalledWith(9));
    expect(scritture("notification_preferences")[0]!.valori).toMatchObject({ user_id: "io", new_events: false, lobby_opening: false, results: false });
  });
});

describe("registrazione · chiusura «Che la salita abbia inizio!»", () => {
  afterEach(() => { vi.useRealTimers(); });

  it("passa all'app da sola dopo un momento, una volta sola anche se nel frattempo si tocca", () => {
    vi.useFakeTimers();
    const fatto = vi.fn();
    render(<AppLangProvider><ClosingStep onDone={fatto} /></AppLangProvider>);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Che la salita\nabbia inizio!");
    // Nessun pulsante: è come la schermata iniziale.
    expect(screen.queryByRole("button")).toBeNull();
    expect(fatto).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(2400); });
    expect(fatto).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("main"));
    expect(fatto).toHaveBeenCalledTimes(1);
  });

  it("un tocco apre l'app subito", () => {
    vi.useFakeTimers();
    const fatto = vi.fn();
    render(<AppLangProvider><ClosingStep onDone={fatto} /></AppLangProvider>);
    fireEvent.click(screen.getByRole("main"));
    expect(fatto).toHaveBeenCalledTimes(1);
    act(() => { vi.advanceTimersByTime(5000); });
    expect(fatto).toHaveBeenCalledTimes(1);
  });
});

describe("tutorial «Come funziona PEAQ» (Figma A15 e B4.12)", () => {
  const props = { bib: 236, username: "elenab", discipline: "run" as const, onDone: () => {}, onSkip: () => {} };
  /** Porta il carosello alla pagina n (da 0), come lo scorrimento con il dito. */
  const scorri = (n: number) => {
    const c = screen.getByRole("region", { name: "Come funziona PEAQ" });
    Object.defineProperty(c, "clientWidth", { configurable: true, value: 400 });
    Object.defineProperty(c, "scrollLeft", { configurable: true, value: n * 400 });
    fireEvent.scroll(c);
  };
  const titoli = () => screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);

  it("nella registrazione: «Salta» in alto, «Avanti» anche sull'ultima pagina; si legge solo la pagina mostrata", async () => {
    await mostra(<Tutorial {...props} />, { pagina: false });
    expect(await screen.findByRole("button", { name: "Salta" })).toBeTruthy();
    expect(titoli()).toEqual(["Quattro schede,\ntutto qui"]);
    scorri(5);
    expect(screen.getByText("6 / 6")).toBeTruthy();
    expect(titoli()).toEqual(["Dopo\nl'arrivo"]);
    expect(screen.getByRole("button", { name: "Avanti" })).toBeTruthy();
  });

  it("pagina 5: «Dall’iscrizione alla partenza», il testo di Figma per tutti (anche per gli invitati della pilota)", async () => {
    await mostra(<Tutorial {...props} />, { pagina: false });
    await screen.findByRole("button", { name: "Salta" });
    scorri(4);
    expect(screen.getByText("5 / 6")).toBeTruthy();
    expect(titoli()).toEqual(["Dall’iscrizione\nalla partenza"]);
    expect(screen.getByText("Scegli una gara in Eventi e iscriviti.")).toBeTruthy();
    expect(screen.getByText("24 ore prima apre la lobby: chat, briefing e griglie.")).toBeTruthy();
    expect(screen.getByText("Il giorno della gara lo staff ti fa il check-in.")).toBeTruthy();
    expect(screen.queryByText("Una sola partenza · tutti da 250")).toBeNull();
  });

  it("dall'Aiuto: «Chiudi» in alto e «Fatto» sull'ultima pagina", async () => {
    const fatto = vi.fn();
    await mostra(<Tutorial {...props} fromHelp onDone={fatto} />, { pagina: false });
    expect(await screen.findByRole("button", { name: "Chiudi" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Salta" })).toBeNull();
    scorri(5);
    fireEvent.click(screen.getByRole("button", { name: "Fatto" }));
    expect(fatto).toHaveBeenCalledTimes(1);
  });
});
