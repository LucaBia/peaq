import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ConfirmHost } from "@/components/admin/confirm";
import { EventOverview } from "@/components/admin/EventOverview";
import { EventResults } from "@/components/admin/EventResults";
import { EventStarts } from "@/components/admin/EventStarts";
import type { AdminEvent } from "@/lib/admin/extra";
import { appDict } from "@/lib/app/i18n";
import { GAME_RULES } from "@/lib/app/rating";
import { mostraPagina, tra } from "@/test/aiuti";
import { azzeraDb, chiamate, erroreDb, funzioniChiamate, quandoRpc } from "@/test/dbFinto";
import { azzeraRotta } from "@/test/routerFinto";

vi.mock("@/integrations/supabase/client", async () => ({ supabase: (await import("@/test/dbFinto")).supabase }));
vi.mock("@tanstack/react-router", async (vero) => (await import("@/test/routerFinto")).routerFinto(await vero()));

/**
 * Regole versione 4 (decisioni dell'8 dicembre, docs/sql/29) nel pannello e nei testi: partenze piccole unite, correzione
 * di una sola gara, lista di controllo della pubblicazione, numeri delle regole uguali in testi e codice.
 */
const ID = "0b9d3f1e-5a44-4c1e-9c57-1f2e3d4c5b6a";
const pulsante = (name: string | RegExp) => screen.getByRole("button", { name }) as HTMLButtonElement;
const conConferma = (ui: React.ReactNode) => mostraPagina(<>{ui}<ConfirmHost /></>);
const finestra = () => screen.findByRole("alertdialog", { hidden: true });
const domanda = async () => (await finestra()).querySelector("p")!.textContent!;
const rispondi = async (si: boolean) => fireEvent.click(within(await finestra()).getByRole("button", { name: si ? "Conferma" : "Annulla", hidden: true }));
const evento = (over: Record<string, unknown> = {}) =>
  ({ id: ID, title: "Night 10K", discipline: "run", format: "classic", signup_mode: "choose_league", signup_open: false, status: "published", starts_at: tra(48), date_tbd: false,
    capacity: 40, meeting_point: null, route_url: null, image_path: null, briefing: null, price_cents: 0, payment_url: null, registration_opens_at: null, registration_closes_at: null,
    event_waves: [{ number: 1, leagues: ["valle"], starts_at: null }, { number: 2, leagues: ["collina"], starts_at: tra(48) }, { number: 3, leagues: ["passo"], starts_at: null }], ...over }) as unknown as AdminEvent;
const iscritto = (bib: number, league: string) => ({ user_id: `u${bib}`, username: `atleta${bib}`, bib_number: bib, league, status: "confirmed", email: "", created_at: "2026-12-01T10:00:00Z" });

beforeEach(() => { azzeraDb(); azzeraRotta(); });

describe("regole versione 4 · i testi dicono i numeri del calcolo", () => {
  const it_ = appDict.it, en = appDict.en;
  it("guida del rating: +5 nelle prime 5 gare con rating, retrocessione 50 sotto la soglia, almeno 5 classificati", () => {
    const testo = it_.guide.rating.items.map((x) => x.d).join(" ");
    expect(testo).toContain(`Nelle prime ${GAME_RULES.welcomeRaces} hai anche +${GAME_RULES.welcomePoints} se arrivi al traguardo`);
    expect(testo).toContain(`retrocedi solo ${GAME_RULES.relegationMargin} punti sotto la soglia`);
    expect(testo).toContain(`almeno ${GAME_RULES.minClassified} classificati`);
    expect(testo).toContain(`Nelle prime ${GAME_RULES.firstRaces} gare che muovono il rating`);
    const english = en.guide.rating.items.map((x) => x.d).join(" ");
    expect(english).toContain(`In the first ${GAME_RULES.welcomeRaces} you also get +${GAME_RULES.welcomePoints} if you finish`);
    expect(english).toContain(`only ${GAME_RULES.relegationMargin} points below the league threshold`);
  });
  it("XP: 1 per punto fino a 50, niente bonus del mese di fila; la Tappa 20 dà un numero da 51 a 100", () => {
    expect(it_.guide.stage.earn.find((e) => e.t === "Punti rating guadagnati")!.v).toBe(`+${GAME_RULES.xpPerRatingPoint} l'uno (max ${GAME_RULES.ratingXpCap})`);
    expect(it_.guide.stage.earn.find((e) => e.t === "Promozione di lega")!.v).toBe(`+${GAME_RULES.promotionXp}`);
    expect(JSON.stringify(it_.guide.stage.earn)).not.toContain("mese");
    expect(it_.guide.stage.prizes.find((p) => p.s === 20)!.t).toBe("Numero di pettorale da 51 a 100");
    expect(en.guide.stage.prizes.find((p) => p.s === 20)!.t).toBe("A bib number from 51 to 100");
  });
  it("inviti: niente più «a mano», né nell'app né nel pannello", () => {
    for (const d of [it_, en]) {
      expect(`${d.acc.inviteNote} ${d.admin.ax.inviteNote}`).not.toMatch(/a mano|by hand|non sono ancora automatici|not automatic/);
    }
    expect(it_.acc.inviteBody).toContain(`${GAME_RULES.inviteXp} XP`);
  });
});

