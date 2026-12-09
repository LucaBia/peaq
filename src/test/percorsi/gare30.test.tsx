import type { ComponentType } from "react";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { EventForm } from "@/components/admin/EventForm";
import { EventResults } from "@/components/admin/EventResults";
import { RaceDay } from "@/components/admin/RaceDay";
import { LobbyScreen, type LobbyMe } from "@/components/app/Lobby";
import { InboxScreen } from "@/components/app/Stats";
import type { AdminEvent } from "@/lib/admin/extra";
import type { AppNotification } from "@/lib/app/account";
import type { LobbyState } from "@/lib/app/lobby";
import { Route as RottaAssenze } from "@/routes/_authenticated/app.absences";
import { Route as RottaGara } from "@/routes/_authenticated/app.events_.$eventId";
import { Route as RottaPersone } from "@/routes/_authenticated/app.events_.$eventId_.people";
import { Route as RottaRegole } from "@/routes/_authenticated/app.rules";
import { eur, gara, mostraPagina, nome, tra } from "@/test/aiuti";
import { azzeraDb, chiamate, funzioniChiamate, quandoRpc, scritture, tabella } from "@/test/dbFinto";
import { azzeraRotta, rotta } from "@/test/routerFinto";
/** La casella del regolamento (in ogni iscrizione dal 9 dicembre, mai già spuntata). */
const accetto = async () => fireEvent.click(await screen.findByRole("checkbox", { name: "Accetto il regolamento di gara" }));

vi.mock("@/integrations/supabase/client", async () => ({ supabase: (await import("@/test/dbFinto")).supabase }));
vi.mock("@tanstack/react-router", async (vero) => (await import("@/test/routerFinto")).routerFinto(await vero()));
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }));

/**
 * Le decisioni dell'8 dicembre costruite con docs/sql/30: nome e cognome alla prima gara, pausa dopo due gare saltate,
 * «Chi partecipa», programma e regole della gara, regolamento generale, posizioni in griglia, avvisi delle assenze,
 * «Ritirato» nel giorno di gara.
 */
const Gara = RottaGara.options.component as ComponentType;
const Persone = RottaPersone.options.component as ComponentType;
const Assenze = RottaAssenze.options.component as ComponentType;
const Regole = RottaRegole.options.component as ComponentType;
const ID = "0b9d3f1e-5a44-4c1e-9c57-1f2e3d4c5b6a";
const pulsante = (name: string | RegExp) => screen.getByRole("button", { name }) as HTMLButtonElement;
const scrivi = (etichetta: string, valore: string) => fireEvent.change(screen.getByLabelText(etichetta), { target: { value: valore } });

const rigaGara = (over: Record<string, unknown> = {}) => ({
  id: ID, status: "published", title: "Night 10K", discipline: "run", starts_at: "2031-01-14T18:15:00Z", date_tbd: false, location: "Milano", description: null, capacity: 60,
  image_path: null, invite_only: false, price_cents: 1000, format: "classic", lap_m: null, laps: null, distance_m: 10000, meeting_point: null, briefing: null, route_url: null,
  signup_mode: "register", signup_open: true,
  event_waves: [{ number: 1, leagues: ["valle", "collina"], starts_at: null }, { number: 2, leagues: ["passo", "cresta"], starts_at: null }], ...over,
});
let mia: Record<string, unknown>;
const situazione = (over: Record<string, unknown> = {}) => ({
  status: null, league: null, taken: 34, capacity: 60, price_cents: 1000, my_price_cents: null, half_credits: 0, free_credits: 0,
  opens_at: tra(-24 * 7), closes_at: tra(24 * 20), refund_until: tra(24 * 19), offered_until: null, waiting_position: null,
  payment_status: null, payment_url: null, emergency_name: null, emergency_phone: null, ...over,
});
const senzaNome = [{ first_name: null, last_name: null, emergency_contact_name: "Marta Rossi", emergency_contact_phone: "333 1234567" }];

