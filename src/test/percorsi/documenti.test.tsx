import type { ComponentType } from "react";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MembershipRequests } from "@/components/admin/MembershipRequests";
import { DocumentsForm } from "@/components/app/Documents";
import { UnitsScreen } from "@/components/app/Settings";
import type { DocumentRow } from "@/lib/app/athlete";
import { resetUnitsCache } from "@/lib/app/units";
import { Route as RottaControlli } from "@/routes/_authenticated/admin.documents";
import { Route as RottaDocumenti } from "@/routes/_authenticated/app.documents";
import { Route as RottaImpostazioni } from "@/routes/_authenticated/app.settings";
import { mostraPagina } from "@/test/aiuti";
import { azzeraDb, chiamate, erroreDb, funzioniChiamate, quandoRpc, scritture, tabella } from "@/test/dbFinto";
import { azzeraRotta, rotta } from "@/test/routerFinto";

vi.mock("@/integrations/supabase/client", async () => ({ supabase: (await import("@/test/dbFinto")).supabase }));
vi.mock("@tanstack/react-router", async (vero) => (await import("@/test/routerFinto")).routerFinto(await vero()));

/**
 * Impostazioni › Documenti (Figma C3 «Certificato medico», «N · B4 – Membership», «N · B4 – Tessera PEAQ»), la scheda
 * della registrazione (A9c), Impostazioni › Unità (B4.7) e le richieste della tessera nel pannello, sul database finto.
 */
const Documenti = RottaDocumenti.options.component as ComponentType, Impostazioni = RottaImpostazioni.options.component as ComponentType;
const PaginaControlli = RottaControlli.options.component as ComponentType;
const pulsante = (name: string | RegExp) => screen.getByRole("button", { name }) as HTMLButtonElement;
const casella = (name: RegExp) => screen.getByRole("checkbox", { name }) as HTMLInputElement;
const documento = (over: Partial<DocumentRow>) => ({ user_id: "io", doc_type: "medical_certificate", organization: null, card_number: null, expires_on: null, storage_path: null,
  status: "pending", review_note: null, created_at: "2026-11-02T10:00:00Z", ...over });
const richiesta = (over: Record<string, unknown> = {}) => ({ id: "r1", user_id: "io", status: "received", full_name: "Ada Provetta", created_at: "2026-11-09T10:00:00Z", handled_at: null, card_number: null, reject_reason: null, ...over });
const scrivi = (id: string, valore: string) => fireEvent.change(document.getElementById(id)!, { target: { value: valore } });

beforeEach(() => {
  azzeraDb(); azzeraRotta();
  tabella("athlete_profiles", [{ user_id: "io", username: "adab", bib_number: 236, discipline: "both" }]);
  tabella("user_roles", []);
  tabella("membership_requests", []);
});
afterEach(() => { localStorage.clear(); resetUnitsCache(); });

