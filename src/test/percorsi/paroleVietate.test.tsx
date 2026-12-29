import type { ComponentType } from "react";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ConfirmHost } from "@/components/admin/confirm";
import { adminBlockedWords, cleanWord, isInvalidWord, wordProblem } from "@/lib/admin/blockedWords";
import { errorCode } from "@/lib/app/athlete";
import { clubError } from "@/lib/app/clubs";
import { appDict } from "@/lib/app/i18n";
import { sendError } from "@/lib/app/lobby";
import { outingError } from "@/lib/app/outings";
import { Route } from "@/routes/_authenticated/admin.moderation";
import { mostraPagina } from "@/test/aiuti";
import { azzeraDb, chiamate, erroreDb, funzioniChiamate, quandoRpc } from "@/test/dbFinto";
import { azzeraRotta } from "@/test/routerFinto";

vi.mock("@/integrations/supabase/client", async () => ({ supabase: (await import("@/test/dbFinto")).supabase }));
vi.mock("@tanstack/react-router", async (vero) => (await import("@/test/routerFinto")).routerFinto(await vero()));

/**
 * Parole vietate (docs/sql/49): il database rifiuta con «blocked_word» un testo di un atleta che contiene una parola
 * dell'elenco. Qui: come l'app traduce quel rifiuto, e la sezione «Parole vietate» di Admin › Segnalazioni (elenco,
 * aggiungi, togli con conferma; nascosta finché lo script non è nel database). Il rifiuto dentro le schermate è
 * provato in lobby.test.tsx, club.test.tsx, uscite.test.tsx e registrazione.test.tsx.
 */
const Segnalazioni = Route.options.component as ComponentType;
const pulsante = (name: string | RegExp) => screen.getByRole("button", { name }) as HTMLButtonElement;
const finestra = () => screen.findByRole("alertdialog", { hidden: true });
const campo = () => document.getElementById("blocked-word") as HTMLInputElement;
const riga = (word: string, over: Record<string, unknown> = {}) => ({ word, created_at: "2026-12-09T10:00:00Z", created_by_username: null, ...over });
/** Le altre parti della pagina Segnalazioni: vuote, qui non interessano. */
const paginaVuota = () => { quandoRpc("admin_list_reports", []); quandoRpc("admin_lobby_report_reasons", []); quandoRpc("admin_lobby", []); };

beforeEach(() => { azzeraDb(); azzeraRotta(); });

describe("parole vietate · il rifiuto «blocked_word» ha il suo testo in ogni schermata", () => {
  const rifiuto = new Error("blocked_word");
  it("chat, club, uscite e nome utente riconoscono il codice", () => {
    expect(sendError(rifiuto)).toBe("blockedWord");
    expect(clubError(rifiuto)).toBe("blockedWord");
    expect(outingError(rifiuto)).toBe("blockedWord");
    expect(errorCode(rifiuto)).toBe("blocked_word");
    // Un errore qualunque resta quello generico.
    expect([sendError(new Error("Failed to fetch")), clubError(new Error("Failed to fetch")), outingError(new Error("Failed to fetch"))]).toEqual(["generic", "generic", "generic"]);
  });
  it("i testi sono quelli decisi, in italiano e in inglese", () => {
    const { it: i, en } = appDict;
    expect([i.lobby.errors.blockedWord, i.club.err.blockedWord, i.outing.err.blockedWord]).toEqual(Array(3).fill("Questo testo contiene una parola non ammessa. Cambialo e riprova."));
    expect([en.lobby.errors.blockedWord, en.club.err.blockedWord, en.outing.err.blockedWord]).toEqual(Array(3).fill("This text contains a word that isn't allowed. Change it and try again."));
    expect(i.ob.p.errBlocked).toBe("Questo nome utente contiene una parola non ammessa. Scegline un altro.");
    expect(en.ob.p.errBlocked).toBe("This username contains a word that isn't allowed. Pick another one.");
  });
});

describe("parole vietate · regole del campo, senza schermate", () => {
  it("la parola si pulisce come nel database: senza spazi intorno, in minuscolo", () => {
    expect(cleanWord("  ParoLA ")).toBe("parola");
  });
  it("cosa manca: niente, uno spazio dentro, meno di 3 caratteri, più di 40", () => {
    expect([wordProblem("  "), wordProblem("due parole"), wordProblem("ab"), wordProblem("x".repeat(41)), wordProblem(" Abc "), wordProblem("x".repeat(40))])
      .toEqual(["needWord", "noSpaces", "tooShort", "tooLong", null, null]);
  });
  it("il servizio manda la parola pulita e dice se è stata aggiunta o c'era già", async () => {
    quandoRpc("admin_add_blocked_word", (a) => a["_word"] !== "doppia");
    expect(await adminBlockedWords.add("  Nuova ")).toBe(true);
    expect(await adminBlockedWords.add("DOPPIA")).toBe(false);
    expect(chiamate("admin_add_blocked_word")).toEqual([{ _word: "nuova" }, { _word: "doppia" }]);
    expect(isInvalidWord(new Error("invalid_word"))).toBe(true);
    expect(isInvalidWord(new Error("forbidden"))).toBe(false);
  });
});

