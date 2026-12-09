import type { ComponentType } from "react";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Route } from "@/routes/_authenticated/app.events_.$eventId";
import { eur, mostraPagina, nome, tra } from "@/test/aiuti";
import { azzeraDb, chiamate, erroreDb, funzioniChiamate, quandoRpc, tabella } from "@/test/dbFinto";
import { azzeraRotta, rotta } from "@/test/routerFinto";
/** La casella del regolamento (in ogni iscrizione dal 9 dicembre, mai già spuntata). */
const accetto = async () => fireEvent.click(await screen.findByRole("checkbox", { name: "Accetto il regolamento di gara" }));

vi.mock("@/integrations/supabase/client", async () => ({ supabase: (await import("@/test/dbFinto")).supabase }));
vi.mock("@tanstack/react-router", async (vero) => (await import("@/test/routerFinto")).routerFinto(await vero()));

/**
 * La pagina di una gara per intero (routes/_authenticated/app.events_.$eventId.tsx) con il database finto: quello che
 * l'atleta tocca e quello che arriva al database, funzione per funzione. Sono i flussi mai provati dal vivo:
 * iscrizione a pagamento, lista d'attesa, posto offerto, annullamento.
 */
const Pagina = Route.options.component as ComponentType;
const ID = "0b9d3f1e-5a44-4c1e-9c57-1f2e3d4c5b6a";

/** Una riga di `events` pubblicata: gara di corsa a 10 € con due partenze. */
const rigaGara = (over: Record<string, unknown> = {}) => ({
  id: ID, status: "published", title: "Night 10K", discipline: "run", starts_at: "2031-01-14T18:15:00Z", date_tbd: false, location: "Milano", description: null, capacity: 60,
  image_path: null, invite_only: false, price_cents: 1000, format: "classic", lap_m: null, laps: null, distance_m: 10000, meeting_point: null, briefing: null, route_url: null,
  signup_mode: "register", signup_open: true,
  event_waves: [{ number: 1, leagues: ["valle", "collina"], starts_at: null }, { number: 2, leagues: ["passo", "cresta"], starts_at: null }], ...over,
});
/** Quello che risponde `event_registration`: la prova lo cambia man mano, come farebbe il database. */
let mia: Record<string, unknown>;
const situazione = (over: Record<string, unknown> = {}) => ({
  status: null, league: null, taken: 34, capacity: 60, price_cents: 1000, my_price_cents: null, half_credits: 0, free_credits: 0,
  opens_at: tra(-24 * 7), closes_at: tra(24 * 20), refund_until: tra(24 * 19), offered_until: null, waiting_position: null,
  payment_status: null, payment_url: null, emergency_name: null, emergency_phone: null, ...over,
});

beforeEach(() => {
  azzeraDb(); azzeraRotta({ params: { eventId: ID } });
  mia = situazione();
  tabella("events", [rigaGara()]);
  tabella("athlete_profiles", [{ user_id: "io", username: "elenab", bib_number: 236, discipline: "run" }]);
  tabella("athlete_ratings", [{ user_id: "io", discipline: "run", rating: 312, league: "collina" }]);
  quandoRpc("event_registration", () => mia);
  quandoRpc("events_summary", []);
  quandoRpc("my_privacy", [{ public_profile: true, show_in_rankings: true, accept_followers: true, photo_consent: false }]);
  quandoRpc("my_details", [{ first_name: "Elena", last_name: "Bianchi", emergency_contact_name: null, emergency_contact_phone: null }]);
  quandoRpc("save_details", null);
  quandoRpc("set_photo_consent", null);
});
const pulsante = (name: string | RegExp) => screen.getByRole("button", { name }) as HTMLButtonElement;
const scrivi = (etichetta: string, valore: string) => fireEvent.change(screen.getByLabelText(etichetta), { target: { value: valore } });

