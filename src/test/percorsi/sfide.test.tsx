import type { ComponentType } from "react";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AdminFrame } from "@/components/admin/ui";
import type { AdminChallengeDetail, AdminChallengeParticipant } from "@/lib/admin/challenges";
import { romeToUtc } from "@/lib/admin/time";
import { appDict } from "@/lib/app/i18n";
import { addDays, firstDay, RULES_V5, type ChallengeDetail, type ChallengeParticipant } from "@/lib/app/challenges";
import { Route as RottaRegistro } from "@/routes/_authenticated/admin.activity";
import { Route as RottaAdminSfida } from "@/routes/_authenticated/admin.challenges_.$challengeId";
import { Route as RottaAdminSfide } from "@/routes/_authenticated/admin.challenges";
import { Route as RottaPanoramica } from "@/routes/_authenticated/admin.index";
import { Route as RottaCheckIn } from "@/routes/_authenticated/app.challenges.$challengeId_.checkin";
import { Route as RottaCambia } from "@/routes/_authenticated/app.challenges.$challengeId_.edit";
import { Route as RottaOrdine } from "@/routes/_authenticated/app.challenges.$challengeId_.order";
import { Route as RottaSfida } from "@/routes/_authenticated/app.challenges.$challengeId";
import { Route as RottaNuova } from "@/routes/_authenticated/app.challenges.new";
import { Route as RottaEventi } from "@/routes/_authenticated/app.events";
import { Route as RottaCampanella } from "@/routes/_authenticated/app.inbox";
import { Route as RottaRegole } from "@/routes/_authenticated/app.rules";
import { mostraPagina } from "@/test/aiuti";
import { azzeraDb, chiamate, erroreDb, quandoRpc, tabella } from "@/test/dbFinto";
import { azzeraRotta, rotta } from "@/test/routerFinto";

vi.mock("@/integrations/supabase/client", async () => ({ supabase: (await import("@/test/dbFinto")).supabase }));
vi.mock("@tanstack/react-router", async (vero) => (await import("@/test/routerFinto")).routerFinto(await vero()));
// Sfide accese, come nel codice dal 16 dicembre (CHALLENGES_OPEN in src/lib/app/challenges.ts), anche se un giorno si rispegne.
vi.mock("@/lib/app/challenges", async (vero) => ({ ...(await vero<typeof import("@/lib/app/challenges")>()), CHALLENGES_OPEN: true }));
const avvisi = vi.hoisted(() => ({ ok: vi.fn() }));
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: avvisi.ok, error: vi.fn() }) }));

/**
 * Sfide tra atleti accese, sul database finto (le funzioni di docs/sql/55): una sfida dall'invito al risultato
 * (Eventi › Sfide, crea, invito, accetta con il regolamento mai già spuntato, rifiuto di PEAQ e nuovo invio, check-in
 * con il QR o con il codice scritto, ordine d'arrivo con le frecce, conferma o «Non è giusto», risultato, rivincita,
 * avvisi nella campanella) e il pannello (elenco, cinque controlli, rifiuto con il motivo, annullamento, ordine da
 * decidere, segnalazioni, «Da sistemare», registro attività). Le prove con le sfide spente sono in sfideSpente.test.tsx.
 */
const Eventi = RottaEventi.options.component as ComponentType, Nuova = RottaNuova.options.component as ComponentType;
const Sfida = RottaSfida.options.component as ComponentType, Cambia = RottaCambia.options.component as ComponentType;
const CheckIn = RottaCheckIn.options.component as ComponentType, Ordine = RottaOrdine.options.component as ComponentType;
const Campanella = RottaCampanella.options.component as ComponentType, Regole = RottaRegole.options.component as ComponentType;
const AdminSfide = RottaAdminSfide.options.component as ComponentType, AdminSfida = RottaAdminSfida.options.component as ComponentType;
const Panoramica = RottaPanoramica.options.component as ComponentType, Registro = RottaRegistro.options.component as ComponentType;

const ID = "5f0c2a8e-1b3d-4c6e-9a7b-2d4e6f8a0b1c", NUOVA = "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";
/** Il codice del link d'invito (WhatsApp) e i codici del QR di ognuno (il posto nella sfida). */
const INVITO = "a1b2c3d4e5f6", MIO = "0a1b2c3d-4e5f-4061-8728-394a5b6c7d8e", DI_MARCO = "1b2c3d4e-5f60-4172-8839-4a5b6c7d8e9f";
const ORA = 60, GIORNO = 24 * ORA;
/** Un momento a `n` minuti da adesso. */
const min = (n: number) => new Date(Date.now() + n * 60_000).toISOString();
const pulsante = (name: string | RegExp) => screen.getByRole("button", { name }) as HTMLButtonElement;
const stato = { on: true, rules: RULES_V5, can_create: true, can_create_rated: false, open_created: 0, rated_this_month: 0, xp_this_month: 0, to_confirm: 0, invites: 0 };

const persona = (user_id: string, username: string, over: Partial<ChallengeParticipant> = {}): ChallengeParticipant => ({
  user_id, username, bib_number: null, league: "collina", rating: 250, status: "accepted", creator: false, counts: false, checked_in: false,
  outcome: null, place: null, confirmed: false, rated: null, rating_before: null, rating_after: null, xp: null, ...over,
});
const ELENA = persona("io", "ElenaB", { creator: true, bib_number: 142 }), MARCO = persona("u-marco", "MarcoT", { bib_number: 205 });
const SARA = persona("u-sara", "SaraV", { bib_number: 318 }), LUCA = persona("u-luca", "LucaR", { bib_number: 411 });
const io = (over: Partial<ChallengeDetail["me"]> = {}): ChallengeDetail["me"] => ({
  status: "accepted", via: "creator", code: MIO, checked_in: false, outcome: null, place: null, confirmed: false, disputed: false, counts: false,
  rated_this_month: 0, xp_this_month: 0, rated: null, capped: null, rating_before: null, rating_after: null, xp: null, ...over,
});
/** Un'amichevole tra 4 giorni creata da me (ElenaB), «In attesa di PEAQ». */
function sfida(over: Partial<ChallengeDetail> = {}): ChallengeDetail {
  const starts_at = over.starts_at ?? min(4 * GIORNO), t0 = Date.parse(starts_at);
  const at = (m: number) => new Date(t0 + m * 60_000).toISOString();
  return {
    id: ID, kind: "friendly", discipline: "run", title: "Giro dell'argine", message: "Ci vediamo 10 minuti prima.", meeting_place: "Ponte del Bassanello",
    route_url: null, distance_m: 5000, laps: null, starts_at, places: 6, open_city: false, city: "Padova", rating_from: null, rating_to: null,
    status: "pending", cancel_reason: null, access: "creator", creator: { user_id: "io", username: "ElenaB", bib_number: 142, league: "collina" },
    accepted: 1, counting: 0, checked_in: 0, min_counted: 5, check_in_opens: at(-60), check_in_closes: at(30), order_until: at(48 * 60),
    confirm_until: null, applied_at: null, rated: null, counted: null, revision: 1, rejections: 0, max_rejections: 3, last_rejection: null,
    invite_code: INVITO, me: io(), stake: null, hidden: false, reported: false, participants: [ELENA], ...over,
  };
}
/** Una sfida di MarcoT che io ricevo: i campi riservati a chi l'ha creata sono vuoti. */
const diMarco = (over: Partial<ChallengeDetail> = {}) => sfida({
  access: "participant", creator: { user_id: "u-marco", username: "MarcoT", bib_number: 205, league: "collina" }, invite_code: null, revision: null, rejections: null,
  me: io({ status: "invited", via: "invite", code: null }), participants: [persona("u-marco", "MarcoT", { creator: true, bib_number: 205 })], ...over,
});