describe("documenti · certificato medico, uno per sport", () => {
  it("atletica approvata, ciclismo da caricare: il nuovo certificato dice per quale sport vale", async () => {
    tabella("athlete_documents", [documento({ id: "m1", status: "approved", expires_on: "2099-03-14", sport: "run" })]);
    azzeraRotta({ search: { doc: "medical" } });
    mostraPagina(<Documenti />);
    const atletica = (await screen.findByText("Certificato agonistico · Atletica")).closest("section")!;
    expect(within(atletica).getByRole("heading").textContent).toBe("Valido fino al 14 mar 2099");
    expect(atletica.textContent).toContain("Approvato");
    // Il verde di Figma sul suo fondo chiaro arriva a 4,4:1: il testo usa il verde più scuro (6,2:1).
    expect(within(atletica).getByText("Approvato").className).toContain("text-success-ink");
    expect(within(atletica).getByRole("button", { name: /Sostituisci certificato/ })).toBeTruthy();
    const ciclismo = screen.getByText("Certificato agonistico · Ciclismo").closest("section")!;
    expect(within(ciclismo).getByRole("heading").textContent).toBe("Da caricare");
    // Per quali gare serve lo decide UISP (docs/06): «alcune gare», e la nota delle gare amichevoli anche qui.
    expect(ciclismo.textContent).toContain("Lo chiedono alcune gare di bici");
    expect(screen.getByText(/Per le gare amichevoli e di prova non serve niente di tutto questo/)).toBeTruthy();
    expect(screen.queryByText(/gare con rating/)).toBeNull();

    fireEvent.click(within(ciclismo).getByRole("button", { name: /Carica il certificato/ }));
    expect(pulsante("Scegli un file")).toBeDisabled();
    // Un solo comando per il file: il pulsante con il suo nome; il campo nascosto non si raggiunge con Tab.
    expect(pulsante("Carica file (PDF o immagine, max 10 MB)")).toBeTruthy();
    expect(document.getElementById("file-bike")!.tabIndex).toBe(-1);
    fireEvent.change(document.getElementById("file-bike")!, { target: { files: [new File(["x"], "certificato.pdf", { type: "application/pdf" })] } });
    expect(pulsante("Scrivi fino a quando vale")).toBeDisabled();
    scrivi("exp-bike", "2027-10-20");
    // Il consenso non è mai già spuntato.
    expect(casella(/dati di salute/).checked).toBe(false);
    expect(pulsante("Spunta il consenso per aggiungere")).toBeDisabled();
    fireEvent.click(casella(/dati di salute/));
    fireEvent.click(pulsante("Carica"));
    await waitFor(() => expect(scritture("athlete_documents")).toHaveLength(1));
    expect(scritture("athlete_documents")[0]!.valori).toMatchObject({ user_id: "io", doc_type: "medical_certificate", sport: "bike", expires_on: "2027-10-20" });
  });

  it("senza scadenza (dal sito vecchio): «Da caricare di nuovo», non vale più; così anche la tessera (P80, deciso il 9 dicembre)", async () => {
    tabella("athlete_documents", [documento({ id: "m1", status: "approved", expires_on: null, sport: "run" }), documento({ id: "m2", status: "pending", expires_on: null, sport: "bike" })]);
    azzeraRotta({ search: { doc: "medical" } });
    const { unmount } = mostraPagina(<Documenti />);
    const atletica = (await screen.findByText("Certificato agonistico · Atletica")).closest("section")!;
    expect(within(atletica).getByRole("heading").textContent).toBe("Da caricare di nuovo");
    expect(atletica.textContent).toContain("Manca la scadenza");
    expect(atletica.textContent).toContain("Manca la data di scadenza, che ora serve: caricalo di nuovo con la data.");
    expect(atletica.textContent).not.toContain("Approvato");
    expect(atletica.className).toContain("border-destructive");
    expect(within(atletica).getByRole("button", { name: /Carica un nuovo certificato/ })).toBeTruthy();
    // Anche uno ancora da controllare: il pannello non lo può approvare senza la data.
    const ciclismo = screen.getByText("Certificato agonistico · Ciclismo").closest("section")!;
    expect(within(ciclismo).getByRole("heading").textContent).toBe("Da caricare di nuovo");
    expect(ciclismo.textContent).not.toContain("In verifica");
    unmount();

    tabella("athlete_documents", [documento({ id: "t1", doc_type: "membership_card", organization: "UISP", card_number: "260114582", expires_on: null, status: "approved" })]);
    azzeraRotta({ search: { doc: "card" } });
    const { unmount: chiudi } = mostraPagina(<Documenti />);
    const tessera = (await screen.findByText("Tessera · UISP")).closest("section")!;
    expect(within(tessera).getByRole("heading").textContent).toBe("Da caricare di nuovo");
    expect(tessera.textContent).not.toContain("Attiva");
    expect(screen.getByText("Manca la data di scadenza, che ora serve: carica di nuovo la tessera con la data, oppure falla con PEAQ.")).toBeTruthy();
    expect(pulsante("Carica la nuova tessera")).toBeTruthy();
    expect(await screen.findByRole("button", { name: /Falla con PEAQ/ })).toBeTruthy();
    chiudi();

    // Nelle Impostazioni la riga non dice «Approvato».
    tabella("athlete_documents", [documento({ id: "m1", status: "approved", expires_on: null, sport: "run" })]);
    mostraPagina(<Impostazioni />);
    expect(await screen.findAllByText("Da caricare di nuovo")).not.toHaveLength(0);
    expect(screen.queryByText("Approvato")).toBeNull();
  });

  it("la tessera di un altro ente chiede la scadenza, come il certificato (P80)", async () => {
    azzeraRotta({ search: { doc: "card" } });
    mostraPagina(<Documenti />);
    fireEvent.click(await screen.findByRole("button", { name: /Hai già una tessera di un altro ente\? Aggiungila/ }));
    fireEvent.click(document.getElementById("org")!);
    fireEvent.click(await screen.findByRole("option", { name: "UISP" }));
    scrivi("card", "260114582");
    expect(pulsante("Scrivi fino a quando vale")).toBeDisabled();
    scrivi("card-exp", "2027-08-31");
    expect(pulsante("Spunta il consenso per aggiungere")).toBeDisabled();
    fireEvent.click(casella(/./));
    fireEvent.click(pulsante("Aggiungi"));
    await waitFor(() => expect(scritture("athlete_documents")).toHaveLength(1));
    expect(scritture("athlete_documents")[0]!.valori).toMatchObject({ doc_type: "membership_card", organization: "UISP", card_number: "260114582", expires_on: "2027-08-31" });
  });

  it("scaduto o rifiutato: bordo rosso, il motivo e «Carica un nuovo certificato»", async () => {
    tabella("athlete_documents", [
      documento({ id: "m1", status: "approved", expires_on: "2026-10-14", sport: "run" }),
      documento({ id: "m2", status: "rejected", sport: "bike", review_note: "foto non leggibile" }),
    ]);
    azzeraRotta({ search: { doc: "medical" } });
    mostraPagina(<Documenti />);
    const atletica = (await screen.findByText("Certificato agonistico · Atletica")).closest("section")!;
    expect(within(atletica).getByRole("heading").textContent).toBe("Scaduto il 14 ott 2026");
    expect(atletica.className).toContain("border-destructive");
    const ciclismo = screen.getByText("Certificato agonistico · Ciclismo").closest("section")!;
    expect(within(ciclismo).getByRole("heading").textContent).toBe("Da caricare di nuovo");
    expect(ciclismo.textContent).toContain("Motivo: foto non leggibile");
    expect(within(ciclismo).getByRole("button", { name: /Carica un nuovo certificato/ })).toBeTruthy();
  });
});

