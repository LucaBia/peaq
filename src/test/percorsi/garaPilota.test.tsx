import { useState, type ComponentType, type ReactNode } from "react";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CheckinScreen, LobbyEntry, type LobbyMe } from "@/components/app/Lobby";
import { RaceRankingScreen } from "@/components/app/RaceRanking";
import { RaceResultScreen } from "@/components/app/RaceResult";
import { OnboardingCtx, type Ctx, type Draft, type OnboardingData } from "@/components/app/onboarding/context";
import { NumberStep } from "@/components/app/onboarding/NumberStep";
import { PerformanceStep } from "@/components/app/onboarding/PerformanceStep";
import { takeNext } from "@/lib/app/auth";
import { PILOT_EVENT_ID, toAppEvent, type EventRow } from "@/lib/app/events";
import type { LobbyState } from "@/lib/app/lobby";
import { toMyResult, toRaceGroups, type MyResultRow, type RankingRowDb } from "@/lib/app/results";
import { Route as RottaProtetta } from "@/routes/_authenticated/route";
import { Route as RottaApp } from "@/routes/_authenticated/app";
import { Route as RottaGara } from "@/routes/_authenticated/app.events_.$eventId";
import { Route as RottaRegistrazione } from "@/routes/_authenticated/onboarding";
import { mostraPagina } from "@/test/aiuti";
import { azzeraDb, chiamate, funzioniChiamate, quandoRpc, tabella } from "@/test/dbFinto";
import { azzeraRotta, rotta } from "@/test/routerFinto";

vi.mock("@/integrations/supabase/client", async () => ({ supabase: (await import("@/test/dbFinto")).supabase }));
vi.mock("@tanstack/react-router", async (vero) => (await import("@/test/routerFinto")).routerFinto(await vero()));
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }));

/**
 * Prova generale della gara pilota (docs/05-gara-pilota.md): la staffetta del 31 gennaio 2027 alle Chiuse di Padova,
 * 25 amici, una sola partenza (Collina), tutti partono da 250, risultati inseriti la mattina dopo in ordine di tempo
 * del giro. Si segue un invitato dal link della gara fino al risultato del giorno dopo, poi lo staff dal pannello:
 * iscritti, i due CSV del giorno di gara, check-in, risultati da un CSV con i soli tempi, pubblicazione.
 * L'orologio si sposta sulle date vere della gara (solo `Date`: i timer restano veri, come nelle altre prove).
 */
const ID = PILOT_EVENT_ID;
/** Il via della prima frazione: 16:05 in Italia. */
const VIA = "2027-01-31T15:05:00Z";
const pulsante = (name: string | RegExp) => screen.getByRole("button", { name }) as HTMLButtonElement;
/** L'orologio dell'app a un momento preciso (ora UTC). */
const ora = (iso: string) => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(iso)); };

/** La gara pilota com'è nel database: pubblicata, su invito, gratis, una partenza Collina, conferme aperte. */
const rigaPilota = (over: Record<string, unknown> = {}) => ({
  id: ID, status: "published", title: "Staffetta PEAQ", discipline: "run", starts_at: VIA, date_tbd: false, location: "Le Chiuse, Padova",
  description: "La prima gara PEAQ: una staffetta tra amici sull'argine delle Chiuse.", capacity: 25, image_path: null, invite_only: true, price_cents: 0,
  format: "classic", lap_m: 2370, laps: null, distance_m: null, meeting_point: null, briefing: null, min_participants: null,
  route_url: "https://www.komoot.com/it-it/tour/3397426263", signup_mode: "choose_league", signup_open: true,
  day_schedule: "15:30 ritrovo, sorteggio e foto\n15:45 riscaldamento e prova del cambio\n16:05 via\n17:10 podi e brindisi al tramonto",
  race_rules: "Un giro a testa (2,37 km). Il cambio si fa toccandosi la mano nella zona prima della linea.",
  event_waves: [{ number: 1, leagues: ["collina"], starts_at: VIA }], ...over,
});

afterEach(() => { vi.useRealTimers(); localStorage.clear(); });

// ── Atleta ────────────────────────────────────────────────────────────────────────────────────────────────────────