beforeEach(() => {
  azzeraDb(); azzeraRotta({ params: { eventId: ID } });
  mia = situazione();
  tabella("events", [rigaGara()]);
  tabella("athlete_profiles", [{ user_id: "io", username: "elenab", bib_number: 236, discipline: "run" }]);
  tabella("athlete_ratings", [{ user_id: "io", discipline: "run", rating: 312, league: "collina" }]);
  quandoRpc("event_registration", () => mia);
  quandoRpc("events_summary", [{ event_id: ID, taken: 34, waiting: 0, opens_at: null, opens_at_all: null, closes_at: null }]);
  quandoRpc("my_privacy", [{ public_profile: true, show_in_rankings: true, accept_followers: true, photo_consent: false }]);
  quandoRpc("my_details", [{ first_name: "Elena", last_name: "Bianchi", emergency_contact_name: null, emergency_contact_phone: null }]);
  quandoRpc("my_absences", { count: 0, pause_until: null, races: [] });
  quandoRpc("event_friends", []);
  quandoRpc("save_details", null);
  quandoRpc("set_photo_consent", null);
});

describe("nome e cognome alla prima gara", () => {
  it("iscrizione completa: il modulo li chiede, il pulsante dice cosa manca, si salvano nei Dati personali prima di iscriversi", async () => {
    quandoRpc("my_details", senzaNome);
    quandoRpc("register_for_event", () => { mia = situazione({ status: "pending_payment", league: "collina", taken: 35, my_price_cents: 1000, payment_status: "pending" }); return "pending_payment"; });
    rotta.search = { step: "signup" };
    mostraPagina(<Gara />);
    expect(await screen.findByText("Dalla prima gara servono nome e cognome. Li vede solo l'organizzazione, mai gli altri atleti.")).toBeTruthy();
    expect(pulsante("Scrivi il tuo nome")).toBeDisabled();
    scrivi("Il tuo nome", " Elena ");
    expect(pulsante("Scrivi il tuo cognome")).toBeDisabled();
    scrivi("Il tuo cognome", "Bianchi");
    // Il contatto di emergenza arriva dai Dati personali.
    await waitFor(() => expect((screen.getByLabelText("Nome") as HTMLInputElement).value).toBe("Marta Rossi"));
    await accetto();
    fireEvent.click(pulsante("Vai al pagamento"));
    expect(await screen.findByText("Manca solo il pagamento")).toBeTruthy();
    expect(chiamate("save_details")).toEqual([{ _first_name: "Elena", _last_name: "Bianchi", _emergency_name: "Marta Rossi", _emergency_phone: "333 1234567" }]);
    const ordine = funzioniChiamate();
    expect(ordine.indexOf("save_details")).toBeLessThan(ordine.indexOf("register_for_event"));
  });

  it("conferma gratuita: senza nome si apre il foglio «Nome e cognome», poi la conferma", async () => {
    tabella("events", [rigaGara({ signup_mode: "choose_league", price_cents: 0, capacity: 40, event_waves: [{ number: 1, leagues: ["collina"], starts_at: null }] })]);
    quandoRpc("my_details", senzaNome);
    let posto: { my_status: string | null; my_league: string | null; taken: number } = { my_status: null, my_league: null, taken: 12 };
    quandoRpc("event_signup", () => [posto]);
    quandoRpc("confirm_presence", () => { posto = { my_status: "confirmed", my_league: "collina", taken: 13 }; return null; });
    mostraPagina(<Gara />);
    await waitFor(() => expect(chiamate("my_details").length).toBeGreaterThan(0));
    await accetto();
    fireEvent.click(await screen.findByRole("button", { name: "Conferma la presenza" }));
    expect(await screen.findByRole("heading", { name: "Nome e cognome" })).toBeTruthy();
    expect(chiamate("confirm_presence")).toEqual([]);
    expect(pulsante("Scrivi il tuo nome")).toBeDisabled();
    scrivi("Il tuo nome", "Elena"); scrivi("Il tuo cognome", "Bianchi");
    fireEvent.click(pulsante("Salva e continua"));
    await waitFor(() => expect(chiamate("confirm_presence")).toEqual([{ _event_id: ID, _league: "collina" }]));
    expect(chiamate("save_details")).toEqual([{ _first_name: "Elena", _last_name: "Bianchi", _emergency_name: "Marta Rossi", _emergency_phone: "333 1234567" }]);
  });
});

