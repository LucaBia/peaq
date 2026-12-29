import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AppScreens } from "@/components/peaq/AppScreens";
import { Marquee } from "@/components/peaq/Marquee";
import { mostra } from "@/test/aiuti";

vi.mock("@/integrations/supabase/client", async () => ({ supabase: (await import("@/test/dbFinto")).supabase }));

/** Il sito pubblico dopo il controllo del 9 dicembre: P58 (nastro delle leghe) e P59 (telefoni della landing). */
describe("sito · nastro delle leghe (P58)", () => {
  it("il pulsante «Pausa» c'è, ma con «riduci movimento» si nasconde: il nastro è già fermo", () => {
    render(<Marquee />);
    const pausa = screen.getByRole("button", { name: "Scorrimento delle leghe: Pausa" });
    expect(pausa.className).toContain("motion-reduce:hidden");
  });
});

describe("sito · le schermate dell'app (P59)", () => {
  it("ogni telefono si annuncia come una schermata sola, con il suo nome", async () => {
    await mostra(<AppScreens />, { pagina: false });
    const nomi = (await screen.findAllByRole("img")).map((el) => el.getAttribute("aria-label")).filter((n) => n?.startsWith("Schermata"));
    expect(nomi).toEqual(["Schermata dell'app PEAQ: Profilo", "Schermata dell'app PEAQ: Classifiche", "Schermata dell'app PEAQ: Eventi", "Schermata dell'app PEAQ: Club"]);
    expect(document.body.innerHTML).not.toContain("Tre schermate");
  });
});

describe("sito · «Club e amici» (11 dicembre)", () => {
  it("il club da provare entra in classifica dal terzo membro; niente più «Invita un amico»", async () => {
    const { Community } = await import("@/components/peaq/Community");
    const { fireEvent } = await import("@testing-library/react");
    await mostra(<Community />, { pagina: false });
    expect(await screen.findByText("Ancora 2 membri e il club entra in classifica")).toBeTruthy();
    fireEvent.change(screen.getByPlaceholderText("Nome del club"), { target: { value: "Chiuse Runners" } });
    const piu = screen.getByRole("button", { name: "Un membro in più" });
    fireEvent.click(piu);
    expect(screen.getByText("Ancora 1 membro e il club entra in classifica")).toBeTruthy();
    fireEvent.click(piu);
    expect(screen.getByText("4° club a Padova")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Classifica" }));
    expect(screen.getAllByRole("listitem").map((l) => l.textContent)).toContain("4CRChiuse RunnersTu");
    expect(document.body.textContent).not.toContain("Invita un amico");
  });
});
