import type { ComponentType } from "react";
import { screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { isRedirect } from "@tanstack/react-router";
import { AdminFrame } from "@/components/admin/ui";
import { accountService } from "@/lib/app/account";
import { CHALLENGES_OPEN } from "@/lib/app/challenges";
import { parseEventsSearch } from "@/lib/app/eventViews";
import { currentTab } from "@/lib/app/tabs";
import { Route as RottaAdminSfida } from "@/routes/_authenticated/admin.challenges_.$challengeId";
import { Route as RottaAdminSfide } from "@/routes/_authenticated/admin.challenges";
import { Route as RottaPanoramica } from "@/routes/_authenticated/admin.index";
import { Route as RottaCheckIn } from "@/routes/_authenticated/app.challenges.$challengeId_.checkin";
import { Route as RottaCambia } from "@/routes/_authenticated/app.challenges.$challengeId_.edit";
import { Route as RottaOrdine } from "@/routes/_authenticated/app.challenges.$challengeId_.order";
import { Route as RottaSfida } from "@/routes/_authenticated/app.challenges.$challengeId";
import { Route as RottaNuova } from "@/routes/_authenticated/app.challenges.new";
import { Route as RottaEventi } from "@/routes/_authenticated/app.events";
import { mostraPagina } from "@/test/aiuti";
import { azzeraDb, funzioniChiamate, quandoRpc } from "@/test/dbFinto";
import { azzeraRotta } from "@/test/routerFinto";

vi.mock("@/integrations/supabase/client", async () => ({ supabase: (await import("@/test/dbFinto")).supabase }));
vi.mock("@tanstack/react-router", async (vero) => (await import("@/test/routerFinto")).routerFinto(await vero()));
// Dal 16 dicembre l'interruttore nel codice è acceso: qui si spegne per provare che spegnerlo di nuovo rimette tutto com'era.
vi.mock("@/lib/app/challenges", async (vero) => ({ ...(await vero<typeof import("@/lib/app/challenges")>()), CHALLENGES_OPEN: false }));

/**
 * Sfide spente (CHALLENGES_OPEN = false, com'era nel codice fino al 16 dicembre). App e pannello devono restare identici
 * a prima: nessun «Gare PEAQ | Sfide», nessuna voce «Sfide» nel pannello, nessuna domanda al database sulle sfide, e gli
 * indirizzi nuovi riportano a Eventi (o alla panoramica del pannello).
 */
const Eventi = RottaEventi.options.component as ComponentType, Panoramica = RottaPanoramica.options.component as ComponentType;
const sfide = (fn: string) => /challenge/.test(fn);

beforeEach(() => { azzeraDb(); azzeraRotta(); });

describe("sfide spente", () => {
  it("con l'interruttore nel codice spento", () => {
    expect(CHALLENGES_OPEN).toBe(false);
  });

  it("gli indirizzi delle sfide riportano a Eventi, quelli del pannello alla panoramica", () => {
    const dove = (r: { options: unknown }) => {
      try { (r.options as { beforeLoad: () => void }).beforeLoad(); } catch (e) { return isRedirect(e) ? (e as { options: { to: string } }).options.to : "errore"; }
      return "aperta";
    };
    for (const r of [RottaNuova, RottaSfida, RottaCambia, RottaCheckIn, RottaOrdine]) expect(dove(r)).toBe("/app/events");
    for (const r of [RottaAdminSfide, RottaAdminSfida]) expect(dove(r)).toBe("/admin");
  });

  it("Eventi resta com'era: niente «Gare PEAQ | Sfide» e nessuna domanda sulle sfide, anche con ?view=challenges", async () => {
    expect(parseEventsSearch({ view: "challenges" })).toEqual({});
    quandoRpc("events_summary", []);
    azzeraRotta({ search: { view: "challenges" } });
    mostraPagina(<Eventi />);
    expect(await screen.findByRole("heading", { name: "Eventi" })).toBeTruthy();
    await waitFor(() => expect(funzioniChiamate()).toContain("events_summary"));
    expect(screen.queryByRole("group", { name: "Gare PEAQ o sfide" })).toBeNull();
    expect(screen.queryByText("Crea una sfida")).toBeNull();
    expect(funzioniChiamate().filter(sfide)).toEqual([]);
  });

  it("le notifiche non chiedono gli avvisi delle sfide e non li contano", async () => {
    const riga = (id: string, kind: string) => ({ id, kind, actor_id: "u2", actor_username: "MarcoT", unread: true, created_at: new Date().toISOString(), event_id: null, event_title: null });
    quandoRpc("my_notifications", [riga("n1", "challenge_invite"), riga("n2", "new_follower")]);
    quandoRpc("my_event_messages", []);
    const lista = await accountService.notifications();
    expect(lista.map((n) => n.id)).toEqual(["n2"]);
    expect(funzioniChiamate().filter(sfide)).toEqual([]);
  });

  it("il pannello non ha la voce «Sfide» e «Da sistemare» non parla di sfide", async () => {
    quandoRpc("admin_overview", [{ athletes: 30, athletes_week: 2, signups_incomplete: 1, events_upcoming: 1, registrations_upcoming: 4, documents_pending: 0, reports_open: 0, admins: 1 }]);
    quandoRpc("admin_registration_counts", []);
    quandoRpc("admin_signups_14d", []);
    // Il database dà già la chiave «challenges» (script 55): il pannello la ignora finché le sfide sono spente.
    quandoRpc("admin_attention", {
      payments_pending: { n: 0, cents: 0 }, payments_to_refund: { n: 0, cents: 0 }, collected_month_cents: 0, documents_pending: { n: 0, oldest: null }, documents_to_delete: 0,
      reports_athletes: 0, reports_lobby: 0, reports_clubs: 0, events: [], challenges: { to_review: { n: 2, oldest: new Date().toISOString() }, disputed: 1, reports: 1, alerts: 1 },
    });
    mostraPagina(<AdminFrame><Panoramica /></AdminFrame>);
    expect(await screen.findByText("Niente da sistemare: è tutto in ordine.")).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Sfide" })).toBeNull();
    expect(screen.queryByText(/sfid/i)).toBeNull();
    expect(funzioniChiamate().filter(sfide)).toEqual([]);
  });

  it("la scheda accesa resta «Eventi» anche sugli indirizzi delle sfide", () => {
    expect(currentTab("/app/challenges/abc", true)).toBe("/app/events");
    expect(currentTab("/app/challenges/new", false)).toBe("/app/events");
  });
});
