import type { ComponentType } from "react";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ClubWebPage } from "@/components/app/ClubWeb";
import { adminClubs } from "@/lib/admin/clubs";
import { changeClubCover, resetClubLogos, resizeCover } from "@/lib/app/clubLogos";
import { cleanClubDescription, clubLinkLabel, normalizeClubLink, toClubDetail } from "@/lib/app/clubs";
import { toClubEvents } from "@/lib/app/outings";
import { Route as RottaClub } from "@/routes/_authenticated/app.clubs_.$clubId";
import { Route as RottaModifica } from "@/routes/_authenticated/app.clubs_.$clubId_.edit";
import { Route as RottaNuovo } from "@/routes/_authenticated/app.clubs_.new";
import { mostraPagina } from "@/test/aiuti";
import { azzeraDb, chiamate, erroreDb, fileRimossi, quandoRpc, supabase as dbFinto, tabella } from "@/test/dbFinto";
import { azzeraRotta } from "@/test/routerFinto";

vi.mock("@/integrations/supabase/client", async () => ({ supabase: (await import("@/test/dbFinto")).supabase }));
vi.mock("@tanstack/react-router", async (vero) => (await import("@/test/routerFinto")).routerFinto(await vero()));

/**
 * Identità del club (docs/sql/52): descrizione breve, sito web e immagine di copertina, nel modulo, sulla pagina del club,
 * sulla pagina web pubblica e nel pannello. Regole: la descrizione sta sotto il nome, il nome mai sopra la foto; sul web
 * mai il gruppo WhatsApp né i membri; prima dello script 52 tutto resta com'è, senza errori.
 */
const Club = RottaClub.options.component as ComponentType, Nuovo = RottaNuovo.options.component as ComponentType, Modifica = RottaModifica.options.component as ComponentType;
const pulsante = (name: string | RegExp) => screen.getByRole("button", { name }) as HTMLButtonElement;
const campo = async (id: string) => waitFor(() => { const el = document.getElementById(id); if (!el) throw new Error(`manca ${id}`); return el as HTMLInputElement; });
/** La scheda di un club come la dà il database prima dello script 52: senza le chiavi nuove. */
const schedaVecchia = (over: Record<string, unknown> = {}) => ({
  id: "k1", name: "Whyrun Milano", slug: "whyrun-milano", color: "green", sport: "run", entry_mode: "open", status: "active", city_id: "it-milano", city: "Milano", discipline: "run", my_role: "captain",
  members: 18, best: 3066, finishes: 14, score: 3206, rank: 3, ranked_clubs: 24, min_members: 3, finish_points: 10, best_ratings: 5, above: null, my_place: 2,
  board_open: true, invite_code: "abcdef0123", pending_requests: 0, whatsapp_url: "https://chat.whatsapp.com/gruppo", instagram_url: "https://instagram.com/whyrunmilano", strava_url: null, ...over,
});
const scheda = (over: Record<string, unknown> = {}) => schedaVecchia({ description: "Corriamo il giovedì sui Navigli.", website_url: "https://www.whyrun.it", cover_path: "k1/cover-abc.webp", ...over });

beforeEach(() => {
  azzeraDb(); azzeraRotta({ params: { clubId: "k1" } }); resetClubLogos();
  tabella("athlete_profiles", [{ user_id: "io", username: "elenab", discipline: "run", city_id: "it-milano" }]);
  tabella("cities", [{ id: "it-milano", name: "Milano", region: "Lombardia", country_code: "IT" }]);
  quandoRpc("my_club", [{ club_id: "k1", name: "Whyrun Milano", slug: "whyrun-milano", color: "green", sport: "run", role: "captain", status: "active", members: 18 }]);
  quandoRpc("club_member_ranking", []); quandoRpc("club_board", []); quandoRpc("club_logos", []);
});