describe("partenze piccole unite", () => {
  const iscritti = [iscritto(101, "valle"), iscritto(102, "valle"), ...[201, 202, 203, 204, 205, 206].map((b) => iscritto(b, "collina")), ...[301, 302, 303, 304, 305].map((b) => iscritto(b, "passo"))];
  beforeEach(() => { quandoRpc("admin_list_registrations", iscritti); });

  it("a iscrizioni chiuse una partenza con meno di 5 atleti propone la lega più vicina; l'admin conferma e il database unisce", async () => {
    quandoRpc("admin_merge_starts", 2);
    conConferma(<EventStarts event={evento()} onRoster={() => undefined} />);
    fireEvent.click(await screen.findByRole("button", { name: "Unisci alla partenza 2 · Collina" }));
    expect(await domanda()).toBe("Unire la partenza 1 (Valle) alla partenza 2 (Collina)? Chi era nella partenza 1 parte con la 2, alla sua ora. Si può fare solo prima di inserire i risultati.");
    expect(funzioniChiamate()).not.toContain("admin_merge_starts");
    await rispondi(true);
    await waitFor(() => expect(chiamate("admin_merge_starts")).toEqual([{ _event_id: ID, _from: 1, _into: 2 }]));
    expect(await screen.findByText("Partenze unite: atleti spostati 2.")).toBeTruthy();
    // Collina (6) e Passo (5) non hanno proposte.
    expect(screen.getAllByRole("button", { name: /^Unisci alla partenza/ })).toHaveLength(1);
  });

  it("con le iscrizioni ancora aperte non propone niente e dice quando lo farà", async () => {
    conConferma(<EventStarts event={evento({ signup_open: true })} onRoster={() => undefined} />);
    expect(await screen.findByText(/la proposta di unire le partenze con meno di 5 atleti compare quando si chiudono/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Unisci alla partenza/ })).toBeNull();
  });

  it("se nel frattempo sono stati salvati dei risultati lo dice", async () => {
    quandoRpc("admin_merge_starts", erroreDb("has_results"));
    conConferma(<EventStarts event={evento()} onRoster={() => undefined} />);
    fireEvent.click(await screen.findByRole("button", { name: "Unisci alla partenza 2 · Collina" }));
    await rispondi(true);
    expect(await screen.findByText("Ci sono già risultati salvati: le partenze non si cambiano più.")).toBeTruthy();
  });
});

