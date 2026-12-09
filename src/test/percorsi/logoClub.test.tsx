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
  it("l'admin toglie il logo: prima il database, poi il file sparisce dalla cartella pubblica (P49)", async () => {
    quandoRpc("club_logos", [{ club_id: "c1", logo_path: "c1/abc.webp" }, { club_id: "c2", logo_path: "c2/zzz.webp" }]);
    quandoRpc("admin_remove_club_logo", null);
    // Lo spazio dei file risponde con i file cancellati, come quello vero.
    const cancella = vi.fn(async (paths: string[]) => ({ data: paths.map((name) => ({ name })), error: null }));
    const spazio = vi.spyOn(dbFinto.storage, "from").mockReturnValue({ remove: cancella } as never);
    expect(await adminClubs.removeLogo("c1", "Logo offensivo")).toBe(true);
    expect(chiamate("admin_remove_club_logo")).toEqual([{ _club_id: "c1", _reason: "Logo offensivo" }]);
    expect(spazio).toHaveBeenCalledWith("club-logos");
    expect(cancella).toHaveBeenCalledWith(["c1/abc.webp"]);
    spazio.mockRestore();
  });
  it("senza il permesso di leggere la cartella (prima dello script 43) lo spazio non cancella niente: il logo è tolto lo stesso e il pannello lo sa", async () => {
    quandoRpc("club_logos", [{ club_id: "c1", logo_path: "c1/abc.webp" }]);
    quandoRpc("admin_remove_club_logo", null);
    // Lo spazio finto risponde con un elenco vuoto, come quello vero quando la regola manca.
    expect(await adminClubs.removeLogo("c1", "Logo offensivo")).toBe(false);
    expect(chiamate("admin_remove_club_logo")).toHaveLength(1);
  });
  it("se il database dice di no il file resta; un club senza logo non cancella niente", async () => {
    quandoRpc("club_logos", [{ club_id: "c1", logo_path: "c1/abc.webp" }]);
    quandoRpc("admin_remove_club_logo", erroreDb("reason_required"));
    await expect(adminClubs.removeLogo("c1", "")).rejects.toThrow("reason_required");
    quandoRpc("admin_remove_club_logo", null);
    expect(await adminClubs.removeLogo("c9", "Prova")).toBe(true);
    expect(fileRimossi()).toEqual([]);
  });
  it("un file che non è JPG, PNG o WebP è rifiutato prima di leggerlo", async () => {
    await expect(resizeLogo(new File(["x"], "a.gif", { type: "image/gif" }))).rejects.toMatchObject({ key: "type" });
  });
});