describe("documenti · tessera", () => {
  it("senza tessera: «Falla con PEAQ» apre la richiesta, «Aggiungila» il modulo per un altro ente", async () => {
    azzeraRotta({ search: { doc: "card" } });
    mostraPagina(<Documenti />);
    expect(await screen.findByText("Alcune gare richiedono la tessera annuale di un ente sportivo. Per le amichevoli non serve.")).toBeTruthy();
    expect(screen.getByText(/Per le gare amichevoli e di prova non serve niente di tutto questo/)).toBeTruthy();
    fireEvent.click(await screen.findByRole("button", { name: /Hai già una tessera di un altro ente\? Aggiungila/ }));
    expect(pulsante("Scegli l'ente e scrivi il numero")).toBeDisabled();
    fireEvent.click(pulsante(/Falla con PEAQ.*Richiedila/));
    expect(rotta.navigazioni).toEqual([{ to: "/app/documents", search: { doc: "peaq" } }]);
  });

  it("tessera attiva: ente, scadenza, numero e «Sostituisci tessera»; scaduta: «Carica la nuova tessera» oppure PEAQ", async () => {
    tabella("athlete_documents", [documento({ id: "t1", doc_type: "membership_card", organization: "UISP", card_number: "260114582", expires_on: "2099-08-31", status: "approved" })]);
    azzeraRotta({ search: { doc: "card" } });
    const { unmount } = mostraPagina(<Documenti />);
    const tessera = (await screen.findByText("Tessera · UISP")).closest("section")!;
    expect(within(tessera).getByRole("heading").textContent).toBe("Valida fino al 31 ago 2099");
    expect(tessera.textContent).toContain("Attiva");
    expect(tessera.textContent).toContain("Tessera n. 260114582 · aggiunta il 2 nov");
    fireEvent.click(pulsante("Sostituisci tessera"));
    expect(document.getElementById("card")).toBeTruthy();
    unmount();

    tabella("athlete_documents", [documento({ id: "t1", doc_type: "membership_card", organization: "UISP", card_number: "260114582", expires_on: "2026-08-31", status: "approved" })]);
    mostraPagina(<Documenti />);
    expect((await screen.findByText("Tessera · UISP")).closest("section")!.querySelector("h2")!.textContent).toBe("Scaduta il 31 ago 2026");
    expect(pulsante("Carica la nuova tessera")).toBeTruthy();
    expect(await screen.findByRole("button", { name: /Falla con PEAQ/ })).toBeTruthy();
  });

  it("richiesta in attesa: si vede e si può ritirare, dopo una conferma", async () => {
    tabella("membership_requests", [richiesta()]);
    quandoRpc("withdraw_membership_request", null);
    azzeraRotta({ search: { doc: "card" } });
    mostraPagina(<Documenti />);
    const carta = (await screen.findByText("Richiesta ricevuta")).closest("section")!;
    expect(carta.textContent).toContain("Tessera · PEAQ");
    expect(carta.textContent).toContain("In attesa");
    expect(carta.textContent).toContain("Richiesta il 9 nov 2026");
    // Con una richiesta aperta non si offre di chiederne un'altra.
    expect(screen.queryByRole("button", { name: /Falla con PEAQ/ })).toBeNull();
    fireEvent.click(within(carta).getByRole("button", { name: "Ritira la richiesta" }));
    expect(await screen.findByText("Ritirare la richiesta? I dati che hai mandato vengono cancellati.")).toBeTruthy();
    expect(funzioniChiamate()).toEqual([]);
    fireEvent.click(pulsante("Ritira"));
    await waitFor(() => expect(funzioniChiamate()).toContain("withdraw_membership_request"));
  });

  it("richiesta rifiutata: il motivo, e si può chiedere di nuovo", async () => {
    tabella("membership_requests", [richiesta({ status: "rejected", reject_reason: "Il codice fiscale non corrisponde.", handled_at: "2026-11-10T10:00:00Z" })]);
    azzeraRotta({ search: { doc: "card" } });
    mostraPagina(<Documenti />);
    const carta = (await screen.findByText("Richiesta non accettata")).closest("section")!;
    expect(carta.textContent).toContain("Motivo: Il codice fiscale non corrisponde.");
    expect(await screen.findByRole("button", { name: /Falla con PEAQ.*Richiedila di nuovo/ })).toBeTruthy();
  });
});

