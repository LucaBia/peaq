import { useState, type ComponentType, type ReactNode } from "react";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ConfirmHost } from "@/components/admin/confirm";
import { EventResults } from "@/components/admin/EventResults";
import { EventRoster } from "@/components/admin/EventRoster";
import { RaceDay } from "@/components/admin/RaceDay";
import { CheckinScreen, LobbyEntry, LobbyScreen, type LobbyMe } from "@/components/app/Lobby";
import { RaceRankingScreen } from "@/components/app/RaceRanking";
import { RaceResultScreen } from "@/components/app/RaceResult";
import { OnboardingCtx, type Ctx, type Draft, type OnboardingData } from "@/components/app/onboarding/context";
import { NumberStep } from "@/components/app/onboarding/NumberStep";
import { PerformanceStep } from "@/components/app/onboarding/PerformanceStep";
import type { AdminEvent, Registration } from "@/lib/admin/extra";
import { parseCsv } from "@/lib/admin/importResults";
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
/** La casella del regolamento (in ogni iscrizione dal 9 dicembre, mai già spuntata). */
const accetto = async () => fireEvent.click(await screen.findByRole("checkbox", { name: "Accetto il regolamento di gara" }));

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
    await accetto();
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

describe("gara pilota · lobby e giorno di gara", () => {
  const CODICE = "7c2f5d1a-9b3e-4f60-8a1d-2e4b6c8d0f13";
  const io: LobbyMe = { userId: "io", username: "elenab", bib: 999, discipline: "run" };
  const stato = (status: string, over: Partial<LobbyState> = {}): LobbyState => ({
    phase: "open", title: "Staffetta PEAQ", discipline: "run", startsAt: VIA, location: "Le Chiuse, Padova", city: "Padova", meetingPoint: null,
    opensAt: "2027-01-30T15:05:00Z", closesAt: "2027-02-01T15:05:00Z", capacity: 25, taken: 25, refund: false,
    my: { status, league: "collina", checkedInAt: status === "checked_in" ? "2027-01-31T14:35:00Z" : null, startAt: VIA, code: CODICE }, ...over,
  });
  beforeEach(() => { azzeraDb(); azzeraRotta({ params: { eventId: ID } }); quandoRpc("lobby_state", null); });

  it("la lobby apre 24 ore prima del via: prima un pulsante spento con il giorno, poi «Entra nella lobby» e «Check-in»", async () => {
    ora("2027-01-30T15:00:00Z"); // sabato 16:00
    mostraPagina(<main><LobbyEntry eventId={ID} startsAt={VIA} status="confirmed" /></main>);
    expect(pulsante("La lobby apre il 30 gen alle 16:05")).toBeDisabled();
    cleanup();
    ora("2027-01-30T15:06:00Z"); // sabato 16:06
    mostraPagina(<main><LobbyEntry eventId={ID} startsAt={VIA} status="confirmed" /></main>);
    expect(screen.getByRole("link", { name: "Entra nella lobby" }).getAttribute("href")).toBe(`/app/events/${ID}/lobby`);
    expect(screen.getByRole("link", { name: "Check-in" }).getAttribute("href")).toBe(`/app/events/${ID}/checkin`);
  });

  it("griglie della pilota: tutti da 250, quindi niente rating del profilo; le squadre si sorteggiano al ritrovo", async () => {
    ora("2027-01-31T10:00:00Z");
    quandoRpc("lobby_grids", [{ number: 1, leagues: ["collina"], starts_at: VIA, total: 2, athletes: [
      { user_id: "io", username: "elenab", bib_number: 999, league: "collina", rating: 381, me: true, following: false },
      { user_id: "u2", username: "marcot", bib_number: 204, league: "collina", rating: 560, me: false, following: false },
    ] }]);
    mostraPagina(<LobbyScreen eventId={ID} state={stato("confirmed")} event={null} me={io} tab="grids" onTab={() => {}} />);
    expect(await screen.findByText("Gara pilota: tutti partono da 250. Le squadre si sorteggiano al ritrovo, una persona per fascia.")).toBeTruthy();
    expect(screen.getByText("marcot")).toBeTruthy();
    expect(screen.queryByText("560")).toBeNull();
    expect(screen.queryByText("381")).toBeNull();
  });

  it("al ritrovo il codice per lo staff; dopo il check-in «Vai alla partenza», negli ultimi 15 minuti «Pronto al via», dalle 16:05 «Gara in corso»", async () => {
    ora("2027-01-31T14:30:00Z"); // 15:30, ritrovo
    mostraPagina(<CheckinScreen eventId={ID} state={stato("confirmed")} me={io} />);
    expect(screen.getByRole("img", { name: "PEAQ 999 — elenab — Corsa — Collina" })).toBeTruthy();
    expect(screen.getByRole("img", { name: "Codice per il check-in di elenab" })).toBeTruthy();
    expect(screen.getByText("Pettorale 999 · elenab")).toBeTruthy();
    cleanup();

    ora("2027-01-31T14:40:00Z"); // 15:40, check-in fatto: più di 15 minuti al via
    mostraPagina(<CheckinScreen eventId={ID} state={stato("checked_in")} me={io} />);
    expect(screen.getByText("Check-in fatto")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Vai alla partenza" })).toBeTruthy();
    expect(screen.queryByText("Pronto al via")).toBeNull();
    cleanup();

    ora("2027-01-31T14:51:00Z"); // 15:51: mancano 14 minuti
    mostraPagina(<CheckinScreen eventId={ID} state={stato("checked_in")} me={io} />);
    expect(screen.getByRole("heading", { name: "Pronto al via" })).toBeTruthy();
    // Staffetta: solo la prima frazione parte dall'arco; gli altri aspettano il cambio con la squadra.
    expect(screen.getByText("Zona del cambio")).toBeTruthy();
    expect(screen.getByText(/parti quando il compagno ti tocca la mano/)).toBeTruthy();
    expect(screen.queryByText(/dietro l'arco/)).toBeNull();
    expect(screen.getByText("La staffetta parte alle 16:05")).toBeTruthy();
    fireEvent.click(pulsante("Sono con la mia squadra"));
    expect(screen.getByText("Tutto pronto · in bocca al lupo!")).toBeTruthy();
    expect(screen.getByText("Con la tua squadra")).toBeTruthy();
    cleanup();

    ora("2027-01-31T15:30:00Z"); // 16:30: la staffetta è in corso
    mostraPagina(<CheckinScreen eventId={ID} state={stato("checked_in")} me={io} />);
    expect(screen.getByText("Gara in corso")).toBeTruthy();
    expect(screen.getByText("Staffetta partita alle 16:05")).toBeTruthy();
  });
});

describe("gara pilota · il giorno dopo", () => {
  const Gara = RottaGara.options.component as ComponentType;
  /** Il mio risultato pubblicato: terza su 24 classificati, da 250 a 305, primo rating e Tappa 2. */
  const mioRisultato = {
    event_id: ID, user_id: "io", state: "published", status: "finished", discipline: "run", position_wave: 3, finish_time_ms: null, km: 2.37,
    rating_before: 250, rating_after: 305, league_before: "collina", league_after: "collina", xp_earned: 287, published_at: "2027-02-01T08:30:00Z",
    details: { rated: true, promoted: false, classified: 24, stage_after: 2, xp_lines: [
      { k: "finished", xp: 100 }, { k: "km", xp: 12 }, { k: "podium", xp: 25 }, { k: "rating", xp: 50 }, { k: "first_race", xp: 100 },
    ] },
  };
  /**
   * La classifica come la dà `event_ranking`: 24 arrivati, io terza; il 24° non ha il profilo pubblico e non compare,
   * il non partito non c'è.
   */
  const classifica: RankingRowDb[] = Array.from({ length: 22 }, (_, i) => {
    const place = i < 2 ? i + 1 : i + 2;
    return { user_id: `u${place}`, username: `amico${place}`, bib_number: 100 + place * 7, status: "finished", place, league: "collina",
      wave_number: 1, wave_leagues: ["collina"], delta: 65 - Math.round((place - 1) * 5.2), classified: 24, is_me: false };
  });
  classifica.push({ user_id: "io", username: "elenab", bib_number: 999, status: "finished", place: 3, league: "collina", wave_number: 1, wave_leagues: ["collina"], delta: 55, classified: 24, is_me: true });
  beforeEach(() => {
    azzeraDb(); azzeraRotta({ params: { eventId: ID } });
    ora("2027-02-01T09:00:00Z");
    tabella("events", [rigaPilota({ signup_open: false })]);
    tabella("athlete_profiles", [{ user_id: "io", username: "elenab", bib_number: 999, discipline: "run" }]);
    tabella("athlete_ratings", [{ user_id: "io", discipline: "run", rating: 305, league: "collina" }]);
    tabella("results", [mioRisultato]);
    quandoRpc("event_signup", [{ my_status: "finished", my_league: "collina", taken: 25 }]);
    quandoRpc("my_privacy", [{ public_profile: true, show_in_rankings: true, accept_followers: true, photo_consent: false }]);
    quandoRpc("my_details", [{ first_name: "Elena", last_name: "Bianchi", emergency_contact_name: null, emergency_contact_phone: null }]);
    quandoRpc("my_absences", { count: 0, pause_until: null, races: [] });
    quandoRpc("event_friends", []);
  });

  it("nella pagina della gara: il mio posto, il rating, gli XP; niente più barra di conferma", async () => {
    mostraPagina(<Gara />);
    expect(await screen.findByText("3° nella tua partenza")).toBeTruthy();
    const scheda = screen.getByText("Il tuo risultato").closest("section")!;
    expect(within(scheda).getByText("305")).toBeTruthy();
    expect(within(scheda).getByText("+55")).toBeTruthy();
    expect(within(scheda).getByText("+287")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Vedi il risultato" }).getAttribute("href")).toBe(`/app/events/${ID}/result`);
    expect(screen.getByRole("link", { name: "Classifica della gara" }).getAttribute("href")).toBe(`/app/events/${ID}/ranking`);
    expect(screen.queryByRole("button", { name: /Conferma la presenza|Annulla la presenza|Conferme chiuse/ })).toBeNull();
  });

  it("il risultato: terza su 24, da 250 a 305, gli XP riga per riga e la Tappa 2; nessun tempo", async () => {
    const evento = toAppEvent(rigaPilota() as unknown as EventRow & { event_waves: { number: number; leagues: string[]; starts_at: string | null }[] });
    const mio = toMyResult([mioRisultato as unknown as MyResultRow], ID)!;
    mostraPagina(<RaceResultScreen event={evento} result={mio} bib={999} username="elenab" groups={toRaceGroups(classifica)} athleteLinks />);
    expect(screen.getByText("3°")).toBeTruthy();
    expect(screen.getByText("Terzo posto")).toBeTruthy();
    expect(screen.getByText("su 24 nella tua partenza")).toBeTruthy();
    expect(screen.getByText("Rating da 250 a 305")).toBeTruthy();
    expect(screen.getByText("+287 XP")).toBeTruthy();
    const xp = Object.fromEntries([...document.querySelectorAll("ul li")].map((li) => [li.firstElementChild!.textContent, li.lastElementChild!.textContent]));
    expect(xp).toMatchObject({ "Gara finita": "+100", "2,37 km": "+12", "3° nella tua partenza": "+25", "Punti di rating (+55)": "+50", "Prima gara": "+100" });
    // 287 XP alla prima gara: Tappa 2, con 87 dei 250 XP che servono per la 3.
    expect(screen.getByText(/^Tappa 2/).textContent).toContain("Sei salito!");
    expect(screen.getByText("87 / 250 XP")).toBeTruthy();
    // Nessun tempo, né mio (la pilota non li salva) né degli altri.
    expect(screen.queryAllByText(/^\d{1,2}:\d{2}(:\d{2})?$/)).toEqual([]);
  });

  it("la classifica della staffetta: un solo gruppo, posti e variazioni, mai i tempi; e dice che conta il tempo del giro", async () => {
    const evento = toAppEvent(rigaPilota() as unknown as EventRow & { event_waves: { number: number; leagues: string[]; starts_at: string | null }[] });
    mostraPagina(<RaceRankingScreen event={evento} groups={toRaceGroups(classifica)} athleteLinks />);
    expect(screen.getByText("31 gen · 24 atleti")).toBeTruthy();
    // Una sola partenza: niente filtri per partenza.
    expect(screen.queryByRole("group", { name: "Filtra per partenza" })).toBeNull();
    expect(screen.getByText("elenab (tu)").closest("li")!.textContent).toMatch(/^3elenab \(tu\)#999 · Collina\+55$/);
    expect(screen.getByText("1 atleta non compare: ha il profilo non pubblico.")).toBeTruthy();
    expect(screen.queryAllByText(/^\d{1,2}:\d{2}(:\d{2})?$/)).toEqual([]);
    // Nella pilota non conta l'ordine d'arrivo della staffetta ma il tempo del proprio giro (docs/05).
    expect(screen.queryByText(/Conta l'ordine d'arrivo/)).toBeNull();
    expect(screen.getByText("Gara pilota: conta il tempo del tuo giro, non l'ordine d'arrivo della staffetta. I tempi degli altri non si vedono.")).toBeTruthy();
  });
});

// ── Pannello ──────────────────────────────────────────────────────────────────────────────────────────────────────

/** Un invitato com'è nel pannello: nome utente, pettorale, nome e cognome (con gli accenti), tempo dichiarato. */
type Invitato = { id: string; username: string; bib: number; nome: string; cognome: string; km: 5 | 10 | null; sec: number | null; contatto?: [string, string]; foto?: boolean };
const INVITATI: Invitato[] = [
  { id: "u01", username: "giometto", bib: 101, nome: "Giovanni", cognome: "Ometto", km: 5, sec: 19 * 60 + 40 },
  { id: "u02", username: "elenab", bib: 999, nome: "Elena", cognome: "Bianchi", km: 5, sec: 24 * 60 + 10, contatto: ["Marta Rossi", "+39 333 1234567"], foto: true },
  // Un tempo sui 10 km: 41:42 vale 20:00 sui 5 km.
  { id: "u03", username: "niccolo", bib: 117, nome: "Niccolò", cognome: "Mancò", km: 10, sec: 41 * 60 + 42, contatto: ["Lucia Mancò", "049 123456"] },
  // Telefoni scritti di sole cifre: Excel li trasformerebbe in numeri.
  { id: "u04", username: "dagostino", bib: 204, nome: "Mattia", cognome: "D'Agostino", km: 5, sec: 21 * 60 + 5, foto: true, contatto: ["Sara D'Agostino", "+393401112233"] },
  // «Non lo so» alla registrazione: nessun tempo, va in fondo.
  { id: "u05", username: "zoe", bib: 321, nome: "Zoë", cognome: "Faè", km: null, sec: null, contatto: ["Ivo Faè", "0498765432"] },
  ...Array.from({ length: 20 }, (_, i): Invitato => {
    const n = i + 6;
    return { id: `u${String(n).padStart(2, "0")}`, username: `amico${String(n).padStart(2, "0")}`, bib: 400 + n, nome: "Amico", cognome: `Numero ${n}`, km: 5, sec: 22 * 60 + n * 20 };
  }),
];
const iscritto = (i: Invitato, over: Partial<Registration> = {}): Registration => ({
  user_id: i.id, email: `${i.username}@example.com`, username: i.username, bib_number: i.bib, first_name: i.nome, last_name: i.cognome,
  emergency_contact_name: i.contatto?.[0] ?? null, emergency_contact_phone: i.contatto?.[1] ?? null, league: "collina", status: "confirmed", source: "app",
  created_at: "2026-12-10T19:00:00Z", checked_in_at: null, photo_consent: i.foto ?? false, run_distance_km: i.km, run_time_seconds: i.sec, bike_wkg: null, ...over,
});
const eventoAdmin = (over: Record<string, unknown> = {}) => ({
  ...rigaPilota(), created_at: "2026-11-29T10:00:00Z", updated_at: "2026-12-08T10:00:00Z", city_id: "it-padova", registration_opens_at: null, registration_closes_at: null, payment_url: null, ...over,
}) as unknown as AdminEvent;
/** La finestra «sei sicuro?» del pannello: il testo della domanda e la risposta (come in admin.test.tsx). */
const finestra = () => screen.findByRole("alertdialog", { hidden: true });
const domanda = async () => (await finestra()).querySelector("p")!.textContent!;
const rispondi = async (si: boolean) => fireEvent.click(within(await finestra()).getByRole("button", { name: si ? "Conferma" : "Annulla", hidden: true }));
const conConferma = (ui: ReactNode) => mostraPagina(<>{ui}<ConfirmHost /></>);
/** Un file CSV come lo sceglie lo staff dal computer, con i suoi byte (anche il BOM di Excel). */
const csv = (nomeFile: string, testo: string) => Object.assign(new File([testo], nomeFile, { type: "text/csv" }), { arrayBuffer: async () => new TextEncoder().encode(testo).buffer });
const carica = (file: File) => fireEvent.change(document.querySelector('input[type="file"]')!, { target: { files: [file] } });
/** Il browser che scarica: tiene ogni file con il nome con cui verrebbe salvato. */
function scaricati() {
  const file: { blob: Blob; nome: string }[] = [];
  let ultimo: Blob | null = null;
  URL.createObjectURL = vi.fn((b: Blob) => { ultimo = b; return "blob:finto"; }) as typeof URL.createObjectURL;
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) { if (ultimo) file.push({ blob: ultimo, nome: this.download }); });
  return file;
}
/** I byte di un file scaricato (FileReader: jsdom non ha `Blob.text`). */
const byteDi = (b: Blob) => new Promise<Uint8Array>((ok) => { const r = new FileReader(); r.onload = () => ok(new Uint8Array(r.result as ArrayBuffer)); r.readAsArrayBuffer(b); });

describe("gara pilota · pannello: iscritti e i due CSV del giorno di gara", () => {
  let file: { blob: Blob; nome: string }[];
  beforeEach(() => {
    azzeraDb(); azzeraRotta();
    ora("2027-01-30T10:00:00Z");
    quandoRpc("admin_list_registrations", INVITATI.map((i) => iscritto(i)));
    file = scaricati();
  });
  afterEach(() => { vi.restoreAllMocks(); });
  const testo = byteDi;

  it("25 iscritti su 25 posti, tutti in Collina, con il tempo dichiarato accanto al nome", async () => {
    conConferma(<EventRoster event={eventoAdmin()} />);
    expect(await screen.findByText("niccolo")).toBeTruthy();
    expect(screen.getByText("Iscritti").nextElementSibling!.textContent).toBe("25 / 25");
    expect(screen.getByLabelText("Per lega").textContent).toBe("Collina · 25");
    expect(screen.queryByText(/Atleti in gara senza una partenza/)).toBeNull();
    // Il tempo sui 10 km è portato ai 5 km; chi non l'ha dichiarato non ha niente.
    expect(screen.getByText("niccolo").parentElement!.textContent).toContain("5 km in 20:00 (dichiarato)");
    expect(screen.getByText("zoe").parentElement!.textContent).not.toContain("dichiarato");
  });

  it("il CSV per i pettorali: numero, nome utente, tempo dichiarato e lega, dal più veloce; si apre in Excel italiano", async () => {
    conConferma(<EventRoster event={eventoAdmin()} />);
    fireEvent.click(await screen.findByRole("button", { name: "Scarica per i pettorali" }));
    await waitFor(() => expect(file).toHaveLength(1));
    expect(file[0]!.nome).toBe("pettorali-staffetta-peaq.csv");
    expect(file[0]!.blob.type).toBe("text/csv;charset=utf-8");
    const byte = await testo(file[0]!.blob);
    // Il BOM in testa: Excel capisce che è UTF-8.
    expect([...byte.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    const righe = parseCsv(new TextDecoder().decode(byte), ";");
    expect(righe[0]).toEqual(["pettorale", "nome_utente", "tempo_5km_dichiarato", "lega"]);
    expect(righe).toHaveLength(26);
    expect(righe.slice(1, 5)).toEqual([["101", "giometto", "19:40", "Collina"], ["117", "niccolo", "20:00", "Collina"], ["204", "dagostino", "21:05", "Collina"], ["406", "amico06", "24:00", "Collina"]]);
    expect(righe.at(-1)).toEqual(["321", "zoe", "", "Collina"]);
    // Niente di privato per chi stampa.
    expect(new TextDecoder().decode(byte)).not.toMatch(/Bianchi|@example\.com|Marta/);
    // Tra le colonne il «;» di Excel in italiano, e le righe con l'a capo di Windows.
    expect(new TextDecoder().decode(byte).split("\r\n")).toHaveLength(26);
  });

  it("il CSV completo, solo per lo staff: accenti giusti, contatti, consenso foto e data in ora italiana", async () => {
    conConferma(<EventRoster event={eventoAdmin()} />);
    fireEvent.click(await screen.findByRole("button", { name: "Scarica tutto (solo staff)" }));
    await waitFor(() => expect(file).toHaveLength(1));
    expect(file[0]!.nome).toBe("iscritti-staffetta-peaq.csv");
    const byte = await testo(file[0]!.blob);
    expect([...byte.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    const righe = parseCsv(new TextDecoder().decode(byte), ";");
    expect(righe[0]).toEqual(["pettorale", "nome_utente", "nome", "cognome", "email", "lega", "stato", "contatto_emergenza", "telefono_emergenza", "consenso_foto", "tempo_5km_dichiarato", "iscritto_il"]);
    expect(righe).toHaveLength(26);
    const riga = (u: string) => righe.find((r) => r[1] === u)!;
    expect(riga("niccolo")).toEqual(["117", "niccolo", "Niccolò", "Mancò", "niccolo@example.com", "Collina", "Confermato", "Lucia Mancò", "049 123456", "no", "20:00", "10/12/2026 20:00"]);
    expect(riga("dagostino").slice(2, 4)).toEqual(["Mattia", "D'Agostino"]);
    expect(riga("zoe").slice(2, 4)).toEqual(["Zoë", "Faè"]);
    expect(riga("elenab").slice(7, 10)).toEqual(["Marta Rossi", "+39 333 1234567", "sì"]);
    // I telefoni di sole cifre restano testo in Excel (niente 3,93E+11, niente zero perso): stesse cifre, uno spazio dopo il prefisso.
    expect(riga("dagostino").slice(7, 9)).toEqual(["Sara D'Agostino", "+39 3401112233"]);
    expect(riga("zoe").slice(7, 9)).toEqual(["Ivo Faè", "049 8765432"]);
    // Nessuna cella comincia come una formula.
    expect(righe.flat().filter((c) => /^[=+\-@]/.test(c) && !/^\+\d{2} /.test(c))).toEqual([]);
  });

  it("check-in: chi deve ancora arrivare sta in cima; «Segna presente» va al database", async () => {
    let elenco = INVITATI.map((i) => iscritto(i));
    quandoRpc("admin_list_registrations", () => elenco);
    quandoRpc("admin_set_registration", (a) => { elenco = elenco.map((r) => (r.user_id === a["_user_id"] ? { ...r, status: a["_status"] as string, checked_in_at: new Date().toISOString() } : r)); return null; });
    ora("2027-01-31T14:35:00Z");
    conConferma(<RaceDay event={eventoAdmin()} />);
    expect(await screen.findByRole("button", { name: "Da registrare (25)" })).toBeTruthy();
    // Tutti partono alle 16:05: c'è una sola partenza.
    expect(screen.getByText("prima partenza").parentElement!.parentElement!.textContent).toContain("16:05");
    const riga = (await screen.findByText("elenab")).closest("tr")!;
    fireEvent.click(within(riga).getByRole("button", { name: "Check-in" }));
    await waitFor(() => expect(chiamate("admin_set_registration")).toEqual([{ _event_id: ID, _user_id: "u02", _status: "checked_in" }]));
    expect(await screen.findByRole("button", { name: "Da registrare (24)" })).toBeTruthy();
  });
});

describe("gara pilota · pannello: risultati dai tempi del giro", () => {
  /** I tempi del giro dei 24 partiti, come li scrive lo staff: mm:ss, h:mm:ss, decimi; amico10 e amico11 a pari tempo. */
  const GIRI: [string, string][] = [
    ["giometto", "7:58"], ["niccolo", "8:10"], ["elenab", "8:25"], ["dagostino", "8:31"], ["zoe", "0:08:47"], ["amico06", "8:52"], ["amico07", "9:03"],
    ["amico08", "9:12,4"], ["amico09", "9:30"], ["amico10", "9:41"], ["amico11", "9:41"], ["amico12", "9:55"], ["amico13", "0:10:05"], ["amico14", "10:12"],
    ["amico15", "10:30"], ["amico16", "10:44"], ["amico17", "10:59"], ["amico18", "11:15"], ["amico19", "11:40"], ["amico20", "12:02"], ["amico21", "0:12:30"],
    ["amico22", "12:58"], ["amico23", "13:40"], ["amico24", "0:14:20"],
  ];
  /** I posti che devono uscire: in ordine di tempo, a pari tempo lo stesso posto (e il 11° non c'è). */
  const POSTI: Record<string, number> = Object.fromEntries(GIRI.map(([u], i) => [u, i === 10 ? 10 : i + 1]));
  /** Il file che si salva da Excel in italiano: BOM, «;», a capo di Windows, nell'ordine in cui le squadre sono arrivate. */
  const fileExcel = () => `﻿pettorale;nome_utente;tempo giro\r\n${[...GIRI].reverse().map(([u, t]) => `${INVITATI.find((i) => i.username === u)!.bib};${u};${t}`).join("\r\n")}\r\n425;amico25;non partito\r\n`;
  const risultato = (i: Invitato, over: Record<string, unknown> = {}): Record<string, unknown> => ({
    user_id: i.id, username: i.username, bib_number: i.bib, start_league: "collina", wave_number: 1, registration_status: i.username === "amico25" ? "confirmed" : "checked_in",
    status: null, entered_place: null, eliminated_lap: null, place: null, km: null, classified: null, rated: null, rating_before: 250, rating_after: null,
    league_before: "collina", league_after: null, promoted: null, xp: null, xp_lines: null, stage_after: null, published: false, ...over,
  });
  let righe: Record<string, unknown>[];
  beforeEach(() => {
    azzeraDb(); azzeraRotta();
    ora("2027-02-01T08:00:00Z");
    righe = INVITATI.map((i) => risultato(i));
    quandoRpc("admin_results", () => righe);
    quandoRpc("admin_results_history", { published: false, published_at: null, athletes: 25, blocked_athletes: 0, blocking: [], history: [] });
    quandoRpc("admin_withdrawals", []);
    // Il calcolo vero è nel database: qui basta un'anteprima credibile (24 classificati, K 120, +5 di benvenuto).
    quandoRpc("admin_save_results", (a) => {
      const inviate = a["_rows"] as { user_id: string; status: string; place: number | null }[];
      righe = righe.map((r) => {
        const x = inviate.find((i) => i.user_id === r["user_id"]);
        if (!x) return r;
        const delta = x.place ? Math.round((120 / 23) * (24 - x.place - 11.5)) + 5 : 0;
        return { ...r, status: x.status, entered_place: x.place, place: x.place, classified: 24, rated: x.status === "finished", rating_after: 250 + delta, league_after: "collina", xp: x.place ? 212 : 0, stage_after: x.place ? 2 : 1 };
      });
      return null;
    });
    quandoRpc("admin_publish_results", () => { righe = righe.map((r) => ({ ...r, published: true })); return 25; });
  });
  afterEach(() => { vi.restoreAllMocks(); });

  it("l'interruttore «Rating di partenza dalla lega scelta» è acceso di partenza, e la lettura chiede già il rating da 250", async () => {
    conConferma(<EventResults event={eventoAdmin()} />);
    const interruttore = await screen.findByRole("switch", { name: /Rating di partenza dalla lega scelta/ }) as HTMLInputElement;
    expect(interruttore.checked).toBe(true);
    expect(chiamate("admin_results")[0]).toEqual({ _event_id: ID, _start_from_league: true });
    // Spento per sbaglio: la tabella si rilegge con il rating del profilo, e la domanda prima di pubblicare lo dice.
    fireEvent.click(interruttore);
    await waitFor(() => expect(chiamate("admin_results")).toContainEqual({ _event_id: ID, _start_from_league: false }));
  });

  it("il modello da scaricare ha già i 25 in ordine di pettorale e la colonna del tempo", async () => {
    const file = scaricati();
    conConferma(<EventResults event={eventoAdmin()} />);
    fireEvent.click(await screen.findByRole("button", { name: "Importa da CSV" }));
    fireEvent.click(pulsante("Scarica il modello"));
    await waitFor(() => expect(file).toHaveLength(1));
    expect(file[0]!.nome).toBe("risultati-staffetta-peaq.csv");
    const righe = parseCsv(new TextDecoder().decode(await byteDi(file[0]!.blob)), ";");
    expect(righe[0]).toEqual(["pettorale", "nome_utente", "esito", "posto", "tempo"]);
    expect(righe).toHaveLength(26);
    expect(righe[1]).toEqual(["101", "giometto", "", "", ""]);
    expect(righe.at(-1)).toEqual(["999", "elenab", "", "", ""]);
  });

  it("CSV di Excel («;», BOM): solo i tempi, mm:ss e h:mm:ss, un pari tempo e un non partito → posti dai tempi → salva → anteprima → pubblica", async () => {
    conConferma(<EventResults event={eventoAdmin()} />);
    fireEvent.click(await screen.findByRole("button", { name: "Importa da CSV" }));
    carica(csv("tempi-staffetta.csv", fileExcel()));
    expect(await screen.findByText("tempi-staffetta.csv · righe lette: 25")).toBeTruthy();
    expect(screen.getByText("Abbinate: 25")).toBeTruthy();
    expect(screen.queryByText(/Lasciate fuori/)).toBeNull();
    expect(screen.queryByText(/Iscritti non nel file/)).toBeNull();
    expect(screen.getByText(/^Il file non ha i posti: sono stati ricavati dai tempi/)).toBeTruthy();
    // Nell'anteprima il tempo letto accanto al posto: lo staff vede subito se un tempo è stato letto male.
    const anteprima = screen.getByRole("table", { name: "Righe abbinate" });
    expect(within(anteprima).getByRole("columnheader", { name: "Tempo" })).toBeTruthy();
    const celle = (u: string) => [...within(anteprima).getAllByRole("row")].find((r) => r.textContent!.includes(u))!.querySelectorAll("td");
    // Righe nell'ordine del file: la seconda è l'ultimo arrivato, scritto «0:14:20».
    expect([...celle("amico24")].map((c) => c.textContent)).toEqual(["2", "424", "amico24", "Arrivato", "24°", "14:20"]);
    expect([...celle("amico21")].map((c) => c.textContent)).toEqual(["5", "421", "amico21", "Arrivato", "21°", "12:30"]);
    expect([...celle("amico13")].map((c) => c.textContent)).toEqual(["13", "413", "amico13", "Arrivato", "13°", "10:05"]);
    expect(screen.getByText("e altre 13")).toBeTruthy();

    fireEvent.click(pulsante("Riempi il modulo con 25 risultati"));
    expect(await screen.findByText("Modulo riempito dal file: 25 risultati. Controlla la tabella, poi «Salva e calcola».")).toBeTruthy();
    const posto = (u: string) => (screen.getByLabelText(`Posto di ${u}`) as HTMLInputElement).value;
    expect({ giometto: posto("giometto"), zoe: posto("zoe"), amico08: posto("amico08"), amico10: posto("amico10"), amico11: posto("amico11"), amico12: posto("amico12"), amico13: posto("amico13"), amico24: posto("amico24") })
      .toEqual({ giometto: "1", zoe: "5", amico08: "8", amico10: "10", amico11: "10", amico12: "12", amico13: "13", amico24: "24" });
    expect((screen.getByLabelText("Esito di amico25") as HTMLSelectElement).value).toBe("dns");
    // Il pari tempo è un pari merito voluto: il pannello lo fa notare e chiede prima di salvare.
    expect(screen.getByText("posto 10 ripetuto: amico10, amico11", { selector: "li" })).toBeTruthy();

    fireEvent.click(pulsante("Salva e calcola"));
    expect(await domanda()).toContain("Salvare lo stesso? Conferma solo se è un pari merito voluto.");
    await rispondi(true);
    await waitFor(() => expect(chiamate("admin_save_results")).toHaveLength(1));
    const inviate = (chiamate("admin_save_results")[0]!["_rows"] as { user_id: string; status: string; place: number | null; eliminated_lap: number | null }[]);
    expect(inviate).toHaveLength(25);
    const perNome = Object.fromEntries(inviate.map((r) => [INVITATI.find((i) => i.id === r.user_id)!.username, r]));
    for (const [u, p] of Object.entries(POSTI)) expect(perNome[u]).toEqual({ user_id: INVITATI.find((i) => i.username === u)!.id, status: "finished", place: p, eliminated_lap: null });
    expect(perNome["amico25"]).toEqual({ user_id: "u25", status: "dns", place: null, eliminated_lap: null });
    // I tempi non arrivano al database.
    expect(JSON.stringify(chiamate("admin_save_results"))).not.toMatch(/7:58|14:20/);

    expect(await screen.findByText("Anteprima: non ancora pubblicati")).toBeTruthy();
    const giometto = screen.getByText("giometto").closest("tr")!;
    expect(giometto.textContent).toContain("250 → 315");
    fireEvent.click(await screen.findByRole("button", { name: "Pubblica i risultati" }));
    const testo = await domanda();
    expect(testo).toMatch(/^Pubblicare i risultati di 25 atleti\?/);
    // Prima di pubblicare dice da dove parte il rating: nella pilota, dalla lega scelta (tutti da Collina 250).
    expect(testo).toContain("Rating di partenza: chi è alla prima gara parte dalla lega con cui è iscritto (Valle 150, Collina 250, Passo 350).");
    expect(testo).toContain("Attenzione, posti da controllare:\n• posto 10 ripetuto: amico10, amico11");
    await rispondi(true);
    await waitFor(() => expect(chiamate("admin_publish_results")).toEqual([{ _event_id: ID, _start_from_league: true }]));
    expect(await screen.findByText("Risultati pubblicati")).toBeTruthy();
  });

  it("CSV con la virgola (Fogli Google): chi manca dal file si segna «Non partito» con l'interruttore", async () => {
    conConferma(<EventResults event={eventoAdmin()} />);
    fireEvent.click(await screen.findByRole("button", { name: "Importa da CSV" }));
    const virgola = `nome_utente,tempo\n${GIRI.map(([u, t]) => `${u},${t.includes(",") ? `"${t}"` : t}`).join("\n")}\n`;
    carica(csv("tempi.csv", virgola));
    expect(await screen.findByText("Abbinate: 24")).toBeTruthy();
    expect(screen.getByText("Iscritti non nel file: 1")).toBeTruthy();
    expect(screen.getByText("#425 amico25")).toBeTruthy();
    // Senza l'interruttore il non partito resterebbe senza esito: il pulsante conta 24.
    expect(pulsante("Riempi il modulo con 24 risultati")).toBeTruthy();
    fireEvent.click(screen.getByRole("switch", { name: /Segna «Non partito» chi manca dal file/ }));
    fireEvent.click(pulsante("Riempi il modulo con 25 risultati"));
    expect(await screen.findByText(/Modulo riempito dal file: 25 risultati/)).toBeTruthy();
    expect((screen.getByLabelText("Posto di amico11") as HTMLInputElement).value).toBe("10");
    expect((screen.getByLabelText("Posto di amico08") as HTMLInputElement).value).toBe("8");
    expect((screen.getByLabelText("Esito di amico25") as HTMLSelectElement).value).toBe("dns");
  });

  it("se qualcuno resta senza esito, la domanda prima di pubblicare lo dice", async () => {
    righe = INVITATI.map((i, n) => risultato(i, i.username === "amico25" ? {} : { status: "finished", entered_place: n + 1, place: n + 1, rated: true, rating_after: 260, league_after: "collina", xp: 212 }));
    conConferma(<EventResults event={eventoAdmin()} />);
    fireEvent.click(await screen.findByRole("button", { name: "Pubblica i risultati" }));
    expect(await domanda()).toContain("1 iscritto senza esito non avrà un risultato: se non è partito, segna «Non partito» e salva.");
    await rispondi(false);
    expect(funzioniChiamate()).not.toContain("admin_publish_results");
  });
});
