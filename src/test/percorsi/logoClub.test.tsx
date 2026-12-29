import { waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AthleteScreen } from "@/components/app/AthleteProfile";
import { Crest } from "@/components/app/Clubs";
import { adminClubs } from "@/lib/admin/clubs";
import { changeClubLogo, loadClubLogos, resetClubLogos, resizeLogo } from "@/lib/app/clubLogos";
import { toAthletePublic } from "@/lib/app/social";
import { mostra } from "@/test/aiuti";
import { azzeraDb, chiamate, erroreDb, fileRimossi, quandoRpc, supabase as dbFinto } from "@/test/dbFinto";

vi.mock("@/integrations/supabase/client", async () => ({ supabase: (await import("@/test/dbFinto")).supabase }));
beforeEach(() => { azzeraDb(); resetClubLogos(); });

describe("logo del club (docs/sql/39)", () => {
  it("lo stemma mostra il logo quando il club ce l'ha", async () => {
    quandoRpc("club_logos", [{ club_id: "c1", logo_path: "c1/abc.webp" }]);
    const { container } = await mostra(<Crest name="Whyrun Milano" color="blue" clubId="c1" />, { pagina: false });
    await waitFor(() => expect(container.querySelector("img")?.getAttribute("src")).toContain("c1/abc.webp"));
  });
  it("anche nel profilo di un altro atleta, accanto al club e al ruolo (P43)", async () => {
    quandoRpc("club_logos", [{ club_id: "k1", logo_path: "k1/abc.webp" }]);
    const atleta = toAthletePublic({
      user_id: "u2", username: "elenab", bib_number: 204, league: "cresta", discipline: "run", city: "Milano", following: false,
      run_rating: 598, run_league: "cresta", bike_rating: null, bike_league: null, level: 6, xp: 1400, races_done: 14, followers: 312, following_count: 205,
    });
    const nulla = () => Promise.resolve();
    const { container } = await mostra(<AthleteScreen athlete={atleta} isMe={false} stats={null} club={{ id: "k1", name: "Whyrun Milano", color: "blue", role: "vice" }} onToggle={() => {}} onReport={nulla} onBlock={nulla} />);
    await waitFor(() => expect(container.querySelector('a[href="/app/clubs/k1"] img')?.getAttribute("src")).toContain("k1/abc.webp"));
  });
  it("senza logo, o prima dello script, resta lo stemma con le iniziali e nessun errore", async () => {
    // «club_logos» non risponde: errore del database, come prima dello script 39.
    const { container } = await mostra(<Crest name="Whyrun Milano" color="blue" clubId="c1" />, { pagina: false });
    await loadClubLogos();
    expect(chiamate("club_logos").length).toBeGreaterThan(0);
    await waitFor(() => expect(document.body.textContent).toContain("WM"));
    expect(container.querySelector("img")).toBeNull();
  });
  it("salvare un logo: carica il file e poi lo indica al club; togliere: percorso vuoto", async () => {
    quandoRpc("set_club_logo", null);
    quandoRpc("club_logos", []);
    await changeClubLogo("c1", { file: new Blob(["x"], { type: "image/webp" }) });
    const a = chiamate("set_club_logo")[0] as { _club_id: string; _path: string };
    expect(a._club_id).toBe("c1");
    expect(a._path).toMatch(/^c1\/[a-z0-9]+\.webp$/);
    await changeClubLogo("c1", { remove: true });
    expect((chiamate("set_club_logo")[1] as { _path: unknown })._path).toBeNull();
  });
  it("l'admin toglie il logo: prima il database, poi la cartella del club nello spazio pubblico viene svuotata (P49)", async () => {
    quandoRpc("admin_remove_club_logo", null);
    // Lo spazio dei file elenca la cartella del club e risponde con i file cancellati, come quello vero.
    const elenca = vi.fn(async () => ({ data: [{ name: "abc.webp" }, { name: "vecchio.png" }], error: null }));
    const cancella = vi.fn(async (paths: string[]) => ({ data: paths.map((name) => ({ name })), error: null }));
    const spazio = vi.spyOn(dbFinto.storage, "from").mockReturnValue({ list: elenca, remove: cancella } as never);
    expect(await adminClubs.removeLogo("c1", "Logo offensivo")).toBe(true);
    expect(chiamate("admin_remove_club_logo")).toEqual([{ _club_id: "c1", _reason: "Logo offensivo" }]);
    expect(spazio).toHaveBeenCalledWith("club-logos");
    expect(elenca).toHaveBeenCalledWith("c1");
    expect(cancella).toHaveBeenCalledWith(["c1/abc.webp", "c1/vecchio.png"]);
    spazio.mockRestore();
  });
  it("se lo spazio non cancella tutti i file il logo è tolto lo stesso e il pannello lo sa; una cartella vuota va bene", async () => {
    quandoRpc("admin_remove_club_logo", null);
    const elenca = vi.fn(async () => ({ data: [{ name: "abc.webp" }], error: null }));
    const spazio = vi.spyOn(dbFinto.storage, "from").mockReturnValue({ list: elenca, remove: vi.fn(async () => ({ data: [], error: null })) } as never);
    expect(await adminClubs.removeLogo("c1", "Logo offensivo")).toBe(false);
    spazio.mockReturnValue({ list: vi.fn(async () => ({ data: [], error: null })), remove: vi.fn() } as never);
    expect(await adminClubs.removeLogo("c9", "Prova")).toBe(true);
    spazio.mockReturnValue({ list: vi.fn(async () => ({ data: null, error: new Error("no") })), remove: vi.fn() } as never);
    expect(await adminClubs.removeLogo("c1", "Prova")).toBe(false);
    spazio.mockRestore();
  });
  it("se il database dice di no il file resta", async () => {
    quandoRpc("admin_remove_club_logo", erroreDb("reason_required"));
    const spazio = vi.spyOn(dbFinto.storage, "from");
    await expect(adminClubs.removeLogo("c1", "")).rejects.toThrow("reason_required");
    expect(spazio).not.toHaveBeenCalled();
    spazio.mockRestore();
  });
  it("un file che non è JPG, PNG o WebP è rifiutato prima di leggerlo", async () => {
    await expect(resizeLogo(new File(["x"], "a.gif", { type: "image/gif" }))).rejects.toMatchObject({ key: "type" });
  });
});
