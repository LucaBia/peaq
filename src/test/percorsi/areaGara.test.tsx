import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { RegisterBar, SignupScreen, type SignupInput } from "@/components/app/EventSignup";
import { CheckinScreen, LobbyScreen, type LobbyMe } from "@/components/app/Lobby";
import { RaceShareScreen } from "@/components/app/RaceShare";
import type { LobbyState } from "@/lib/app/lobby";
import type { ShareCard } from "@/lib/app/shareImage";
import { eur, gara, iscrizione, mostra, tra } from "@/test/aiuti";
import { azzeraDb, chiamate, quandoRpc } from "@/test/dbFinto";
/** La casella del regolamento (in ogni iscrizione dal 9 dicembre, mai già spuntata). */
const accetto = async () => fireEvent.click(await screen.findByRole("checkbox", { name: "Accetto il regolamento di gara" }));

vi.mock("@/integrations/supabase/client", async () => ({ supabase: (await import("@/test/dbFinto")).supabase }));
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }));
// jsdom non disegna su un canvas: l'immagine da condividere è finta, e la foto «letta» è un oggetto qualsiasi.
const immagine = vi.hoisted(() => ({ render: vi.fn(async () => new Blob(["png"], { type: "image/png" })), load: vi.fn(async () => ({ width: 4000, height: 3000 })) }));
vi.mock("@/lib/app/shareImage", async (orig) => ({ ...(await orig<typeof import("@/lib/app/shareImage")>()), renderShareCard: immagine.render, loadSharePhoto: immagine.load }));

/**
 * Area gara dell'8 dicembre (Figma C3, C5, D1, D3, E2): il codice sconto nell'iscrizione, la pagina dopo l'iscrizione
 * (invito e ricevuta), i passi del giorno di gara dopo il check-in, il briefing con mappa, community e contatto,
 * e l'immagine da condividere con la foto scelta dal telefono.
 */
const pulsante = (name: string | RegExp) => screen.getByRole("button", { name }) as HTMLButtonElement;
beforeEach(() => { azzeraDb(); immagine.render.mockClear(); immagine.load.mockClear(); });

