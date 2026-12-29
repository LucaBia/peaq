import { fireEvent, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Rankings } from "@/components/app/Rankings";
import { mostra } from "@/test/aiuti";
import { azzeraDb } from "@/test/dbFinto";

vi.mock("@/integrations/supabase/client", async () => ({ supabase: (await import("@/test/dbFinto")).supabase }));
beforeEach(() => { azzeraDb(); });

const me = { userId: "me", username: "giometto", city: "Milano", ratings: { run: { rating: 300, league: "collina" as const } } };
const e = (id: string, username: string, rating: number, rank: number, league: "collina" | "peaq" = "collina") => ({ userId: id, username, rating, league, rank });

describe("classifiche: voci 19, 51, 80", () => {
  it("19: con zero persone seguite, «Seguiti» dice «Non segui ancora nessuno» e offre «Cerca atleti»", async () => {
    await mostra(<Rankings me={me} entries={{ run: [e("a", "anna", 340, 1)], bike: [] }} following={{ count: 0, entries: { run: [], bike: [] } }} />);
    fireEvent.click(screen.getByRole("button", { name: "Vista elenco" }));
    fireEvent.click(screen.getByRole("button", { name: "Seguiti" }));
    expect(await screen.findByText("Non segui ancora nessuno")).toBeTruthy();
    expect(screen.getByText("Segui i tuoi amici per vedere qui la loro classifica.")).toBeTruthy();
    expect(screen.getByText("Cerca atleti")).toBeTruthy();
  });
  it("19: se segui qualcuno che non è in classifica resta il testo di prima", async () => {
    await mostra(<Rankings me={me} entries={{ run: [e("a", "anna", 340, 1)], bike: [] }} following={{ count: 3, entries: { run: [], bike: [] } }} />);
    fireEvent.click(screen.getByRole("button", { name: "Vista elenco" }));
    fireEvent.click(screen.getByRole("button", { name: "Seguiti" }));
    expect(await screen.findByText(/Nessuno degli atleti che segui/)).toBeTruthy();
    expect(screen.getByText("Trova atleti da seguire")).toBeTruthy();
  });
  it("51: una lega con meno di 10 atleti dice quanti sono e cosa serve per entrarci", async () => {
    await mostra(<Rankings me={me} entries={{ run: [e("a", "anna", 870, 1, "peaq"), e("b", "bea", 842, 2, "peaq"), e("c", "tom", 815, 3, "peaq"), e("d", "dario", 300, 4)], bike: [] }} />);
    fireEvent.click(screen.getByRole("button", { name: "Vista elenco" }));
    fireEvent.click(screen.getByRole("button", { name: "PEAQ" }));
    expect(await screen.findByText(/Solo 3 runner a Milano sono in PEAQ\./)).toBeTruthy();
    expect(screen.getByText(/Per entrarci serve un rating di 800 o più\./)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Collina" }));
    expect(screen.getByText(/Solo 1 runner a Milano è in Collina\. Per entrarci serve un rating da 200–349\./)).toBeTruthy();
  });
  it("80: sulla montagna chi segui ha il segno letto dagli screen reader", async () => {
    await mostra(<Rankings me={me} entries={{ run: [e("a", "anna", 340, 1), e("b", "bruno", 330, 2)], bike: [] }} following={{ count: 1, entries: { run: [{ ...e("a", "anna", 340, 1), city: "Milano" }], bike: [] } }} />);
    expect(await screen.findAllByText("Lo segui")).toHaveLength(1);
  });
});