describe("documenti · richiesta della tessera PEAQ", () => {
  beforeEach(() => {
    quandoRpc("my_details", [{ first_name: "Ada", last_name: "Provetta", emergency_contact_name: null, emergency_contact_phone: null }]);
    tabella("athlete_private", [{ user_id: "io", date_of_birth: "1990-05-14" }]);
    azzeraRotta({ search: { doc: "peaq" } });
  });

  it("dati (nome dai dati personali, nascita dal profilo), due consensi mai già spuntati, richiesta ricevuta", async () => {
    quandoRpc("request_membership", "r-nuova");
    mostraPagina(<Documenti />);
    expect(await screen.findByText(/Passo 1 di 2/)).toBeTruthy();
    expect((document.getElementById("m-name") as HTMLInputElement).value).toBe("Ada Provetta");
    expect((document.getElementById("m-dob") as HTMLInputElement).value).toBe("14 mag 1990");
    expect((document.getElementById("m-dob") as HTMLInputElement).readOnly).toBe(true);
    expect(pulsante("Scrivi il luogo di nascita")).toBeDisabled();
    scrivi("m-place", "Padova");
    scrivi("m-cf", "rssmra80a01h50");
    expect(pulsante("Scrivi il codice fiscale")).toBeDisabled();
    scrivi("m-cf", "rssmra 80a01 h501u");
    scrivi("m-addr", "Via Roma 1, 35100 Padova");
    fireEvent.click(pulsante("Avanti"));

    expect(await screen.findByText("Passo 2 di 2 · Controlla e conferma.")).toBeTruthy();
    expect(casella(/statuto/).checked).toBe(false);
    expect(casella(/informativa sulla privacy/).checked).toBe(false);
    expect(pulsante("Spunta le due caselle")).toBeDisabled();
    fireEvent.click(casella(/statuto/));
    expect(pulsante("Spunta le due caselle")).toBeDisabled();
    fireEvent.click(casella(/informativa sulla privacy/));
    fireEvent.click(pulsante("Richiedi la tessera"));

    expect(await screen.findByText("Richiesta ricevuta")).toBeTruthy();
    expect(chiamate("request_membership")).toEqual([{ _full_name: "Ada Provetta", _birth_place: "Padova", _tax_code: "RSSMRA80A01H501U", _address: "Via Roma 1, 35100 Padova", _terms: true, _privacy: true }]);
    fireEvent.click(pulsante("Fatto"));
    expect(rotta.navigazioni.at(-1)).toEqual({ to: "/app/documents", search: { doc: "card" } });
  });

  it("se il database rifiuta lo dice con parole sue; senza data di nascita non si va avanti", async () => {
    quandoRpc("request_membership", erroreDb("already_active"));
    const { unmount } = mostraPagina(<Documenti />);
    await screen.findByText(/Passo 1 di 2/);
    scrivi("m-place", "Padova"); scrivi("m-cf", "RSSMRA80A01H501U"); scrivi("m-addr", "Via Roma 1, 35100 Padova");
    fireEvent.click(pulsante("Avanti"));
    fireEvent.click(await screen.findByRole("checkbox", { name: /statuto/ }));
    fireEvent.click(casella(/informativa sulla privacy/));
    fireEvent.click(pulsante("Richiedi la tessera"));
    expect((await screen.findByRole("alert")).textContent).toBe("Hai già una tessera PEAQ valida.");
    unmount();

    tabella("athlete_private", []);
    mostraPagina(<Documenti />);
    expect(await screen.findByText("Manca la data di nascita: aggiungila in Dati personali.")).toBeTruthy();
    scrivi("m-place", "Padova"); scrivi("m-cf", "RSSMRA80A01H501U"); scrivi("m-addr", "Via Roma 1, 35100 Padova");
    expect(pulsante("Manca la data di nascita")).toBeDisabled();
  });

  it("con una richiesta già aperta la pagina mostra subito «Richiesta ricevuta»", async () => {
    tabella("membership_requests", [richiesta()]);
    mostraPagina(<Documenti />);
    expect(await screen.findByText("Richiesta ricevuta")).toBeTruthy();
    expect(screen.queryByText(/Passo 1 di 2/)).toBeNull();
  });
});

