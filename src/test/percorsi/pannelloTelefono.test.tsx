import type { ComponentType } from "react";
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Panel } from "@/components/admin/ui";
import { Route } from "@/routes/_authenticated/admin.index";
import { mostraPagina, tra } from "@/test/aiuti";
import { azzeraDb, quandoRpc, tabella } from "@/test/dbFinto";
import { azzeraRotta } from "@/test/routerFinto";

vi.mock("@/integrations/supabase/client", async () => ({ supabase: (await import("@/test/dbFinto")).supabase }));
vi.mock("@tanstack/react-router", async (vero) => (await import("@/test/routerFinto")).routerFinto(await vero()));

/**
 * Il pannello dal telefono (controllo del 9 dicembre): niente scorrimento laterale di tutta la pagina. jsdom non misura
 * le larghezze, quindi la prova guarda le classi che lo evitano.
 */
beforeEach(() => { azzeraDb(); azzeraRotta(); });

describe("pannello al telefono", () => {
  it("P73: il riquadro delle tabelle tiene dentro i nomi nascosti delle colonne (relative), e scorre lui", () => {
    render(<Panel><table><thead><tr><th><span className="sr-only">Apri</span></th></tr></thead></table></Panel>);
    const riquadro = screen.getByRole("table").parentElement!;
    expect(riquadro.className).toContain("relative");
    expect(riquadro.className).toContain("overflow-x-auto");
  });

  it("P74: nella Panoramica la colonna di «Da sistemare» e «Prossime gare» non diventa più larga dello schermo", async () => {
    quandoRpc("admin_overview", [{ events_upcoming: 1, registrations_upcoming: 0, documents_pending: 0, reports_open: 0, admins: 1, athletes: 3, athletes_week: 0, signups_incomplete: 0 }]);
    quandoRpc("admin_registration_counts", []);
    tabella("events", [{ id: "e1", title: "Una gara con un titolo molto lungo che non sta sul telefono", status: "published", starts_at: tra(48), date_tbd: false, location: "Padova", capacity: 25, event_waves: [] }]);
    const Panoramica = Route.options.component as ComponentType;
    mostraPagina(<Panoramica />);
    const gara = await screen.findByText("Una gara con un titolo molto lungo che non sta sul telefono");
    const griglia = gara.closest(".grid.gap-6")!;
    expect(griglia.className).toContain("grid-cols-1");
    expect(gara.className).toContain("truncate");
  });
});
