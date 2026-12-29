import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CheckinScreen, LobbyEntry, LobbyScreen, type LobbyMe, type LobbyTab } from "@/components/app/Lobby";
import type { LobbyState } from "@/lib/app/lobby";
import { qrPath } from "@/lib/app/qr";
import { gara, mostra, tra } from "@/test/aiuti";
import { azzeraDb, chiamate, erroreDb, quandoRpc } from "@/test/dbFinto";

vi.mock("@/integrations/supabase/client", async () => ({ supabase: (await import("@/test/dbFinto")).supabase }));
const avvisi = vi.hoisted(() => ({ ok: vi.fn() }));
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: avvisi.ok, error: vi.fn() }) }));

/**
 * Lobby di una gara (Lobby.tsx): le fasi (prima dell'apertura, aperta, chiusa, gara annullata), la chat con messaggio,
 * segnalazione e annuncio fissato, le griglie di partenza, il codice QR del check-in.
 */
const ID = "0b9d3f1e-5a44-4c1e-9c57-1f2e3d4c5b6a", CODICE = "7c2f5d1a-9b3e-4f60-8a1d-2e4b6c8d0f13";
const io: LobbyMe = { userId: "io", username: "elenab", bib: 236, discipline: "run" };
const stato = (over: Partial<LobbyState> = {}): LobbyState => ({
  phase: "open", title: "Night 10K", discipline: "run", startsAt: tra(3), location: "Parco Sempione", city: "Milano", meetingPoint: "Arco della Pace, lato parco",
  opensAt: tra(-21), closesAt: tra(27), capacity: 60, taken: 34, refund: false,
  my: { status: "confirmed", league: "collina", checkedInAt: null, startAt: tra(3.25), code: CODICE }, ...over,
});
const lobby = (s: LobbyState, tab: LobbyTab = "chat", onTab: (t: LobbyTab) => void = () => {}) =>
  <LobbyScreen eventId={ID} state={s} event={gara({ id: ID, briefing: "Si corre sul lato destro del viale.", laps: 4, waves: [{ leagues: ["valle", "collina"], startsAt: tra(3.25) }, { leagues: ["passo"], startsAt: tra(3) }] })} me={io} tab={tab} onTab={onTab} />;
const pulsante = (name: string | RegExp) => screen.getByRole("button", { name }) as HTMLButtonElement;
const messaggio = (id: string, over: Record<string, unknown> = {}) =>
  ({ id, author_id: "u2", username: "marcot", bib_number: 204, league: "collina", body: "Ci vediamo all'arco?", is_announcement: false, pinned: false, created_at: tra(-1), mine: false, reported: false, ...over });

beforeEach(() => { azzeraDb(); avvisi.ok.mockClear(); });