describe("gare saltate", () => {
  const pausa = { count: 2, pause_until: tra(24 * 3), races: [{ event_id: "e1", title: "Idroscalo 5K", starts_at: tra(-24 * 20) }, { event_id: "e2", title: "Sempione Crit", starts_at: tra(-24 * 4) }] };

  it("in pausa: il riquadro arancione con «Perché?» e il pulsante spento che dice fino a quando", async () => {
    quandoRpc("my_absences", pausa);
    mostraPagina(<Gara />);
    expect(await screen.findByRole("heading", { name: /^Iscrizioni in pausa fino a \S+ \d+ \S+$/ })).toBeTruthy();
    expect(screen.getByText("Hai saltato 2 gare senza annullare.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Perché?" }).getAttribute("href")).toBe("/app/absences");
    // Il nome comincia con quello che c'è scritto sul pulsante, poi dice perché è spento.
    expect(await screen.findByRole("button", { name: /^Iscriviti · Iscrizioni in pausa fino a/ })).toBeDisabled();
    expect(screen.getByText(/^Di nuovo disponibile da /)).toBeTruthy();
    expect(screen.queryByRole("button", { name: nome(`Iscriviti · ${eur(1000)}`) })).toBeNull();
  });

  it("senza lo script (la funzione non risponde) la pagina resta com'era", async () => {
    quandoRpc("my_absences", () => { throw new Error("function my_absences does not exist"); });
    mostraPagina(<Gara />);
    expect(await screen.findByRole("button", { name: nome(`Iscriviti · ${eur(1000)}`) })).not.toBeDisabled();
    expect(screen.queryByText(/Iscrizioni in pausa/)).toBeNull();
  });

  it("la pagina «Gare saltate»: quante, quali, fino a quando", async () => {
    quandoRpc("my_absences", pausa);
    mostraPagina(<Assenze />);
    expect(await screen.findByText("gare saltate senza annullare")).toBeTruthy();
    expect(screen.getByText("2")).toBeTruthy();
    expect(screen.getByText(/^Idroscalo 5K · /)).toBeTruthy();
    expect(screen.getByText("Iscrizioni in pausa fino a")).toBeTruthy();
    expect(screen.getByText("Le gare a cui sei già iscritto restano tue. Il rating non cambia.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Ho capito" }).getAttribute("href")).toBe("/app");
  });

  it("gli avvisi nella campanella portano a «Gare saltate»", () => {
    const avviso = (id: string, kind: string, over: Partial<AppNotification> = {}): AppNotification =>
      ({ id, kind, actor_id: null, actor_username: null, unread: true, created_at: tra(-1), event_id: "e1", event_title: "Idroscalo 5K", body: null, ...over }) as AppNotification;
    mostraPagina(<InboxScreen items={[avviso("n1", "absence_pause"), avviso("n2", "absence_warning")]} />);
    expect(screen.getByRole("link", { name: /Iscrizioni in pausa per una settimana: hai saltato 2 gare senza annullare/ }).getAttribute("href")).toBe("/app/absences");
    expect(screen.getByRole("link", { name: /Non sei partito a Idroscalo 5K e non avevi annullato/ }).getAttribute("href")).toBe("/app/absences");
  });
});

