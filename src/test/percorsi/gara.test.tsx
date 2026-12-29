import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { EventDetail, type Rsvp } from "@/components/app/Events";
import { OfferCard, RegisterBar, SignupScreen, type SignupInput } from "@/components/app/EventSignup";
import { PILOT_EVENT_ID, type AppEvent } from "@/lib/app/events";
import type { League } from "@/lib/app/rating";
import type { CancelInfo, Registration } from "@/lib/app/registration";
import { eur, gara, iscrizione, mostra, nome, tra } from "@/test/aiuti";

/**
 * Pagina della gara nei suoi stati, schermata per schermata (Events.tsx, EventSignup.tsx, EventMenu.tsx):
 * conferma gratuita con la propria lega, iscrizione a pagamento, lista d'attesa, posto offerto per 12 ore,
 * annullamento con e senza rimborso. La pagina intera con il database finto è in `paginaGara.test.tsx`.
 */
const pulsante = (name: string | RegExp) => screen.getByRole("button", { name }) as HTMLButtonElement;
/** La casella del regolamento (in ogni iscrizione dal 9 dicembre, mai già spuntata). */
const accetto = () => fireEvent.click(screen.getByRole("checkbox", { name: "Accetto il regolamento di gara" }));

describe("conferma gratuita: si parte solo con la propria lega", () => {
  const conferma = vi.fn<(l: League, foto: boolean) => void>(), annulla = vi.fn();
  const rsvp = (over: Partial<Rsvp> = {}): Rsvp => ({ name: "elenab", status: null, league: null, taken: 12, open: true, saving: false, photos: false, own: ["collina"], error: false, onConfirm: conferma, onCancel: annulla, ...over });
  const treLeghe = gara({ signup: "choose_league", free: true, priceCents: 0, capacity: 40, waves: [{ leagues: ["valle"], startsAt: null }, { leagues: ["collina"], startsAt: null }, { leagues: ["passo"], startsAt: null }] });
  const pilota = gara({ id: PILOT_EVENT_ID, title: "Gara pilota PEAQ", signup: "choose_league", free: true, priceCents: 0, capacity: 25, waves: [{ leagues: ["collina"], startsAt: null }] });
  beforeEach(() => { conferma.mockClear(); annulla.mockClear(); });

  it("con una sola lega mia tra le partenze la conferma è un tocco, e la casella delle foto parte vuota", async () => {
    await mostra(<EventDetail event={treLeghe} bib={236} rsvp={rsvp()} />);
    const foto = screen.getByRole("checkbox", { name: /Accetto di comparire nelle foto e nei video della gara/ }) as HTMLInputElement;
    expect(foto.checked).toBe(false);
    // Il regolamento non è spuntato: il pulsante è spento e dice cosa manca.
    expect((screen.getByRole("checkbox", { name: "Accetto il regolamento di gara" }) as HTMLInputElement).checked).toBe(false);
    expect(pulsante("Accetta il regolamento di gara")).toBeDisabled();
    accetto();
    fireEvent.click(pulsante("Conferma la presenza"));
    expect(conferma).toHaveBeenLastCalledWith("collina", false);
    fireEvent.click(foto);
    fireEvent.click(pulsante("Conferma la presenza"));
    expect(conferma).toHaveBeenLastCalledWith("collina", true);
  });

  it("se la gara non ha una partenza per la mia lega, il pulsante è spento e lo dice", async () => {
    await mostra(<EventDetail event={treLeghe} bib={236} rsvp={rsvp({ own: ["cresta"] })} />);
    expect(pulsante("In questa gara non c'è una partenza per la tua lega")).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Conferma la presenza" })).toBeNull();
  });

  it("una gara con una sola partenza (la pilota) accetta la conferma da tutti, con la lega della gara", async () => {
    await mostra(<EventDetail event={pilota} bib={236} rsvp={rsvp({ own: ["passo"] })} />);
    accetto();
    fireEvent.click(pulsante("Conferma la presenza"));
    expect(conferma).toHaveBeenCalledWith("collina", false);
  });

  it("con due leghe mie (corsa e bici) chiede con quale partire; il pulsante del foglio dice cosa manca", async () => {
    const misto = gara({ ...treLeghe, discipline: "both" });
    await mostra(<EventDetail event={misto} bib={236} rsvp={rsvp({ own: ["collina", "passo"] })} />);
    fireEvent.click(pulsante("Conferma la presenza"));
    expect(await screen.findByRole("button", { name: "Scegli una partenza" })).toBeDisabled();
    // Solo le mie leghe: Valle non si può scegliere.
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["Collina", "Passo"]);
    fireEvent.click(screen.getByRole("option", { name: "Passo" }));
    expect(pulsante("Accetta il regolamento di gara")).toBeDisabled();
    accetto();
    fireEvent.click(pulsante("Conferma"));
    expect(conferma).toHaveBeenCalledWith("passo", false);
  });

  it("spento dice sempre perché: conferme chiuse, posti finiti, gara già partita, tolto dall'organizzazione", async () => {
    await mostra(<EventDetail event={treLeghe} bib={236} rsvp={rsvp({ open: false })} />);
    expect(pulsante("Conferme chiuse per ora")).toBeDisabled();
    cleanup();
    await mostra(<EventDetail event={treLeghe} bib={236} rsvp={rsvp({ taken: 40 })} />);
    expect(pulsante("Posti finiti")).toBeDisabled();
    cleanup();
    await mostra(<EventDetail event={gara({ ...treLeghe, startsAt: tra(-1) })} bib={236} rsvp={rsvp()} />);
    expect(pulsante("La gara è già partita")).toBeDisabled();
    cleanup();
    await mostra(<EventDetail event={treLeghe} bib={236} rsvp={rsvp({ status: "cancelled_by_admin" })} />);
    expect(pulsante("Non sei più tra gli iscritti a questa gara.")).toBeDisabled();
  });

  it("annullare chiede prima conferma, e a gara piena avvisa che il posto può prenderlo un altro", async () => {
    await mostra(<EventDetail event={treLeghe} bib={236} rsvp={rsvp({ status: "confirmed", league: "collina", taken: 40 })} />);
    expect(screen.getByText("Ci sei, elenab!")).toBeTruthy();
    expect(screen.getByText("Parti con Collina")).toBeTruthy();
    fireEvent.click(pulsante("Annulla la presenza"));
    expect(await screen.findByText("La gara è al completo: se annulli, il posto può prenderlo un altro.")).toBeTruthy();
    expect(annulla).not.toHaveBeenCalled();
    fireEvent.click(pulsante("Sì, annulla la presenza"));
    expect(annulla).toHaveBeenCalledTimes(1);
  });

  it("un errore del salvataggio è spiegato: «Puoi partire solo con la tua lega.»", async () => {
    await mostra(<EventDetail event={treLeghe} bib={236} rsvp={rsvp({ error: "notMine" })} />);
    expect(screen.getByRole("alert").textContent).toBe("Puoi partire solo con la tua lega.");
  });
});

