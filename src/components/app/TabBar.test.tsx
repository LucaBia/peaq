import { cleanup, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { mostra } from "@/test/aiuti";
import { TabBar } from "./TabBar";

afterEach(() => { localStorage.clear(); });

/**
 * La barra in basso dell'app con la quarta voce «Club» (decisione di Giovanni del 10 dicembre). La larghezza vera non si
 * misura qui (jsdom non disegna): si controlla ciò che la garantisce, cioè che ogni voce sia larga quanto il suo nome e
 * non un quarto della barra, non vada a capo e abbia una zona da toccare di almeno 44 × 44.
 */
/** Mostra la barra e aspetta che il router l'abbia disegnata. */
async function barra(path: string, clubsOpen?: boolean) {
  await mostra(<TabBar path={path} {...(clubsOpen === undefined ? {} : { clubsOpen })} />, { pagina: false });
  return screen.findByRole("navigation");
}
const voci = () => within(screen.getByRole("navigation", { name: "Schede dell'app" })).getAllByRole("link");
const accesa = () => voci().filter((a) => a.getAttribute("aria-current") === "true").map((a) => a.textContent);

describe("barra in basso", () => {
  it("quattro voci, in ordine: Profilo · Eventi · Classifiche · Club, ognuna con il suo indirizzo", async () => {
    await barra("/app");
    expect(voci().map((a) => [a.textContent, a.getAttribute("href")])).toEqual([["Profilo", "/app"], ["Eventi", "/app/events"], ["Classifiche", "/app/rankings"], ["Club", "/app/club"]]);
    expect(accesa()).toEqual(["Profilo"]);
  });

  it("in inglese: Profile · Events · Rankings · Clubs", async () => {
    localStorage.setItem("peaq-lang", "en");
    const bar = await barra("/app/club");
    expect(bar.getAttribute("aria-label")).toBe("App tabs");
    expect(within(bar).getAllByRole("link").map((a) => a.textContent)).toEqual(["Profile", "Events", "Rankings", "Clubs"]);
  });

  it("la voce accesa: «Club» sulla radice e sulle pagine di un club, «Classifiche» sulla classifica dei club", async () => {
    const casi: [string, string][] = [
      ["/app/club", "Club"], ["/app/club/discover", "Club"], ["/app/clubs/k1", "Club"], ["/app/clubs/k1/manage", "Club"], ["/app/clubs/new", "Club"], ["/app/clubs/invite/abcdef0123", "Club"],
      ["/app/clubs", "Classifiche"], ["/app/rankings", "Classifiche"], ["/app/events/e1", "Eventi"], ["/app/settings", "Profilo"],
    ];
    for (const [path, voce] of casi) {
      await barra(path);
      expect(accesa(), path).toEqual([voce]);
      cleanup();
    }
  });

  it("con i club chiusi la voce «Club» non c'è", async () => {
    await barra("/app/clubs/k1", false);
    expect(voci().map((a) => a.textContent)).toEqual(["Profilo", "Eventi", "Classifiche"]);
    expect(accesa()).toEqual(["Classifiche"]);
  });

  it("le voci stanno su una riga: larghe quanto il nome (non colonne uguali), mai a capo, zona da toccare 44 × 48 almeno", async () => {
    await barra("/app");
    const bar = screen.getByRole("navigation", { name: "Schede dell'app" });
    // Quattro colonne uguali a 320 px sarebbero di 76 px: «Classifiche» (88 px a 18 px di testo) verrebbe tagliata.
    expect(bar.className).toContain("flex");
    expect(bar.className).not.toContain("grid-cols");
    for (const a of voci()) {
      for (const c of ["flex-auto", "whitespace-nowrap", "min-w-tap", "min-h-button", "text-card-title"]) expect(a.className.split(" "), `${a.textContent}: ${c}`).toContain(c);
    }
  });
});
