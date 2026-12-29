import type { ComponentType } from "react";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ConfirmHost } from "@/components/admin/confirm";
import { EventResults } from "@/components/admin/EventResults";
import { PaymentsPanel } from "@/components/admin/Payments";
import { RaceDay, RaceDayPhone } from "@/components/admin/RaceDay";
import { ResultsImport } from "@/components/admin/ResultsImport";
import type { AdminEvent } from "@/lib/admin/extra";
import type { ImportAthlete, ImportDraft } from "@/lib/admin/importResults";
import { loadClubLogos, resetClubLogos } from "@/lib/app/clubLogos";
import { Route as RottaClub } from "@/routes/_authenticated/admin.clubs_.$clubId";
import { Route as RottaMessaggi } from "@/routes/_authenticated/admin.notifications";
import { eur, mostraPagina, tra } from "@/test/aiuti";
import { azzeraDb, chiamate, erroreDb, funzioniChiamate, quandoRpc, tabella } from "@/test/dbFinto";
import { azzeraRotta } from "@/test/routerFinto";

vi.mock("@/integrations/supabase/client", async () => ({ supabase: (await import("@/test/dbFinto")).supabase }));
vi.mock("@tanstack/react-router", async (vero) => (await import("@/test/routerFinto")).routerFinto(await vero()));
const avvisi = vi.hoisted(() => ({ ok: vi.fn() }));
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: avvisi.ok, error: vi.fn() }) }));

/**
 * Pannello admin sul database finto: pagamenti, risultati (a mano e da CSV) fino alla pubblicazione, check-in del
 * giorno di gara, messaggio agli iscritti. `ConfirmHost` è la finestra «sei sicuro?» che il pannello vero monta una
 * volta sola: qui sta accanto a ogni schermata.
 */
const ID = "0b9d3f1e-5a44-4c1e-9c57-1f2e3d4c5b6a";
const pulsante = (name: string | RegExp) => screen.getByRole("button", { name }) as HTMLButtonElement;
const conConferma = (ui: React.ReactNode) => mostraPagina(<>{ui}<ConfirmHost /></>);
/**
 * La finestra «sei sicuro?»: il testo della domanda (con spazi normali negli importi), e la risposta.
 * `hidden: true` per trovarla anche quando un foglio aperto la nasconde.
 */
const finestra = () => screen.findByRole("alertdialog", { hidden: true });
const domanda = async () => (await finestra()).querySelector("p")!.textContent!.replace(/[\u00a0\u202f]/g, " ");
const rispondi = async (si: boolean) => fireEvent.click(within(await finestra()).getByRole("button", { name: si ? "Conferma" : "Annulla", hidden: true }));
/** Un file CSV come lo sceglierebbe l'admin dal computer. */
const csv = (nomeFile: string, testo: string) => Object.assign(new File([testo], nomeFile, { type: "text/csv" }), { arrayBuffer: async () => new TextEncoder().encode(testo).buffer });
const carica = (file: File) => fireEvent.change(document.querySelector('input[type="file"]')!, { target: { files: [file] } });
const evento = (over: Record<string, unknown> = {}) =>
  ({ id: ID, title: "Night 10K", discipline: "run", format: "classic", signup_mode: "register", status: "published", starts_at: tra(2), date_tbd: false, event_waves: [{ number: 1, leagues: ["valle", "collina"], starts_at: tra(2) }], ...over }) as unknown as AdminEvent;

beforeEach(() => { azzeraDb(); azzeraRotta(); avvisi.ok.mockClear(); });

