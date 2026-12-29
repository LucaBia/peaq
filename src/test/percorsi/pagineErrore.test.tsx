import type { ComponentType } from "react";
import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderErrorPage } from "@/lib/error-page";
import { Route } from "@/routes/__root";
import { mostra } from "@/test/aiuti";

vi.mock("@/integrations/supabase/client", async () => ({ supabase: (await import("@/test/dbFinto")).supabase }));

/**
 * Pagina 404 e pagina d'errore del server (controllo del 9 dicembre, P57): il pulsante principale è alto 64 px con il
 * testo a 20, come in tutta l'app (docs/08, voce 96).
 */
describe("pagine d'errore · pulsante principale da 64 px", () => {
  it("404: «Torna alla pagina iniziale» è il pulsante principale dell'app e porta alla pagina iniziale", async () => {
    const NonTrovata = Route.options.notFoundComponent as ComponentType;
    await mostra(<NonTrovata />);
    const casa = screen.getByRole("link", { name: "Torna alla pagina iniziale" });
    expect(casa.getAttribute("href")).toBe("/");
    expect(casa.className).toContain("min-h-cta");
    expect(casa.className).toContain("text-lead");
    expect(casa.className).not.toContain("h-row");
  });

  it("errore del server: «Riprova» alto 4rem con il testo a 1,25rem", () => {
    const html = renderErrorPage();
    expect(html).toMatch(/button \{[^}]*min-height: 4rem;[^}]*font-size: 1\.25rem;/);
    expect(html).not.toContain("1.125rem");
  });
});