describe("admin · Segnalazioni › Parole vietate", () => {
  it("elenco con «Togli» accanto a ogni parola, e la riga che spiega a cosa serve", async () => {
    paginaVuota();
    quandoRpc("admin_blocked_words", [riga("alfa"), riga("beta"), riga("gamma", { created_by_username: "giometto" })]);
    mostraPagina(<><Segnalazioni /><ConfirmHost /></>);
    expect(await screen.findByRole("heading", { name: "Parole vietate" })).toBeTruthy();
    expect(screen.getByText(/viene rifiutato prima di essere pubblicato/)).toBeTruthy();
    expect(screen.getByText("3 parole")).toBeTruthy();
    const elenco = screen.getByRole("list", { name: "Elenco delle parole vietate" });
    expect(within(elenco).getAllByRole("listitem").map((li) => li.querySelector("span")!.textContent)).toEqual(["alfa", "beta", "gamma"]);
    expect(within(elenco).getAllByRole("button").map((b) => b.getAttribute("aria-label"))).toEqual(["Togli «alfa»", "Togli «beta»", "Togli «gamma»"]);
  });

  it("aggiungere: il pulsante spento dice cosa manca; la parola parte pulita e l'elenco si rilegge", async () => {
    paginaVuota();
    const parole = [riga("alfa")];
    quandoRpc("admin_blocked_words", () => [...parole]);
    quandoRpc("admin_add_blocked_word", (a) => { parole.push(riga(String(a["_word"]))); return true; });
    mostraPagina(<><Segnalazioni /><ConfirmHost /></>);
    expect(await screen.findByRole("button", { name: "Scrivi la parola" })).toBeDisabled();
    expect(screen.getByText("1 parola")).toBeTruthy();
    fireEvent.change(campo(), { target: { value: "ab" } });
    expect(pulsante("Almeno 3 caratteri")).toBeDisabled();
    fireEvent.change(campo(), { target: { value: "due parole" } });
    expect(pulsante("Una parola sola, senza spazi")).toBeDisabled();
    fireEvent.change(campo(), { target: { value: "  Brutta " } });
    fireEvent.click(pulsante("Aggiungi"));
    expect((await screen.findByRole("status")).textContent).toBe("«brutta» aggiunta alle parole vietate.");
    expect(chiamate("admin_add_blocked_word")).toEqual([{ _word: "brutta" }]);
    expect(await screen.findByText("2 parole")).toBeTruthy();
    expect(campo().value).toBe("");
  });

  it("una parola che c'è già lo dice senza errore; una rifiutata dal database dice com'è fatta una parola valida", async () => {
    paginaVuota();
    quandoRpc("admin_blocked_words", [riga("alfa")]);
    quandoRpc("admin_add_blocked_word", false);
    mostraPagina(<><Segnalazioni /><ConfirmHost /></>);
    await screen.findByRole("heading", { name: "Parole vietate" });
    fireEvent.change(campo(), { target: { value: "Alfa" } });
    fireEvent.click(pulsante("Aggiungi"));
    expect(await screen.findByText("«alfa» è già nell'elenco.")).toBeTruthy();
    quandoRpc("admin_add_blocked_word", erroreDb("invalid_word"));
    fireEvent.change(campo(), { target: { value: "strana" } });
    fireEvent.click(pulsante("Aggiungi"));
    expect((await screen.findByRole("alert")).textContent).toBe("La parola deve avere da 3 a 40 caratteri, senza spazi.");
    // Il testo resta nel campo: si corregge senza riscriverlo.
    expect(campo().value).toBe("strana");
  });

  it("togliere chiede conferma: con «Annulla» niente parte, con «Togli» la parola va via", async () => {
    paginaVuota();
    let parole = [riga("alfa"), riga("beta")];
    quandoRpc("admin_blocked_words", () => [...parole]);
    quandoRpc("admin_remove_blocked_word", (a) => { parole = parole.filter((p) => p.word !== a["_word"]); return true; });
    mostraPagina(<><Segnalazioni /><ConfirmHost /></>);
    fireEvent.click(await screen.findByRole("button", { name: "Togli «beta»" }));
    expect((await finestra()).querySelector("p")!.textContent).toBe("Togliere «beta» dalle parole vietate? Da adesso si potrà scrivere di nuovo.");
    fireEvent.click(within(await finestra()).getByRole("button", { name: "Annulla", hidden: true }));
    await waitFor(() => expect(screen.queryByRole("alertdialog", { hidden: true })).toBeNull());
    expect(funzioniChiamate()).not.toContain("admin_remove_blocked_word");

    fireEvent.click(pulsante("Togli «beta»"));
    fireEvent.click(within(await finestra()).getByRole("button", { name: "Togli", hidden: true }));
    expect(await screen.findByText("«beta» tolta dalle parole vietate.")).toBeTruthy();
    expect(chiamate("admin_remove_blocked_word")).toEqual([{ _word: "beta" }]);
    await waitFor(() => expect(screen.queryByRole("button", { name: "Togli «beta»" })).toBeNull());
    expect(screen.getByText("1 parola")).toBeTruthy();
  });

  it("senza lo script 49 nel database la sezione non compare, e il resto della pagina sì", async () => {
    paginaVuota();
    // «admin_blocked_words» non ha una risposta: il database finto dà errore, come un database senza la funzione.
    mostraPagina(<><Segnalazioni /><ConfirmHost /></>);
    expect(await screen.findByText("Nessuna segnalazione aperta.")).toBeTruthy();
    await waitFor(() => expect(funzioniChiamate()).toContain("admin_blocked_words"));
    expect(screen.queryByRole("heading", { name: "Parole vietate" })).toBeNull();
    expect(document.getElementById("blocked-word")).toBeNull();
  });
});