describe("lista di controllo della pubblicazione", () => {
  beforeEach(() => {
    quandoRpc("admin_list_registrations", []);
    quandoRpc("admin_attention", { payments_pending: { n: 0, cents: 0 }, payments_to_refund: { n: 0, cents: 0 }, collected_month_cents: 0, documents_pending: { n: 0, oldest: null }, documents_to_delete: 0, reports_athletes: 0, reports_lobby: 0, reports_clubs: 0, events: [] });
  });
  it("una bozza senza posti né partenze: dice cosa manca per pubblicare; foto e briefing sono solo consigliati", async () => {
    mostraPagina(<EventOverview event={evento({ status: "draft", capacity: null, event_waves: [] })} hasResults={false} onTab={() => undefined} onDuplicated={() => undefined} />);
    expect(await screen.findByText("Per pubblicare manca: numero di posti, almeno una partenza.")).toBeTruthy();
    expect(screen.getByText("Obbligatori")).toBeTruthy();
    expect(screen.getByText("Consigliati")).toBeTruthy();
  });
  it("con data, posti e una partenza non c'è niente che blocchi", async () => {
    mostraPagina(<EventOverview event={evento({ status: "draft", date_tbd: true })} hasResults={false} onTab={() => undefined} onDuplicated={() => undefined} />);
    await screen.findByText("Obbligatori");
    expect(screen.queryByText(/Per pubblicare manca/)).toBeNull();
  });
});