describe("chi partecipa", () => {
  const amici = [
    { user_id: "u2", username: "marcot", bib_number: 204, league: "collina", rating: 306, following: true, same_club: false, club_name: "Whyrun Milano" },
    { user_id: "u3", username: "giuliar", bib_number: 151, league: "valle", rating: 180, following: false, same_club: true, club_name: "Whyrun Milano" },
  ];

  it("la riga «Iscritti» dice quante persone conosco e apre «Chi partecipa»", async () => {
    quandoRpc("event_friends", amici);
    mostraPagina(<Gara />);
    const riga = (await screen.findByText("2 persone che conosci")).closest("a")!;
    expect(riga.getAttribute("href")).toBe(`/app/events/${ID}/people`);
    expect(riga.textContent).toContain("34 iscritti");
    expect(chiamate("event_friends")).toEqual([{ _event_id: ID }]);
  });

  it("solo chi seguo e chi è nel mio club, con i filtri", async () => {
    quandoRpc("event_friends", amici);
    mostraPagina(<Persone />);
    expect(await screen.findByText("Night 10K · 34 iscritti")).toBeTruthy();
    expect(screen.getByText("marcot")).toBeTruthy();
    expect(screen.getByText("giuliar")).toBeTruthy();
    // Figma C2b: chip separati, quello scelto è segnato; accanto a chi seguo «Segui già».
    expect(screen.getByRole("group", { name: "Mostra" })).toBeTruthy();
    expect(pulsante("Tutti · 2").getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByText("Segui già")).toBeTruthy();
    fireEvent.click(pulsante("Seguiti · 1"));
    expect(screen.queryByText("giuliar")).toBeNull();
    fireEvent.click(pulsante("Whyrun Milano · 1"));
    expect(screen.queryByText("marcot")).toBeNull();
    expect(screen.getByText("Vedi solo chi segui e i membri del tuo club, se hanno il profilo pubblico.")).toBeTruthy();
  });

  it("nessuno che conosco: lo dice", async () => {
    mostraPagina(<Persone />);
    expect(await screen.findByText("Per ora nessuno che segui o del tuo club ha un posto in questa gara.")).toBeTruthy();
  });
});

describe("programma, regole e calendario", () => {
  it("nella pagina gara: programma della giornata, regole di questa gara e il regolamento PEAQ", async () => {
    tabella("events", [rigaGara({ day_schedule: "15:30 ritrovo\n16:05 via", race_rules: "Cuffie in un orecchio solo." })]);
    mostraPagina(<Gara />);
    expect(await screen.findByRole("heading", { name: "Programma della giornata" })).toBeTruthy();
    expect(screen.getByText(/15:30 ritrovo/)).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Regole di questa gara" })).toBeTruthy();
    expect(screen.getByText("Cuffie in un orecchio solo.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Regolamento PEAQ" }).getAttribute("href")).toBe("/app/rules");
  });

  it("il menu «…» offre «Aggiungi al calendario»: Google Calendar con la gara già scritta", async () => {
    mostraPagina(<Gara />);
    fireEvent.click(await screen.findByRole("button", { name: "Altre azioni" }));
    fireEvent.click(await screen.findByRole("button", { name: /Aggiungi al calendario/ }));
    const google = await screen.findByRole("link", { name: /Google Calendar/ });
    const url = new URL(google.getAttribute("href")!);
    expect(url.hostname).toBe("calendar.google.com");
    expect(url.searchParams.get("text")).toBe("Night 10K");
    expect(url.searchParams.get("dates")).toBe("20310114T181500Z/20310114T201500Z");
    expect(screen.getByRole("button", { name: /Calendario dell'iPhone/ })).toBeTruthy();
  });

  it("dal modulo d'iscrizione: il regolamento generale e, se la gara le ha, «Regole di questa gara»", async () => {
    tabella("events", [rigaGara({ race_rules: "Cuffie in un orecchio solo." })]);
    azzeraRotta({ params: { eventId: ID }, search: { gara: ID } });
    mostraPagina(<Regole />);
    expect(await screen.findByText("Cuffie in un orecchio solo.")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Regole di questa gara" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Partenze" })).toBeTruthy();
  });

  it("il regolamento generale, con la gara pilota come sezione a parte", () => {
    mostraPagina(<Regole />);
    expect(screen.getByRole("heading", { name: "Partenze" })).toBeTruthy();
    expect(screen.getByText(/Due assenze in 6 mesi: una settimana senza iscrizioni\./)).toBeTruthy();
    // Regole versione 4 (8 dicembre): margine di retrocessione di 50 punti e partenze piccole unite.
    expect(screen.getByText(/Si retrocede solo 50 punti sotto la soglia\./)).toBeTruthy();
    expect(screen.getByText(/meno di 5 atleti, si può unire a quella della lega più vicina/)).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Gara pilota · staffetta del 31 gennaio" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Staffetta" })).toBeTruthy();
  });
});