describe("gara a pagamento: la barra sotto la pagina", () => {
  const inizia = vi.fn(), annulla = vi.fn<(info: CancelInfo) => void>();
  const corsa = gara();
  const barra = (reg: Partial<Registration>, altro: Partial<Parameters<typeof RegisterBar>[0]> = {}) =>
    <main><RegisterBar event={corsa} reg={iscrizione(reg)} saving={false} onStart={inizia} onCancel={annulla} {...altro} /></main>;
  beforeEach(() => { inizia.mockClear(); annulla.mockClear(); });

  it("iscrizioni aperte: il pulsante ha il prezzo e apre il modulo", async () => {
    await mostra(barra({}));
    fireEvent.click(pulsante(nome(`Iscriviti · ${eur(1000)}`)));
    expect(inizia).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/^Iscrizioni aperte fino a /)).toBeTruthy();
  });

  it("con un credito a metà prezzo il prezzo è già dimezzato, e lo spiega", async () => {
    await mostra(barra({ halfCredits: 1 }));
    expect(screen.getByText(`Metà prezzo con il tuo credito: ${eur(500)} invece di ${eur(1000)}.`)).toBeTruthy();
    expect(pulsante(nome(`Iscriviti · ${eur(500)}`))).not.toBeDisabled();
  });

  it("posti finiti: si entra in lista d'attesa, e si paga solo se si entra", async () => {
    await mostra(barra({ taken: 60 }));
    expect(screen.getByText("Posti finiti (60/60). In lista d'attesa paghi solo se entri.")).toBeTruthy();
    fireEvent.click(pulsante("Entra in lista d'attesa"));
    expect(inizia).toHaveBeenCalledTimes(1);
  });

  it("in lista d'attesa: il mio posto in fila, e uscire chiede conferma", async () => {
    await mostra(barra({ status: "waiting", waitingPosition: 3, taken: 60 }));
    expect(screen.getByRole("status").textContent).toBe("Sei 3° in lista d'attesa. Ti avvisiamo se si libera un posto: paghi solo se entri.");
    fireEvent.click(pulsante("Esci dalla lista d'attesa"));
    expect(await screen.findByRole("heading", { name: "Uscire dalla lista d'attesa?" })).toBeTruthy();
    expect(screen.getByText("Perdi il tuo posto in fila. Se rientri, riparti dal fondo.")).toBeTruthy();
    fireEvent.click(pulsante("Esci dalla lista"));
    expect(annulla).toHaveBeenCalledWith({ kind: "leave", credit: null, inTime: true });
  });

  it("posto offerto per 12 ore: prenderlo o rinunciare, con il tempo che resta", async () => {
    const offerta = iscrizione({ status: "offered", offeredUntil: tra(12), taken: 60 });
    await mostra(<main><OfferCard reg={offerta} /><RegisterBar event={corsa} reg={offerta} saving={false} onStart={inizia} onCancel={annulla} /></main>);
    expect(screen.getByRole("heading", { name: "Si è liberato un posto" })).toBeTruthy();
    // Appena offerto restano quasi 12 ore: «11 h 59 m» (o «12 h 0 m» nell'istante esatto).
    expect(screen.getByText(/^1[12] h \d{1,2} m$/)).toBeTruthy();
    fireEvent.click(pulsante("Prendi il posto"));
    expect(inizia).toHaveBeenCalledTimes(1);
    fireEvent.click(pulsante("Rinuncia al posto"));
    expect(await screen.findByText("Il posto passa al prossimo in lista d'attesa.")).toBeTruthy();
    fireEvent.click(pulsante("Rinuncio al posto"));
    expect(annulla).toHaveBeenCalledWith({ kind: "decline", credit: null, inTime: true });
  });

  it("un'offerta scaduta non si può più prendere: la barra torna alla lista d'attesa", async () => {
    await mostra(barra({ status: "offered", offeredUntil: tra(-0.1), taken: 60 }));
    expect(screen.queryByRole("button", { name: "Prendi il posto" })).toBeNull();
    expect(pulsante("Entra in lista d'attesa")).toBeTruthy();
  });

  it("da pagare: il link di pagamento si apre in un'altra pagina, e annullare non costa niente", async () => {
    await mostra(barra({ status: "pending_payment", myPriceCents: 1000, paymentStatus: "pending", paymentUrl: "https://paga.example.com/night10k" }));
    const paga = screen.getByRole("link", { name: "Paga ora" });
    expect(paga.getAttribute("href")).toBe("https://paga.example.com/night10k");
    expect(paga.getAttribute("target")).toBe("_blank");
    expect(paga.getAttribute("rel")).toBe("noopener noreferrer");
    expect(screen.getByText(new RegExp(`^Il posto è tuo\\. Paga ${eur(1000)} dal link`))).toBeTruthy();
    fireEvent.click(pulsante("Annulla l'iscrizione"));
    expect(await screen.findByText("Non hai ancora pagato: il posto torna libero e non devi niente. Se hai già pagato dal link, scrivici: PEAQ ti rimborsa.")).toBeTruthy();
    fireEvent.click(pulsante("Annulla l'iscrizione"));
    expect(annulla).toHaveBeenCalledWith({ kind: "unpaid", credit: null, inTime: true });
  });

  it("da pagare ma la gara non ha il link: il pulsante è spento e dice cosa fare", async () => {
    await mostra(barra({ status: "pending_payment", myPriceCents: 1000, paymentStatus: "pending", paymentUrl: null }));
    expect(pulsante("Manca il link per pagare: scrivi a PEAQ")).toBeDisabled();
  });

  it("annullare entro il termine: dice prima che PEAQ rimborsa, e quanto", async () => {
    await mostra(barra({ status: "confirmed", myPriceCents: 1000, paymentStatus: "paid" }, { leaving: true, onLeaving: () => {} }), { pagina: false });
    expect(await screen.findByRole("heading", { name: "Annullare l'iscrizione?" })).toBeTruthy();
    expect(screen.getByText(new RegExp(`^Annulli entro il termine \\(.+\\): PEAQ ti rimborsa ${eur(1000)}\\. Il posto torna libero\\.$`))).toBeTruthy();
    fireEvent.click(pulsante("Annulla l'iscrizione"));
    expect(annulla).toHaveBeenCalledWith({ kind: "refund", credit: null, inTime: true });
  });

  it("annullare dopo il termine: si può, ma dice prima che non c'è rimborso", async () => {
    await mostra(barra({ status: "confirmed", myPriceCents: 1000, paymentStatus: "paid", refundUntil: tra(-2) }, { leaving: true, onLeaving: () => {} }), { pagina: false });
    expect(await screen.findByText(/^Il termine per annullare con rimborso è passato \(.+\)\. Se annulli adesso non c'è rimborso: il posto si libera e non conta come gara saltata\.$/)).toBeTruthy();
    fireEvent.click(pulsante("Annulla l'iscrizione"));
    expect(annulla).toHaveBeenCalledWith({ kind: "no_refund", credit: null, inTime: false });
  });

  it("il credito usato torna se annullo in tempo, e resta speso dopo il termine", async () => {
    await mostra(barra({ status: "confirmed", myPriceCents: 500, paymentStatus: "paid" }, { leaving: true, onLeaving: () => {} }), { pagina: false });
    expect(await screen.findByText("Il credito che hai usato torna disponibile.")).toBeTruthy();
    cleanup();
    await mostra(barra({ status: "confirmed", myPriceCents: 0, paymentStatus: null, refundUntil: tra(-2) }, { leaving: true, onLeaving: () => {} }), { pagina: false });
    expect(await screen.findByText(/il credito che hai usato non torna\.$/)).toBeTruthy();
  });

  it("dopo l'annullamento la barra dice com'è andata: con rimborso, senza, uscito dalla lista", async () => {
    await mostra(barra({}, { left: { outcome: "refund", kind: "refund", cents: 1000 } }));
    expect(screen.getByText(`Iscrizione annullata. PEAQ ti rimborsa ${eur(1000)}.`)).toBeTruthy();
    cleanup();
    await mostra(barra({}, { left: { outcome: "no_refund", kind: "no_refund", cents: 1000 } }));
    expect(screen.getByText("Iscrizione annullata, senza rimborso.")).toBeTruthy();
    cleanup();
    await mostra(barra({ taken: 60 }, { left: { outcome: "cancelled", kind: "leave", cents: 0 } }));
    expect(screen.getByText("Sei uscito dalla lista d'attesa.")).toBeTruthy();
  });

  it("spenta dice perché: non ancora aperte (con la data), chiuse (da quando), sospese, gara partita", async () => {
    await mostra(barra({ opensAt: tra(48) }));
    expect(pulsante(/^Per te le iscrizioni aprono .+ alle \d{2}:\d{2}$/)).toBeDisabled();
    cleanup();
    await mostra(barra({ closesAt: tra(-3) }));
    expect(pulsante(/^Iscrizioni chiuse da .+ alle \d{2}:\d{2}$/)).toBeDisabled();
    cleanup();
    await mostra(<main><RegisterBar event={gara({ signupOpen: false })} reg={iscrizione()} saving={false} onStart={inizia} onCancel={annulla} /></main>);
    expect(pulsante("Iscrizioni chiuse per ora")).toBeDisabled();
    cleanup();
    await mostra(<main><RegisterBar event={gara({ startsAt: tra(-1) })} reg={iscrizione()} saving={false} onStart={inizia} onCancel={annulla} /></main>);
    expect(pulsante("La gara è già partita")).toBeDisabled();
    cleanup();
    // Se l'annullamento arriva a gara partita, il database rifiuta e la barra lo spiega.
    await mostra(barra({ status: "pending_payment", myPriceCents: 1000, paymentUrl: "https://paga.example.com/x" }, { cancelError: "started" }));
    expect(screen.getByRole("alert").textContent).toBe("La gara è già partita: non si può più annullare.");
  });
});