describe("identità · sito web e descrizione (regole)", () => {
  it("il sito: solo https, si può scrivere senza «https://»; niente indirizzi strani", () => {
    expect(normalizeClubLink("website", "www.whyrun.it")).toEqual({ url: "https://www.whyrun.it", ok: true });
    expect(normalizeClubLink("website", "http://whyrun.it/chi-siamo?x=1#su")).toEqual({ url: "https://whyrun.it/chi-siamo", ok: true });
    expect(normalizeClubLink("website", "  ")).toEqual({ url: null, ok: true });
    for (const no of ["whyrun", "peaqrace.com@evil.example", "192.168.1.1/x", "whyrun.it:8080", "javascript:alert(1)", "ftp://whyrun.it", `whyrun.it/${"a".repeat(200)}`, "why run.it"])
      expect(normalizeClubLink("website", no), no).toEqual({ url: null, ok: false });
    // Riaprendo il modulo l'indirizzo salvato torna com'era, «www.» compreso.
    expect(normalizeClubLink("website", clubLinkLabel("website", "https://www.whyrun.it/")).url).toBe("https://www.whyrun.it");
  });
  it("la descrizione si salva su una riga, vuota = nessuna", () => {
    expect(cleanClubDescription("  Corriamo   il giovedì\n\nsui Navigli. ")).toBe("Corriamo il giovedì sui Navigli.");
    expect(cleanClubDescription(" \n ")).toBeNull();
  });
  it("la scheda di prima dello script 52 si legge lo stesso, senza identità", () => {
    const prima = toClubDetail(schedaVecchia()), dopo = toClubDetail(scheda({ description: null }));
    expect([prima.identityReady, prima.description, prima.websiteUrl, prima.coverPath]).toEqual([false, null, null, null]);
    expect([dopo.identityReady, dopo.description, dopo.websiteUrl, dopo.coverPath]).toEqual([true, null, "https://www.whyrun.it", "k1/cover-abc.webp"]);
  });
  it("gli eventi di chi non è membro arrivano senza ritrovo e senza numero", () => {
    const e = toClubEvents({ member: false, upcoming: [{ id: "o1", title: "Giro", starts_at: "2031-01-01T10:00:00Z", meeting_point: null, details: null, sport: "bike", route_url: null, status: "scheduled", going: null, me_going: false, can_manage: false }], past: null });
    expect(e).toEqual({ member: false, past: [], upcoming: [{ id: "o1", title: "Giro", startsAt: "2031-01-01T10:00:00Z", meetingPoint: null, details: null, sport: "bike", routeUrl: null, status: "scheduled", going: null, meGoing: false, canManage: false }] });
  });
});