describe("lobby: posizioni in griglia, programma e regole nel briefing", () => {
  const io: LobbyMe = { userId: "io", username: "elenab", bib: 236, discipline: "run" };
  const stato: LobbyState = {
    phase: "open", title: "Night 10K", discipline: "run", startsAt: tra(3), location: "Parco Sempione", city: "Milano", meetingPoint: null,
    opensAt: tra(-21), closesAt: tra(27), capacity: 60, taken: 34, refund: false, my: { status: "confirmed", league: "collina", checkedInAt: null, startAt: tra(3), code: null },
  };
  const evento = gara({ id: ID, daySchedule: "15:30 ritrovo", raceRules: "Niente bici sul percorso.", waves: [{ leagues: ["collina"], startsAt: tra(3) }, { leagues: ["passo"], startsAt: tra(3.1) }] });

  it("griglie: P1, P2… e «Parti dalla 3ª fila» per me (due per fila, come in Figma)", async () => {
    const atleta = (id: string, username: string, position: number, over: Record<string, unknown> = {}) =>
      ({ user_id: id, username, bib_number: 100 + position, league: "collina", rating: 400 - position, me: false, following: false, position, ...over });
    quandoRpc("lobby_grids", [{ number: 1, leagues: ["collina"], starts_at: tra(3), total: 5, positions: true, athletes: [
      atleta("u1", "primo", 1), atleta("u2", "secondo", 2), atleta("u3", "terzo", 3), atleta("u4", "quarto", 4), atleta("io", "elenab", 5, { me: true }),
    ] }]);
    mostraPagina(<LobbyScreen eventId={ID} state={stato} event={evento} me={io} tab="grids" onTab={() => {}} />);
    expect(await screen.findByText("Parti dalla 3ª fila · 5° su 5")).toBeTruthy();
    expect(screen.getByText("P1")).toBeTruthy();
    expect(screen.getByText("Posizione 2: secondo")).toBeTruthy();
    expect(screen.getByText("Posizione 5: Tu")).toBeTruthy();
  });

  it("una gara con una sola partenza non ha posizioni", async () => {
    quandoRpc("lobby_grids", [{ number: 1, leagues: ["collina"], starts_at: tra(3), total: 1, positions: false, athletes: [{ user_id: "io", username: "elenab", bib_number: 236, league: "collina", rating: 250, me: true, following: false, position: null }] }]);
    mostraPagina(<LobbyScreen eventId={ID} state={stato} event={evento} me={io} tab="grids" onTab={() => {}} />);
    await screen.findByText("Tu");
    expect(screen.queryByText(/fila/)).toBeNull();
    expect(screen.queryByText("P1")).toBeNull();
  });

  it("briefing: programma, regole della gara e regolamento", () => {
    mostraPagina(<LobbyScreen eventId={ID} state={stato} event={evento} me={io} tab="briefing" onTab={() => {}} />);
    expect(screen.getByText("15:30 ritrovo")).toBeTruthy();
    expect(screen.getByText("Niente bici sul percorso.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Regolamento" }).getAttribute("href")).toBe("/app/rules");
  });
});