describe("pagina gara · iscrizione a pagamento", () => {
  it("dal pulsante con il prezzo al posto tenuto con il link di pagamento, poi l'annullamento prima di pagare", async () => {
    quandoRpc("register_for_event", () => {
      mia = situazione({ status: "pending_payment", league: "collina", taken: 35, my_price_cents: 1000, payment_status: "pending", payment_url: "https://paga.example.com/night10k", emergency_name: "Marta Rossi", emergency_phone: "+39 333 1234567" });
      return "pending_payment";
    });
    quandoRpc("cancel_registration", () => { mia = situazione({ status: "cancelled_by_user" }); return "cancelled"; });
    quandoRpc("my_details", [{ first_name: "Elena", last_name: "Bianchi", emergency_contact_name: "Zia Carla", emergency_contact_phone: "049 123456" }]);
    mostraPagina(<Pagina />);

    // La pagina: il biglietto con il mio pettorale e la barra con il prezzo.
    fireEvent.click(await screen.findByRole("button", { name: nome(`Iscriviti · ${eur(1000)}`) }));
    expect(rotta.search).toEqual({ step: "signup" });

    // Il modulo: la mia lega (l'unica mia tra le partenze), il contatto di emergenza obbligatorio, le foto.
    expect(await screen.findByText("Collina · Rating 312")).toBeTruthy();
    // Il contatto dei Dati personali riempie i campi appena è stato letto; qui l'atleta lo cambia.
    await waitFor(() => expect((screen.getByLabelText("Nome") as HTMLInputElement).value).toBe("Zia Carla"));
    scrivi("Nome", "");
    expect(pulsante("Scrivi il nome del contatto di emergenza")).toBeDisabled();
    scrivi("Nome", " Marta Rossi ");
    scrivi("Telefono", "+39 333 1234567");
    fireEvent.click(screen.getByRole("checkbox", { name: /Accetto di comparire nelle foto e nei video della gara/ }));
    await accetto();
    fireEvent.click(pulsante("Vai al pagamento"));

    // Com'è andata: posto tenuto, e il link esterno per pagare.
    expect(await screen.findByText("Manca solo il pagamento")).toBeTruthy();
    expect(screen.getByRole("link", { name: nome(`Paga ${eur(1000)}`) }).getAttribute("href")).toBe("https://paga.example.com/night10k");
    expect(chiamate("register_for_event")).toEqual([{ _event_id: ID, _league: "collina", _emergency_name: "Marta Rossi", _emergency_phone: "+39 333 1234567", _use_free: false }]);
    // La scelta sulle foto è cambiata: si salva. Il contatto va anche nei Dati personali, senza toccare nome e cognome.
    expect(chiamate("set_photo_consent")).toEqual([{ _on: true }]);
    expect(chiamate("save_details")).toEqual([{ _first_name: "Elena", _last_name: "Bianchi", _emergency_name: "Marta Rossi", _emergency_phone: "+39 333 1234567" }]);

    // Di nuovo sulla pagina della gara: «Da pagare» sotto il titolo e «Paga ora» nella barra.
    fireEvent.click(pulsante("Vai all'evento"));
    expect(await screen.findByText("Da pagare")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Paga ora" }).getAttribute("href")).toBe("https://paga.example.com/night10k");

    fireEvent.click(pulsante("Annulla l'iscrizione"));
    expect(await screen.findByText("Non hai ancora pagato: il posto torna libero e non devi niente.")).toBeTruthy();
    fireEvent.click(pulsante("Annulla l'iscrizione"));
    expect(await screen.findByText("Iscrizione annullata.")).toBeTruthy();
    expect(chiamate("cancel_registration")).toEqual([{ _event_id: ID }]);
    // Il posto è tornato libero: ci si può iscrivere di nuovo.
    expect(await screen.findByRole("button", { name: nome(`Iscriviti · ${eur(1000)}`) })).not.toBeDisabled();
  });

  it("con una gara gratis da usare: interruttore acceso, niente pagamento, iscritto subito", async () => {
    mia = situazione({ free_credits: 1 });
    rotta.search = { step: "signup" };
    quandoRpc("my_details", [{ first_name: "Elena", last_name: "Bianchi", emergency_contact_name: "Marta Rossi", emergency_contact_phone: "333 1234567" }]);
    quandoRpc("register_for_event", () => { mia = situazione({ status: "confirmed", league: "collina", taken: 35, my_price_cents: 0 }); return "confirmed"; });
    mostraPagina(<Pagina />);

    fireEvent.click(await screen.findByRole("switch", { name: /Usa una gara gratis/ }));
    // Il contatto dei Dati personali riempie i campi appena è stato letto.
    await accetto();
    fireEvent.click(await screen.findByRole("button", { name: "Conferma l'iscrizione" }));
    expect(await screen.findByText("Sei dentro, elenab!")).toBeTruthy();
    expect(chiamate("register_for_event")).toEqual([{ _event_id: ID, _league: "collina", _emergency_name: "Marta Rossi", _emergency_phone: "333 1234567", _use_free: true }]);
    // Niente è cambiato: né le foto né il contatto vengono salvati di nuovo.
    expect(funzioniChiamate()).not.toContain("set_photo_consent");
    expect(funzioniChiamate()).not.toContain("save_details");
  });

  it("un rifiuto del database («non è la tua lega») resta sul modulo con la spiegazione", async () => {
    rotta.search = { step: "signup" };
    quandoRpc("my_details", [{ first_name: "Elena", last_name: "Bianchi", emergency_contact_name: "Marta Rossi", emergency_contact_phone: "333 1234567" }]);
    quandoRpc("register_for_event", erroreDb("not_your_league"));
    mostraPagina(<Pagina />);
    await accetto();
    fireEvent.click(await screen.findByRole("button", { name: "Vai al pagamento" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Puoi partire solo con la tua lega.");
    expect(screen.queryByText("Manca solo il pagamento")).toBeNull();
  });
});

describe("pagina gara · lista d'attesa e posto offerto", () => {
  it("gara piena: «Esaurito» con i numeri, ci si mette in lista e si vede il proprio posto in fila", async () => {
    mia = situazione({ taken: 60 });
    quandoRpc("events_summary", [{ event_id: ID, taken: 60, waiting: 4, opens_at: null, opens_at_all: null, closes_at: null }]);
    quandoRpc("my_details", [{ first_name: "Elena", last_name: "Bianchi", emergency_contact_name: "Marta Rossi", emergency_contact_phone: "333 1234567" }]);
    quandoRpc("register_for_event", () => { mia = situazione({ status: "waiting", league: "collina", taken: 60, waiting_position: 5 }); return "waiting"; });
    mostraPagina(<Pagina />);

    expect(await screen.findByText("Esaurito · 60 / 60 · 4 in lista d'attesa")).toBeTruthy();
    fireEvent.click(pulsante("Entra in lista d'attesa"));
    expect(await screen.findByText("Paghi solo se entri")).toBeTruthy();
    await accetto();
    fireEvent.click(await screen.findByRole("button", { name: "Entra in lista d'attesa" }));
    expect(await screen.findByText("Sei in lista d'attesa")).toBeTruthy();
    expect(chiamate("register_for_event")).toEqual([{ _event_id: ID, _league: "collina", _emergency_name: "Marta Rossi", _emergency_phone: "333 1234567", _use_free: false }]);

    fireEvent.click(pulsante("Vai all'evento"));
    // Sotto il titolo e nella barra.
    expect(await screen.findByText("Sei 5° in lista d'attesa")).toBeTruthy();
    expect(screen.getByText("Sei 5° in lista d'attesa. Ti avvisiamo se si libera un posto: paghi solo se entri.")).toBeTruthy();
    expect(pulsante("Esci dalla lista d'attesa")).not.toBeDisabled();
  });

  it("posto offerto: 12 ore per prenderlo; preso con il credito a metà prezzo e poi annullato con rimborso", async () => {
    mia = situazione({ status: "offered", league: "collina", taken: 60, offered_until: tra(12), half_credits: 1, emergency_name: "Marta Rossi", emergency_phone: "333 1234567" });
    quandoRpc("my_details", [{ first_name: "Elena", last_name: "Bianchi", emergency_contact_name: "Marta Rossi", emergency_contact_phone: "333 1234567" }]);
    quandoRpc("register_for_event", () => { mia = situazione({ status: "confirmed", league: "collina", taken: 60, my_price_cents: 500, payment_status: "paid" }); return "confirmed"; });
    quandoRpc("cancel_registration", () => { mia = situazione({ status: "cancelled_by_user", taken: 59 }); return "refund"; });
    mostraPagina(<Pagina />);

    expect(await screen.findByRole("heading", { name: "Si è liberato un posto" })).toBeTruthy();
    expect(screen.getByText("Posto offerto")).toBeTruthy();
    fireEvent.click(pulsante("Prendi il posto"));
    expect(await screen.findByText("Totale · metà prezzo")).toBeTruthy();
    await accetto();
    fireEvent.click(pulsante("Vai al pagamento"));
    expect(await screen.findByText("Sei dentro, elenab!")).toBeTruthy();
    fireEvent.click(pulsante("Vai all'evento"));

    // Iscritto: la barra non c'è (la lobby apre 24 ore prima), si annulla dal menu «…».
    expect(await screen.findByText("Ci sei, elenab!")).toBeTruthy();
    fireEvent.click(pulsante("Altre azioni"));
    fireEvent.click(await screen.findByRole("button", { name: /^Annulla l'iscrizione/ }));
    expect(await screen.findByText(new RegExp(`PEAQ ti rimborsa ${eur(500)}\\. Il posto torna libero\\.$`))).toBeTruthy();
    expect(screen.getByText("Il credito che hai usato torna disponibile.")).toBeTruthy();
    fireEvent.click(pulsante("Annulla l'iscrizione"));
    expect(await screen.findByText(`Iscrizione annullata. PEAQ ti rimborsa ${eur(500)}.`)).toBeTruthy();
    expect(chiamate("cancel_registration")).toEqual([{ _event_id: ID }]);
  });

  it("rinunciare al posto offerto lo passa al prossimo", async () => {
    mia = situazione({ status: "offered", league: "collina", taken: 60, offered_until: tra(6) });
    quandoRpc("cancel_registration", () => { mia = situazione({ status: "cancelled_by_user", taken: 60 }); return "cancelled"; });
    mostraPagina(<Pagina />);
    fireEvent.click(await screen.findByRole("button", { name: "Rinuncia al posto" }));
    fireEvent.click(await screen.findByRole("button", { name: "Rinuncio al posto" }));
    expect(await screen.findByText("Hai rinunciato al posto.")).toBeTruthy();
    expect(chiamate("cancel_registration")).toEqual([{ _event_id: ID }]);
  });
});

describe("pagina gara · conferma gratuita", () => {
  it("conferma con la propria lega, con il consenso alle foto, e poi annulla", async () => {
    let posto: { my_status: string | null; my_league: string | null; taken: number } = { my_status: null, my_league: null, taken: 12 };
    tabella("events", [rigaGara({ signup_mode: "choose_league", price_cents: 0, capacity: 40, event_waves: [{ number: 1, leagues: ["valle"], starts_at: null }, { number: 2, leagues: ["collina"], starts_at: null }, { number: 3, leagues: ["passo"], starts_at: null }] })]);
    quandoRpc("event_signup", () => [posto]);
    quandoRpc("confirm_presence", () => { posto = { my_status: "confirmed", my_league: "collina", taken: 13 }; return null; });
    quandoRpc("cancel_presence", () => { posto = { my_status: "cancelled_by_user", my_league: null, taken: 12 }; return null; });
    mostraPagina(<Pagina />);

    fireEvent.click(await screen.findByRole("checkbox", { name: /Accetto di comparire nelle foto e nei video della gara/ }));
    await accetto();
    fireEvent.click(pulsante("Conferma la presenza"));
    expect(await screen.findByText("Ci sei, elenab!")).toBeTruthy();
    expect(screen.getByText("Parti con Collina")).toBeTruthy();
    expect(chiamate("confirm_presence")).toEqual([{ _event_id: ID, _league: "collina" }]);
    expect(chiamate("set_photo_consent")).toEqual([{ _on: true }]);

    fireEvent.click(await screen.findByRole("button", { name: "Annulla la presenza" }));
    fireEvent.click(await screen.findByRole("button", { name: "Sì, annulla la presenza" }));
    await waitFor(() => expect(chiamate("cancel_presence")).toEqual([{ _event_id: ID }]));
    expect(await screen.findByRole("button", { name: "Conferma la presenza" })).not.toBeDisabled();
  });

  it("posti finiti mentre confermo: l'errore del database diventa «I posti sono finiti.»", async () => {
    tabella("events", [rigaGara({ signup_mode: "choose_league", price_cents: 0, capacity: 40, event_waves: [{ number: 1, leagues: ["collina"], starts_at: null }] })]);
    quandoRpc("event_signup", [{ my_status: null, my_league: null, taken: 39 }]);
    quandoRpc("confirm_presence", erroreDb("full"));
    mostraPagina(<Pagina />);
    await accetto();
    fireEvent.click(await screen.findByRole("button", { name: "Conferma la presenza" }));
    expect((await screen.findByRole("alert")).textContent).toBe("I posti sono finiti.");
  });

  it("una gara che non esiste più lo dice, con la strada per tornare agli eventi", async () => {
    tabella("events", []);
    mostraPagina(<Pagina />);
    expect(await screen.findByText("Questa gara non esiste più.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Torna agli eventi" })).toBeTruthy();
  });
});