describe("gara a pagamento: il modulo di iscrizione", () => {
  const invia = vi.fn<(v: SignupInput) => void>(), indietro = vi.fn();
  const corsa = gara({ waves: [{ leagues: ["valle", "collina"], startsAt: null }, { leagues: ["passo", "cresta"], startsAt: null }] });
  const modulo = (over: Partial<Parameters<typeof SignupScreen>[0]> = {}, evento: AppEvent = corsa) => (
    <SignupScreen event={evento} reg={iscrizione()} mode="open" bib={236} name="elenab" ratings={[{ discipline: "run", rating: 312, league: "collina" }]} own={["collina"]}
      photos={false} saving={false} error={null} done={null} onSubmit={invia} onBack={indietro} {...over} />
  );
  beforeEach(() => { invia.mockClear(); indietro.mockClear(); });

  it("il contatto di emergenza è obbligatorio: il pulsante dice cosa manca finché nome e telefono non sono giusti", async () => {
    await mostra(modulo());
    expect(screen.getByText("Collina · Rating 312")).toBeTruthy();
    expect(screen.getByText("#236")).toBeTruthy();
    expect(screen.getByText("Contatto di emergenza · obbligatorio")).toBeTruthy();
    expect(pulsante("Scrivi il nome del contatto di emergenza")).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Nome"), { target: { value: "Marta Rossi" } });
    expect(pulsante("Scrivi il telefono del contatto di emergenza")).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Telefono"), { target: { value: "casa" } });
    expect(pulsante("Il telefono del contatto non è valido")).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Telefono"), { target: { value: "+39 333 1234567" } });
    expect(screen.getByText(/^Puoi annullare con rimborso fino a /)).toBeTruthy();
    expect(pulsante("Accetta il regolamento di gara")).toBeDisabled();
    accetto();
    fireEvent.click(pulsante("Vai al pagamento"));
    expect(invia).toHaveBeenCalledWith({ league: "collina", emergencyName: "Marta Rossi", emergencyPhone: "+39 333 1234567", useFree: false, photos: false });
  });

  it("il contatto già scritto nei Dati personali riempie i due campi", async () => {
    await mostra(modulo({ contact: { name: "Marta Rossi", phone: "333 1234567" } }));
    expect((screen.getByLabelText("Nome") as HTMLInputElement).value).toBe("Marta Rossi");
    accetto();
    expect(pulsante("Vai al pagamento")).not.toBeDisabled();
  });

  it("il credito a metà prezzo si applica da solo", async () => {
    await mostra(modulo({ reg: iscrizione({ halfCredits: 1 }), contact: { name: "Marta Rossi", phone: "333 1234567" } }));
    expect(screen.getByText("Totale · metà prezzo")).toBeTruthy();
    expect(screen.getByText(`Il credito a metà prezzo si applica da solo: ${eur(500)} invece di ${eur(1000)}.`)).toBeTruthy();
    accetto();
    fireEvent.click(pulsante("Vai al pagamento"));
    expect(invia).toHaveBeenCalledWith(expect.objectContaining({ useFree: false }));
  });

  it("la gara gratis si usa solo accendendo l'interruttore: il totale va a zero e non c'è niente da pagare", async () => {
    await mostra(modulo({ reg: iscrizione({ freeCredits: 2, halfCredits: 1 }), contact: { name: "Marta Rossi", phone: "333 1234567" } }));
    expect(screen.getByText("Ne hai 2 da usare.")).toBeTruthy();
    // Spento: vale il credito a metà prezzo.
    expect(screen.getByText("Totale · metà prezzo")).toBeTruthy();
    fireEvent.click(screen.getByRole("switch", { name: /Usa una gara gratis/ }));
    expect(screen.getByText("Totale · gara gratis")).toBeTruthy();
    expect(screen.getByText(eur(0))).toBeTruthy();
    accetto();
    fireEvent.click(pulsante("Conferma l'iscrizione"));
    expect(invia).toHaveBeenCalledWith(expect.objectContaining({ league: "collina", useFree: true }));
  });

  it("lista d'attesa: stessi dati, niente crediti da usare, «Paghi solo se entri»", async () => {
    await mostra(modulo({ mode: "full", reg: iscrizione({ taken: 60, freeCredits: 1 }), contact: { name: "Marta Rossi", phone: "333 1234567" } }));
    expect(screen.getByText("Paghi solo se entri")).toBeTruthy();
    expect(screen.queryByRole("switch")).toBeNull();
    accetto();
    fireEvent.click(pulsante("Entra in lista d'attesa"));
    expect(invia).toHaveBeenCalledWith(expect.objectContaining({ league: "collina", useFree: false }));
  });

  it("senza una partenza per la mia lega non ci si iscrive, e il pulsante lo dice", async () => {
    await mostra(modulo({ own: ["vetta"], contact: { name: "Marta Rossi", phone: "333 1234567" } }));
    expect(pulsante("In questa gara non c'è una partenza per la tua lega")).toBeDisabled();
  });

  it("ogni gara (non solo la pilota) chiede di accettare il regolamento; il link porta al regolamento e alle regole di questa gara", async () => {
    await mostra(modulo({ contact: { name: "Marta Rossi", phone: "333 1234567" } }, gara({ id: "una-gara-qualsiasi" })));
    expect(pulsante("Accetta il regolamento di gara")).toBeDisabled();
    expect(screen.getByRole("link", { name: /Leggi/ }).getAttribute("href")).toBe("/app/rules?gara=una-gara-qualsiasi");
    fireEvent.click(screen.getByRole("checkbox", { name: "Accetto il regolamento di gara" }));
    expect(pulsante("Vai al pagamento")).not.toBeDisabled();
  });

  it("un rifiuto del database è spiegato sopra il pulsante", async () => {
    await mostra(modulo({ error: "not_your_league" }));
    expect(screen.getByRole("alert").textContent).toBe("Puoi partire solo con la tua lega.");
  });

  it("dopo l'invio: posto tenuto con il link per pagare, lista d'attesa con le 12 ore, oppure «Sei dentro»", async () => {
    await mostra(modulo({ reg: iscrizione({ status: "pending_payment", league: "collina", myPriceCents: 1000, paymentUrl: "https://paga.example.com/night10k" }), done: { outcome: "pending_payment", photosFailed: false } }));
    expect(screen.getByText("Manca solo il pagamento")).toBeTruthy();
    expect(screen.getByRole("link", { name: nome(`Paga ${eur(1000)}`) }).getAttribute("href")).toBe("https://paga.example.com/night10k");
    fireEvent.click(pulsante("Vai all'evento"));
    expect(indietro).toHaveBeenCalledTimes(1);
    cleanup();
    await mostra(modulo({ mode: "full", reg: iscrizione({ status: "waiting", league: "collina" }), done: { outcome: "waiting", photosFailed: false } }));
    expect(screen.getByText("Ti avvisiamo se si libera un posto: avrai fino a 12 ore per prenderlo, mai oltre la chiusura delle iscrizioni. Paghi solo se entri.")).toBeTruthy();
    cleanup();
    await mostra(modulo({ reg: iscrizione({ status: "confirmed", league: "collina", myPriceCents: 0 }), done: { outcome: "confirmed", photosFailed: true } }));
    expect(screen.getByText("Sei dentro, elenab!")).toBeTruthy();
    // L'iscrizione vale anche se la scelta sulle foto non si è salvata: lo dice senza nasconderla.
    expect(screen.getByRole("alert").textContent).toMatch(/^Iscrizione salvata, ma la scelta sulle foto non è stata salvata/);
  });
});