describe("gara pilota · l'invitato, dal link alla registrazione", () => {
  beforeEach(() => { azzeraDb(); azzeraRotta(); localStorage.clear(); });

  it("il link della gara aperto senza account porta all'accesso, e la gara si riapre alla fine della registrazione", async () => {
    const link = `/app/events/${ID}`;
    const prima = RottaProtetta.options.beforeLoad as (a: unknown) => Promise<unknown>;
    // Senza accesso: si va alla schermata iniziale, e il link resta da parte in questo browser.
    const fuori = await prima({ location: { href: link }, cause: "enter" }).catch((e: unknown) => e) as { options?: { to?: string } };
    expect(fuori.options?.to).toBe("/welcome");
    expect(takeNext()).toBe(link);

    // Con l'account ma la registrazione da finire: si va alla registrazione, e il link resta da parte.
    tabella("athlete_profiles", [{ user_id: "io", onboarding_completed_at: null }]);
    const app = RottaApp.options.beforeLoad as (a: unknown) => Promise<unknown>;
    const daFinire = await app({ context: { user: { id: "io" } }, location: { href: link }, cause: "enter" }).catch((e: unknown) => e) as { options?: { to?: string } };
    expect(daFinire.options?.to).toBe("/onboarding");

    // Registrazione finita: invece del profilo si apre la gara.
    tabella("athlete_profiles", [{ user_id: "io", username: "elenab", discipline: "run", bib_number: 236, city_id: null, onboarding_completed_at: "2026-12-10T10:00:00Z" }]);
    tabella("onboarding_progress", [{ user_id: "io", current_step: 9, draft: {} }]);
    const Registrazione = RottaRegistrazione.options.component as ComponentType;
    mostraPagina(<Registrazione />);
    await waitFor(() => expect(rotta.navigazioni).toEqual([{ href: link, replace: true }]));
  });
});

describe("gara pilota · pettorale e tempo dichiarato", () => {
  const vaiA = vi.fn(async (_n: number) => {}), rileggi = vi.fn(async () => {});
  const dati = (profile: Record<string, unknown>) =>
    ({ profile, priv: null, perf: null, ratings: [], progression: null, progress: null, documents: [] }) as unknown as OnboardingData;
  function Passo({ data, children }: { data: OnboardingData; children: ReactNode }) {
    const [draft, setDraft] = useState<Draft>({});
    const ctx: Ctx = { userId: "io", data, draft, setDraft: (p) => setDraft((d) => ({ ...d, ...p })), goTo: vaiA, back: () => {}, refresh: rileggi };
    return <OnboardingCtx.Provider value={ctx}>{children}</OnboardingCtx.Provider>;
  }
  const campo = () => document.getElementById("bib") as HTMLInputElement;
  beforeEach(() => { azzeraDb(); vaiA.mockClear(); rileggi.mockClear(); });

  it("si sceglie un numero da 101 a 999: 100 e 1000 sono rifiutati con un messaggio chiaro, senza chiedere al database", async () => {
    quandoRpc("bib_status", "available");
    quandoRpc("claim_bib", 999);
    mostraPagina(<Passo data={dati({ username: "elenab", discipline: "run", bib_number: null })}><NumberStep /></Passo>);
    // Il numero si sceglie per sempre: la regola si legge prima di scrivere.
    expect(await screen.findByText("Da 101 a 999.")).toBeTruthy();

    fireEvent.change(campo(), { target: { value: "100" } });
    expect(screen.getByText("Numeri 1–100 riservati ai riconoscimenti")).toBeTruthy();
    expect(pulsante("Scegli un numero libero")).toBeDisabled();

    // Quattro cifre: il numero resta scritto com'è e il messaggio dice quali si possono scegliere.
    fireEvent.change(campo(), { target: { value: "1000" } });
    expect(campo().value).toBe("1000");
    expect(screen.getByText("Scegli un numero da 101 a 999")).toBeTruthy();
    expect(pulsante("Scegli un numero libero")).toBeDisabled();
    expect(chiamate("bib_status")).toEqual([]);

    // I due estremi buoni: 101 e 999.
    fireEvent.change(campo(), { target: { value: "101" } });
    expect(await screen.findByText("Disponibile")).toBeTruthy();
    fireEvent.change(campo(), { target: { value: "999" } });
    await waitFor(() => expect(chiamate("bib_status")).toContainEqual({ _number: 999 }));
    fireEvent.click(await screen.findByRole("button", { name: "Conferma numero" }));
    await waitFor(() => expect(vaiA).toHaveBeenCalledWith(4));
    expect(chiamate("claim_bib")).toEqual([{ _number: 999 }]);
  });

  it("il tempo sui 5 km si salva in secondi: è quello che mette in fila i 25 per le fasce", async () => {
    quandoRpc("save_performance", null);
    mostraPagina(<Passo data={dati({ username: "elenab", discipline: "run", bib_number: 999 })}><PerformanceStep /></Passo>);
    fireEvent.change(await screen.findByLabelText("Min"), { target: { value: "24" } });
    fireEvent.change(screen.getByLabelText("Sec"), { target: { value: "10" } });
    fireEvent.click(pulsante("Avanti"));
    await waitFor(() => expect(vaiA).toHaveBeenCalledWith(5));
    expect(chiamate("save_performance")).toEqual([{ _run_distance_km: 5, _run_time_seconds: 1450, _bike_wkg: null }]);
  });
});