describe("admin: ritirato sul posto e campi nuovi della gara", () => {
  const evento = (over: Record<string, unknown> = {}) =>
    ({ id: ID, title: "Night 10K", discipline: "run", format: "classic", signup_mode: "register", status: "published", starts_at: tra(2), date_tbd: false, event_waves: [{ number: 1, leagues: ["valle", "collina"], starts_at: tra(2) }], ...over }) as unknown as AdminEvent;
  const iscritto = (id: string, username: string, bib: number, status: string) =>
    ({ user_id: id, email: `${username}@example.com`, username, bib_number: bib, first_name: null, last_name: null, emergency_contact_name: null, emergency_contact_phone: null, league: "collina", status, source: "app", created_at: "2026-12-01T10:00:00Z", checked_in_at: status === "checked_in" ? tra(-0.5) : null, photo_consent: false });

  it("«Ritirato» accanto a chi ha fatto il check-in; si annulla dallo stesso posto", async () => {
    let ritirati: { user_id: string }[] = [];
    quandoRpc("admin_list_registrations", [iscritto("u1", "marcot", 204, "checked_in"), iscritto("u2", "elenab", 236, "confirmed")]);
    quandoRpc("admin_withdrawals", () => ritirati);
    quandoRpc("admin_set_withdrawn", (a) => { ritirati = a["_withdrawn"] ? [{ user_id: a["_user_id"] as string }] : []; return null; });
    mostraPagina(<RaceDay event={evento()} />);
    fireEvent.click(await screen.findByRole("button", { name: "Segna marcot come ritirato" }));
    await waitFor(() => expect(chiamate("admin_set_withdrawn")).toEqual([{ _event_id: ID, _user_id: "u1", _withdrawn: true }]));
    fireEvent.click(await screen.findByRole("button", { name: "Annulla il ritiro di marcot" }));
    await waitFor(() => expect(chiamate("admin_set_withdrawn")[1]).toEqual({ _event_id: ID, _user_id: "u1", _withdrawn: false }));
    // Chi non ha ancora fatto il check-in non ha il pulsante.
    expect(screen.queryByRole("button", { name: "Segna elenab come ritirato" })).toBeNull();
  });

  it("la scheda Risultati già aperta vede subito il «Ritirato» segnato nel Giorno di gara (stessa lettura, P47)", async () => {
    let ritirati: { user_id: string }[] = [];
    quandoRpc("admin_list_registrations", [iscritto("u1", "marcot", 204, "checked_in")]);
    quandoRpc("admin_withdrawals", () => ritirati);
    quandoRpc("admin_set_withdrawn", (a) => { ritirati = a["_withdrawn"] ? [{ user_id: a["_user_id"] as string }] : []; return null; });
    quandoRpc("admin_results", [{ user_id: "u1", username: "marcot", bib_number: 204, start_league: "collina", wave_number: 1, registration_status: "checked_in", status: null, entered_place: null, eliminated_lap: null, place: null, km: null, classified: null, rated: null, rating_before: 250, rating_after: null, league_before: "collina", league_after: null, promoted: null, xp: null, xp_lines: null, stage_after: null, published: false }]);
    quandoRpc("admin_results_history", { published: false, published_at: null, athletes: 1, blocked_athletes: 0, blocking: [], history: [] });
    mostraPagina(<><RaceDay event={evento()} /><EventResults event={evento()} /></>);
    expect(((await screen.findByLabelText("Esito di marcot")) as HTMLSelectElement).value).toBe("");
    fireEvent.click(await screen.findByRole("button", { name: "Segna marcot come ritirato" }));
    await waitFor(() => expect((screen.getByLabelText("Esito di marcot") as HTMLSelectElement).value).toBe("dnf"));
  });

  it("senza lo script il pulsante non c'è", async () => {
    quandoRpc("admin_list_registrations", [iscritto("u1", "marcot", 204, "checked_in")]);
    mostraPagina(<RaceDay event={evento()} />);
    await screen.findByText("marcot");
    expect(screen.queryByRole("button", { name: /ritirato/ })).toBeNull();
  });

  it("il modulo della gara manda programma e regole solo quando cambiano", async () => {
    const riga = {
      id: ID, title: "Night 10K", description: null, discipline: "run", image_path: null, starts_at: "2031-01-14T18:15:00Z", date_tbd: false, city_id: null, location: "Milano", meeting_point: null,
      format: "classic", distance_m: 10000, lap_m: null, laps: null, capacity: 60, min_participants: null, invite_only: false, price_cents: 0, signup_mode: "none", briefing: null, route_url: null,
      payment_url: null, registration_opens_at: null, registration_closes_at: null, event_waves: [], day_schedule: null, race_rules: "Vecchie regole",
    } as unknown as AdminEvent;
    mostraPagina(<EventForm event={riga} onSaved={() => {}} />);
    expect((screen.getByLabelText(/Regole di questa gara/) as HTMLTextAreaElement).value).toBe("Vecchie regole");
    fireEvent.change(screen.getByLabelText(/Programma della giornata/), { target: { value: "15:30 ritrovo\n16:05 via" } });
    fireEvent.click(pulsante("Salva modifiche"));
    // Il database finto non restituisce righe dopo una modifica: qui conta solo cosa gli è stato mandato.
    await waitFor(() => expect(scritture("events")).toHaveLength(1));
    const valori = scritture("events")[0]!.valori as Record<string, unknown>;
    expect(valori["day_schedule"]).toBe("15:30 ritrovo\n16:05 via");
    expect("race_rules" in valori).toBe(false);
    cleanup();
  });
});