describe("iscrizione · codice sconto (Figma C3)", () => {
  const invia = vi.fn<(v: SignupInput) => void>();
  const corsa = gara({ waves: [{ leagues: ["collina"], startsAt: null }] });
  const modulo = (over: Partial<Parameters<typeof SignupScreen>[0]> = {}) => (
    <SignupScreen event={corsa} reg={iscrizione({ codesOn: true })} mode="open" bib={236} name="elenab" ratings={[{ discipline: "run", rating: 312, league: "collina" }]} own={["collina"]}
      contact={{ name: "Marta Rossi", phone: "333 1234567" }} photos={false} saving={false} error={null} done={null} onSubmit={invia} onBack={() => {}} {...over} />
  );
  beforeEach(() => invia.mockClear());

  it("si aggiunge a mano, lo controlla il database, e il totale scende", async () => {
    quandoRpc("check_discount_code", { status: "ok", code: "PROVA10", price_cents: 1000, code_cents: 900, final_cents: 900, applied: "code" });
    await mostra(modulo());
    fireEvent.click(pulsante(/Hai un codice sconto\? Aggiungilo/));
    expect(pulsante("Scrivi il codice")).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Codice sconto"), { target: { value: "ab" } });
    expect(pulsante("Il codice ha da 3 a 30 lettere o cifre")).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Codice sconto"), { target: { value: " prova10 " } });
    fireEvent.click(pulsante("Applica"));
    expect(await screen.findByText(`Codice PROVA10: paghi ${eur(900)} invece di ${eur(1000)}.`)).toBeTruthy();
    expect(chiamate("check_discount_code")).toEqual([{ _event_id: corsa.id, _code: "PROVA10", _use_free: false }]);
    expect(screen.getByText("Totale · con il codice")).toBeTruthy();
    await accetto();
    fireEvent.click(pulsante("Vai al pagamento"));
    expect(invia).toHaveBeenCalledWith(expect.objectContaining({ code: "PROVA10", useFree: false }));
    // Tolto il codice, si paga di nuovo il prezzo pieno e il codice non parte.
    fireEvent.click(pulsante("Togli il codice"));
    fireEvent.click(pulsante("Vai al pagamento"));
    expect(invia.mock.calls[1]?.[0]).not.toHaveProperty("code");
  });

  it("un codice che non va dice perché, e il credito a metà prezzo che conviene di più resta quello usato", async () => {
    quandoRpc("check_discount_code", { status: "expired", code: "VECCHIO", price_cents: 1000 });
    await mostra(modulo());
    fireEvent.click(pulsante(/Hai un codice sconto\?/));
    fireEvent.change(screen.getByLabelText("Codice sconto"), { target: { value: "vecchio" } });
    fireEvent.click(pulsante("Applica"));
    expect((await screen.findByRole("alert")).textContent).toBe("Questo codice è scaduto.");
    cleanup();
    quandoRpc("check_discount_code", { status: "ok", code: "MENO2", price_cents: 1000, code_cents: 800, final_cents: 500, applied: "half_price" });
    await mostra(modulo({ reg: iscrizione({ codesOn: true, halfCredits: 1 }) }));
    fireEvent.click(pulsante(/Hai un codice sconto\?/));
    fireEvent.change(screen.getByLabelText("Codice sconto"), { target: { value: "meno2" } });
    fireEvent.click(pulsante("Applica"));
    expect(await screen.findByText(`Il tuo credito a metà prezzo conviene di più (${eur(500)}): il codice resta da usare un'altra volta.`)).toBeTruthy();
    expect(screen.getByText("Totale · metà prezzo")).toBeTruthy();
    await accetto();
    fireEvent.click(pulsante("Vai al pagamento"));
    expect(invia.mock.calls[0]?.[0]).not.toHaveProperty("code");
  });

  it("non c'è prima dello script 27, in lista d'attesa e nelle gare gratuite", async () => {
    await mostra(modulo({ reg: iscrizione() }));
    expect(screen.queryByRole("button", { name: /Hai un codice sconto/ })).toBeNull();
    cleanup();
    await mostra(modulo({ mode: "full" }));
    expect(screen.queryByRole("button", { name: /Hai un codice sconto/ })).toBeNull();
    cleanup();
    await mostra(modulo({ reg: iscrizione({ codesOn: true, priceCents: 0 }) }));
    expect(screen.queryByRole("button", { name: /Hai un codice sconto/ })).toBeNull();
  });

  it("annullare dice che il codice torna valido entro il termine", async () => {
    await mostra(<main><RegisterBar event={corsa} reg={iscrizione({ status: "pending_payment", myPriceCents: 900, code: "PROVA10", codeCents: 100, paymentUrl: "https://paga.example.com/x" })} saving={false} onStart={() => {}} onCancel={() => {}} /></main>);
    fireEvent.click(pulsante("Annulla l'iscrizione"));
    expect(await screen.findByText("Il codice sconto che hai usato torna valido.")).toBeTruthy();
    expect(screen.queryByText("Il credito che hai usato torna disponibile.")).toBeNull();
  });
});

describe("dopo l'iscrizione (Figma C5)", () => {
  const fatto = (outcome: "confirmed" | "pending_payment" | "waiting", reg = iscrizione({ status: outcome, myPriceCents: 1000, paymentUrl: "https://paga.example.com/x" })) => (
    <SignupScreen event={gara()} reg={reg} mode="open" bib={236} name="elenab" ratings={[]} own={["collina"]} photos={false} saving={false} error={null}
      done={{ outcome, photosFailed: false }} onSubmit={() => {}} onBack={() => {}} />
  );
  it("iscritto: la lobby, e la scheda per invitare un amico con il proprio link", async () => {
    await mostra(fatto("confirmed"));
    expect(screen.getByText("Trovi la gara in «Le mie gare». La lobby apre 24 ore prima della partenza, con chat, briefing e griglie.")).toBeTruthy();
    // Il nome del link è il testo che si vede: «Invita un amico», la riga sotto e «Invita».
    expect(screen.getByRole("link", { name: /^Invita un amico.*Invita$/ }).getAttribute("href")).toBe("/app/invite");
    expect(screen.queryByText(/ricevuta/)).toBeNull();
  });
  it("da pagare: la ricevuta la manda il servizio del link di pagamento, non PEAQ; con il codice usato", async () => {
    await mostra(fatto("pending_payment", iscrizione({ status: "pending_payment", myPriceCents: 900, code: "PROVA10", codeCents: 100, paymentUrl: "https://paga.example.com/x" })));
    expect(screen.getByText(/La ricevuta del pagamento te la manda il servizio del link di pagamento: PEAQ non manda ricevute\./)).toBeTruthy();
    expect(screen.getByText(`Codice PROVA10: −${eur(100)}.`)).toBeTruthy();
  });
  it("in lista d'attesa: niente invito né ricevuta", async () => {
    await mostra(fatto("waiting", iscrizione({ status: "waiting" })));
    expect(screen.queryByRole("link", { name: /^Invita un amico/ })).toBeNull();
  });
});

