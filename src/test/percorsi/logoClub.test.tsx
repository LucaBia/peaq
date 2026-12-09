import { waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AthleteScreen } from "@/components/app/AthleteProfile";
import { Crest } from "@/components/app/Clubs";
import { changeClubLogo, loadClubLogos, resetClubLogos, resizeLogo } from "@/lib/app/clubLogos";
import { toAthletePublic } from "@/lib/app/social";
import { mostra } from "@/test/aiuti";
import { azzeraDb, chiamate, quandoRpc } from "@/test/dbFinto";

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
  it("un file che non è JPG, PNG o WebP è rifiutato prima di leggerlo", async () => {
    await expect(resizeLogo(new File(["x"], "a.gif", { type: "image/gif" }))).rejects.toMatchObject({ key: "type" });
  });
});