describe("lobby · le fasi", () => {
  it("prima dell'apertura: il conto alla rovescia e un pulsante spento che dice quando apre", async () => {
    await mostra(lobby(stato({ phase: "before", startsAt: tra(40), opensAt: tra(16), my: null })));
    expect(pulsante(/^La lobby apre il .+ alle \d{2}:\d{2}$/)).toBeDisabled();
    expect(screen.getByText("34 / 60")).toBeTruthy();
    expect(screen.queryByRole("group", { name: "Sezioni della lobby" })).toBeNull();
  });
  it("senza un posto in gara non si entra, e lo spiega", async () => {
    await mostra(lobby(stato({ phase: "not_registered", my: null })));
    expect(screen.getByRole("heading", { name: "La lobby è per chi ha un posto" })).toBeTruthy();
    expect(screen.getByText("Entra chi ha un posto in questa gara, da 24 ore prima del via.")).toBeTruthy();
  });
  it("chiusa 24 ore dopo il via: dice dove comparirà il risultato", async () => {
    await mostra(lobby(stato({ phase: "closed", startsAt: tra(-30) })));
    expect(screen.getByRole("heading", { name: "La lobby è chiusa" })).toBeTruthy();
    expect(screen.getByText(/Il tuo risultato compare nella pagina della gara/)).toBeTruthy();
  });
  it("gara annullata: l'avviso, il rimborso se avevo pagato, e la strada per un'altra gara", async () => {
    await mostra(lobby(stato({ phase: "cancelled", refund: true })));
    const avviso = screen.getByRole("alert");
    expect(avviso.textContent).toContain("Evento annullato");
    expect(avviso.textContent).toContain("La quota che hai pagato ti viene rimborsata.");
    expect(screen.getByRole("link", { name: "Trova un'altra gara" })).toBeTruthy();
    cleanup();
    await mostra(lobby(stato({ phase: "cancelled", refund: false })));
    expect(screen.getByRole("alert").textContent).not.toContain("rimborsata");
  });
  it("aperta: le quattro sezioni, e il tocco su una sezione la chiede alla pagina", async () => {
    quandoRpc("lobby_read", []);
    const cambia = vi.fn();
    await mostra(lobby(stato(), "chat", cambia));
    expect(screen.getAllByRole("button", { pressed: false }).map((b) => b.textContent)).toEqual(expect.arrayContaining(["Briefing", "Griglie", "Gara"]));
    expect(pulsante("Chat").getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(pulsante("Griglie"));
    expect(cambia).toHaveBeenCalledWith("grids");
    expect(await screen.findByText("Ancora nessun messaggio. Scrivi tu il primo.")).toBeTruthy();
  });
});

describe("lobby · menu, iscrizioni chiuse, cerchi della chat", () => {
  it("a lobby aperta: il menu «…» della pagina della gara e «Iscrizioni chiuse»", async () => {
    quandoRpc("lobby_read", []);
    await mostra(lobby(stato()));
    expect(screen.getByText("Iscrizioni chiuse")).toBeTruthy();
    fireEvent.click(pulsante("Altre azioni"));
    expect(await screen.findByText("Condividi l'evento")).toBeTruthy();
  });
  it("prima dell'apertura non c'è né il menu né «Iscrizioni chiuse»", async () => {
    await mostra(lobby(stato({ phase: "before", startsAt: tra(40), opensAt: tra(16), my: null })));
    expect(screen.queryByRole("button", { name: "Altre azioni" })).toBeNull();
    expect(screen.queryByText("Iscrizioni chiuse")).toBeNull();
  });
  it("il cerchio di chi scrive ha il colore della sua lega, con il testo giusto", async () => {
    quandoRpc("lobby_read", [messaggio("m1", { league: "cresta", username: "paolov" }), messaggio("m2", { league: "vetta", username: "giuliar" })]);
    await mostra(lobby(stato()));
    const cerchio = (iniziali: string) => screen.getByText(iniziali, { selector: "span[aria-hidden]" }) as HTMLElement;
    await screen.findByText("PA");
    // Il colore è quello della lega (il testo nero o bianco lo sceglie leagueInk); senza lega resterebbe il grigio.
    // (jsdom non conserva i colori oklch: qui si controlla solo che il grigio fisso non ci sia più.)
    expect(cerchio("GI").className).not.toContain("bg-muted");
    expect(cerchio("PA").className).not.toContain("bg-muted");
  });
});

describe("lobby · chat", () => {
  it("l'annuncio fissato sta in cima; i miei messaggi e quelli degli altri sotto; scrivere manda il testo al database", async () => {
    const lista = [
      messaggio("m1"),
      messaggio("a1", { author_id: null, username: null, body: "Ritrovo spostato all'Arco della Pace.", is_announcement: true, pinned: true }),
      messaggio("a2", { author_id: null, username: null, body: "Portate una luce frontale.", is_announcement: true }),
      messaggio("m2", { author_id: "io", username: "elenab", body: "Io arrivo alle sei.", mine: true }),
    ];
    quandoRpc("lobby_read", () => [...lista]);
    quandoRpc("lobby_send", (a) => { lista.push(messaggio("m3", { author_id: "io", username: "elenab", body: a!["_body"], mine: true, created_at: new Date().toISOString() })); return null; });
    await mostra(lobby(stato()));

    expect(await screen.findByText("Ritrovo spostato all'Arco della Pace.")).toBeTruthy();
    expect(screen.getByText("Fissato · Organizzatore PEAQ")).toBeTruthy();
    // L'annuncio fissato è il primo testo della chat, prima dei messaggi.
    const testi = [...document.querySelectorAll("p")].map((p) => p.textContent);
    expect(testi.indexOf("Ritrovo spostato all'Arco della Pace.")).toBeLessThan(testi.indexOf("Ci vediamo all'arco?"));
    expect(screen.getByText(/^Organizzatore PEAQ · \d{2}:\d{2}$/)).toBeTruthy();
    expect(screen.getByText("Io arrivo alle sei.")).toBeTruthy();
    expect(chiamate("lobby_read")[0]).toEqual({ _event_id: ID });

    // Il pulsante per inviare è spento finché non c'è testo, e dice cosa manca.
    expect(pulsante("Scrivi un messaggio per inviarlo")).toBeDisabled();
    const campo = screen.getByLabelText("Scrivi un messaggio…") as HTMLInputElement;
    expect(campo.maxLength).toBe(500);
    fireEvent.change(campo, { target: { value: "  Qualcuno parte da Lambrate?  " } });
    fireEvent.click(pulsante("Invia"));
    expect(await screen.findByText("Qualcuno parte da Lambrate?")).toBeTruthy();
    expect(chiamate("lobby_send")).toEqual([{ _event_id: ID, _body: "Qualcuno parte da Lambrate?" }]);
    await waitFor(() => expect(campo.value).toBe(""));
  });

  it("i rifiuti del database sono spiegati: troppi messaggi in un minuto, profilo non pubblico", async () => {
    quandoRpc("lobby_read", []);
    quandoRpc("lobby_send", erroreDb("too_fast"));
    await mostra(lobby(stato()));
    const campo = await screen.findByLabelText("Scrivi un messaggio…");
    fireEvent.change(campo, { target: { value: "ciao" } });
    fireEvent.click(pulsante("Invia"));
    expect((await screen.findByRole("alert")).textContent).toBe("Stai scrivendo troppo in fretta. Aspetta un minuto e riprova.");
    // Il testo resta nel campo: non va riscritto.
    expect((campo as HTMLInputElement).value).toBe("ciao");

    quandoRpc("lobby_send", erroreDb("private_profile"));
    fireEvent.change(campo, { target: { value: "ciao a tutti" } });
    fireEvent.click(pulsante("Invia"));
    expect(await screen.findByRole("link", { name: "Apri Privacy" })).toBeTruthy();
  });

  it("una parola vietata (docs/sql/49): il database rifiuta il messaggio e la chat lo dice; il testo resta da correggere", async () => {
    quandoRpc("lobby_read", []);
    quandoRpc("lobby_send", erroreDb("blocked_word"));
    await mostra(lobby(stato()));
    const campo = await screen.findByLabelText("Scrivi un messaggio…");
    fireEvent.change(campo, { target: { value: "testo con una parola non ammessa" } });
    fireEvent.click(pulsante("Invia"));
    expect((await screen.findByRole("alert")).textContent).toBe("Questo testo contiene una parola non ammessa. Cambialo e riprova.");
    expect((campo as HTMLInputElement).value).toBe("testo con una parola non ammessa");
  });

  it("segnalare il messaggio di un altro: dal «…» al database, poi il pulsante dice che è già segnalato", async () => {
    const lista = [messaggio("m1")];
    quandoRpc("lobby_read", () => [...lista]);
    quandoRpc("lobby_report", () => { lista[0] = messaggio("m1", { reported: true }); return null; });
    await mostra(lobby(stato()));
    fireEvent.click(await screen.findByRole("button", { name: "Segnala o blocca marcot" }));
    expect(await screen.findByRole("heading", { name: "marcot · messaggio" })).toBeTruthy();
    fireEvent.click(pulsante("Segnala il messaggio"));
    // Prima il motivo (docs/sql/31): senza, il pulsante dice cosa manca.
    fireEvent.click(await screen.findByRole("radio", { name: "Offese" }));
    fireEvent.change(screen.getByRole("textbox", { name: /cosa è successo/i }), { target: { value: " insulti " } });
    fireEvent.click(screen.getByRole("button", { name: /invia/i }));
    await waitFor(() => expect(avvisi.ok).toHaveBeenCalledWith("Segnalazione inviata: la guardiamo e rispondiamo entro 48 ore."));
    expect(chiamate("lobby_report")).toEqual([{ _message_id: "m1", _reason: "offensive", _details: "insulti" }]);
    expect(await screen.findByText("Segnalato")).toBeTruthy();
    fireEvent.click(pulsante("Segnala o blocca marcot"));
    expect(await screen.findByRole("button", { name: "Hai già segnalato questo messaggio" })).toBeDisabled();
  });

  it("bloccare chi ha scritto: va al database con il suo id", async () => {
    quandoRpc("lobby_read", [messaggio("m1")]);
    quandoRpc("block_athlete", null);
    await mostra(lobby(stato()));
    fireEvent.click(await screen.findByRole("button", { name: "Segnala o blocca marcot" }));
    fireEvent.click(await screen.findByRole("button", { name: "Blocca marcot" }));
    await waitFor(() => expect(avvisi.ok).toHaveBeenCalledWith("Hai bloccato marcot: non leggi più i suoi messaggi."));
    expect(chiamate("block_athlete")).toEqual([{ _user_id: "u2" }]);
  });

  it("sui miei messaggi non c'è il «…»: non mi segnalo da solo", async () => {
    quandoRpc("lobby_read", [messaggio("m2", { author_id: "io", username: "elenab", body: "Io arrivo alle sei.", mine: true })]);
    await mostra(lobby(stato()));
    expect(await screen.findByText("Io arrivo alle sei.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Segnala o blocca/ })).toBeNull();
  });
});

describe("lobby · briefing e griglie", () => {
  it("briefing: ritrovo, orari delle partenze per lega, testo dell'organizzatore e giri", async () => {
    await mostra(lobby(stato(), "briefing"));
    expect(screen.getByText("Arco della Pace, lato parco")).toBeTruthy();
    expect(screen.getByText("Valle e Collina")).toBeTruthy();
    expect(screen.getByText("Si corre sul lato destro del viale.")).toBeTruthy();
    expect(screen.getByText("4 giri")).toBeTruthy();
    expect(screen.getByText("10 km")).toBeTruthy();
  });

  it("griglie: si parte per lega; la mia partenza è aperta, con me, chi seguo e chi non è visibile", async () => {
    quandoRpc("lobby_grids", [
      { number: 2, leagues: ["passo"], starts_at: tra(3), total: 1, athletes: [{ user_id: "u9", username: "sarac", bib_number: 318, league: "passo", rating: 402, me: false, following: false }] },
      { number: 1, leagues: ["valle", "collina"], starts_at: tra(3.25), total: 4, athletes: [
        { user_id: "io", username: "elenab", bib_number: 236, league: "collina", rating: 312, me: true, following: false },
        { user_id: "u2", username: "marcot", bib_number: 204, league: "collina", rating: 306, me: false, following: true },
        { user_id: "u3", username: "giuliar", bib_number: 151, league: "valle", rating: 180, me: false, following: false },
      ] },
    ]);
    await mostra(lobby(stato(), "grids"));
    expect(await screen.findByText("Si parte per lega, in base al rating: ti misuri con chi va come te.")).toBeTruthy();
    expect(chiamate("lobby_grids")).toEqual([{ _event_id: ID }]);
    const mia = pulsante(/Partenza 1 · \d{2}:\d{2}.*Valle e Collina.*4 atleti · Tu/);
    expect(mia.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText("marcot")).toBeTruthy();
    expect(screen.getByText("306")).toBeTruthy();
    expect(screen.getByRole("img", { name: "Lo segui" })).toBeTruthy();
    expect(screen.getByText("1 atleta che segui parte qui")).toBeTruthy();
    // Quattro in partenza, tre visibili: l'altro ha il profilo non pubblico o un blocco.
    expect(screen.getByText("Un altro atleta non è visibile.")).toBeTruthy();
    // L'altra partenza è chiusa finché non la tocco.
    const altra = pulsante(/Partenza 2.*Passo.*1 atleta/);
    expect(altra.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByText("sarac")).toBeNull();
    fireEvent.click(altra);
    expect(screen.getByText("sarac")).toBeTruthy();
    expect(screen.queryByText("marcot")).toBeNull();
  });
});

describe("lobby · giorno di gara e check-in", () => {
  it("in attesa del check-in: il mio pettorale, la mia partenza e il QR con il codice per lo staff", async () => {
    const s = stato();
    quandoRpc("lobby_state", null);
    await mostra(lobby(s, "race"));
    expect(screen.getByRole("img", { name: "PEAQ 236 — elenab — Corsa — Collina" })).toBeTruthy();
    expect(screen.getByText("Lega Collina")).toBeTruthy();
    expect(screen.getByText("Check-in con lo staff")).toBeTruthy();
    expect(screen.getByText("Pettorale 236 · elenab")).toBeTruthy();
    expect(screen.getByText("Non devi toccare niente: lo staff scansiona il codice.")).toBeTruthy();
    // Il QR contiene «PEAQ:» più il codice del database: è quello che legge il telefono dello staff.
    const qr = screen.getByRole("img", { name: "Codice per il check-in di elenab" });
    expect(qr.querySelector("path")!.getAttribute("d")).toBe(qrPath(`PEAQ:${CODICE}`).d);
    // L'atleta non ha nessun pulsante per fare il check-in da solo.
    expect(screen.queryByRole("button", { name: /check-in/i })).toBeNull();
  });

  it("check-in fatto: lo dice, con l'ora, e il codice si può rivedere", async () => {
    quandoRpc("lobby_state", null);
    await mostra(<CheckinScreen eventId={ID} state={stato({ my: { status: "checked_in", league: "collina", checkedInAt: tra(-0.2), startAt: tra(3.25), code: CODICE } })} me={io} />);
    expect(screen.getByText("Check-in fatto")).toBeTruthy();
    expect(screen.getByText(/^alle \d{2}:\d{2}$/)).toBeTruthy();
    expect(screen.getByText("Vai alla partenza")).toBeTruthy();
    expect(screen.queryByRole("img", { name: "Codice per il check-in di elenab" })).toBeNull();
    fireEvent.click(pulsante("Mostra codice"));
    expect(screen.getByRole("img", { name: "Codice per il check-in di elenab" })).toBeTruthy();
    expect(pulsante("Nascondi codice")).toBeTruthy();
  });

  it("senza codice dice di farsi cercare dallo staff; prima dell'apertura il pulsante dice quando arriva", async () => {
    quandoRpc("lobby_state", null);
    await mostra(<CheckinScreen eventId={ID} state={stato({ my: { status: "confirmed", league: "collina", checkedInAt: null, startAt: null, code: null } })} me={io} />);
    expect(screen.getByText("Il codice per il check-in non è disponibile. Chiedi allo staff di cercarti per nome o pettorale.")).toBeTruthy();
    cleanup();
    await mostra(<CheckinScreen eventId={ID} state={stato({ phase: "before", startsAt: tra(40), opensAt: tra(16), my: null })} me={io} />);
    expect(pulsante(/^Il codice arriva il .+ alle \d{2}:\d{2}$/)).toBeDisabled();
  });

  it("dalla pagina della gara: prima un pulsante spento con la data, a lobby aperta «Entra nella lobby» e «Check-in»", async () => {
    await mostra(<main><LobbyEntry eventId={ID} startsAt={tra(40)} status="confirmed" /></main>);
    expect(pulsante(/^La lobby apre il .+ alle \d{2}:\d{2}$/)).toBeDisabled();
    cleanup();
    await mostra(<main><LobbyEntry eventId={ID} startsAt={tra(3)} status="confirmed" /></main>);
    expect(screen.getByRole("link", { name: "Entra nella lobby" }).getAttribute("href")).toBe(`/app/events/${ID}/lobby`);
    expect(screen.getByRole("link", { name: "Check-in" }).getAttribute("href")).toBe(`/app/events/${ID}/checkin`);
    cleanup();
    // Chi è in lista d'attesa o deve ancora pagare non ha la lobby.
    await mostra(<main><LobbyEntry eventId={ID} startsAt={tra(3)} status="waiting" /></main>);
    expect(screen.queryByRole("link")).toBeNull();
  });
});