describe("admin · pagamenti", () => {
  const pagamento = (id: string, status: string, over: Record<string, unknown> = {}) => ({
    id, registration_id: `r-${id}`, event_id: ID, event_title: "Night 10K", user_id: `u-${id}`, username: "elenab", bib_number: 236, email: "elena@example.com",
    amount_cents: 1000, refunded_cents: 0, status, method_label: null, registration_status: "pending_payment", created_at: "2026-12-05T10:00:00Z", updated_at: "2026-12-05T10:00:00Z", ...over,
  });
  let lista: ReturnType<typeof pagamento>[];
  beforeEach(() => {
    lista = [
      pagamento("p1", "pending"),
      pagamento("p2", "paid", { username: "marcot", bib_number: 204, email: "marco@example.com", method_label: "Bonifico", registration_status: "confirmed" }),
      pagamento("p3", "to_refund", { username: "giuliar", bib_number: 151, email: "giulia@example.com", amount_cents: 500, registration_status: "cancelled_by_user" }),
      pagamento("p4", "refunded", { username: null, bib_number: null, email: null, refunded_cents: 1000, registration_status: null }),
    ];
    // Una copia a ogni lettura, come righe nuove dal database.
    quandoRpc("admin_list_payments", () => [...lista]);
  });

  it("i totali in alto: incassato, da incassare, da rimborsare, rimborsato; e chi ha eliminato l'account resta senza nome", async () => {
    conConferma(<PaymentsPanel />);
    await screen.findByText("elena@example.com");
    // Ogni riquadro: il titolo, l'importo (in alto, come in Figma), e sotto quanti pagamenti sono.
    const riquadro = (titolo: string) => screen.getAllByText(titolo).map((el) => el.parentElement!.querySelector("[data-stat-value]")).find(Boolean)!.textContent!.replace(/\s/g, " ");
    expect(riquadro("Incassato")).toBe(eur(1000));
    expect(riquadro("Da incassare")).toBe(eur(1000));
    expect(riquadro("Da rimborsare")).toBe(eur(500));
    expect(riquadro("Rimborsato")).toBe(eur(1000));
    expect(screen.getByText("pagamenti arrivati: 1")).toBeTruthy();
    expect(screen.getByText("in attesa: 1")).toBeTruthy();
    expect(screen.getByText("rimborsi fatti: 1")).toBeTruthy();
    expect(screen.getByText("Account eliminato")).toBeTruthy();
    // Nessun dato di carta: solo un'etichetta libera per il metodo.
    expect(screen.getByText("Bonifico")).toBeTruthy();
    expect(chiamate("admin_list_payments")).toEqual([undefined]);
  });

  it("«Segna pagato»: il foglio è la conferma, il metodo è un'etichetta facoltativa, poi il database", async () => {
    quandoRpc("admin_set_payment", (a) => { lista[0] = pagamento("p1", a!["_status"] as string, { method_label: a!["_method"] ?? null, registration_status: "confirmed" }); return null; });
    conConferma(<PaymentsPanel />);
    fireEvent.click(await screen.findByRole("button", { name: "Segna pagato" }));
    expect(await screen.findByText(`${eur(1000)} di elenab per Night 10K. Segnandolo come arrivato, la sua iscrizione viene confermata.`)).toBeTruthy();
    expect(funzioniChiamate()).not.toContain("admin_set_payment");
    fireEvent.change(document.getElementById("pay-method")!, { target: { value: " Satispay " } });
    fireEvent.click(pulsante("Segna come pagato"));
    await waitFor(() => expect(chiamate("admin_set_payment")).toEqual([{ _payment_id: "p1", _status: "paid", _method: "Satispay" }]));
    // L'elenco viene riletto: ora è pagato, con il suo metodo, e non ha più azioni.
    expect(await screen.findByText("Satispay")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Segna pagato" })).toBeNull();
  });

  it("un pagamento «non arrivato» che arriva dopo: «Arrivato dopo · da rimborsare», il foglio dice che passa da rimborsare (P02)", async () => {
    lista.push(pagamento("p5", "failed", { username: "lucap", registration_status: "expired" }));
    quandoRpc("admin_set_payment", (a) => { lista[4] = pagamento("p5", a!["_status"] === "paid" ? "to_refund" : "failed", { username: "lucap", registration_status: "expired" }); return null; });
    conConferma(<PaymentsPanel />);
    fireEvent.click(await screen.findByRole("button", { name: "Arrivato dopo · da rimborsare" }));
    expect(await screen.findByText(`${eur(1000)} di lucap per Night 10K. Era segnato «non arrivato» e la sua iscrizione è chiusa: segnandolo arrivato, il pagamento passa «da rimborsare» e l'atleta non torna in gara.`)).toBeTruthy();
    fireEvent.click(pulsante("Segna arrivato, da rimborsare"));
    await waitFor(() => expect(chiamate("admin_set_payment")).toEqual([{ _payment_id: "p5", _status: "paid" }]));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Arrivato dopo · da rimborsare" })).toBeNull());
  });

  // Da dentro un foglio aperto una seconda finestra non si può usare (il foglio nasconde e spegne ciò che sta fuori):
  // per questo «Segna pagato» non apre nessuna domanda, il foglio stesso è la conferma.
  it("«Segna pagato» non apre una seconda finestra sopra il foglio", async () => {
    quandoRpc("admin_set_payment", null);
    conConferma(<PaymentsPanel />);
    fireEvent.click(await screen.findByRole("button", { name: "Segna pagato" }));
    fireEvent.click(await screen.findByRole("button", { name: "Segna come pagato" }));
    await waitFor(() => expect(funzioniChiamate()).toContain("admin_set_payment"));
    expect(screen.queryByRole("alertdialog", { hidden: true })).toBeNull();
  });

  it("«Non arrivato» avvisa che il posto torna libero; «Annulla» non tocca niente", async () => {
    quandoRpc("admin_set_payment", null);
    conConferma(<PaymentsPanel />);
    fireEvent.click(await screen.findByRole("button", { name: "Non arrivato" }));
    expect(await domanda()).toContain("L'iscrizione scade e il posto torna libero: va al primo in lista d'attesa.");
    await rispondi(false);
    await waitFor(() => expect(screen.queryByRole("alertdialog", { hidden: true })).toBeNull());
    expect(funzioniChiamate()).not.toContain("admin_set_payment");
    fireEvent.click(pulsante("Non arrivato"));
    await rispondi(true);
    await waitFor(() => expect(chiamate("admin_set_payment")).toEqual([{ _payment_id: "p1", _status: "failed" }]));
  });

  it("«Segna rimborsato» ricorda che il rimborso non parte da solo", async () => {
    quandoRpc("admin_set_payment", null);
    conConferma(<PaymentsPanel />);
    fireEvent.click(await screen.findByRole("button", { name: "Segna rimborsato" }));
    expect(await domanda()).toContain(`Hai già restituito ${eur(500)} a giuliar? Qui si segna soltanto: il rimborso non parte da solo.`);
    await rispondi(true);
    await waitFor(() => expect(chiamate("admin_set_payment")).toEqual([{ _payment_id: "p3", _status: "refunded" }]));
  });

  it("se nel frattempo il pagamento è cambiato (un altro admin, o l'atleta ha annullato) lo dice e rilegge l'elenco", async () => {
    quandoRpc("admin_set_payment", erroreDb("invalid_status"));
    conConferma(<PaymentsPanel />);
    fireEvent.click(await screen.findByRole("button", { name: "Non arrivato" }));
    await rispondi(true);
    expect((await screen.findByRole("alert")).textContent).toBe("Questo pagamento è cambiato nel frattempo: l'elenco qui sotto è aggiornato.");
    expect(chiamate("admin_list_payments").length).toBeGreaterThan(1);
  });

  it("filtri e ricerca; dalla scheda di una gara si leggono solo i suoi pagamenti", async () => {
    conConferma(<PaymentsPanel eventId={ID} />);
    await screen.findByText("elena@example.com");
    expect(chiamate("admin_list_payments")).toEqual([{ _event_id: ID }]);
    fireEvent.click(pulsante("Da rimborsare (1)"));
    expect(screen.queryByText("elena@example.com")).toBeNull();
    expect(screen.getByText("giulia@example.com")).toBeTruthy();
    fireEvent.click(pulsante("Tutti"));
    fireEvent.change(screen.getByPlaceholderText("Cerca per atleta o gara"), { target: { value: "marco" } });
    expect(screen.getByText("marco@example.com")).toBeTruthy();
    expect(screen.queryByText("giulia@example.com")).toBeNull();
    fireEvent.change(screen.getByPlaceholderText("Cerca per atleta o gara"), { target: { value: "nessuno" } });
    expect(screen.getByText("Nessun pagamento con questo filtro.")).toBeTruthy();
  });
});

describe("admin · importa i risultati da CSV", () => {
  const atleti: ImportAthlete[] = [
    { user_id: "u1", username: "marcot", bib_number: 204, wave_number: 1 }, { user_id: "u2", username: "elenab", bib_number: 236, wave_number: 1 },
    { user_id: "u3", username: "giuliar", bib_number: 151, wave_number: 1 }, { user_id: "u4", username: "paolov", bib_number: 410, wave_number: 1 },
  ];
  const applica = vi.fn<(d: Record<string, ImportDraft>, n: number) => void>();
  const pannello = () => mostraPagina(<ResultsImport athletes={atleti} elimination={false} fileSlug="night-10k" onApply={applica} onClose={() => {}} />);
  beforeEach(() => { applica.mockClear(); });

  it("pettorale, esito e posto: mostra le righe abbinate e riempie il modulo, senza salvare niente", async () => {
    pannello();
    carica(csv("arrivi.csv", "pettorale;esito;posto\n204;arrivato;1\n236;arrivato;2\n151;ritirato;\n410;non partito;\n"));
    expect(await screen.findByText("arrivi.csv · righe lette: 4")).toBeTruthy();
    expect(screen.getByText("Abbinate: 4")).toBeTruthy();
    const righe = screen.getAllByRole("row").slice(1).map((r) => [...r.querySelectorAll("td")].map((c) => c.textContent).join("|"));
    expect(righe).toEqual(["2|204|marcot|Arrivato|1°", "3|236|elenab|Arrivato|2°", "4|151|giuliar|Ritirato|—", "5|410|paolov|Non partito|—"]);
    fireEvent.click(pulsante("Riempi il modulo con 4 risultati"));
    expect(applica).toHaveBeenCalledWith({
      u1: { status: "finished", place: "1", lap: "" }, u2: { status: "finished", place: "2", lap: "" }, u3: { status: "dnf", place: "", lap: "" }, u4: { status: "dns", place: "", lap: "" },
    }, 4);
    expect(funzioniChiamate()).toEqual([]);
  });

  it("nome utente e tempo, senza posti (la staffetta pilota): i posti si ricavano dai tempi, e a tempi uguali lo stesso posto", async () => {
    pannello();
    carica(csv("giri.csv", "nome_utente,tempo\nelenab,9:41\nmarcot,9:12.4\npaolov,9:41\ngiuliar,10:05\n"));
    expect(await screen.findByText(/^Il file non ha i posti: sono stati ricavati dai tempi/)).toBeTruthy();
    fireEvent.click(pulsante("Riempi il modulo con 4 risultati"));
    const [bozze] = applica.mock.calls[0]!;
    expect({ marcot: bozze["u1"]!.place, elenab: bozze["u2"]!.place, paolov: bozze["u4"]!.place, giuliar: bozze["u3"]!.place }).toEqual({ marcot: "1", elenab: "2", paolov: "2", giuliar: "4" });
    // I tempi servono solo a mettere in ordine: nel modulo non ci finiscono.
    expect(JSON.stringify(bozze)).not.toContain("9:41");
  });

  it("le righe che non tornano restano fuori con il motivo; chi manca dal file si può segnare «Non partito»", async () => {
    pannello();
    carica(csv("arrivi.csv", "pettorale;nome_utente;esito;posto\n204;marcot;arrivato;1\n999;;arrivato;2\n236;paolov;arrivato;3\n204;;arrivato;4\n151;;boh;\n"));
    expect(await screen.findByText("Lasciate fuori: 4")).toBeTruthy();
    const fuori = screen.getByText("Righe lasciate fuori").parentElement!.textContent!;
    expect(fuori).toContain("Riga 3 · #999 · nessun atleta in gara con questo pettorale o nome utente");
    expect(fuori).toContain("Riga 4 · #236 paolov · pettorale e nome utente sono di due atleti diversi");
    expect(fuori).toContain("Riga 5 · #204 · atleta già presente in una riga sopra");
    expect(fuori).toContain("Riga 6 · #151 · esito non riconosciuto");
    expect(screen.getByText("Iscritti non nel file: 3")).toBeTruthy();
    expect(screen.getByText("#236 elenab, #151 giuliar, #410 paolov")).toBeTruthy();
    expect(pulsante("Riempi il modulo con 1 risultato")).not.toBeDisabled();
    fireEvent.click(screen.getByRole("switch", { name: /Segna «Non partito» chi manca dal file/ }));
    fireEvent.click(pulsante("Riempi il modulo con 4 risultati"));
    expect(applica).toHaveBeenCalledWith({ u1: { status: "finished", place: "1", lap: "" }, u2: { status: "dns", place: "", lap: "" }, u3: { status: "dns", place: "", lap: "" }, u4: { status: "dns", place: "", lap: "" } }, 4);
  });

  it("chi manca dal file: «Ritirato» se lo staff l'ha segnato, senza esito chi ha fatto il check-in, «Non partito» gli altri (P48)", async () => {
    const giorno: ImportAthlete[] = atleti.map((a) => ({ ...a, registration_status: a.user_id === "u4" ? "confirmed" : "checked_in" }));
    mostraPagina(<ResultsImport athletes={giorno} elimination={false} fileSlug="night-10k" withdrawn={new Set(["u2"])} onApply={applica} onClose={() => {}} />);
    carica(csv("arrivi.csv", "pettorale;esito;posto\n204;arrivato;1\n"));
    expect(await screen.findByText("Iscritti non nel file: 3")).toBeTruthy();
    fireEvent.click(screen.getByRole("switch", { name: /Segna «Non partito» chi manca dal file e non ha fatto il check-in/ }));
    expect(screen.getByText("Hanno fatto il check-in e restano senza esito: #151 giuliar.")).toBeTruthy();
    fireEvent.click(pulsante("Riempi il modulo con 3 risultati"));
    expect(applica).toHaveBeenCalledWith({ u1: { status: "finished", place: "1", lap: "" }, u2: { status: "dnf", place: "", lap: "" }, u4: { status: "dns", place: "", lap: "" } }, 3);
  });

  it("«Scarica il modello»: il link è nella pagina al momento del clic e il file non si libera subito (Safari, P50)", () => {
    const revoca = vi.fn();
    URL.createObjectURL = vi.fn(() => "blob:finto") as typeof URL.createObjectURL;
    URL.revokeObjectURL = revoca;
    let nellaPagina = false;
    const clic = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) { nellaPagina = this.isConnected; });
    pannello();
    fireEvent.click(pulsante("Scarica il modello"));
    expect(clic).toHaveBeenCalledTimes(1);
    expect(nellaPagina).toBe(true);
    expect(revoca).not.toHaveBeenCalled();
    // Il link non resta nella pagina.
    expect(document.querySelector("a[download]")).toBeNull();
    clic.mockRestore();
  });

  it("un file senza le colonne giuste dice quale manca; senza righe buone il pulsante è spento e lo dice", async () => {
    pannello();
    carica(csv("tempi.csv", "nome;cognome;tempo\nMarco;Tosi;9:12\n"));
    expect((await screen.findByRole("alert")).textContent).toBe("Manca la colonna dell'atleta: nella prima riga serve «pettorale» oppure «nome_utente».");
    carica(csv("vuoto.csv", "pettorale;esito\n"));
    expect((await screen.findByRole("alert")).textContent).toBe("Il file non ha righe sotto la prima.");
    carica(csv("altri.csv", "pettorale;esito;posto\n777;arrivato;1\n"));
    expect(await screen.findByRole("button", { name: "Nessuna riga da usare" })).toBeDisabled();
  });

  it("con una sola riga il pulsante è al singolare: «1 risultato»", async () => {
    pannello();
    carica(csv("uno.csv", "pettorale;esito;posto\n204;arrivato;1\n"));
    expect(await screen.findByRole("button", { name: "Riempi il modulo con 1 risultato" })).toBeTruthy();
  });
});