describe("registrazione · documenti (A9c)", () => {
  it("le due schede dicono a che punto sei; la tessera PEAQ si chiede lì, senza lasciare la registrazione", async () => {
    tabella("athlete_private", [{ user_id: "io", date_of_birth: "1990-05-14" }]);
    quandoRpc("my_details", []);
    mostraPagina(<DocumentsForm userId="io" compact initial={[documento({ id: "m1", status: "approved", expires_on: "2099-03-14", sport: "run" }) as DocumentRow]} />);
    const medico = await screen.findByRole("button", { name: /Certificato medico/ });
    expect(medico.textContent).toBe("Certificato medicoCorsa: fino al 14 mar 2099 · Bici: da caricareCaricato");
    const tessera = pulsante(/Tessera sportiva/);
    expect(tessera.textContent).toContain("FIDAL, FCI, UISP, CSI o Runcard");
    fireEvent.click(tessera);
    fireEvent.click(await screen.findByRole("button", { name: /Falla con PEAQ/ }));
    expect(await screen.findByText(/Passo 1 di 2/)).toBeTruthy();
    fireEvent.click(pulsante("Annulla"));
    expect(await screen.findByRole("button", { name: /Falla con PEAQ/ })).toBeTruthy();
  });

  it("con la richiesta inviata la scheda della tessera dice «Richiesta»", async () => {
    tabella("membership_requests", [richiesta()]);
    mostraPagina(<DocumentsForm userId="io" compact initial={[]} />);
    await waitFor(() => expect(pulsante(/Tessera sportiva/).textContent).toBe("Tessera sportivaTessera PEAQRichiesta"));
  });
});

