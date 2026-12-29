/** Titolo della scheda del browser nella lingua scelta, su tutte le pagine (decisione del 2 dicembre). */
import { act, render, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { renderErrorPage } from "@/lib/error-page";
import { AppLangProvider } from "./i18n";
import { PageTitle } from "./pageTitle";

afterEach(() => { localStorage.clear(); document.title = ""; });

describe("Titolo della pagina", () => {
  it("in inglese cambia anche i titoli delle pagine legali, dei club e delle uscite", async () => {
    localStorage.setItem("peaq-lang", "en");
    document.title = "Informativa sulla privacy — PEAQ";
    render(<AppLangProvider><PageTitle /></AppLangProvider>);
    await waitFor(() => expect(document.title).toBe("Privacy policy — PEAQ"));
    // Il router riscrive il titolo a ogni pagina: il nuovo si traduce da solo.
    act(() => { document.title = "Uscita di club — PEAQ"; });
    await waitFor(() => expect(document.title).toBe("Club outing — PEAQ"));
    act(() => { document.title = "Crea il tuo account — PEAQ"; });
    await waitFor(() => expect(document.title).toBe("Create your account — PEAQ"));
    expect(document.documentElement.lang).toBe("en");
  });

  it("in italiano resta com'è, e un titolo che non conosce non lo tocca", async () => {
    document.title = "PEAQ — Gare di corsa e bici, divise per lega";
    render(<AppLangProvider><PageTitle /></AppLangProvider>);
    await waitFor(() => expect(document.documentElement.lang).toBe("it"));
    expect(document.title).toBe("PEAQ — Gare di corsa e bici, divise per lega");
  });

  it("la pagina d'errore del server ha i testi di Figma in italiano e in inglese", () => {
    const html = renderErrorPage();
    expect(html).toContain('<html lang="it">');
    expect(html).toContain("Qualcosa è andato storto");
    expect(html).toContain("Controlla la connessione e riprova. Non hai perso niente.");
    expect(html).toContain("Check your connection and try again. Nothing you did was lost.");
  });
});