describe("admin · risultati: dal CSV alla pubblicazione", () => {
  const riga = (id: string, username: string, bib: number, over: Record<string, unknown> = {}): Record<string, unknown> => ({
    user_id: id, username, bib_number: bib, start_league: "collina", wave_number: 1, registration_status: "checked_in", status: null, entered_place: null, eliminated_lap: null,
    place: null, km: null, classified: null, rated: null, rating_before: 250, rating_after: null, league_before: "collina", league_after: null, promoted: null, xp: null, xp_lines: null, stage_after: null, published: false, ...over,
  });
  let righe: ReturnType<typeof riga>[];
  beforeEach(() => {
    righe = [riga("u1", "marcot", 204), riga("u2", "elenab", 236), riga("u3", "giuliar", 151), riga("u4", "paolov", 410), riga("u5", "annam", 502)];
    quandoRpc("admin_results", () => righe);
    quandoRpc("admin_results_history", { published: false, published_at: null, athletes: 5, blocked_athletes: 0, blocking: [], history: [] });
    // Il database vero calcola rating e XP: qui basta che dopo il salvataggio le righe abbiano esito, posto e anteprima.
    quandoRpc("admin_save_results", (a) => {
      const inviate = a!["_rows"] as { user_id: string; status: string; place: number | null }[];
      righe = righe.map((r) => { const x = inviate.find((i) => i.user_id === r["user_id"]); return x ? { ...r, status: x.status, entered_place: x.place, place: x.place, rated: true, rating_after: 250 + (x.place ? 40 - 15 * x.place : -20), league_after: "collina", xp: 150 } : r; });
      return null;
    });
    quandoRpc("admin_publish_results", () => { righe = righe.map((r) => ({ ...r, published: true })); return null; });
    quandoRpc("admin_unpublish_results", () => { righe = righe.map((r) => ({ ...r, published: false })); return null; });
  });

  it("CSV con i tempi del giro → modulo riempito → «Salva e calcola» → anteprima → «Pubblica i risultati» → annulla la pubblicazione", async () => {
    conConferma(<EventResults event={evento()} />);
    // Senza risultati il pulsante per pubblicare è spento e dice cosa manca.
    expect(await screen.findByRole("button", { name: "Inserisci almeno un risultato" })).toBeDisabled();
    expect(pulsante("Tutto salvato")).toBeDisabled();
    expect(chiamate("admin_results")[0]).toEqual({ _event_id: ID, _start_from_league: false });

    fireEvent.click(pulsante("Importa da CSV"));
    carica(csv("giri.csv", "nome_utente;tempo\nelenab;9:41\nmarcot;9:12\npaolov;9:50\ngiuliar;10:05\nannam;11:30\n"));
    fireEvent.click(await screen.findByRole("button", { name: "Riempi il modulo con 5 risultati" }));
    expect(await screen.findByText("Modulo riempito dal file: 5 risultati. Controlla la tabella, poi «Salva e calcola».")).toBeTruthy();
    expect((screen.getByLabelText("Esito di elenab") as HTMLSelectElement).value).toBe("finished");
    expect((screen.getByLabelText("Posto di elenab") as HTMLInputElement).value).toBe("2");
    // Niente è ancora salvato: prima di pubblicare bisogna salvare, e il pulsante lo dice.
    expect(funzioniChiamate()).not.toContain("admin_save_results");
    expect(pulsante("Salva prima di pubblicare")).toBeDisabled();

    fireEvent.click(pulsante("Salva e calcola"));
    await waitFor(() => expect(chiamate("admin_save_results")).toHaveLength(1));
    expect(chiamate("admin_save_results")[0]).toEqual({ _event_id: ID, _rows: [
      { user_id: "u1", status: "finished", place: 1, eliminated_lap: null }, { user_id: "u2", status: "finished", place: 2, eliminated_lap: null },
      { user_id: "u3", status: "finished", place: 4, eliminated_lap: null }, { user_id: "u4", status: "finished", place: 3, eliminated_lap: null },
      { user_id: "u5", status: "finished", place: 5, eliminated_lap: null },
    ] });
    expect(await screen.findByText("Anteprima: non ancora pubblicati")).toBeTruthy();

    fireEvent.click(await screen.findByRole("button", { name: "Pubblica i risultati" }));
    expect(await domanda()).toBe("Pubblicare i risultati di 5 atleti? Rating, leghe, XP e Tappe vengono aggiornati e gli atleti ricevono una notifica.");
    expect(funzioniChiamate()).not.toContain("admin_publish_results");
    await rispondi(true);
    await waitFor(() => expect(chiamate("admin_publish_results")).toEqual([{ _event_id: ID, _start_from_league: false }]));
    expect(await screen.findByText("Risultati pubblicati")).toBeTruthy();
    // Pubblicati: non si scrive più niente nella tabella.
    expect(screen.queryByLabelText("Esito di elenab")).toBeNull();

    fireEvent.click(pulsante("Annulla la pubblicazione"));
    expect(await domanda()).toBe("Annullare la pubblicazione? Ogni atleta torna com'era prima di questa gara.");
    await rispondi(true);
    await waitFor(() => expect(chiamate("admin_unpublish_results")).toEqual([{ _event_id: ID }]));
  });

  it("a mano: un arrivato senza posto blocca la pubblicazione; un posto ripetuto chiede conferma prima di salvare", async () => {
    conConferma(<EventResults event={evento()} />);
    fireEvent.change(await screen.findByLabelText("Esito di marcot"), { target: { value: "finished" } });
    expect(pulsante("Mancano posto o giro: 1")).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Posto di marcot"), { target: { value: "1" } });
    fireEvent.change(screen.getByLabelText("Esito di elenab"), { target: { value: "finished" } });
    fireEvent.change(screen.getByLabelText("Posto di elenab"), { target: { value: "1" } });
    fireEvent.change(screen.getByLabelText("Esito di annam"), { target: { value: "dns" } });
    expect(screen.getByRole("status").textContent).toContain("posto 1 ripetuto: marcot, elenab");
    // Chi non è arrivato non ha un posto da scrivere.
    expect(screen.getByLabelText("Posto di annam")).toBeDisabled();

    fireEvent.click(pulsante("Salva e calcola"));
    expect(await domanda()).toContain("Salvare lo stesso? Conferma solo se è un pari merito voluto.");
    await rispondi(false);
    await waitFor(() => expect(screen.queryByRole("alertdialog", { hidden: true })).toBeNull());
    expect(funzioniChiamate()).not.toContain("admin_save_results");
    fireEvent.change(screen.getByLabelText("Posto di elenab"), { target: { value: "2" } });
    fireEvent.click(pulsante("Salva e calcola"));
    await waitFor(() => expect(chiamate("admin_save_results")).toEqual([{ _event_id: ID, _rows: [
      { user_id: "u1", status: "finished", place: 1, eliminated_lap: null }, { user_id: "u2", status: "finished", place: 2, eliminated_lap: null }, { user_id: "u5", status: "dns", place: null, eliminated_lap: null },
    ] }]));
  });

  it("gara pilota (una sola partenza, lega scelta alla conferma): regola unica, il rating parte dal profilo e l'interruttore non c'è più", async () => {
    conConferma(<EventResults event={evento({ signup_mode: "choose_league" })} />);
    await waitFor(() => expect(chiamate("admin_results")[0]).toEqual({ _event_id: ID, _start_from_league: false }));
    expect(screen.queryByRole("switch", { name: /Rating di partenza dalla lega scelta/ })).toBeNull();
  });

  it("se un atleta ha già una gara pubblicata dopo, la pubblicazione non si annulla: il pulsante è spento e dice perché", async () => {
    righe = righe.map((r) => ({ ...r, status: "finished", entered_place: 1, place: 1, published: true }));
    quandoRpc("admin_results_history", { published: true, published_at: "2026-12-01T09:00:00Z", athletes: 5, blocked_athletes: 2, blocking: [{ event_id: "g2", title: "Sempione Crit", athletes: 2 }], history: [] });
    conConferma(<EventResults event={evento()} />);
    // Il pulsante spento dice perché, e sotto c'è scritto quali gare lo impediscono.
    expect(await screen.findByRole("button", { name: "Non si può annullare: ci sono gare dopo" })).toBeDisabled();
    expect(screen.getByText(/^Non si può annullare: 2 atleti di questa gara hanno già un'altra gara pubblicata dopo \(«Sempione Crit»\)/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Annulla la pubblicazione" })).toBeNull();
    expect(funzioniChiamate()).not.toContain("admin_unpublish_results");
  });

  // Il risultato lasciato da un account eliminato (docs/sql/48): nessun atleta, il posto e il rating che aveva.
  const eliminato = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
    ...riga("", "", 0), user_id: null, username: null, bib_number: null, start_league: null, registration_status: null, status: "finished", entered_place: 3, place: 3,
    classified: 6, rated: true, rating_before: 360, rating_after: 365, league_before: "passo", league_after: "passo", promoted: false, xp: 230, xp_lines: [{ k: "finished", xp: 100 }, { k: "first_race", xp: 100 }], stage_after: 2, ...over,
  });

  it("il risultato di un account eliminato è una riga in sola lettura, e il suo posto non si può dare a un altro atleta", async () => {
    righe = [...righe, eliminato()];
    conConferma(<EventResults event={evento()} />);
    const rigaEliminato = (await screen.findByText("Account eliminato")).closest("tr")!;
    // Si vede com'era (esito, posto, rating, XP) e non ha niente da scrivere.
    expect(rigaEliminato.textContent).toContain("Arrivato");
    expect(rigaEliminato.textContent).toContain("3°");
    expect(rigaEliminato.textContent).toContain("360 → 365");
    expect(rigaEliminato.textContent).toContain("+230");
    expect(within(rigaEliminato).queryByRole("combobox")).toBeNull();
    expect(within(rigaEliminato).queryByRole("textbox")).toBeNull();
    expect(screen.getAllByRole("combobox")).toHaveLength(5);

    // Il 3° posto è suo: darlo a marcot è rifiutato prima di chiamare il database, con un messaggio chiaro.
    fireEvent.change(screen.getByLabelText("Esito di marcot"), { target: { value: "finished" } });
    fireEvent.change(screen.getByLabelText("Posto di marcot"), { target: { value: "3" } });
    expect(screen.getByRole("status").textContent).toContain("posto 3 ripetuto: marcot, Account eliminato");
    fireEvent.click(pulsante("Salva e calcola"));
    expect(await screen.findByText(/^Quel posto è già di un account eliminato/)).toBeTruthy();
    expect(funzioniChiamate()).not.toContain("admin_save_results");

    // Con i posti 1 e 2 (il 3° c'è già) non manca niente: si salva, e la riga senza nome non viene mandata.
    fireEvent.change(screen.getByLabelText("Posto di marcot"), { target: { value: "1" } });
    fireEvent.change(screen.getByLabelText("Esito di elenab"), { target: { value: "finished" } });
    fireEvent.change(screen.getByLabelText("Posto di elenab"), { target: { value: "2" } });
    expect(screen.queryByRole("status")).toBeNull();
    fireEvent.click(pulsante("Salva e calcola"));
    await waitFor(() => expect(chiamate("admin_save_results")).toEqual([{ _event_id: ID, _rows: [
      { user_id: "u1", status: "finished", place: 1, eliminated_lap: null }, { user_id: "u2", status: "finished", place: 2, eliminated_lap: null },
    ] }]));
  });

  it("se il database rifiuta il posto di un account eliminato («place_taken_by_deleted») il pannello lo spiega", async () => {
    quandoRpc("admin_save_results", erroreDb("place_taken_by_deleted"));
    conConferma(<EventResults event={evento()} />);
    fireEvent.change(await screen.findByLabelText("Esito di marcot"), { target: { value: "finished" } });
    fireEvent.change(screen.getByLabelText("Posto di marcot"), { target: { value: "1" } });
    fireEvent.click(pulsante("Salva e calcola"));
    expect(await screen.findByText("Quel posto è già di un account eliminato (la riga «Account eliminato» della stessa partenza): dai all'atleta un altro posto.")).toBeTruthy();
  });

  it("a risultati pubblicati la riga dell'account eliminato resta nell'elenco, senza niente da scrivere", async () => {
    righe = [...righe.map((r, i) => ({ ...r, status: "finished", entered_place: i < 2 ? i + 1 : i + 2, place: i < 2 ? i + 1 : i + 2, published: true })), eliminato({ published: true })];
    quandoRpc("admin_results_history", { published: true, published_at: "2026-12-01T09:00:00Z", athletes: 6, blocked_athletes: 0, blocking: [], history: [] });
    conConferma(<EventResults event={evento()} />);
    expect(await screen.findByText("Risultati pubblicati")).toBeTruthy();
    expect(screen.getByText("Account eliminato").closest("tr")!.textContent).toContain("non si può cambiare: il suo posto resta occupato");
    expect(screen.getByText("marcot")).toBeTruthy();
    expect(screen.queryByRole("combobox")).toBeNull();
  });
});

