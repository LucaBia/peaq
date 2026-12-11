import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AthletesScreen } from "@/components/app/Athletes";
import { RatingGuide, StageGuide } from "@/components/app/Guides";
import { ProfileScreen, type ProfileRating } from "@/components/app/Profile";
import { InboxScreen, RacesScreen, StatsScreen } from "@/components/app/Stats";
import type { MyRace, RaceResult, RatingPoint } from "@/lib/app/stats";
import { followErrorOf, type AthleteRow } from "@/lib/app/social";
import { gara, mostra, tra } from "@/test/aiuti";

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

  it("l'ultima gara che non ha mosso il rating dice «invariato», non la gara prima (P42)", async () => {
    await mostra(<ProfileScreen bib={236} username="giometto" ratings={[rating()]} level={7} xp={2310} racesDone={20} upcoming={[]} lastDelta={{ run: null }} />);
    expect(screen.getByText("invariato nell'ultima gara")).toBeTruthy();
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

describe("Prossime gare nel Profilo (Figma B1, deciso il 9 dicembre: le mie gare)", () => {
  const profilo = (over: Partial<Parameters<typeof ProfileScreen>[0]> = {}) =>
    <ProfileScreen bib={236} username="giometto" ratings={[rating()]} level={7} xp={2310} racesDone={20} upcoming={[]} {...over} />;
  // Night 10K tra 5 ore: la lobby (aperta da 24 ore prima del via) è già aperta.
  const night = gara({ id: "e1", title: "Night 10K", startsAt: tra(5), location: "Milano" });
  const grappa = gara({ id: "e2", title: "Monte Grappa Hill Run", startsAt: "2031-11-15T08:00:00Z", location: "Bassano" });
  const panettone = gara({ id: "e3", title: "Panettone Run 10K", startsAt: "2031-12-06T09:00:00Z", location: "Milano" });

  it("la prima gara con il posto è la card blu, con «Lobby ›» a lobby aperta; le altre dicono il posto in lista e quando apre la lobby", async () => {
    await mostra(profilo({ upcoming: [night, grappa, panettone], mine: {
      e1: { status: "confirmed", league: "cresta" }, e2: { status: "waiting", league: "cresta", waitingPosition: 5 }, e3: { status: "confirmed", league: "cresta" },
    } }));
    expect(screen.getByText("La tua prossima gara")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Night 10K" }).getAttribute("href")).toBe("/app/events/e1");
    expect(screen.getByRole("link", { name: "Lobby · Night 10K" }).getAttribute("href")).toBe("/app/events/e1/lobby");
    expect(screen.getByText("Parti con Cresta · lobby aperta")).toBeTruthy();
    expect(screen.getByText(/^(Oggi|Domani)$/)).toBeTruthy();
    const attesa = screen.getByRole("link", { name: /Monte Grappa Hill Run/ });
    expect(attesa.getAttribute("href")).toBe("/app/events/e2");
    expect(attesa.textContent).toContain("In lista d'attesa · 5°");
    expect(screen.getByRole("link", { name: /Panettone Run 10K/ }).textContent).toContain("La lobby apre il 5 dic");
    expect(screen.getByRole("link", { name: "Vedi tutte" }).getAttribute("href")).toBe("/app/races");
  });

  it("senza un posto confermato niente card blu: da pagare e posto offerto stanno nell'elenco", async () => {
    await mostra(profilo({ upcoming: [grappa, panettone], mine: { e2: { status: "pending_payment", league: "cresta" }, e3: { status: "offered", league: null } } }));
    expect(screen.queryByText("La tua prossima gara")).toBeNull();
    expect(screen.getByRole("link", { name: /Monte Grappa Hill Run/ }).textContent).toContain("Da pagare");
    expect(screen.getByRole("link", { name: /Panettone Run 10K/ }).textContent).toContain("Posto offerto: confermalo");
  });

  it("la card blu dice quanti giorni mancano; senza lobby aperta è tutta un link alla gara e «Info ›» è solo un segno", async () => {
    await mostra(profilo({ upcoming: [grappa], mine: { e2: { status: "confirmed", league: "passo" } } }));
    expect(screen.getByText(/^Tra \d+ giorni$/)).toBeTruthy();
    expect(screen.getByText("Parti con Passo · la lobby apre il 14 nov")).toBeTruthy();
    expect(screen.queryByRole("link", { name: /Lobby/ })).toBeNull();
    expect(screen.getByText("Info").closest("[aria-hidden]")).toBeTruthy();
  });

  it("con corsa e bici le gare seguono l'interruttore, come Figma B1 Run e Bike", async () => {
    const gravel = gara({ id: "b1", title: "Colli Berici Gravel", discipline: "bike", startsAt: "2031-11-21T09:00:00Z", location: "Vicenza" });
    await mostra(profilo({ ratings: [rating(), rating({ discipline: "bike", rating: 438, league: "passo" })], upcoming: [grappa, gravel],
      mine: { e2: { status: "confirmed", league: "cresta" }, b1: { status: "confirmed", league: "passo" } } }));
    expect(screen.getByRole("link", { name: "Monte Grappa Hill Run" })).toBeTruthy();
    expect(screen.queryByText("Colli Berici Gravel")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Bici" }));
    expect(screen.getByRole("link", { name: "Colli Berici Gravel" })).toBeTruthy();
    expect(screen.queryByText("Monte Grappa Hill Run")).toBeNull();
  });

  it("chi non ha mai corso: «Ancora nessuna gara» e «Trova la tua prima gara», che porta a Eventi (Figma B1 · nuovo iscritto)", async () => {
    await mostra(profilo({ racesDone: 0 }));
    expect(screen.getByRole("heading", { name: "Prossima gara" })).toBeTruthy();
    expect(screen.getByText("Ancora nessuna gara")).toBeTruthy();
    expect(screen.getByText("Fai una gara per avere il tuo primo vero rating.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Trova la tua prima gara" }).getAttribute("href")).toBe("/app/events");
  });

  it("chi ha già corso e non ha gare in programma non legge «primo vero rating»", async () => {
    await mostra(profilo());
    expect(screen.getByText("Nessuna gara in programma")).toBeTruthy();
    expect(screen.queryByText("Ancora nessuna gara")).toBeNull();
    expect(screen.getByRole("link", { name: "Trova una gara" }).getAttribute("href")).toBe("/app/events");
  });

  it("mentre le gare si leggono gira la rotella: non dice «nessuna gara»", async () => {
    await mostra(profilo({ upcoming: undefined, racesDone: 0 }));
    expect(screen.getByRole("status").textContent).toContain("Caricamento…");
    expect(screen.queryByText("Ancora nessuna gara")).toBeNull();
  });

  it("la landing passa solo la gara di esempio, senza iscrizioni: è la prossima gara", async () => {
    await mostra(profilo({ upcoming: [grappa] }));
    expect(screen.getByText("La tua prossima gara")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Monte Grappa Hill Run" })).toBeTruthy();
    expect(screen.getByText("La lobby apre il 14 nov")).toBeTruthy();
  });
});

describe("Le mie gare (Figma B3)", () => {
  it("prossime: il giorno sul riquadro, lo stato con i colori della scheda Eventi e accanto lega e lobby, o il posto in lista", async () => {
    const night = gara({ id: "e1", title: "Night 10K", startsAt: "2031-11-10T18:15:00Z", location: "Milano", distanceM: 10000, signup: "register" });
    const grappa = gara({ id: "e2", title: "Monte Grappa Hill Run", startsAt: "2031-11-15T08:00:00Z", location: "Bassano", signup: "register" });
    await mostra(<RacesScreen upcoming={[night, grappa]} results={[]} mine={{ e1: { status: "confirmed", league: "cresta" }, e2: { status: "waiting", league: null, waitingPosition: 5 } }} />);
    const riga = screen.getByRole("link", { name: /Night 10K/ });
    expect(riga.textContent).toContain("10nov");
    expect(riga.textContent).toContain("Milano · 10 km");
    expect(screen.getByText("Iscritto").className).toContain("bg-success");
    expect(screen.getByText("Parti con Cresta · la lobby apre il 9 nov")).toBeTruthy();
    expect(screen.getByText("In lista d'attesa").className).toContain("bg-primary");
    expect(screen.getByText("Sei 5° in lista")).toBeTruthy();
    // Una sola disciplina: niente Corsa/Bici.
    expect(screen.queryByRole("button", { name: "Bici" })).toBeNull();
  });

  // Gare del 2025: il mese si scrive con l'anno, qualunque sia il giorno in cui girano le prove.
  const fatte: RaceResult[] = [
    { sport: "run", status: "finished", position: 3, distanceM: 10000, timeMs: 2_478_000, eventTitle: "Colli Euganei 10K", at: "2025-10-12T08:00:00Z", eventId: "e1" },
    { sport: "run", status: "dnf", position: null, distanceM: 8000, timeMs: null, eventTitle: "Padova Night Run", at: "2025-09-28T18:00:00Z", eventId: "e2" },
    { sport: "run", status: "finished", position: 2, distanceM: 5000, timeMs: 1_198_000, eventTitle: "Brenta River 5K", at: "2025-09-14T08:00:00Z", eventId: "e3" },
  ];
  const corsa = (over: Partial<MyRace>): MyRace => ({ eventId: "e1", sport: "run", title: null, at: null, status: "finished", place: null, rated: true, ratingBefore: 588, ratingAfter: 612,
    league: "cresta", leagueAfter: "cresta", promoted: false, xp: 0, km: null, ...over });

  it("fatte, prima dello script 34: le gare per mese con posto, distanza e tempo; il riepilogo senza XP; ogni gara apre il suo risultato", async () => {
    await mostra(<RacesScreen upcoming={[]} results={fatte} extra={null} />);
    fireEvent.click(screen.getByRole("button", { name: "Fatte" }));
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual(["Ottobre 2025", "Settembre 2025"]);
    expect(screen.getAllByRole("term").map((x) => x.textContent)).toEqual(["Gare", "Podi"]);
    expect(screen.getAllByRole("definition").map((x) => x.textContent)).toEqual(["2", "2"]);
    expect(screen.getByText("3°")).toBeTruthy();
    expect(screen.getByText("12 ott · 10 km · 41:18")).toBeTruthy();
    expect(screen.getByText("28 set · 8 km · Ritirato")).toBeTruthy();
    expect(screen.queryByText("Rating")).toBeNull();
    expect(screen.getByRole("link", { name: /Colli Euganei 10K/ }).getAttribute("href")).toBe("/app/events/e1/result");
  });

  it("fatte, con lo script 34: variazione con segno e colore, lega con il rating prima e dopo, XP di ogni gara e nel riepilogo", async () => {
    const extra = {
      e1: corsa({ eventId: "e1", place: 3, xp: 223 }),
      e2: corsa({ eventId: "e2", status: "dnf", ratingBefore: 594, ratingAfter: 588, xp: 30 }),
      // Meno di 5 classificati nella partenza: il rating non si muove.
      e3: corsa({ eventId: "e3", place: 2, rated: false, ratingBefore: 571, ratingAfter: 571, xp: 165 }),
    };
    await mostra(<RacesScreen upcoming={[]} results={fatte} extra={extra} />);
    fireEvent.click(screen.getByRole("button", { name: "Fatte" }));
    expect(screen.getAllByRole("term").map((x) => x.textContent)).toEqual(["Gare", "Podi", "XP guadagnati"]);
    expect(screen.getAllByRole("definition").map((x) => x.textContent)).toEqual(["2", "2", "418"]);
    expect(screen.getByText("+24").className).toContain("text-success");
    expect(screen.getByText("−6").className).toContain("text-destructive");
    // Cresta su bianco: il rosso della lega, che arriva a 4,5:1.
    expect(screen.getByText("Cresta · 588 › 612").style.color).toBe("rgb(225, 35, 45)");
    expect(screen.getByText("12 ott · 10 km · 41:18 · +223 XP")).toBeTruthy();
    expect(screen.getByText("28 set · 8 km · Ritirato · +30 XP")).toBeTruthy();
    expect(screen.getByText("invariato")).toBeTruthy();
    expect(screen.getByText("Cresta · 571")).toBeTruthy();
    // Il lettore di schermo legge una frase, non la freccia.
    const riga = screen.getByRole("link", { name: /Colli Euganei 10K/ });
    expect(riga.textContent).toContain("Rating +24, da 588 a 612, in Cresta");
    expect(screen.getByRole("link", { name: /Brenta River 5K/ }).textContent).toContain("Rating invariato, 571, in Cresta");
  });

  it("corsa e bici: Corsa/Bici divide le gare fatte e il riepilogo", async () => {
    const bici: RaceResult = { sport: "bike", status: "finished", position: 5, distanceM: 32000, timeMs: null, eventTitle: "Monte Venda Climb", at: "2025-10-04T08:00:00Z", eventId: "b1" };
    await mostra(<RacesScreen upcoming={[]} results={[...fatte, bici]} extra={{ b1: corsa({ eventId: "b1", sport: "bike", league: "passo", ratingBefore: 447, ratingAfter: 438, xp: 132 }) }} />);
    fireEvent.click(screen.getByRole("button", { name: "Fatte" }));
    expect(screen.queryByText("Monte Venda Climb")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Bici" }));
    expect(screen.getByText("Monte Venda Climb")).toBeTruthy();
    expect(screen.queryByText("Colli Euganei 10K")).toBeNull();
    expect(screen.getAllByRole("definition").map((x) => x.textContent)).toEqual(["1", "0", "132"]);
    expect(screen.getByText("Passo · 447 › 438").style.color).toBe("rgb(179, 85, 0)");
  });
});

describe("Notifiche (Figma B5)", () => {
  it("divise in «Oggi» e «Precedenti»: quelle di oggi dicono l'ora, le altre il giorno", async () => {
    const avviso = (id: string, created_at: string) => ({ id, kind: "new_stage", actor_id: null, actor_username: null, event_id: null, event_title: null, unread: false, created_at });
    await mostra(<InboxScreen items={[avviso("n1", new Date().toISOString()), avviso("n2", "2026-12-06T09:00:00Z")]} />);
    const [oggi, prima] = screen.getAllByRole("heading", { level: 2 });
    expect([oggi!.textContent, prima!.textContent]).toEqual(["Oggi", "Precedenti"]);
    expect(screen.getByText("6 dic")).toBeTruthy();
    expect(screen.getAllByText(/^\d{2}:\d{2}$/)).toHaveLength(1);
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

  it("il limite giornaliero dei «segui» lo dice chiaro, anche dalla lista (P44)", async () => {
    expect([followErrorOf(new Error("not_accepting")), followErrorOf({ message: "too_many_follows" }), followErrorOf(new Error("Failed to fetch")), followErrorOf(null)])
      .toEqual(["refused", "tooMany", "failed", "failed"]);
    await mostra(<AthletesScreen meId="io" followers={[atleta("u2", "saram", false)]} following={[]} tab="followers" onTab={() => {}} query="" onQuery={() => {}} results={undefined} followError="tooMany" onToggle={() => {}} />);
    expect(screen.getByText("Oggi hai già iniziato a seguire 50 atleti, il massimo. Riprova domani.")).toBeTruthy();
  });
});

describe("Profilo · ordine dell'11 dicembre", () => {
  it("i numeri stanno sopra Corsa/Bici e la riga del club non c'è più (il club ha la sua scheda)", async () => {
    await mostra(<ProfileScreen bib={236} username="giometto" ratings={[rating(), rating({ discipline: "bike", rating: 380, league: "passo" })]} level={7} xp={2310} racesDone={20} upcoming={[]} />);
    const testo = document.body.textContent ?? "";
    expect(testo.indexOf("Follower")).toBeGreaterThan(-1);
    expect(testo.indexOf("Follower")).toBeLessThan(testo.indexOf("Bici"));
    expect(testo.indexOf("Bici")).toBeLessThan(testo.indexOf("Rating corsa"));
    expect(testo).not.toContain("Entra in un club");
  });
});