describe("correzione di una sola gara", () => {
  const riga = (id: string, username: string, place: number, over: Record<string, unknown> = {}): Record<string, unknown> => ({
    user_id: id, username, bib_number: place, start_league: "collina", wave_number: 1, registration_status: "finished", status: "finished", entered_place: place, eliminated_lap: null,
    place, km: 5, classified: 5, rated: true, rating_before: 300, rating_after: 300 + 15 * (3 - place), league_before: "collina", league_after: "collina", promoted: false, xp: 150, xp_lines: null, stage_after: 2, published: true, ...over,
  });
  const righe = [riga("ua", "prova_a", 1), riga("ub", "prova_b", 2), riga("uc", "prova_c", 3), riga("ud", "prova_d", 4), riga("ue", "prova_e", 5)];
  const correzione = (id: string, place: number, old: number, over: Record<string, unknown> = {}) => ({
    user_id: id, status: "finished", entered_place: place, eliminated_lap: null, place, km: 5, classified: 5, rated: true, rating_before: 300, rating_after: 300 + 15 * (3 - place),
    league_after: "collina", promoted: false, xp: 150, xp_lines: null, stage_after: 2, old_status: "finished", old_place: old, old_rating_after: 300 + 15 * (3 - old),
    old_league_after: "collina", old_xp: 150, later: false, rating_now: 300 + 15 * (3 - old), rating_now_after: 300 + 15 * (3 - place), league_now_after: "collina", ...over,
  });
  let salvata: unknown[];
  beforeEach(() => {
    salvata = [];
    quandoRpc("admin_results", righe);
    quandoRpc("admin_results_history", { published: true, published_at: "2026-12-01T09:00:00Z", athletes: 5, blocked_athletes: 1, blocking: [{ event_id: "g2", title: "Sempione Crit", athletes: 1 }], history: [
      { at: "2026-12-02T09:00:00Z", actor: "giometto", action: "results.correct", details: { athletes: 5, changed: 2, later_unchanged: 1, note: "Arrivi invertiti" } },
    ] });
    quandoRpc("admin_correction_preview", () => salvata);
    quandoRpc("admin_save_correction", () => {
      salvata = [correzione("ua", 3, 1, { later: true, rating_now: 360, rating_now_after: 330, league_now_after: "passo" }), correzione("ub", 2, 2), correzione("uc", 1, 3), correzione("ud", 4, 4), correzione("ue", 5, 5)];
      return null;
    });
    quandoRpc("admin_publish_correction", () => { salvata = []; return 5; });
    quandoRpc("admin_discard_correction", () => { salvata = []; return null; });
  });

  it("con una gara dopo non si annulla, ma si corregge solo questa: calcolo, anteprima con i valori di prima, motivo, pubblicazione", async () => {
    conConferma(<EventResults event={evento({ event_waves: [{ number: 1, leagues: ["collina"], starts_at: null }] })} />);
    expect(await screen.findByRole("button", { name: "Non si può annullare: ci sono gare dopo" })).toBeDisabled();
    expect(screen.getByText(/^Non si può annullare: 1 atleti di questa gara hanno già un'altra gara pubblicata dopo \(«Sempione Crit»\)\. Si può correggere solo questa gara/)).toBeTruthy();
    expect(screen.getByText("Correzione pubblicata · atleti cambiati: 2 · con gare dopo: 1 · «Arrivi invertiti»")).toBeTruthy();

    fireEvent.click(await screen.findByRole("button", { name: "Correggi solo questa gara" }));
    // Finché niente cambia, il pulsante lo dice.
    expect(pulsante("Cambia almeno un risultato")).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Posto di prova_a"), { target: { value: "3" } });
    fireEvent.change(screen.getByLabelText("Posto di prova_c"), { target: { value: "1" } });
    fireEvent.click(pulsante("Calcola la correzione"));
    await waitFor(() => expect(chiamate("admin_save_correction")).toHaveLength(1));
    expect(chiamate("admin_save_correction")[0]).toEqual({ _event_id: ID, _rows: [
      { user_id: "ua", status: "finished", place: 3, eliminated_lap: null }, { user_id: "ub", status: "finished", place: 2, eliminated_lap: null },
      { user_id: "uc", status: "finished", place: 1, eliminated_lap: null }, { user_id: "ud", status: "finished", place: 4, eliminated_lap: null },
      { user_id: "ue", status: "finished", place: 5, eliminated_lap: null },
    ] });

    expect(await screen.findByText("Correzione calcolata, non ancora pubblicata")).toBeTruthy();
    expect(screen.getByText("Cambia qualcosa per 2 atleti.")).toBeTruthy();
    // A: era primo, ha una gara dopo che resta com'è: il suo rating di adesso scende della differenza.
    expect(screen.getByText("rating di adesso 360 → 330")).toBeTruthy();
    expect(screen.getByText("ha gare dopo")).toBeTruthy();
    expect(screen.getByText("prima 330 (+30)")).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Motivo (facoltativo, resta nel registro attività)"), { target: { value: "Arrivi invertiti" } });
    fireEvent.click(pulsante("Pubblica la correzione"));
    expect(await domanda()).toBe("Pubblicare la correzione? Cambiano rating, XP e Tappa di 2 atleti; le gare successive restano come sono. Resta scritto nel registro attività.");
    await rispondi(true);
    await waitFor(() => expect(chiamate("admin_publish_correction")).toEqual([{ _event_id: ID, _note: "Arrivi invertiti" }]));
    expect(await screen.findByText("Correzione pubblicata: atleti ricalcolati 5.")).toBeTruthy();
    expect(screen.queryByLabelText("Posto di prova_a")).toBeNull();
  });

  it("«Lascia stare» chiude senza salvare; una correzione calcolata si può buttare", async () => {
    conConferma(<EventResults event={evento({ event_waves: [{ number: 1, leagues: ["collina"], starts_at: null }] })} />);
    fireEvent.click(await screen.findByRole("button", { name: "Correggi solo questa gara" }));
    fireEvent.click(pulsante("Lascia stare"));
    expect(screen.queryByLabelText("Posto di prova_a")).toBeNull();
    expect(funzioniChiamate()).not.toContain("admin_save_correction");

    fireEvent.click(pulsante("Correggi solo questa gara"));
    fireEvent.change(screen.getByLabelText("Esito di prova_e"), { target: { value: "dns" } });
    fireEvent.click(pulsante("Calcola la correzione"));
    fireEvent.click(await screen.findByRole("button", { name: "Butta la correzione" }));
    expect(await domanda()).toBe("Buttare la correzione calcolata? I risultati pubblicati restano come sono.");
    await rispondi(true);
    await waitFor(() => expect(chiamate("admin_discard_correction")).toEqual([{ _event_id: ID }]));
  });

  it("senza lo script 29 nel database il pulsante della correzione non c'è e il resto funziona come prima", async () => {
    quandoRpc("admin_correction_preview", erroreDb("funzione_non_trovata"));
    conConferma(<EventResults event={evento({ event_waves: [{ number: 1, leagues: ["collina"], starts_at: null }] })} />);
    expect(await screen.findByRole("button", { name: "Non si può annullare: ci sono gare dopo" })).toBeTruthy();
    await waitFor(() => expect(funzioniChiamate()).toContain("admin_correction_preview"));
    expect(screen.queryByRole("button", { name: "Correggi solo questa gara" })).toBeNull();
  });
});