describe("admin · club: «Togli il logo» anche per un club sospeso o chiuso (docs/sql/48)", () => {
  const Club = RottaClub.options.component as ComponentType;
  const club = (over: Record<string, unknown> = {}) => ({
    id: "c1", name: "Whyrun Milano", slug: "whyrun-milano", color: "blue", sport: "run", entry_mode: "open", status: "active", city: "Milano", created_at: "2026-11-15T10:00:00Z", created_by: "giometto",
    instagram_url: null, strava_url: null, whatsapp_url: null, min_members: 3, finish_points: 10, pending_requests: 0, members: [], posts: [], reports: [], scores: [], ...over,
  });
  beforeEach(() => { resetClubLogos(); azzeraRotta({ params: { clubId: "c1" } }); quandoRpc("admin_club_outings", []); quandoRpc("club_logos", []); });

  it("club sospeso con un logo: il pulsante c'è, anche se l'elenco dei loghi (solo club attivi) non lo ha", async () => {
    quandoRpc("admin_club_detail", club({ status: "hidden", logo_path: "c1/abc.webp" }));
    mostraPagina(<Club />);
    expect(await screen.findByRole("button", { name: "Togli il logo" })).toBeTruthy();
    expect(screen.getByText("Sospeso")).toBeTruthy();
  });
  it("club chiuso con un logo: il pulsante c'è; club senza logo: non c'è", async () => {
    quandoRpc("admin_club_detail", club({ status: "closed", logo_path: "c1/abc.webp" }));
    const { unmount } = mostraPagina(<Club />);
    expect(await screen.findByRole("button", { name: "Togli il logo" })).toBeTruthy();
    unmount();
    resetClubLogos();
    quandoRpc("admin_club_detail", club({ logo_path: null }));
    // Anche se l'elenco dei loghi dicesse ancora di sì, conta il club: non ha più il logo.
    quandoRpc("club_logos", [{ club_id: "c1", logo_path: "c1/abc.webp" }]);
    mostraPagina(<Club />);
    expect(await screen.findByRole("button", { name: "Rinomina club" })).toBeTruthy();
    await waitFor(() => expect(chiamate("club_logos")).toHaveLength(2));
    await loadClubLogos();
    expect(screen.queryByRole("button", { name: "Togli il logo" })).toBeNull();
  });
  it("prima dello script 48 (nessun «logo_path» nella scheda) vale l'elenco dei loghi, come oggi", async () => {
    quandoRpc("admin_club_detail", club());
    quandoRpc("club_logos", [{ club_id: "c1", logo_path: "c1/abc.webp" }]);
    const { unmount } = mostraPagina(<Club />);
    expect(await screen.findByRole("button", { name: "Togli il logo" })).toBeTruthy();
    unmount();
    resetClubLogos();
    quandoRpc("admin_club_detail", club({ status: "hidden" }));
    quandoRpc("club_logos", []);
    mostraPagina(<Club />);
    expect(await screen.findByRole("button", { name: "Riattiva club" })).toBeTruthy();
    await waitFor(() => expect(chiamate("club_logos")).toHaveLength(2));
    await loadClubLogos();
    expect(screen.queryByRole("button", { name: "Togli il logo" })).toBeNull();
  });
});