describe("menu «…» della gara", () => {
  it("«Condividi l'evento» copia il link della gara; «Annulla l'iscrizione» apre il foglio della pagina", async () => {
    const copia = vi.fn(async (_testo: string) => {});
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: copia } });
    const annulla = vi.fn();
    const corsa = gara({ route: "https://www.komoot.com/it-it/tour/3397426263" });
    await mostra(<EventDetail event={corsa} bib={236} bar={null} pill={{ tone: "success", text: "Iscritto" }} menuCancel={{ label: "Annulla l'iscrizione", onClick: annulla }} />);
    fireEvent.click(pulsante("Altre azioni"));
    expect((await screen.findByRole("link", { name: /Apri il percorso in Komoot/ })).getAttribute("href")).toContain("3397426263");
    fireEvent.click(pulsante(/Condividi l'evento/));
    await waitFor(() => expect(copia).toHaveBeenCalledWith(`${window.location.origin}/app/events/${corsa.id}`));
    fireEvent.click(pulsante("Altre azioni"));
    fireEvent.click(await screen.findByRole("button", { name: /Annulla l'iscrizione.*Prima ti diciamo cosa succede al tuo posto/ }));
    expect(annulla).toHaveBeenCalledTimes(1);
  });
});

describe("biglietto, percorso e menu: allineati a Figma (9 dicembre)", () => {
  const rsvp = (): Rsvp => ({ name: "elenab", status: null, league: null, taken: 12, open: true, saving: false, photos: false, own: ["collina"], error: false, onConfirm: () => {}, onCancel: () => {} });
  const quattro = gara({ signup: "choose_league", free: true, priceCents: 0, distanceM: 10000, laps: 2, waves: [["valle"], ["collina"], ["passo"], ["cresta"]].map((leagues) => ({ leagues: leagues as League[], startsAt: null })) });

  it("data senza l'anno, «Tutte · 4 leghe» e «10 km · 2 giri» insieme", async () => {
    await mostra(<EventDetail event={quattro} bib={236} rsvp={rsvp()} />);
    const campo = (nome: string) => screen.getByText(nome, { selector: "dt" }).nextElementSibling!.textContent;
    expect(campo("Leghe")).toBe("Tutte · 4 leghe");
    expect(campo("Distanza")).toBe("10 km · 2 giri");
    expect(campo("Data")).not.toMatch(/20\d\d/);
  });
  it("sotto la mappa i chip del dislivello e del terreno; senza dati nessun chip", async () => {
    const perc = gara({ route: "https://www.komoot.com/it-it/tour/3397426263", elevationM: 20, terrain: "piatto" });
    await mostra(<EventDetail event={perc} bib={236} bar={null} />);
    expect(screen.getByText("20 m disl.")).toBeTruthy();
    expect(screen.getByText("piatto")).toBeTruthy();
    cleanup();
    await mostra(<EventDetail event={gara({ route: "https://www.komoot.com/it-it/tour/3397426263" })} bar={null} bib={236} />);
    expect(screen.queryByText(/disl\./)).toBeNull();
  });
  it("nel menu «…» «Gratis fino al termine» solo se il rimborso è ancora possibile", async () => {
    await mostra(<EventDetail event={gara()} bib={236} bar={null} menuCancel={{ label: "Annulla l'iscrizione", onClick: () => {}, free: true }} />);
    fireEvent.click(pulsante("Altre azioni"));
    expect(await screen.findByRole("button", { name: /Annulla l'iscrizione.*Gratis fino al termine indicato nella gara/ })).toBeTruthy();
    cleanup();
    await mostra(<EventDetail event={gara()} bib={236} bar={null} menuCancel={{ label: "Annulla l'iscrizione", onClick: () => {} }} />);
    fireEvent.click(pulsante("Altre azioni"));
    expect(await screen.findByRole("button", { name: /Annulla l'iscrizione.*Prima ti diciamo cosa succede al tuo posto/ })).toBeTruthy();
  });
  it("nel modulo con più partenze: «Orari decisi a iscrizioni chiuse»; con una sola no", async () => {
    const due = gara({ waves: [{ leagues: ["valle", "collina"], startsAt: null }, { leagues: ["passo", "cresta"], startsAt: null }] });
    const modulo = (evento: AppEvent) => <SignupScreen event={evento} reg={iscrizione()} mode="open" bib={236} name="elenab" ratings={[{ discipline: "run", rating: 312, league: "collina" }]} own={["collina"]} photos={false} saving={false} error={null} done={null} onSubmit={() => {}} onBack={() => {}} />;
    await mostra(modulo(due));
    expect(screen.getByText("Orari decisi a iscrizioni chiuse")).toBeTruthy();
    cleanup();
    await mostra(modulo(gara({ waves: [{ leagues: ["collina"], startsAt: null }] })));
    expect(screen.queryByText("Orari decisi a iscrizioni chiuse")).toBeNull();
  });
});