describe("gara pilota · la pagina della gara e la conferma", () => {
  const Gara = RottaGara.options.component as ComponentType;
  let posto: { my_status: string | null; my_league: string | null; taken: number };
  beforeEach(() => {
    azzeraDb(); azzeraRotta({ params: { eventId: ID } });
    ora("2026-12-10T19:00:00Z");
    posto = { my_status: null, my_league: null, taken: 17 };
    tabella("events", [rigaPilota()]);
    // Il rating di partenza dal tempo dichiarato (24:10 sui 5 km) è Passo: nella pilota si parte lo stesso con Collina.
    tabella("athlete_profiles", [{ user_id: "io", username: "elenab", bib_number: 999, discipline: "run" }]);
    tabella("athlete_ratings", [{ user_id: "io", discipline: "run", rating: 381, league: "passo" }]);
    quandoRpc("event_signup", () => [posto]);
    quandoRpc("confirm_presence", () => { posto = { my_status: "confirmed", my_league: "collina", taken: 18 }; return null; });
    quandoRpc("my_privacy", [{ public_profile: true, show_in_rankings: true, accept_followers: true, photo_consent: false }]);
    quandoRpc("my_details", [{ first_name: null, last_name: null, emergency_contact_name: null, emergency_contact_phone: null }]);
    quandoRpc("save_details", null);
    quandoRpc("set_photo_consent", null);
    quandoRpc("my_absences", { count: 0, pause_until: null, races: [] });
    quandoRpc("event_friends", []);
  });

  it("dice data, ora, luogo, anello, partenza unica, percorso, programma e regole della staffetta", async () => {
    mostraPagina(<Gara />);
    expect(await screen.findByRole("heading", { level: 1, name: "Staffetta PEAQ" })).toBeTruthy();
    const biglietto = (nome: string) => screen.getByText(nome, { selector: "dt" }).nextElementSibling!.textContent;
    expect(biglietto("Data")).toBe("dom 31 gennaio 2027");
    expect(biglietto("Partenza")).toBe("16:05");
    expect(biglietto("Luogo")).toBe("Le Chiuse, Padova");
    expect(biglietto("Anello")).toBe("2370 m");
    expect(biglietto("Leghe")).toBe("1 partenza");
    // Una sola partenza: la lega è già scritta, niente da scegliere.
    expect(biglietto("Parti con")).toBe("Collina");
    expect(biglietto("Il tuo pettorale")).toBe("#999");
    expect(screen.getByText("Su invito · 25 posti")).toBeTruthy();
    expect(screen.getByText("Gratuita.")).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Partenze per lega" })).toBeNull();
    expect(screen.getByRole("heading", { name: "Programma della giornata" })).toBeTruthy();
    expect(screen.getByText(/16:05 via/)).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Regole di questa gara" })).toBeTruthy();
    expect(screen.getByText(/Un giro a testa \(2,37 km\)/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Regolamento PEAQ" }).getAttribute("href")).toBe("/app/rules");
    // Il percorso: la mappa di Komoot si carica solo dopo il tocco; il link apre il giro.
    expect(screen.getByRole("heading", { name: "Percorso" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Mostra la mappa" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Apri in Komoot" }).getAttribute("href")).toContain("3397426263");
    expect(document.querySelector("iframe")).toBeNull();
  });

  it("conferma senza domanda sulla lega, foto non spuntate, nessun contatto di emergenza; poi «Presenza confermata»", async () => {
    mostraPagina(<Gara />);
    const foto = await screen.findByRole("checkbox", { name: /Accetto di comparire nelle foto e nei video della gara/ }) as HTMLInputElement;
    expect(foto.checked).toBe(false);
    fireEvent.click(pulsante("Conferma la presenza"));
    // Niente foglio «Con quale lega parti?»: alla prima gara servono solo nome e cognome (li vede l'organizzazione).
    expect(await screen.findByRole("heading", { name: "Nome e cognome" })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Con quale lega parti?" })).toBeNull();
    expect(screen.queryByText(/Contatto di emergenza/)).toBeNull();
    fireEvent.change(screen.getByLabelText("Il tuo nome"), { target: { value: "Elena" } });
    fireEvent.change(screen.getByLabelText("Il tuo cognome"), { target: { value: "Bianchi" } });
    fireEvent.click(pulsante("Salva e continua"));
    await waitFor(() => expect(chiamate("confirm_presence")).toEqual([{ _event_id: ID, _league: "collina" }]));
    expect(chiamate("save_details")).toEqual([{ _first_name: "Elena", _last_name: "Bianchi", _emergency_name: "", _emergency_phone: "" }]);
    // Le foto non spuntate restano come erano: nessun salvataggio.
    expect(funzioniChiamate()).not.toContain("set_photo_consent");

    expect(await screen.findByText("Ci sei, elenab!")).toBeTruthy();
    // Sotto il titolo e sulla scheda verde.
    expect(screen.getAllByText("Presenza confermata")).toHaveLength(2);
    expect(screen.getByText("Parti con Collina")).toBeTruthy();
    expect(screen.getByText("Ci vediamo dom 31 gennaio 2027 alle 16:05.")).toBeTruthy();
    // La lobby apre 24 ore prima del via: per ora un pulsante spento che dice quando.
    expect(pulsante("La lobby apre il 30 gen alle 16:05")).toBeDisabled();
    // Si può ancora annullare, e non c'è «Cambia partenza».
    expect(pulsante("Annulla la presenza")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Cambia partenza" })).toBeNull();
  });
});
