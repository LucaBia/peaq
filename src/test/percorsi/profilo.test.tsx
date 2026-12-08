import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AthletesScreen } from "@/components/app/Athletes";
import { RatingGuide, StageGuide } from "@/components/app/Guides";
import { ProfileScreen, type ProfileRating } from "@/components/app/Profile";
import { StatsScreen } from "@/components/app/Stats";
import type { RaceResult, RatingPoint } from "@/lib/app/stats";
import type { AthleteRow } from "@/lib/app/social";
import { mostra } from "@/test/aiuti";

/**
 * Area B dopo il confronto con Figma (9 dicembre): Profilo (B1), I miei numeri (B2), Tappa (B7), Come funziona il
 * rating (B8) e l'elenco degli atleti (B6), con i nomi che leggono i lettori di schermo.
 */
const rating = (over: Partial<ProfileRating> = {}): ProfileRating =>
  ({ discipline: "run", rating: 612, league: "cresta", provisional: false, placement_races_completed: 3, placement_races_required: 3, ...over });

describe("Profilo (Figma B1)", () => {
  it("il pettorale si legge con il suo nome; il rating è nel colore della lega e dice com'è andata l'ultima gara", async () => {
    await mostra(<ProfileScreen bib={236} username="giometto" ratings={[rating()]} level={7} xp={2310} racesDone={20} upcoming={[]} lastDelta={{ run: 24 }} />);
    expect(screen.getByText("236").textContent).toBe("Il tuo pettorale 236");
    expect(screen.getByText("612").style.color).toBe("rgb(225, 35, 45)");
    expect(screen.getByText("▲ +24 nell'ultima gara")).toBeTruthy();
  });

  it("una gara andata male ha la freccia in giù e il segno meno, non solo il colore", async () => {
    await mostra(<ProfileScreen bib={236} username="giometto" ratings={[rating({ rating: 438, league: "passo" })]} level={7} xp={2310} racesDone={20} upcoming={[]} lastDelta={{ run: -9 }} />);
    expect(screen.getByText("▼ −9 nell'ultima gara")).toBeTruthy();
    // Passo è una lega chiara: il numero usa la tonalità scura, che si legge su bianco.
    expect(screen.getByText("438").style.color).toBe("rgb(179, 85, 0)");
  });

  it("chi è nelle gare provvisorie legge quante ne mancano, al singolare e al plurale", async () => {
    const { unmount } = await mostra(<ProfileScreen bib={236} username="giometto" ratings={[rating({ rating: 300, league: "collina", provisional: true, placement_races_completed: 0 })]} level={1} xp={0} racesDone={0} upcoming={[]} />);
    expect(screen.getByText("Provvisorio · mancano 3 gare")).toBeTruthy();
    unmount();
    await mostra(<ProfileScreen bib={236} username="giometto" ratings={[rating({ rating: 300, league: "collina", provisional: true, placement_races_completed: 2 })]} level={1} xp={0} racesDone={1} upcoming={[]} />);
    expect(screen.getByText("Provvisorio · manca 1 gara")).toBeTruthy();
  });
});

describe("I miei numeri (Figma B2)", () => {
  const points: Record<"run" | "bike", RatingPoint[]> = {
    run: [{ at: "2026-06-07T08:00:00Z", rating: 468, delta: 58, eventTitle: "Parco Nord 5K" }, { at: "2026-10-12T08:00:00Z", rating: 612, delta: 24, eventTitle: "Colli Euganei 10K" }],
    bike: [],
  };
  const results: RaceResult[] = [{ sport: "run", status: "finished", position: 3, distanceM: 10000, timeMs: 2_478_000, eventTitle: "Colli Euganei 10K", at: "2026-10-12T08:00:00Z" }];

  it("gara migliore e record con il giorno; «Tutte le gare» subito dopo i numeri, prima dei record", async () => {
    await mostra(<StatsScreen bib={236} username="giometto" ratings={[{ discipline: "run", rating: 612, league: "cresta" }]} points={points} results={results} />);
    expect(screen.getByText("Parco Nord 5K · 7 giu")).toBeTruthy();
    expect(screen.getByText("oggi")).toBeTruthy();
    expect(screen.getByText("Colli Euganei 10K · 12 ott")).toBeTruthy();
    const tutte = screen.getByRole("link", { name: "Tutte le gare" });
    expect(tutte.getAttribute("href")).toBe("/app/races");
    expect(tutte.compareDocumentPosition(screen.getByRole("heading", { name: "Record personali" })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("il rating massimo di un'altra gara dice quando e dove", async () => {
    const giu = { ...points, run: [...points.run, { at: "2026-11-02T08:00:00Z", rating: 600, delta: -12, eventTitle: "Navigli 8K" }] };
    await mostra(<StatsScreen bib={236} username="giometto" ratings={[{ discipline: "run", rating: 600, league: "cresta" }]} points={giu} results={results} />);
    expect(screen.getByText("12 ott · Colli Euganei 10K")).toBeTruthy();
  });
});

describe("Tappa e rating (Figma B7, B8)", () => {
  it("la Tappa porta a «Invita un amico» e conta anche l'amico che finisce la prima gara", async () => {
    await mostra(<StageGuide level={7} xp={2310} />);
    expect(screen.getByRole("link", { name: /Invita un amico/ }).getAttribute("href")).toBe("/app/invite");
    expect(screen.getByText("Un amico finisce la prima gara")).toBeTruthy();
  });

  it("le sette spiegazioni del rating sono un elenco; la nota finale non è un ottavo punto", async () => {
    await mostra(<RatingGuide />);
    expect(screen.getAllByRole("listitem")).toHaveLength(7);
    expect(screen.getByText(/Il rating è separato dagli XP/).tagName).toBe("P");
  });
});

describe("Atleti (Figma B6)", () => {
  const atleta = (userId: string, username: string, following: boolean): AthleteRow => ({ userId, username, bib: 204, league: "cresta", discipline: "run", city: "Milano", following });

  it("ogni «Segui» dice chi: un elenco non legge «Segui, Segui, Segui»", async () => {
    await mostra(<AthletesScreen meId="io" followers={[atleta("u1", "elenab", true), atleta("u2", "saram", false)]} following={[]} tab="followers" onTab={() => {}} query="" onQuery={() => {}} results={undefined} onToggle={() => {}} />);
    expect(screen.getByRole("button", { name: "Segui già elenab" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Segui saram" })).toBeTruthy();
  });
});