describe("admin · giorno di gara e check-in", () => {
  const iscritto = (id: string, username: string, bib: number, status: string, over: Record<string, unknown> = {}) =>
    ({ user_id: id, email: `${username}@example.com`, username, bib_number: bib, first_name: null, last_name: null, emergency_contact_name: null, emergency_contact_phone: null, league: "collina", status, source: "app", created_at: "2026-12-01T10:00:00Z", checked_in_at: status === "checked_in" ? tra(-0.5) : null, photo_consent: false, ...over });
  let elenco: ReturnType<typeof iscritto>[];
  beforeEach(() => {
    elenco = [iscritto("u1", "marcot", 204, "checked_in"), iscritto("u2", "elenab", 236, "confirmed"), iscritto("u3", "giuliar", 151, "confirmed", { league: "valle" }), iscritto("u4", "inattesa", 410, "waiting")];
    quandoRpc("admin_list_registrations", () => elenco);
    quandoRpc("admin_set_registration", (a) => { elenco = elenco.map((r) => (r.user_id === a!["_user_id"] ? { ...r, status: a!["_status"] as string } : r)); return null; });
  });
  afterEach(() => { vi.restoreAllMocks(); Reflect.deleteProperty(window, "BarcodeDetector"); });

  it("l'elenco di chi è in gara, prima chi deve ancora registrarsi; il check-in a mano e il suo annullamento", async () => {
    conConferma(<RaceDay event={evento()} />);
    const righe = async () => (await screen.findAllByRole("row")).slice(1).map((r) => r.textContent);
    // Chi è in lista d'attesa non è in gara: non compare.
    expect((await righe()).map((r) => /#\d+/.exec(r!)![0])).toEqual(["#151", "#236", "#204"]);
    expect(pulsante("Da registrare (2)")).toBeTruthy();
    expect(chiamate("admin_list_registrations")[0]).toEqual({ _event_id: ID });

    fireEvent.click(screen.getAllByRole("button", { name: "Check-in" })[1]!);
    await waitFor(() => expect(chiamate("admin_set_registration")).toEqual([{ _event_id: ID, _user_id: "u2", _status: "checked_in" }]));
    expect(await screen.findByRole("button", { name: "Da registrare (1)" })).toBeTruthy();
    fireEvent.click(screen.getAllByRole("button", { name: "Annulla il check-in" })[0]!);
    await waitFor(() => expect(chiamate("admin_set_registration")).toHaveLength(2));
    expect(chiamate("admin_set_registration")[1]).toMatchObject({ _status: "confirmed" });
  });

  it("chi ha già un risultato non si tocca più, e il database lo ripete se qualcuno ci prova da un elenco vecchio", async () => {
    elenco = [iscritto("u1", "marcot", 204, "finished"), iscritto("u2", "elenab", 236, "confirmed")];
    quandoRpc("admin_set_registration", erroreDb("locked"));
    conConferma(<RaceDay event={evento()} />);
    expect(await screen.findByText("Ha già un risultato")).toBeTruthy();
    fireEvent.click(pulsante("Check-in"));
    expect((await screen.findByRole("alert")).textContent).toBe("Questo atleta ha già un risultato: il check-in non cambia più.");
  });

  it("dal telefono: il QR dell'atleta diventa un check-in, con il suo pettorale in grande; si può annullare subito", async () => {
    const CODICE = "7c2f5d1a-9b3e-4f60-8a1d-2e4b6c8d0f13";
    // La fotocamera e il lettore di QR del browser: qui «vedono» subito il codice dell'atleta.
    Object.assign(window, { BarcodeDetector: class { detect = async () => [{ rawValue: `PEAQ:${CODICE.toUpperCase()}` }]; } });
    Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getUserMedia: async () => ({ getTracks: () => [] }) } });
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
    vi.spyOn(HTMLMediaElement.prototype, "readyState", "get").mockReturnValue(4);
    quandoRpc("admin_check_in_code", { user_id: "u2", username: "elenab", bib_number: 236, league: "collina", start_at: tra(2), checked_in_at: new Date().toISOString(), already: false });
    conConferma(<RaceDayPhone event={evento()} />);

    expect(await screen.findByText("1 / 3")).toBeTruthy();
    fireEvent.click(pulsante("Leggi il QR dell'atleta"));
    expect(await screen.findByText("Check-in fatto", { selector: "[role=status]" })).toBeTruthy();
    expect(chiamate("admin_check_in_code")).toEqual([{ _event_id: ID, _code: CODICE }]);
    expect(screen.getByText("#236", { selector: "p" })).toBeTruthy();
    fireEvent.click(pulsante("Annulla questo check-in"));
    await waitFor(() => expect(avvisi.ok).toHaveBeenCalledWith("Check-in annullato."));
    expect(chiamate("admin_set_registration")).toEqual([{ _event_id: ID, _user_id: "u2", _status: "confirmed" }]);
  });

  it("un QR che non è di PEAQ, o di un'altra gara, non registra nessuno e dice perché", async () => {
    Object.assign(window, { BarcodeDetector: class { detect = async () => [{ rawValue: "https://example.com/menu" }]; } });
    Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getUserMedia: async () => ({ getTracks: () => [] }) } });
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
    vi.spyOn(HTMLMediaElement.prototype, "readyState", "get").mockReturnValue(4);
    conConferma(<RaceDayPhone event={evento()} />);
    fireEvent.click(await screen.findByRole("button", { name: "Leggi il QR dell'atleta" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Questo non è un codice PEAQ per il check-in.");
    expect(funzioniChiamate()).not.toContain("admin_check_in_code");
  });

  it("dove il browser non legge i QR lo dice, e resta la ricerca per nome o pettorale", async () => {
    Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: undefined });
    conConferma(<RaceDayPhone event={evento()} />);
    fireEvent.click(await screen.findByRole("button", { name: "Leggi il QR dell'atleta" }));
    expect(await screen.findByText("Questo browser non legge i QR dalla fotocamera. Cerca l'atleta per nome o pettorale nell'elenco.")).toBeTruthy();
  });
});