describe("impostazioni · unità e righe dei documenti", () => {
  it("le righe portano alle pagine dei documenti e alle unità", async () => {
    tabella("athlete_documents", [documento({ id: "m1", status: "approved", expires_on: "2099-03-14", sport: "bike" })]);
    mostraPagina(<Impostazioni />);
    expect((await screen.findByRole("link", { name: /Certificato medico.*Valido fino al 14 mar 2099/ })).getAttribute("href")).toBe("/app/documents");
    expect(screen.getByRole("link", { name: /Tessera.*Non aggiunta/ }).getAttribute("href")).toBe("/app/documents");
    expect(screen.getByRole("link", { name: /Unità.*km · kg/ }).getAttribute("href")).toBe("/app/units");
  });

  it("una tessera valida dice «Valida fino al», al femminile (il certificato «Valido»)", async () => {
    tabella("athlete_documents", [documento({ id: "t1", doc_type: "membership_card", organization: "UISP", expires_on: "2099-08-31", status: "approved" })]);
    mostraPagina(<Impostazioni />);
    expect(await screen.findByRole("link", { name: /Tessera.*Valida fino al 31 ago 2099/ })).toBeTruthy();
  });

  it("si sceglie miglia o libbre con un tocco; la scelta resta nel browser", () => {
    mostraPagina(<UnitsScreen />);
    const radio = (name: string) => screen.getByRole("radio", { name });
    expect(radio("Chilometri (km)").getAttribute("aria-checked")).toBe("true");
    fireEvent.click(radio("Miglia (mi)"));
    expect(radio("Miglia (mi)").getAttribute("aria-checked")).toBe("true");
    expect(radio("Chilogrammi (kg)").getAttribute("aria-checked")).toBe("true");
    fireEvent.click(radio("Libbre (lb)"));
    expect(localStorage.getItem("peaq-units")).toBe("mi-lb");
  });
});