beforeEach(() => { azzeraDb(); azzeraRotta(); avvisi.ok.mockClear(); });

describe("sfide accese · Eventi e creazione", () => {
  it("Eventi ha «Gare PEAQ | Sfide»: crea una sfida, le tue sfide con gli inviti e quelle aperte vicino al tuo rating", async () => {
    quandoRpc("events_summary", []);
    quandoRpc("my_challenge_status", { ...stato, invites: 1 });
    quandoRpc("my_challenges", [{
      id: ID, kind: "friendly", title: "Giro dell'argine", starts_at: min(4 * GIORNO), meeting_place: "Ponte del Bassanello", status: "pending", cancel_reason: null,
      mine: false, my_status: "invited", places: 6, accepted: 1, creator_username: "MarcoT", to_confirm: false, outcome: null, place: null, rated: null, rating_before: null, rating_after: null, xp: null,
    }]);
    quandoRpc("open_challenges", [{ id: NUOVA, kind: "rated", title: "Ripetute al Portello", starts_at: min(5 * GIORNO), meeting_place: "Portello", distance_m: 4000, laps: null, places: 10, accepted: 4, creator_username: "SaraV", creator_league: "passo" }]);
    azzeraRotta({ search: { view: "challenges" } });
    mostraPagina(<Eventi />);

    const scelta = await screen.findByRole("group", { name: "Gare PEAQ o sfide" });
    expect(within(scelta).getByRole("button", { name: "Sfide" }).getAttribute("aria-pressed")).toBe("true");
    expect((await screen.findByRole("link", { name: /Crea una sfida/ })).getAttribute("href")).toBe("/app/challenges/new");
    const invito = await screen.findByRole("link", { name: /Giro dell'argine/ });
    expect(invito.getAttribute("href")).toBe(`/app/challenges/${ID}`);
    expect(invito.textContent).toContain("Invito per te");
    expect(invito.textContent).toContain("da MarcoT");
    const aperta = await screen.findByRole("link", { name: /Ripetute al Portello/ });
    expect(aperta.textContent).toContain("Con rating");
    expect(aperta.textContent).toContain("4 di 10 posti");

    // Tornare alle gare toglie la vista delle sfide dall'indirizzo.
    fireEvent.click(within(scelta).getByRole("button", { name: "Gare PEAQ" }));
    expect(rotta.search).toEqual({});
    await waitFor(() => expect(screen.queryByRole("link", { name: /Crea una sfida/ })).toBeNull());
  });

  it("senza pettorale «Crea una sfida» è spento e dice perché", async () => {
    quandoRpc("events_summary", []);
    quandoRpc("my_challenge_status", { ...stato, can_create: false });
    quandoRpc("my_challenges", []);
    quandoRpc("open_challenges", []);
    azzeraRotta({ search: { view: "challenges" } });
    mostraPagina(<Eventi />);
    expect(await screen.findByText("Per creare una sfida serve il pettorale.")).toBeTruthy();
    expect(screen.queryByRole("link", { name: /Crea una sfida/ })).toBeNull();
    expect(await screen.findByText("Non hai ancora sfide: creane una o accetta un invito.")).toBeTruthy();
  });

  it("crea un'amichevole: il pulsante dice cosa manca, il regolamento non è mai già spuntato, «Con rating» resta chiuso", async () => {
    quandoRpc("my_challenge_status", stato);
    quandoRpc("create_challenge", NUOVA);
    tabella("athlete_profiles", [{ user_id: "io", city_id: "c-pd" }]);
    tabella("athlete_ratings", [{ user_id: "io", discipline: "run", rating: 250 }]);
    tabella("cities", [{ id: "c-pd", name: "Padova" }]);
    mostraPagina(<Nuova />);

    expect((await screen.findByRole("button", { name: "Scrivi il nome della sfida" }) as HTMLButtonElement).disabled).toBe(true);
    // «Con rating» la crea solo chi ha già finito una gara PEAQ: il tocco non cambia niente.
    const tipo = screen.getByRole("group", { name: "Tipo di sfida" });
    fireEvent.click(within(tipo).getByRole("button", { name: "Con rating" }));
    expect(within(tipo).getByRole("button", { name: "Amichevole" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByText("«Con rating» la crea solo chi ha già finito una gara PEAQ.")).toBeTruthy();
    expect(await screen.findByText("La vedono in Eventi, dopo l'approvazione, gli atleti di Padova con un rating da 190 a 310.")).toBeTruthy();

    const giorno = addDays(firstDay(RULES_V5), 1);
    fireEvent.change(screen.getByLabelText("Nome della sfida"), { target: { value: "  Giro   dell'argine " } });
    fireEvent.change(screen.getByLabelText("Giorno"), { target: { value: giorno } });
    expect(pulsante("Scegli l'ora del via").disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Ora del via"), { target: { value: "18:30" } });
    fireEvent.change(screen.getByLabelText("Ritrovo"), { target: { value: "Ponte del Bassanello" } });
    fireEvent.change(screen.getByLabelText("Distanza in km"), { target: { value: "5,5" } });
    const regolamento = screen.getByRole("checkbox", { name: "Accetto il regolamento delle sfide" }) as HTMLInputElement;
    expect(regolamento.checked).toBe(false);
    expect(pulsante("Accetta il regolamento per continuare").disabled).toBe(true);
    fireEvent.click(regolamento);
    fireEvent.click(pulsante("Crea la sfida"));

    await waitFor(() => expect(chiamate("create_challenge")).toHaveLength(1));
    expect(chiamate("create_challenge")[0]).toEqual({
      _kind: "friendly", _title: "Giro dell'argine", _starts_at: romeToUtc(`${giorno}T18:30`), _meeting_place: "Ponte del Bassanello", _distance_m: 5500,
      _places: 4, _open_city: false, _message: null, _route_url: null, _laps: null, _rules_accepted: true,
    });
    await waitFor(() => expect(rotta.navigazioni).toContainEqual({ to: "/app/challenges/$challengeId", params: { challengeId: NUOVA } }));
    expect(avvisi.ok).toHaveBeenCalledWith("Sfida creata: PEAQ la guarda. Intanto invita chi vuoi.");
  });

  it("«Rivincita»: il modulo è già compilato senza giorno e ora; creata la sfida, l'invito arriva a chi aveva accettato e si può ancora invitare", async () => {
    quandoRpc("my_challenge_status", stato);
    quandoRpc("challenge_detail", sfida({ status: "done", starts_at: min(-2 * GIORNO), accepted: 3, participants: [ELENA, MARCO, SARA, persona("u-luca", "LucaR", { status: "declined" })] }));
    quandoRpc("create_challenge", NUOVA);
    // SaraV nel frattempo non si può più invitare (per esempio si sono bloccate): l'invito parte solo per MarcoT.
    quandoRpc("challenge_invite_candidates", [{ user_id: "u-marco", username: "MarcoT", bib_number: 205, league: "collina", source: "past", status: null }]);
    quandoRpc("invite_to_challenge", 1);
    azzeraRotta({ search: { rematch: ID } });
    mostraPagina(<Nuova />);

    expect(await screen.findByText("Rivincita: quando la crei, l'invito arriva subito a MarcoT e SaraV.")).toBeTruthy();
    expect((screen.getByLabelText("Nome della sfida") as HTMLInputElement).value).toBe("Giro dell'argine");
    expect((screen.getByLabelText("Giorno") as HTMLInputElement).value).toBe("");
    fireEvent.change(screen.getByLabelText("Giorno"), { target: { value: addDays(firstDay(RULES_V5), 2) } });
    fireEvent.change(screen.getByLabelText("Ora del via"), { target: { value: "09:00" } });
    fireEvent.click(screen.getByRole("checkbox", { name: "Accetto il regolamento delle sfide" }));
    fireEvent.click(pulsante("Crea la sfida"));

    await waitFor(() => expect(chiamate("invite_to_challenge")).toEqual([{ _id: NUOVA, _user_ids: ["u-marco"] }]));
    expect(chiamate("challenge_invite_candidates")).toEqual([{ _id: NUOVA }]);
    await waitFor(() => expect(avvisi.ok).toHaveBeenCalledWith("Sfida creata: PEAQ la guarda. Intanto invita chi vuoi. Invito mandato a 1 persona."));
  });
});

describe("sfide accese · dall'invito al risultato", () => {
  it("«Leggi» apre il regolamento intero delle sfide (16 dicembre), che si apre anche dalla pagina Regolamento", async () => {
    const sezioni = appDict.it.sfide.rules.sections;
    expect(sezioni).toHaveLength(15);
    expect(appDict.en.sfide.rules.sections).toHaveLength(15);
    quandoRpc("my_challenge_status", stato);
    tabella("athlete_profiles", [{ user_id: "io", city_id: "c-pd" }]);
    tabella("athlete_ratings", [{ user_id: "io", discipline: "run", rating: 250 }]);
    tabella("cities", [{ id: "c-pd", name: "Padova" }]);
    mostraPagina(<Nuova />);
    const casella = await screen.findByRole("checkbox", { name: "Accetto il regolamento delle sfide" }) as HTMLInputElement;
    fireEvent.click(screen.getByRole("button", { name: "Leggi" }));
    const finestra = await screen.findByRole("dialog");
    for (const x of sezioni) expect(within(finestra).getByText(x.t)).toBeTruthy();
    expect(within(finestra).getByText(/Al massimo 2 sfide con rating al mese/)).toBeTruthy();
    fireEvent.click(within(finestra).getByRole("button", { name: "Ho capito" }));
    // Leggere non vuol dire accettare: la casella resta vuota.
    expect(casella.checked).toBe(false);
  });

  it("nella pagina Regolamento, sotto la gara pilota, «Leggi il regolamento» delle sfide", async () => {
    mostraPagina(<Regole />);
    expect(screen.getByRole("heading", { name: "Regolamento delle sfide" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Leggi il regolamento" }));
    const finestra = await screen.findByRole("dialog");
    expect(within(finestra).getByText("Chi vede chi")).toBeTruthy();
  });

  it("chi riceve l'invito vede «In attesa di PEAQ», accetta con il regolamento mai già spuntato e poi può dire «Non vengo più»", async () => {
    let d = diMarco();
    quandoRpc("my_challenge_status", stato);
    quandoRpc("challenge_detail", () => d);
    quandoRpc("accept_challenge", () => {
      d = diMarco({ accepted: 2, me: io({ status: "accepted", via: "invite" }), participants: [...d.participants, persona("io", "ElenaB", { bib_number: 142 })] });
      return { status: "accepted", already: false };
    });
    quandoRpc("leave_challenge", null);
    azzeraRotta({ params: { challengeId: ID } });
    mostraPagina(<Sfida />);

    expect(await screen.findByText("PEAQ guarda ogni sfida prima che diventi ufficiale, di solito entro 48 ore. Puoi già accettare.")).toBeTruthy();
    expect(screen.getAllByText("In attesa di PEAQ").length).toBeGreaterThan(0);
    expect(screen.getByText("MarcoT ti sfida")).toBeTruthy();
    const regolamento = screen.getByRole("checkbox", { name: "Accetto il regolamento delle sfide" }) as HTMLInputElement;
    expect(regolamento.checked).toBe(false);
    expect(pulsante("Accetta il regolamento per continuare").disabled).toBe(true);
    fireEvent.click(regolamento);
    fireEvent.click(pulsante("Accetto la sfida"));
    await waitFor(() => expect(chiamate("accept_challenge")).toEqual([{ _id: ID, _code: null, _rules_accepted: true }]));
    expect(avvisi.ok).toHaveBeenCalledWith("Ci sei!");
    expect(await screen.findByRole("button", { name: "Aggiungi al calendario" })).toBeTruthy();
    expect(screen.queryByRole("checkbox", { name: "Accetto il regolamento delle sfide" })).toBeNull();

    fireEvent.click(pulsante("Non vengo più"));
    expect(await screen.findByText("Non vieni più? MarcoT riceve un avviso. Puoi accettare di nuovo finché ci sono posti.")).toBeTruthy();
    fireEvent.click(pulsante("Sì, non vengo"));
    await waitFor(() => expect(chiamate("leave_challenge")).toEqual([{ _id: ID }]));
    expect(avvisi.ok).toHaveBeenCalledWith("Hai lasciato la sfida.");
  });

  it("con il link di WhatsApp chi non era invitato sa perché la vede e la accetta con il codice; senza codice la sfida non si apre", async () => {
    quandoRpc("my_challenge_status", stato);
    quandoRpc("challenge_detail", (a) => {
      if (a["_code"] !== INVITO) throw new Error("not_found");
      return diMarco({ access: "link", me: io({ status: null, via: null, code: null }) });
    });
    quandoRpc("accept_challenge", { status: "accepted", already: false });
    azzeraRotta({ params: { challengeId: ID }, search: { code: INVITO } });
    const pagina = mostraPagina(<Sfida />);

    expect(await screen.findByText("La vedi perché ti hanno mandato il link.")).toBeTruthy();
    fireEvent.click(screen.getByRole("checkbox", { name: "Accetto il regolamento delle sfide" }));
    fireEvent.click(pulsante("Accetto la sfida"));
    await waitFor(() => expect(chiamate("accept_challenge")).toEqual([{ _id: ID, _code: INVITO, _rules_accepted: true }]));
    // Chi ha solo il link non vede «Non posso»: non era invitato.
    expect(screen.queryByRole("button", { name: "Non posso" })).toBeNull();
    pagina.unmount();

    azzeraRotta({ params: { challengeId: ID } });
    const senzaCodice = mostraPagina(<Sfida />);
    expect(await screen.findByText("Sfida non trovata")).toBeTruthy();
    expect(screen.getByText("Il link non vale più, oppure la sfida non è per te.")).toBeTruthy();
    senzaCodice.unmount();

    // Sfide rispente nel database (l'interruttore veloce): chi apre un link vede la stessa pagina, non un errore.
    quandoRpc("my_challenge_status", { on: false });
    quandoRpc("challenge_detail", erroreDb("challenges_off"));
    azzeraRotta({ params: { challengeId: ID }, search: { code: INVITO } });
    mostraPagina(<Sfida />);
    expect(await screen.findByText("Sfida non trovata")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Accett/ })).toBeNull();
  });

  it("chi l'ha creata la vede «In attesa di PEAQ» e intanto invita: WhatsApp con il link, oppure chi segue dall'app", async () => {
    quandoRpc("my_challenge_status", stato);
    quandoRpc("challenge_detail", sfida({ participants: [ELENA, persona("u-sara", "SaraV", { status: "invited" })] }));
    quandoRpc("challenge_invite_candidates", [
      { user_id: "u-marco", username: "MarcoT", bib_number: 205, league: "collina", source: "following", status: null },
      { user_id: "u-sara", username: "SaraV", bib_number: 318, league: "passo", source: "following", status: "invited" },
    ]);
    quandoRpc("invite_to_challenge", 1);
    azzeraRotta({ params: { challengeId: ID } });
    mostraPagina(<Sfida />);

    expect(await screen.findByText(/Intanto puoi già invitare/)).toBeTruthy();
    const whatsapp = screen.getByRole("link", { name: "Manda su WhatsApp" });
    const testo = decodeURIComponent(whatsapp.getAttribute("href")!.replace("https://wa.me/?text=", ""));
    expect(testo).toContain("Ti sfido!");
    expect(testo).toContain("Ponte del Bassanello");
    expect(testo).toContain(`/app/challenges/${ID}?code=${INVITO}`);
    // Chi l'ha creata vede anche chi è solo invitato.
    expect(screen.getByText("Invitato")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Cambia la sfida" }).getAttribute("href")).toBe(`/app/challenges/${ID}/edit`);

    fireEvent.click(pulsante("Invita dall'app"));
    fireEvent.click(await screen.findByRole("button", { name: "Invita MarcoT" }));
    await waitFor(() => expect(chiamate("invite_to_challenge")).toEqual([{ _id: ID, _user_ids: ["u-marco"] }]));
    expect(avvisi.ok).toHaveBeenCalledWith("Invito mandato.");
    expect(screen.getByText("Invito mandato")).toBeTruthy();
  });

  it("PEAQ rifiuta: chi l'ha creata legge il motivo e il campo da cambiare, la cambia e la manda di nuovo", async () => {
    quandoRpc("my_challenge_status", stato);
    quandoRpc("challenge_detail", sfida({ status: "rejected", rejections: 1, last_rejection: { reason: "place", note: "Il ponte è chiuso per lavori.", at: min(-ORA) } }));
    quandoRpc("update_challenge", { changed: ["meeting_place"], status: "pending" });
    azzeraRotta({ params: { challengeId: ID } });
    const pagina = mostraPagina(<Sfida />);

    expect(await screen.findByText("«Il ponte è chiuso per lavori.»")).toBeTruthy();
    expect(screen.getByText("Ritrovo · da cambiare")).toBeTruthy();
    expect(screen.getByText("Rifiuti: 1 di 3. Al rifiuto numero 3 la sfida si annulla.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Cambia e manda di nuovo" }).getAttribute("href")).toBe(`/app/challenges/${ID}/edit`);
    pagina.unmount();

    mostraPagina(<Cambia />);
    const ritrovo = await screen.findByLabelText("Ritrovo") as HTMLInputElement;
    expect(ritrovo.value).toBe("Ponte del Bassanello");
    expect(screen.getByText("Ritrovo · da cambiare")).toBeTruthy();
    // Il regolamento si accetta quando la si crea: cambiarla non lo chiede di nuovo.
    expect(screen.queryByRole("checkbox", { name: "Accetto il regolamento delle sfide" })).toBeNull();
    fireEvent.change(ritrovo, { target: { value: "Bar del Bassanello" } });
    fireEvent.click(pulsante("Manda di nuovo a PEAQ"));
    await waitFor(() => expect(chiamate("update_challenge")).toHaveLength(1));
    expect(chiamate("update_challenge")[0]).toMatchObject({ _id: ID, _kind: "friendly", _title: "Giro dell'argine", _meeting_place: "Bar del Bassanello", _distance_m: 5000, _places: 6 });
    expect(avvisi.ok).toHaveBeenCalledWith("Sfida mandata di nuovo a PEAQ.");
    expect(rotta.navigazioni).toContainEqual({ to: "/app/challenges/$challengeId", params: { challengeId: ID } });
  });

  it("approvata: chi ha accettato ha il suo QR e il codice da mandare se il telefono di chi l'ha creata non legge il QR", async () => {
    quandoRpc("my_challenge_status", stato);
    quandoRpc("challenge_detail", diMarco({ status: "approved", accepted: 2, me: io({ status: "accepted", via: "invite", code: MIO }) }));
    azzeraRotta({ params: { challengeId: ID } });
    mostraPagina(<Sfida />);

    expect(await screen.findByText("Approvata da PEAQ: è ufficiale.")).toBeTruthy();
    expect(screen.getByRole("img", { name: "Il tuo QR per il check-in" })).toBeTruthy();
    expect(screen.queryByText(MIO)).toBeNull();
    fireEvent.click(pulsante("Mostra il codice"));
    expect(screen.getByText(MIO)).toBeTruthy();
    expect(screen.getByText("Se il telefono di MarcoT non legge il QR, mandagli questo codice.")).toBeTruthy();
  });

  it("il giorno della sfida chi l'ha creata fa il check-in: il suo, quello degli altri con il codice scritto, e «Togli»", async () => {
    const via = min(30);
    let presenti: string[] = [];
    quandoRpc("challenge_detail", () => sfida({
      status: "approved", starts_at: via, accepted: 3, checked_in: presenti.length, me: io({ checked_in: presenti.includes("io") }),
      participants: [ELENA, MARCO, SARA].map((p) => ({ ...p, checked_in: presenti.includes(p.user_id) })),
    }));
    quandoRpc("challenge_check_in", (a) => {
      const chi = a["_code"] === MIO ? ELENA : a["_code"] === DI_MARCO ? MARCO : null;
      if (!chi) throw new Error("not_accepted");
      const already = presenti.includes(chi.user_id);
      presenti = [...new Set([...presenti, chi.user_id])];
      return { user_id: chi.user_id, username: chi.username, bib_number: chi.bib_number, already };
    });
    quandoRpc("challenge_undo_check_in", (a) => { presenti = presenti.filter((u) => u !== a["_user_id"]); return null; });
    azzeraRotta({ params: { challengeId: ID } });
    mostraPagina(<CheckIn />);

    expect(await screen.findByText("0 su 3")).toBeTruthy();
    expect(screen.getByText("Il via tra 30 minuti")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Scansiona il QR" })).toBeTruthy();
    fireEvent.click(pulsante("Fai il tuo check-in"));
    await waitFor(() => expect(chiamate("challenge_check_in")).toEqual([{ _id: ID, _code: MIO }]));
    expect(await screen.findByText("1 su 3")).toBeTruthy();
    expect(avvisi.ok).toHaveBeenCalledWith("ElenaB è presente");
    expect(screen.queryByRole("button", { name: "Fai il tuo check-in" })).toBeNull();

    // Il codice scritto a mano: un testo che non è un codice non arriva al database.
    const codice = screen.getByLabelText("Oppure scrivi il codice");
    fireEvent.change(codice, { target: { value: "non è un codice" } });
    fireEvent.click(pulsante("Fai il check-in"));
    expect(await screen.findByText("Questo non è il QR di una sfida.")).toBeTruthy();
    expect(chiamate("challenge_check_in")).toHaveLength(1);
    // Con o senza «PEAQ:», maiuscole comprese.
    fireEvent.change(codice, { target: { value: `PEAQ:${DI_MARCO.toUpperCase()}` } });
    fireEvent.click(pulsante("Fai il check-in"));
    await waitFor(() => expect(chiamate("challenge_check_in")).toHaveLength(2));
    expect(chiamate("challenge_check_in")[1]).toEqual({ _id: ID, _code: DI_MARCO });
    expect(await screen.findByText("2 su 3")).toBeTruthy();
    expect(avvisi.ok).toHaveBeenCalledWith("MarcoT è presente");
    expect(screen.getAllByText("Presente")).toHaveLength(2);

    fireEvent.click(pulsante("Togli MarcoT"));
    await waitFor(() => expect(chiamate("challenge_undo_check_in")).toEqual([{ _id: ID, _user_id: "u-marco" }]));
    expect(await screen.findByText("1 su 3")).toBeTruthy();
  });

  it("dopo il via scrive l'ordine con le frecce: chi non ha fatto il check-in non c'è, chi si ritira non ha un posto", async () => {
    quandoRpc("my_challenge_status", stato);
    quandoRpc("challenge_detail", sfida({
      status: "approved", starts_at: min(-20), accepted: 4, checked_in: 3, me: io({ checked_in: true }),
      participants: [{ ...ELENA, checked_in: true }, { ...MARCO, checked_in: true }, { ...SARA, checked_in: true }, LUCA],
    }));
    quandoRpc("challenge_write_order", 3);
    azzeraRotta({ params: { challengeId: ID } });
    mostraPagina(<Ordine />);

    const ordine = () => screen.getAllByRole("button", { name: /^Sposta su / }).map((b) => b.getAttribute("aria-label")?.replace("Sposta su ", ""));
    await screen.findByRole("button", { name: "Sposta su ElenaB" });
    expect(ordine()).toEqual(["ElenaB", "MarcoT", "SaraV"]);
    fireEvent.click(pulsante("Sposta su SaraV"));
    expect(ordine()).toEqual(["ElenaB", "SaraV", "MarcoT"]);

    // Il pulsante dice cosa manca: almeno 2 tra arrivati e ritirati.
    fireEvent.change(screen.getByLabelText("Com'è andata a SaraV"), { target: { value: "dns" } });
    fireEvent.change(screen.getByLabelText("Com'è andata a MarcoT"), { target: { value: "dns" } });
    expect(pulsante("Servono almeno 2 tra arrivati e ritirati").disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Com'è andata a SaraV"), { target: { value: "finished" } });
    fireEvent.change(screen.getByLabelText("Com'è andata a MarcoT"), { target: { value: "dnf" } });
    fireEvent.click(pulsante("Manda l'ordine"));

    await waitFor(() => expect(chiamate("challenge_write_order")).toEqual([{ _id: ID, _rows: [
      { user_id: "io", outcome: "finished", place: 1 }, { user_id: "u-sara", outcome: "finished", place: 2 }, { user_id: "u-marco", outcome: "dnf", place: null },
    ] }]));
    expect(avvisi.ok).toHaveBeenCalledWith("Ordine mandato: gli altri hanno 24 ore per confermarlo.");
    expect(rotta.navigazioni).toContainEqual({ to: "/app/challenges/$challengeId", params: { challengeId: ID } });
  });

  it("l'ordine da confermare: «Confermo» (vale quando confermano tutti) oppure «Non è giusto» con il motivo", async () => {
    quandoRpc("my_challenge_status", stato);
    quandoRpc("challenge_detail", diMarco({
      status: "order", starts_at: min(-3 * ORA), confirm_until: min(20 * ORA), accepted: 3, checked_in: 3,
      me: io({ status: "accepted", via: "invite", checked_in: true, outcome: "finished", place: 2 }),
      participants: [
        persona("u-marco", "MarcoT", { creator: true, checked_in: true, outcome: "finished", place: 1, confirmed: true }),
        persona("io", "ElenaB", { checked_in: true, outcome: "finished", place: 2 }),
        persona("u-sara", "SaraV", { checked_in: true, outcome: "dnf" }),
      ],
    }));
    quandoRpc("confirm_challenge_order", { applied: true });
    quandoRpc("dispute_challenge_order", null);
    azzeraRotta({ params: { challengeId: ID } });
    mostraPagina(<Sfida />);

    expect(await screen.findByText("Per te: 2° posto")).toBeTruthy();
    expect(screen.getByText(/^Hai tempo fino a .+ per rispondere: poi vale così\.$/)).toBeTruthy();
    fireEvent.click(pulsante("Confermo"));
    await waitFor(() => expect(chiamate("confirm_challenge_order")).toEqual([{ _id: ID }]));
    await waitFor(() => expect(avvisi.ok).toHaveBeenCalledWith("Hanno confermato tutti: il risultato è pronto."));

    fireEvent.click(pulsante("Non è giusto"));
    fireEvent.click(await screen.findByRole("button", { name: "Manca qualcuno" }));
    fireEvent.change(screen.getByLabelText("Cosa è successo"), { target: { value: "LucaR è arrivato terzo ma non ha fatto il check-in." } });
    fireEvent.click(pulsante("Manda a PEAQ"));
    await waitFor(() => expect(chiamate("dispute_challenge_order")).toEqual([{ _id: ID, _reason: "missing", _text: "LucaR è arrivato terzo ma non ha fatto il check-in." }]));
    expect(avvisi.ok).toHaveBeenCalledWith("Mandato a PEAQ: decide PEAQ, e intanto il rating resta fermo.");
  });

  it("il risultato: posto, rating prima e dopo, XP, la classifica della sfida e «Rivincita»", async () => {
    quandoRpc("my_challenge_status", stato);
    quandoRpc("challenge_detail", diMarco({
      kind: "rated", status: "done", starts_at: min(-2 * GIORNO), rated: true, counted: 5, accepted: 3,
      me: io({ status: "accepted", via: "invite", checked_in: true, outcome: "finished", place: 1, confirmed: true, counts: true, rated: true, rating_before: 412, rating_after: 421, xp: 50 }),
      participants: [
        persona("io", "ElenaB", { checked_in: true, counts: true, outcome: "finished", place: 1, rated: true, rating_before: 412, rating_after: 421, xp: 50 }),
        persona("u-marco", "MarcoT", { creator: true, checked_in: true, counts: true, outcome: "finished", place: 2, rated: true, rating_before: 430, rating_after: 425, xp: 50 }),
        persona("u-sara", "SaraV", { checked_in: true, outcome: "dnf", rated: false }),
      ],
    }));
    azzeraRotta({ params: { challengeId: ID } });
    mostraPagina(<Sfida />);

    expect(await screen.findByText("1° posto")).toBeTruthy();
    expect(screen.getByText("412 → 421")).toBeTruthy();
    expect(screen.getAllByText("+9")).toHaveLength(2);
    expect(screen.getByText("-5")).toBeTruthy();
    expect(screen.getByText("+50 XP")).toBeTruthy();
    expect(screen.getByText("Classifica della sfida")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Rivincita" }).getAttribute("href")).toBe("/app/challenges/new");
  });

  it("nella campanella gli avvisi delle sfide hanno il loro testo e portano alla sfida", async () => {
    const avviso = (id: string, kind: string, over: Record<string, unknown> = {}) =>
      ({ id, kind, actor_id: null, actor_username: null, event_id: null, event_title: null, unread: false, created_at: "2026-12-16T09:00:00Z", ...over });
    quandoRpc("my_notifications", [
      avviso("n1", "challenge_invite", { actor_id: "u-marco", actor_username: "MarcoT", unread: true }),
      avviso("n2", "challenge_rejected"),
      avviso("n3", "challenge_updated", { actor_id: "u-marco", actor_username: "MarcoT" }),
      avviso("n4", "challenge_result"),
      // Un avviso di cui il database non dà la sfida non compare.
      avviso("n5", "challenge_approved"),
    ]);
    quandoRpc("my_event_messages", []);
    quandoRpc("my_challenge_notices", [
      { id: "n1", challenge_id: ID, title: "Giro dell'argine", starts_at: min(4 * GIORNO), body: null, reason: null },
      { id: "n2", challenge_id: NUOVA, title: "Ripetute al Portello", starts_at: min(5 * GIORNO), body: "Il ponte è chiuso per lavori.", reason: "place" },
      { id: "n3", challenge_id: ID, title: "Giro dell'argine", starts_at: min(4 * GIORNO), body: "starts_at,meeting_place", reason: null },
      { id: "n4", challenge_id: ID, title: "Giro dell'argine", starts_at: min(-GIORNO), body: null, reason: null },
    ]);
    quandoRpc("mark_notifications_read", null);
    mostraPagina(<Campanella />);

    expect((await screen.findByRole("link", { name: /MarcoT ti sfida: Giro dell'argine/ })).getAttribute("href")).toBe(`/app/challenges/${ID}`);
    expect(screen.getByRole("link", { name: /PEAQ ha rifiutato la sfida Ripetute al Portello: Il ponte è chiuso per lavori\./ }).getAttribute("href")).toBe(`/app/challenges/${NUOVA}`);
    expect(screen.getByRole("link", { name: /MarcoT ha cambiato la sfida Giro dell'argine: giorno e ora, ritrovo/ })).toBeTruthy();
    expect(screen.getByRole("link", { name: /Il risultato di Giro dell'argine è pronto/ })).toBeTruthy();
    expect(screen.queryByText(/ha approvato/)).toBeNull();
    expect(screen.getAllByRole("listitem")).toHaveLength(4);
  });
});

const partecipante = (user_id: string, username: string, over: Partial<AdminChallengeParticipant> = {}): AdminChallengeParticipant => ({
  user_id, username, bib_number: null, league: "collina", rating: 250, status: "accepted", via: "invite", counts: false, checked_in_at: null, outcome: null, place: null,
  confirmed_at: null, dispute_reason: null, dispute_text: null, disputed_at: null, counted: null, rated: null, capped: null, rating_before: null, rating_after: null,
  league_before: null, league_after: null, promoted: null, xp: null, ...over,
});
/** La sfida di ElenaB vista dal pannello, «In attesa di PEAQ», aperta anche agli atleti di Padova con un rating vicino. */
const dettaglio = (over: Partial<AdminChallengeDetail> = {}): AdminChallengeDetail => ({
  id: ID, kind: "friendly", discipline: "run", title: "Giro dell'argine", message: "Ci vediamo 10 minuti prima.", meeting_place: "Ponte del Bassanello", route_url: null,
  distance_m: 5000, laps: null, starts_at: min(4 * GIORNO), places: 6, open_city: true, center_rating: 250, city: "Padova", status: "pending", revision: 1, rejections: 0,
  sent_at: min(-ORA), approved_at: null, cancel_reason: null, resolution_note: null, confirm_until: null, applied_at: null, rated: null, counted: null, created_at: min(-2 * ORA),
  creator: {
    user_id: "io", username: "ElenaB", bib_number: 142, rating: 250, league: "collina", created_at: "2026-11-20T10:00:00Z", suspended: false, peaq_races: 0,
    challenges: { created: 2, approved: 1, rejections: 1, cancelled: 0 },
  },
  participants: [partecipante("io", "ElenaB", { via: "creator" }), partecipante("u-marco", "MarcoT"), partecipante("u-luca", "LucaR", { status: "declined" })],
  reviews: [], reports: [], alerts: [], ...over,
});
const CONTROLLI = ["Di giorno", "Almeno 3 giorni prima", "Posto pubblico e senza traffico", "Percorso misurato e sicuro", "Nome e messaggio corretti"];

describe("sfide accese · pannello", () => {
  it("l'elenco parte da «Da approvare», con gli avvisi in cima; ogni filtro chiede al database", async () => {
    quandoRpc("admin_challenges", (a) => (a["_filter"] === "to_review" ? [{
      id: ID, title: "Giro dell'argine", kind: "friendly", status: "pending", starts_at: min(4 * GIORNO), sent_at: min(-ORA), revision: 2, rejections: 1, places: 6,
      open_city: false, city: "Padova", meeting_place: "Ponte del Bassanello", accepted: 3, creator: { user_id: "io", username: "ElenaB", bib_number: 142, suspended: false },
      reports: 1, disputes: 0, rated: null, counted: null,
    }] : []));
    quandoRpc("admin_challenge_alerts", [{ user_id: "u-marco", username: "MarcoT", bib_number: 205, challenges: 4, gain: 38, opponents: [{ user_id: "u-sara", username: "SaraV", wins: 3 }] }]);
    mostraPagina(<AdminSfide />);

    expect((await screen.findByRole("link", { name: "Giro dell'argine" })).getAttribute("href")).toBe(`/admin/challenges/${ID}`);
    expect(screen.getByText("In attesa di PEAQ")).toBeTruthy();
    expect(screen.getByText("Versione 2")).toBeTruthy();
    expect(screen.getByText("Rifiuti 1 di 3")).toBeTruthy();
    expect(screen.getByText("1 segnalazione")).toBeTruthy();
    expect(screen.getByText("MarcoT #205 ha battuto SaraV (3 volte) · 4 sfide · +38 punti dalle sfide")).toBeTruthy();
    expect(screen.getByText("Ultimi 90 giorni, solo sfide con rating.")).toBeTruthy();

    fireEvent.click(within(screen.getByRole("group", { name: "Filtra le sfide" })).getByRole("button", { name: "Rifiutate" }));
    await waitFor(() => expect(chiamate("admin_challenges").map((a) => a?.["_filter"])).toEqual(["to_review", "rejected"]));
    expect(await screen.findByText("Nessuna sfida qui.")).toBeTruthy();
  });

  it("approva solo con i cinque controlli spuntati, e manda la versione che ha guardato", async () => {
    quandoRpc("admin_challenge_detail", dettaglio({ revision: 2 }));
    quandoRpc("admin_approve_challenge", null);
    azzeraRotta({ params: { challengeId: ID } });
    mostraPagina(<AdminSfida />);

    expect(await screen.findByText("Anche gli atleti di Padova con un rating da 190 a 310")).toBeTruthy();
    // La mappa: il ritrovo è un testo libero, si cerca su Google Maps; senza giro Komoot il pannello lo dice.
    expect(screen.getByRole("link", { name: "Apri il ritrovo nella mappa di Google" }).getAttribute("href")).toBe("https://www.google.com/maps/search/?api=1&query=Ponte%20del%20Bassanello%2C%20Padova");
    expect(screen.getByText("Nessun percorso Komoot: chiedi com'è il giro, o rifiuta per «Percorso».")).toBeTruthy();
    expect(screen.getByText("Hanno accettato · 2 su 6", { selector: "dd" })).toBeTruthy();
    expect(pulsante("Spunta i cinque controlli").disabled).toBe(true);
    for (const c of CONTROLLI) fireEvent.click(screen.getByRole("checkbox", { name: c }));
    fireEvent.click(pulsante("Approva la sfida"));
    await waitFor(() => expect(chiamate("admin_approve_challenge")).toEqual([{ _id: ID, _revision: 2, _checks: { day: true, early: true, place: true, route: true, texts: true } }]));
    expect(avvisi.ok).toHaveBeenCalledWith("Sfida approvata: chi l'ha creata e gli invitati ricevono un avviso.");
  });

  it("se chi l'ha creata la cambia mentre PEAQ la guarda, il database rifiuta e il pannello lo dice", async () => {
    quandoRpc("admin_challenge_detail", dettaglio());
    quandoRpc("admin_approve_challenge", erroreDb("changed"));
    azzeraRotta({ params: { challengeId: ID } });
    mostraPagina(<AdminSfida />);

    await screen.findByRole("checkbox", { name: CONTROLLI[0]! });
    for (const c of CONTROLLI) fireEvent.click(screen.getByRole("checkbox", { name: c }));
    fireEvent.click(pulsante("Approva la sfida"));
    expect(await screen.findByText("Chi l'ha creata l'ha cambiata intanto: guardala di nuovo.")).toBeTruthy();
    await waitFor(() => expect(chiamate("admin_challenge_detail").length).toBeGreaterThan(1));
    expect(avvisi.ok).not.toHaveBeenCalled();
  });

  it("rifiuta con il motivo scritto per chi l'ha creata; al terzo rifiuto avvisa che la sfida si annulla", async () => {
    quandoRpc("admin_challenge_detail", dettaglio({ revision: 3, rejections: 2, route_url: "https://www.komoot.com/it-it/tour/3397426263" }));
    quandoRpc("admin_reject_challenge", { rejections: 3, final: true });
    azzeraRotta({ params: { challengeId: ID } });
    mostraPagina(<AdminSfida />);

    // Il giro Komoot si carica solo al tocco, come nell'app (Komoot è un altro sito, con i suoi cookie).
    expect(await screen.findByRole("button", { name: "Mostra la mappa" })).toBeTruthy();
    expect(document.querySelector("iframe")).toBeNull();
    fireEvent.click(await screen.findByRole("button", { name: "Rifiuta…" }));
    expect((await screen.findByRole("button", { name: "Scegli cosa non va." }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText("È il rifiuto numero 3: la sfida si annulla e gli invitati ricevono un avviso.")).toBeTruthy();
    fireEvent.click(within(screen.getByRole("group", { name: "Cosa non va" })).getByRole("button", { name: "Posto non adatto" }));
    expect(pulsante("Scrivi il motivo per rifiutare").disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Motivo per ElenaB"), { target: { value: "  Il ponte è chiuso per lavori.  " } });
    fireEvent.click(pulsante("Rifiuta e avvisa ElenaB"));
    await waitFor(() => expect(chiamate("admin_reject_challenge")).toEqual([{ _id: ID, _revision: 3, _reason: "place", _note: "Il ponte è chiuso per lavori." }]));
    expect(avvisi.ok).toHaveBeenCalledWith("Sfida rifiutata per l'ultima volta: è annullata.");
  });

  it("annullare chiede il motivo, che resta nella sfida", async () => {
    quandoRpc("admin_challenge_detail", dettaglio({ status: "approved" }));
    quandoRpc("admin_cancel_challenge", null);
    azzeraRotta({ params: { challengeId: ID } });
    mostraPagina(<AdminSfida />);

    // Approvata: niente controlli né rifiuto.
    fireEvent.click(await screen.findByRole("button", { name: "Annulla la sfida" }));
    expect(screen.queryByRole("checkbox", { name: CONTROLLI[0]! })).toBeNull();
    expect((await screen.findByRole("button", { name: "Scrivi il motivo" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Motivo, resta nella sfida"), { target: { value: "Il parco è chiuso domenica." } });
    fireEvent.click(pulsante("Annulla e avvisa tutti"));
    await waitFor(() => expect(chiamate("admin_cancel_challenge")).toEqual([{ _id: ID, _note: "Il parco è chiuso domenica." }]));
    expect(avvisi.ok).toHaveBeenCalledWith("Sfida annullata: tutti ricevono un avviso.");
  });

  it("«Non è giusto»: PEAQ legge chi contesta e decide, «Vale così» o riscrive l'ordine anche con chi non aveva il check-in", async () => {
    quandoRpc("admin_challenge_detail", dettaglio({
      status: "disputed", starts_at: min(-5 * ORA), confirm_until: min(19 * ORA),
      participants: [
        partecipante("io", "ElenaB", { via: "creator", checked_in_at: min(-6 * ORA), outcome: "finished", place: 1, confirmed_at: min(-4 * ORA) }),
        partecipante("u-marco", "MarcoT", { checked_in_at: min(-6 * ORA), outcome: "finished", place: 2, dispute_reason: "missing", dispute_text: "LucaR è arrivato secondo.", disputed_at: min(-3 * ORA) }),
        partecipante("u-luca", "LucaR"),
      ],
    }));
    quandoRpc("admin_resolve_challenge", null);
    azzeraRotta({ params: { challengeId: ID } });
    mostraPagina(<AdminSfida />);

    expect(await screen.findByText("«LucaR è arrivato secondo.»")).toBeTruthy();
    expect(screen.getByText("Manca qualcuno")).toBeTruthy();
    fireEvent.click(pulsante("Applica il risultato"));
    await waitFor(() => expect(chiamate("admin_resolve_challenge")).toEqual([{ _id: ID, _rows: null, _note: null }]));
    expect(avvisi.ok).toHaveBeenCalledWith("Risultato applicato.");

    fireEvent.click(within(screen.getByRole("group", { name: "Decidi l'ordine d'arrivo" })).getByRole("button", { name: "Riscrivi l'ordine" }));
    fireEvent.change(screen.getByLabelText("Com'è andata a LucaR"), { target: { value: "finished" } });
    fireEvent.click(pulsante("Sposta su LucaR"));
    fireEvent.change(screen.getByLabelText("Nota per il registro · facoltativa"), { target: { value: "Sentiti tutti e tre." } });
    fireEvent.click(pulsante("Applica il risultato"));
    await waitFor(() => expect(chiamate("admin_resolve_challenge")).toHaveLength(2));
    expect(chiamate("admin_resolve_challenge")[1]).toEqual({ _id: ID, _note: "Sentiti tutti e tre.", _rows: [
      { user_id: "io", outcome: "finished", place: 1 }, { user_id: "u-luca", outcome: "finished", place: 2 }, { user_id: "u-marco", outcome: "finished", place: 3 },
    ] });
  });

  it("le segnalazioni della sfida si gestiscono come quelle dei club", async () => {
    quandoRpc("admin_challenge_detail", dettaglio({ reports: [{ id: "r1", status: "open", reason: "fake", details: "Questo posto non esiste.", reporter: "SaraV", at: min(-ORA) }] }));
    quandoRpc("admin_review_content_report", null);
    azzeraRotta({ params: { challengeId: ID } });
    mostraPagina(<AdminSfida />);

    expect(await screen.findByText("Sfida falsa")).toBeTruthy();
    expect(screen.getByText("«Questo posto non esiste.»")).toBeTruthy();
    fireEvent.click(pulsante("Gestita"));
    await waitFor(() => expect(chiamate("admin_review_content_report")).toEqual([{ _id: "r1", _status: "reviewed" }]));
  });

  it("in «Da sistemare» le sfide da approvare, contestate, segnalate e gli avvisi; nel menu la voce «Sfide»", async () => {
    quandoRpc("admin_overview", [{ athletes: 30, athletes_week: 2, signups_incomplete: 1, events_upcoming: 1, registrations_upcoming: 4, documents_pending: 0, reports_open: 0, admins: 1 }]);
    quandoRpc("admin_registration_counts", []);
    quandoRpc("admin_signups_14d", []);
    quandoRpc("admin_attention", {
      payments_pending: { n: 0, cents: 0 }, payments_to_refund: { n: 0, cents: 0 }, collected_month_cents: 0, documents_pending: { n: 0, oldest: null }, documents_to_delete: 0,
      reports_athletes: 0, reports_lobby: 0, reports_clubs: 0, events: [], challenges: { to_review: { n: 2, oldest: "2026-12-14T10:00:00Z" }, disputed: 1, reports: 1, alerts: 3 },
    });
    mostraPagina(<AdminFrame><Panoramica /></AdminFrame>);

    const daApprovare = await screen.findByRole("link", { name: /^2 sfide da approvare · la più vecchia mandata il / });
    expect(daApprovare.getAttribute("href")).toBe("/admin/challenges");
    expect(screen.getByRole("link", { name: /^1 sfida con «Non è giusto»/ }).getAttribute("href")).toBe("/admin/challenges");
    expect(screen.getByRole("link", { name: /^1 sfida segnalata/ })).toBeTruthy();
    expect(screen.getByRole("link", { name: /^3 avvisi sulle sfide/ })).toBeTruthy();
    expect(screen.queryByText("Niente da sistemare: è tutto in ordine.")).toBeNull();
    expect(screen.getByRole("link", { name: "Sfide" }).getAttribute("href")).toBe("/admin/challenges");
  });

  it("il registro attività chiama per nome le azioni delle sfide", async () => {
    const riga = (id: number, action: string, actor: string | null) => ({ id, created_at: min(-id * ORA), actor_username: actor, action, target_type: "challenge", target_id: ID, target_username: null, details: null });
    quandoRpc("admin_list_activity", [riga(1, "challenge.approve", "Giometto"), riga(2, "challenge.accept", "MarcoT"), riga(3, "challenge.create", "ElenaB"), riga(4, "system.challenges", null)]);
    mostraPagina(<Registro />);

    expect(await screen.findByText("Sfida approvata")).toBeTruthy();
    expect(screen.getByText("Sfida accettata")).toBeTruthy();
    expect(screen.getByText("Sfida creata")).toBeTruthy();
    expect(screen.getByText("Sfide aggiornate: scadute, senza risultato, risultati applicati, promemoria (automatico)")).toBeTruthy();
    expect(screen.queryByText(/^challenge\./)).toBeNull();
  });
});