describe("admin · messaggio agli iscritti", () => {
  const Messaggi = RottaMessaggi.options.component as ComponentType;
  beforeEach(() => {
    tabella("events", [
      { id: ID, title: "Night 10K", status: "published", date_tbd: true, starts_at: tra(48), event_waves: [] },
      { id: "bozza", title: "Gara in bozza", status: "draft", date_tbd: true, starts_at: tra(480), event_waves: [] },
    ]);
    quandoRpc("admin_event_messages", [{ id: 7, created_at: "2026-12-01T10:00:00Z", actor_username: "giometto", event_id: ID, event_title: "Night 10K", body: "Iscrizioni aperte!", recipients: 12 }]);
    quandoRpc("admin_list_registrations", [{ user_id: "u1", status: "confirmed" }, { user_id: "u2", status: "checked_in" }, { user_id: "u3", status: "pending_payment" }, { user_id: "u4", status: "waiting" }, { user_id: "u5", status: "cancelled_by_user" }]);
  });

  it("il pulsante dice cosa manca (gara, testo); poi chiede conferma con il testo intero e manda a chi ha un posto", async () => {
    quandoRpc("admin_notify_event", 3);
    conConferma(<Messaggi />);
    expect(await screen.findByRole("button", { name: "Scegli la gara" })).toBeDisabled();
    // Solo le gare pubblicate si possono scegliere.
    expect([...(document.getElementById("msg-event") as HTMLSelectElement).options].map((o) => o.textContent)).toEqual(["Scegli una gara", "Night 10K"]);
    expect(screen.getByText("Iscrizioni aperte!")).toBeTruthy();
    expect(screen.getByText(/a 12 atleti · da giometto$/)).toBeTruthy();

    fireEvent.change(document.getElementById("msg-event")!, { target: { value: ID } });
    // In gara, registrati e da pagare sì; lista d'attesa e annullati no.
    expect(await screen.findByText("Lo ricevono 3 atleti: chi è in gara e chi deve ancora pagare. Non chi è in lista d'attesa o ha annullato.")).toBeTruthy();
    expect(pulsante("Scrivi il messaggio")).toBeDisabled();
    fireEvent.change(document.getElementById("msg-body")!, { target: { value: "x".repeat(501) } });
    expect(pulsante("Messaggio troppo lungo: massimo 500 caratteri")).toBeDisabled();
    fireEvent.change(document.getElementById("msg-body")!, { target: { value: "  Ritrovo spostato all'Arco della Pace.  " } });
    fireEvent.click(pulsante("Manda a 3 atleti"));
    expect(await domanda()).toBe("Mandare questo messaggio a 3 atleti di «Night 10K»? Un messaggio mandato non si può ritirare.\n\n«Ritrovo spostato all'Arco della Pace.»");
    expect(funzioniChiamate()).not.toContain("admin_notify_event");
    await rispondi(true);
    expect(await screen.findByText("Messaggio mandato a 3 atleti.")).toBeTruthy();
    expect(chiamate("admin_notify_event")).toEqual([{ _event_id: ID, _body: "Ritrovo spostato all'Arco della Pace." }]);
    // Il campo si svuota: lo stesso messaggio non parte due volte per sbaglio.
    expect((document.getElementById("msg-body") as HTMLTextAreaElement).value).toBe("");
  });

  it("una gara senza nessuno con un posto: lo dice prima, e il pulsante resta spento", async () => {
    quandoRpc("admin_list_registrations", [{ user_id: "u4", status: "waiting" }]);
    conConferma(<Messaggi />);
    fireEvent.change(await waitFor(() => { const el = document.getElementById("msg-event"); if (!el) throw new Error("manca"); return el; }), { target: { value: ID } });
    expect(await screen.findByText("Questa gara non ha ancora atleti con un posto.")).toBeTruthy();
    fireEvent.change(document.getElementById("msg-body")!, { target: { value: "Ciao" } });
    expect(pulsante("Nessun atleta a cui mandarlo")).toBeDisabled();
  });
});