describe("identità · pagina del club", () => {
  it("copertina in cima con il suo testo alternativo, nome e descrizione sotto, e la quarta pillola «Sito web»", async () => {
    quandoRpc("club_detail", scheda());
    mostraPagina(<Club />);
    const foto = await screen.findByRole("img", { name: "Immagine di copertina di Whyrun Milano" });
    expect(foto.getAttribute("src")).toContain("k1/cover-abc.webp");
    // Il nome non è scritto sopra la foto: viene dopo, nel blocco con il colore del club.
    const nome = screen.getByRole("heading", { name: "Whyrun Milano" });
    expect(foto.compareDocumentPosition(nome) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(foto.contains(nome)).toBe(false);
    const descrizione = screen.getByText("Corriamo il giovedì sui Navigli.");
    expect(nome.compareDocumentPosition(descrizione) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const pillole = ["WhatsApp", "Instagram", "Sito web"].map((n) => screen.getByRole("link", { name: n }));
    expect(pillole[2]!.getAttribute("href")).toBe("https://www.whyrun.it");
    expect(pillole[2]!.getAttribute("rel")).toBe("noopener noreferrer");
    expect(pillole[2]!.className).toContain("min-h-tap");
  });
  it("senza copertina, descrizione e sito (o prima dello script 52) la pagina è quella di oggi", async () => {
    quandoRpc("club_detail", schedaVecchia());
    mostraPagina(<Club />);
    expect(await screen.findByRole("heading", { name: "Whyrun Milano" })).toBeTruthy();
    expect(screen.queryByRole("img")).toBeNull();
    expect(screen.queryByRole("link", { name: "Sito web" })).toBeNull();
    expect(screen.getByRole("link", { name: "Instagram" })).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("identità · crea e modifica", () => {
  it("crea con descrizione e sito: prima il club con la funzione di sempre, poi l'identità a parte", async () => {
    quandoRpc("create_club", "k9");
    quandoRpc("save_club_identity", null);
    quandoRpc("club_detail", scheda({ id: "k9", name: "Corsa Navigli", slug: "corsa-navigli", members: 1, score: null, rank: null }));
    mostraPagina(<Nuovo />);
    fireEvent.change(await campo("club-name"), { target: { value: "Corsa Navigli" } });
    fireEvent.change(await campo("club-description"), { target: { value: "  Corriamo   il giovedì\nsui Navigli. " } });
    expect(screen.getByText("32 / 300")).toBeTruthy();
    expect((await campo("club-description")).getAttribute("maxlength")).toBe("300");
    fireEvent.change(await campo("club-website"), { target: { value: "corsa navigli" } });
    expect(pulsante("Controlla i link")).toBeDisabled();
    expect(screen.getByRole("alert").textContent).toBe("Scrivi l'indirizzo del sito, come www.nomedelclub.it.");
    fireEvent.change(await campo("club-website"), { target: { value: "www.corsanavigli.it" } });
    fireEvent.click(pulsante("Crea club"));
    expect(await screen.findByRole("heading", { name: "Corsa Navigli è online" })).toBeTruthy();
    // La firma di create_club non cambia: gli stessi otto parametri di prima.
    expect(Object.keys(chiamate("create_club")[0]!)).toEqual(["_name", "_city_id", "_sport", "_entry_mode", "_color", "_whatsapp", "_instagram", "_strava"]);
    expect(chiamate("save_club_identity")).toEqual([{ _club_id: "k9", _description: "Corriamo il giovedì sui Navigli.", _website: "https://www.corsanavigli.it" }]);
    expect(screen.queryByText(/non sono stati salvati/)).toBeNull();
  });
  it("crea senza descrizione né sito né copertina: nessuna chiamata in più", async () => {
    quandoRpc("create_club", "k9");
    quandoRpc("club_detail", schedaVecchia({ id: "k9", name: "Corsa Navigli", members: 1 }));
    mostraPagina(<Nuovo />);
    fireEvent.change(await campo("club-name"), { target: { value: "Corsa Navigli" } });
    fireEvent.click(pulsante("Crea club"));
    expect(await screen.findByRole("heading", { name: "Corsa Navigli è online" })).toBeTruthy();
    expect(chiamate("save_club_identity")).toEqual([]);
    expect(chiamate("set_club_cover")).toEqual([]);
  });
  it("crea prima dello script 52, o con una parola vietata nella descrizione: il club nasce e la pagina dice cosa non è stato salvato", async () => {
    quandoRpc("create_club", "k9");
    quandoRpc("save_club_identity", erroreDb("blocked_word"));
    quandoRpc("club_detail", schedaVecchia({ id: "k9", name: "Corsa Navigli", members: 1 }));
    mostraPagina(<Nuovo />);
    fireEvent.change(await campo("club-name"), { target: { value: "Corsa Navigli" } });
    fireEvent.change(await campo("club-description"), { target: { value: "Testo con una parola non ammessa" } });
    fireEvent.click(pulsante("Crea club"));
    expect(await screen.findByRole("heading", { name: "Corsa Navigli è online" })).toBeTruthy();
    expect(screen.getByText("Il club è creato, ma logo, descrizione, sito o copertina non sono stati salvati: aggiungili da «Modifica club».")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });
  it("modifica: il modulo si apre con descrizione, sito e copertina; salvando, update_club di sempre e poi l'identità", async () => {
    quandoRpc("club_detail", scheda());
    quandoRpc("update_club", null); quandoRpc("save_club_identity", null);
    mostraPagina(<Modifica />);
    expect((await campo("club-description")).value).toBe("Corriamo il giovedì sui Navigli.");
    expect((await campo("club-website")).value).toBe("www.whyrun.it");
    expect(screen.getByRole("img", { name: "Anteprima della copertina" }).getAttribute("src")).toContain("k1/cover-abc.webp");
    expect(pulsante("Cambia copertina")).toBeTruthy();
    fireEvent.change(await campo("club-description"), { target: { value: "" } });
    fireEvent.click(pulsante("Salva"));
    await waitFor(() => expect(chiamate("save_club_identity")).toEqual([{ _club_id: "k1", _description: null, _website: "https://www.whyrun.it" }]));
    expect(Object.keys(chiamate("update_club")[0]!)).toEqual(["_club_id", "_name", "_city_id", "_entry_mode", "_color", "_whatsapp", "_instagram", "_strava"]);
    // La copertina non è stata toccata: niente caricamenti né cancellazioni.
    expect(chiamate("set_club_cover")).toEqual([]);
    expect(await screen.findByText("Modifiche salvate.")).toBeTruthy();
  });
  it("modifica: «Togli copertina» la toglie dal club e cancella il file", async () => {
    quandoRpc("club_detail", scheda());
    quandoRpc("update_club", null); quandoRpc("save_club_identity", null); quandoRpc("set_club_cover", null);
    mostraPagina(<Modifica />);
    fireEvent.click(await screen.findByRole("button", { name: "Togli copertina" }));
    expect(screen.queryByRole("img", { name: "Anteprima della copertina" })).toBeNull();
    expect(pulsante("Aggiungi copertina")).toBeTruthy();
    fireEvent.click(pulsante("Salva"));
    await waitFor(() => expect(chiamate("set_club_cover")).toEqual([{ _club_id: "k1", _path: null }]));
    await waitFor(() => expect(fileRimossi()).toEqual(["k1/cover-abc.webp"]));
  });
  it("modifica: una descrizione con una parola vietata è spiegata e si resta sul modulo", async () => {
    quandoRpc("club_detail", scheda());
    quandoRpc("update_club", null); quandoRpc("save_club_identity", erroreDb("blocked_word"));
    mostraPagina(<Modifica />);
    fireEvent.change(await campo("club-description"), { target: { value: "Testo con una parola non ammessa" } });
    fireEvent.click(pulsante("Salva"));
    expect((await screen.findByRole("alert")).textContent).toBe("Questo testo contiene una parola non ammessa. Cambialo e riprova.");
    expect((await campo("club-description")).value).toBe("Testo con una parola non ammessa");
  });
  it("modifica prima dello script 52: il modulo è quello di oggi e non chiama le funzioni nuove", async () => {
    quandoRpc("club_detail", schedaVecchia());
    quandoRpc("update_club", null);
    mostraPagina(<Modifica />);
    await campo("club-name");
    expect(document.getElementById("club-description")).toBeNull();
    expect(document.getElementById("club-website")).toBeNull();
    expect(screen.queryByRole("button", { name: "Aggiungi copertina" })).toBeNull();
    fireEvent.click(pulsante("Salva"));
    expect(await screen.findByText("Modifiche salvate.")).toBeTruthy();
    expect(chiamate("save_club_identity")).toEqual([]);
    expect(chiamate("set_club_cover")).toEqual([]);
  });
});

describe("identità · copertina (file)", () => {
  it("salvare: il file «cover-…» va nella cartella del club e poi si indica al club; quello di prima viene cancellato", async () => {
    quandoRpc("set_club_cover", null);
    const path = await changeClubCover("c1", { file: new Blob(["x"], { type: "image/webp" }) }, "c1/cover-vecchia.jpg");
    expect(path).toMatch(/^c1\/cover-[a-z0-9]{1,50}\.webp$/);
    expect(chiamate("set_club_cover")).toEqual([{ _club_id: "c1", _path: path }]);
    expect(fileRimossi()).toEqual(["c1/cover-vecchia.jpg"]);
    expect(await changeClubCover("c1", null, path)).toBe(path);
  });
  it("se il database dice di no il file appena caricato viene tolto e la copertina di prima resta", async () => {
    quandoRpc("set_club_cover", erroreDb("forbidden"));
    await expect(changeClubCover("c1", { file: new Blob(["x"], { type: "image/jpeg" }) }, "c1/cover-vecchia.jpg")).rejects.toThrow("forbidden");
    expect(fileRimossi()).toHaveLength(1);
    expect(fileRimossi()[0]).toMatch(/^c1\/cover-[a-z0-9]+\.jpg$/);
  });
  it("un file che non è JPG, PNG o WebP, o troppo grande, è rifiutato prima di leggerlo", async () => {
    await expect(resizeCover(new File(["x"], "a.gif", { type: "image/gif" }))).rejects.toMatchObject({ key: "type" });
    const grande = new File(["x"], "a.jpg", { type: "image/jpeg" });
    Object.defineProperty(grande, "size", { value: 16 * 1024 * 1024 });
    await expect(resizeCover(grande)).rejects.toMatchObject({ key: "size" });
  });
  it("il pannello toglie la copertina: prima il database, poi solo i file «cover-…» (il logo resta); togliere il logo non tocca la copertina", async () => {
    quandoRpc("admin_remove_club_cover", null); quandoRpc("admin_remove_club_logo", null);
    const elenca = vi.fn(async () => ({ data: [{ name: "abc.webp" }, { name: "cover-uno.webp" }, { name: "cover-due.jpg" }], error: null }));
    const cancella = vi.fn(async (paths: string[]) => ({ data: paths.map((name) => ({ name })), error: null }));
    const spazio = vi.spyOn(dbFinto.storage, "from").mockReturnValue({ list: elenca, remove: cancella } as never);
    expect(await adminClubs.removeCover("c1", "Immagine non adatta")).toBe(true);
    expect(chiamate("admin_remove_club_cover")).toEqual([{ _club_id: "c1", _reason: "Immagine non adatta" }]);
    expect(cancella).toHaveBeenLastCalledWith(["c1/cover-uno.webp", "c1/cover-due.jpg"]);
    expect(await adminClubs.removeLogo("c1", "Logo non adatto")).toBe(true);
    expect(cancella).toHaveBeenLastCalledWith(["c1/abc.webp"]);
    spazio.mockRestore();
  });
});

describe("identità · pagina web pubblica", () => {
  const pubblico = (over: Record<string, unknown> = {}) => ({
    id: "k1", name: "Whyrun Milano", slug: "whyrun-milano", color: "green", sport: "run", city: "Milano", members: 18, min_members: 3, invited: false,
    scores: [{ discipline: "run", rank: 3, score: 3206, finishes: 14 }], ...over,
  });
  it("copertina, descrizione, sito, Instagram e Strava; mai WhatsApp, mai gli eventi", async () => {
    quandoRpc("public_club", pubblico({ description: "Corriamo il giovedì sui Navigli.", website_url: "https://www.whyrun.it", cover_path: "k1/cover-abc.webp",
      instagram_url: "https://instagram.com/whyrunmilano", strava_url: "https://www.strava.com/clubs/whyrun", whatsapp_url: "https://chat.whatsapp.com/nonvisto" }));
    mostraPagina(<ClubWebPage slug="whyrun-milano" />);
    const foto = await screen.findByRole("img", { name: "Immagine di copertina di Whyrun Milano" });
    const nome = screen.getByRole("heading", { level: 1, name: "Whyrun Milano" });
    expect(foto.compareDocumentPosition(nome) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByText("Corriamo il giovedì sui Navigli.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Sito web" }).getAttribute("href")).toBe("https://www.whyrun.it");
    expect(screen.getByRole("link", { name: "Instagram" }).getAttribute("href")).toBe("https://instagram.com/whyrunmilano");
    expect(screen.getByRole("link", { name: "Strava" }).getAttribute("rel")).toBe("noopener noreferrer");
    expect(screen.queryByRole("link", { name: "WhatsApp" })).toBeNull();
    expect(document.body.innerHTML).not.toContain("whatsapp");
    expect(screen.queryByText(/uscit/i)).toBeNull();
    expect(chiamate("club_events")).toEqual([]);
  });
  it("prima dello script 52 (o senza identità) la pagina web è quella di oggi", async () => {
    quandoRpc("public_club", pubblico());
    mostraPagina(<ClubWebPage slug="whyrun-milano" />);
    expect(await screen.findByRole("heading", { level: 1, name: "Whyrun Milano" })).toBeTruthy();
    expect(screen.queryByRole("img", { name: /copertina/ })).toBeNull();
    expect(screen.queryByRole("link", { name: /Sito web|Instagram|Strava/ })).toBeNull();
    expect(screen.getByText("3.206")).toBeTruthy();
  });
});