describe("pannello · richieste della tessera PEAQ", () => {
  const riga = { id: "r1", user_id: "io", username: "adab", email: "ada@example.com", full_name: "Ada Provetta", date_of_birth: "1990-05-14", birth_place: "Padova",
    tax_code: "RSSMRA80A01H501U", address: "Via Roma 1, 35100 Padova", status: "received", card_number: null, reject_reason: null, created_at: "2026-11-09T10:00:00Z", handled_at: null, handled_by_username: null };

  it("«Segna fatta» chiede il numero (la scadenza è facoltativa); «Rifiuta» il motivo", async () => {
    quandoRpc("admin_list_membership_requests", [riga]);
    quandoRpc("admin_handle_membership_request", null);
    mostraPagina(<MembershipRequests />);
    expect(await screen.findByText("RSSMRA80A01H501U")).toBeTruthy();
    expect(screen.getByText("Nato/a il 14 mag 1990 a Padova")).toBeTruthy();
    expect(chiamate("admin_list_membership_requests")).toEqual([{ _status: "received" }]);

    fireEvent.click(pulsante("Segna fatta"));
    expect(await screen.findByRole("button", { name: "Scrivi il numero di tessera" })).toBeDisabled();
    scrivi("mr-number", " PQ-0001 ");
    fireEvent.click(pulsante("Salva"));
    await waitFor(() => expect(chiamate("admin_handle_membership_request")).toEqual([{ _id: "r1", _status: "done", _card_number: "PQ-0001", _expires_on: null, _reason: null }]));

    fireEvent.click(await screen.findByRole("button", { name: "Rifiuta" }));
    expect(await screen.findByRole("button", { name: "Scrivi il motivo" })).toBeDisabled();
    scrivi("mr-reason", "Il codice fiscale non corrisponde.");
    fireEvent.click(pulsante("Salva"));
    await waitFor(() => expect(chiamate("admin_handle_membership_request")).toHaveLength(2));
    expect(chiamate("admin_handle_membership_request")[1]).toEqual({ _id: "r1", _status: "rejected", _card_number: null, _expires_on: null, _reason: "Il codice fiscale non corrisponde." });
  });

  it("prima dello script 28 dice che le richieste arrivano dopo, senza errore", async () => {
    mostraPagina(<MembershipRequests />);
    expect(await screen.findByText("Le richieste della tessera arrivano dopo lo script 28 del database.")).toBeTruthy();
  });
});

describe("pannello · Controlli: un documento senza scadenza non si approva (P80, deciso il 9 dicembre)", () => {
  const doc = (over: Record<string, unknown>) => ({ id: "d1", user_id: "io", username: "adab", email: "ada@example.com", doc_type: "medical_certificate", organization: null,
    card_number: null, expires_on: "2027-03-14", storage_path: "io/certificato.pdf", status: "pending", review_note: null, reviewed_at: null, created_at: "2026-11-02T10:00:00Z", ...over });

  it("con la scadenza si approva; senza, il pulsante spento dice cosa manca e resta «Rifiuta»", async () => {
    quandoRpc("admin_list_documents", [doc({}), doc({ id: "d2", username: "marcot", doc_type: "membership_card", organization: "UISP", card_number: "260114582", expires_on: null }),
      doc({ id: "d3", username: "giuliar", status: "approved", expires_on: null })]);
    quandoRpc("review_document", null);
    quandoRpc("admin_list_membership_requests", []);
    quandoRpc("admin_documents_to_delete", []);
    mostraPagina(<PaginaControlli />);
    const riga = async (nome: string) => within((await screen.findByText(`@${nome}`)).closest("tr")!);
    expect((await riga("adab")).getByRole("button", { name: "Approva" })).not.toBeDisabled();
    const senza = await riga("marcot");
    expect(senza.getByRole("button", { name: "Manca la scadenza" })).toBeDisabled();
    expect(senza.queryByRole("button", { name: "Approva" })).toBeNull();
    expect(senza.getByText("Senza scadenza: nell'app l'atleta lo deve caricare di nuovo")).toBeTruthy();
    expect(senza.getByRole("button", { name: "Rifiuta" })).toBeTruthy();
    // Già approvato dal pannello vecchio: il pannello lo dice, e si può rifiutare.
    const vecchio = await riga("giuliar");
    expect(vecchio.getByText("Senza scadenza: nell'app l'atleta lo deve caricare di nuovo")).toBeTruthy();
    fireEvent.click(vecchio.getByRole("button", { name: "Rifiuta" }));
    await waitFor(() => expect(chiamate("review_document")).toEqual([{ _id: "d3", _status: "rejected" }]));
  });
});
