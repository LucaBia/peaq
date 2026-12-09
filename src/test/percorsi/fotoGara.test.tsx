import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ConfirmHost } from "@/components/admin/confirm";
import { EventPhotos } from "@/components/admin/EventPhotos";
import { RacePhotosCard } from "@/components/app/RacePhotos";
import type { AdminEvent } from "@/lib/admin/extra";
import { parseBibs } from "@/lib/app/photos";
import { mostraPagina, tra } from "@/test/aiuti";
import { azzeraDb, chiamate, erroreDb, quandoRpc } from "@/test/dbFinto";
import { azzeraRotta } from "@/test/routerFinto";

vi.mock("@/integrations/supabase/client", async () => ({ supabase: (await import("@/test/dbFinto")).supabase }));
vi.mock("@tanstack/react-router", async (vero) => (await import("@/test/routerFinto")).routerFinto(await vero()));

/** «Foto della gara» (voce 23, docs/sql/42): la scheda nel risultato e la scheda «Foto» del pannello, anche prima dello script. */
const ID = "0b9d3f1e-5a44-4c1e-9c57-1f2e3d4c5b6a";
const foto = (n: number, mine: boolean, bibs: number[] | null = null) => ({ id: `f${n}`, storage_path: `${ID}/${n}.jpg`, created_at: "2027-01-31T17:00:00Z", mine, bibs });
const evento = () => ({ id: ID, title: "Staffetta PEAQ", discipline: "run", status: "published", starts_at: tra(-24), date_tbd: false, event_waves: [] }) as unknown as AdminEvent;

beforeEach(() => { azzeraDb(); azzeraRotta(); });

describe("foto della gara · app", () => {
  it("mostra «3 foto · 1 con te» e apre il foglio con le foto, quelle con te per prime e con il testo alternativo", async () => {
    quandoRpc("list_race_photos", [foto(1, true), foto(2, false), foto(3, false)]);
    mostraPagina(<RacePhotosCard eventId={ID} title="Staffetta PEAQ" />);
    const scheda = await screen.findByRole("button", { name: /Foto della gara/ });
    expect(scheda.textContent).toContain("3 foto · 1 con te");
    expect(scheda.textContent).toContain("Vedi tutte");
    fireEvent.click(scheda);
    const immagini = await screen.findAllByRole("img", { hidden: true });
    expect(immagini.map((i) => i.getAttribute("alt"))).toEqual([
      "Foto 1 di 3 della gara Staffetta PEAQ, ci sei anche tu", "Foto 2 di 3 della gara Staffetta PEAQ", "Foto 3 di 3 della gara Staffetta PEAQ",
    ]);
    expect(screen.getByRole("button", { name: "Chiudi", hidden: true })).toBeTruthy();
    expect(chiamate("list_race_photos")[0]).toEqual({ _event_id: ID });
  });

  it("senza «con te» dice solo il numero di foto", async () => {
    quandoRpc("list_race_photos", [foto(1, false)]);
    mostraPagina(<RacePhotosCard eventId={ID} title="Staffetta PEAQ" />);
    expect((await screen.findByRole("button", { name: /Foto della gara/ })).textContent).toContain("1 foto");
    expect(screen.queryByText(/con te/)).toBeNull();
  });

  it("prima dello script (la funzione non c'è) e senza foto la scheda non compare", async () => {
    mostraPagina(<RacePhotosCard eventId={ID} title="Staffetta PEAQ" />);
    await waitFor(() => expect(chiamate("list_race_photos")).toHaveLength(1));
    expect(screen.queryByText("Foto della gara")).toBeNull();
    azzeraDb();
    quandoRpc("list_race_photos", []);
    mostraPagina(<RacePhotosCard eventId={ID} title="Staffetta PEAQ" />);
    await waitFor(() => expect(chiamate("list_race_photos")).toHaveLength(1));
    expect(screen.queryByText("Foto della gara")).toBeNull();
  });
});

describe("foto della gara · pannello", () => {
  it("elenca le foto con i pettorali, salva i tag e dice quelli tolti per il consenso", async () => {
    quandoRpc("list_race_photos", [foto(1, false, [101, 102]), foto(2, false, [])]);
    quandoRpc("tag_race_photo", { saved: [101], no_consent: [102], unknown: [999] });
    mostraPagina(<EventPhotos event={evento()} />);
    const campi = await screen.findAllByLabelText("Pettorali in questa foto");
    expect((campi[0] as HTMLInputElement).value).toBe("101, 102");
    fireEvent.change(campi[0]!, { target: { value: "101 102, 999" } });
    fireEvent.click(screen.getAllByRole("button", { name: "Salva pettorali" })[0]!);
    await waitFor(() => expect(chiamate("tag_race_photo")).toEqual([{ _photo_id: "f1", _bibs: [101, 102, 999] }]));
    expect(await screen.findByText("Tolti perché senza consenso alle foto: 102.")).toBeTruthy();
    expect(screen.getByText("Tolti perché non sono di nessun atleta: 999.")).toBeTruthy();
  });

  it("cancella una foto solo dopo la conferma", async () => {
    quandoRpc("list_race_photos", [foto(1, false, [])]);
    quandoRpc("delete_race_photo", `${ID}/1.jpg`);
    mostraPagina(<><EventPhotos event={evento()} /><ConfirmHost /></>);
    fireEvent.click(await screen.findByRole("button", { name: "Cancella" }));
    const finestra = await screen.findByRole("alertdialog", { hidden: true });
    expect(chiamate("delete_race_photo")).toHaveLength(0);
    fireEvent.click(within(finestra).getByRole("button", { name: "Conferma", hidden: true }));
    await waitFor(() => expect(chiamate("delete_race_photo")).toEqual([{ _photo_id: "f1" }]));
  });

  it("prima dello script dice che le foto non sono ancora attive, senza rompere la pagina", async () => {
    quandoRpc("list_race_photos", erroreDb("function list_race_photos does not exist"));
    mostraPagina(<EventPhotos event={evento()} />);
    expect(await screen.findByText("Le foto non sono ancora attive nel database.")).toBeTruthy();
  });
});

describe("parseBibs", () => {
  it("legge numeri da 1 a 9999 separati da virgole, spazi o punti e virgola, senza doppi e in ordine", () => {
    expect(parseBibs("12, 7 300;45 7")).toEqual([7, 12, 45, 300]);
    expect(parseBibs("0, 10000, abc, 5")).toEqual([5]);
    expect(parseBibs("")).toEqual([]);
  });
});