describe("giorno di gara dopo il check-in (Figma D3)", () => {
  const ID = "0b9d3f1e-5a44-4c1e-9c57-1f2e3d4c5b6a", CODICE = "7c2f5d1a-9b3e-4f60-8a1d-2e4b6c8d0f13";
  const io: LobbyMe = { userId: "io", username: "elenab", bib: 236, discipline: "run" };
  const stato = (startAt: string, status = "checked_in", over: Partial<LobbyState> = {}): LobbyState => ({
    phase: "open", title: "Night 10K", discipline: "run", startsAt: startAt, location: "Parco Sempione", city: "Milano", meetingPoint: "Negozio Whyrun, Corso Garibaldi 72",
    opensAt: tra(-21), closesAt: tra(27), capacity: 60, taken: 34, refund: false,
    my: { status, league: "cresta", checkedInAt: tra(-0.5), startAt, code: CODICE }, ...over,
  });
  beforeEach(() => quandoRpc("lobby_state", null));

  it("più di 15 minuti prima: vai alla partenza", async () => {
    await mostra(<CheckinScreen eventId={ID} state={stato(tra(1))} me={io} />);
    expect(screen.getByText("Check-in fatto")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Vai alla partenza" })).toBeTruthy();
    expect(screen.queryByText("Pronto al via")).toBeNull();
  });

  it("negli ultimi minuti: pronto al via, poi «Tutto pronto» con un tocco", async () => {
    await mostra(<CheckinScreen eventId={ID} state={stato(tra(0.1))} me={io} />);
    expect(screen.getByText("Alla partenza")).toBeTruthy();
    expect(screen.getByText("Zona di partenza Cresta")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Pronto al via" })).toBeTruthy();
    expect(screen.getByText("Mettiti dietro l'arco con la lega Cresta.")).toBeTruthy();
    expect(screen.getByText(/^Cresta parte alle \d{2}:\d{2}$/)).toBeTruthy();
    fireEvent.click(pulsante("In griglia con Cresta"));
    expect(screen.getByText("Tutto pronto · in bocca al lupo!")).toBeTruthy();
    expect(screen.getByText("Ci vediamo al traguardo, elenab!")).toBeTruthy();
    expect(screen.getByText("In griglia con Cresta")).toBeTruthy();
  });

  it("dopo la mia partenza: gara in corso, con il tempo in gara", async () => {
    await mostra(<LobbyScreen eventId={ID} state={stato(tra(-0.2))} event={gara({ id: ID })} me={io} tab="race" onTab={() => {}} />);
    expect(screen.getByText("Gara in corso")).toBeTruthy();
    expect(screen.getByText("Risultati qui dopo l'arrivo.")).toBeTruthy();
    expect(screen.getByText(/^Cresta è partita alle \d{2}:\d{2}$/)).toBeTruthy();
    expect(screen.getByText("In gara da")).toBeTruthy();
  });

  it("molte ore dopo, o con il risultato, la gara è finita", async () => {
    await mostra(<CheckinScreen eventId={ID} state={stato(tra(-7))} me={io} />);
    expect(screen.getByText(/^La gara è finita\./)).toBeTruthy();
    cleanup();
    // Con i risultati pubblicati (arrivato, ritirato, non partito) lo dice, con il link al risultato (P37).
    await mostra(<CheckinScreen eventId={ID} state={stato(tra(-0.2), "finished")} me={io} />);
    expect(screen.getByText("La gara è finita e i risultati sono pubblicati.")).toBeTruthy();
    expect(screen.queryByText(/appena viene pubblicato/)).toBeNull();
    expect(screen.getByRole("link", { name: "Vedi il risultato" }).getAttribute("href")).toBe(`/app/events/${ID}/result`);
    cleanup();
    await mostra(<CheckinScreen eventId={ID} state={stato(tra(-2), "dnf")} me={io} />);
    expect(screen.getByText("La gara è finita e i risultati sono pubblicati.")).toBeTruthy();
  });
});

describe("lobby · briefing (Figma D1)", () => {
  const ID = "0b9d3f1e-5a44-4c1e-9c57-1f2e3d4c5b6a";
  const stato: LobbyState = {
    phase: "open", title: "Night 10K", discipline: "run", startsAt: tra(3), location: "Parco Sempione", city: "Milano", meetingPoint: "Negozio Whyrun, Corso Garibaldi 72",
    opensAt: tra(-21), closesAt: tra(27), capacity: 60, taken: 34, refund: false, my: { status: "confirmed", league: "collina", checkedInAt: null, startAt: tra(3), code: null },
  };
  it("mappa del ritrovo in una nuova scheda, community di PEAQ, contatto dell'organizzatore, minimo raggiunto", async () => {
    await mostra(<LobbyScreen eventId={ID} state={stato} event={gara({ id: ID, minParticipants: 20 })} me={null} tab="briefing" onTab={() => {}} />);
    const mappa = screen.getByRole("link", { name: "Apri «Negozio Whyrun, Corso Garibaldi 72» nelle mappe (nuova scheda)" });
    expect(mappa.getAttribute("href")).toBe("https://www.google.com/maps/search/?api=1&query=Negozio%20Whyrun%2C%20Corso%20Garibaldi%2072%2C%20Milano");
    expect(mappa.getAttribute("target")).toBe("_blank");
    expect(screen.getByRole("link", { name: "Instagram" }).getAttribute("href")).toBe("https://www.instagram.com/peaqrace");
    expect(screen.getByRole("link", { name: "TikTok" }).getAttribute("href")).toBe("https://www.tiktok.com/@peaqrace");
    expect(screen.getByRole("link", { name: "Strava" }).getAttribute("href")).toBe("https://www.strava.com/clubs/peaqrace");
    expect(screen.getByRole("link", { name: "Contatta l'organizzatore" }).getAttribute("href")).toBe("mailto:peaqrace@gmail.com?subject=Night%2010K");
    expect(screen.getByText("Minimo di 20 raggiunto")).toBeTruthy();
    cleanup();
    await mostra(<LobbyScreen eventId={ID} state={stato} event={gara({ id: ID, minParticipants: 40 })} me={null} tab="briefing" onTab={() => {}} />);
    expect(screen.queryByText(/^Minimo di/)).toBeNull();
  });
});

describe("condividi il risultato (Figma E2)", () => {
  const card: ShareCard = {
    header: "Night 10K · Milano · 10 nov 2026", bib: { number: 236, username: "elenab", league: "cresta", label: "Cresta · Corsa" }, big: "1°", sub: "nella partenza Cresta",
    stats: [{ value: "38:52", label: "Tempo" }, { value: "+21", label: "Rating" }, { value: "+252", label: "XP" }], footer: "Cresta · Rating 633", pill: "Cresta", tagline: "Reach your peaq",
  };
  beforeEach(() => {
    URL.createObjectURL ??= () => "blob:finto";
    URL.revokeObjectURL ??= () => {};
  });
  it("il pettorale, o una foto scelta dal telefono che resta nel browser", async () => {
    await mostra(<RaceShareScreen card={card} title="Night 10K" />);
    expect(screen.getByText("Il pettorale, o una foto della gara")).toBeTruthy();
    expect(pulsante("Immagine con il pettorale").getAttribute("aria-pressed")).toBe("true");
    await waitFor(() => expect(immagine.render).toHaveBeenCalledWith(card, undefined));
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.click(pulsante("Aggiungi una foto"));
    fireEvent.change(input, { target: { files: [new File(["x"], "foto.jpg", { type: "image/jpeg" })] } });
    await waitFor(() => expect(pulsante("Immagine con la tua foto").getAttribute("aria-pressed")).toBe("true"));
    expect(immagine.load).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(immagine.render).toHaveBeenLastCalledWith(card, { width: 4000, height: 3000 }));
    expect(screen.getByText("La foto resta sul tuo telefono: non la carichiamo da nessuna parte.")).toBeTruthy();
    expect(pulsante("Cambia la foto")).toBeTruthy();
    fireEvent.click(pulsante("Immagine con il pettorale"));
    await waitFor(() => expect(immagine.render).toHaveBeenLastCalledWith(card, undefined));
    expect(await screen.findByRole("link", { name: "Salva immagine" })).toBeTruthy();
  });
});
