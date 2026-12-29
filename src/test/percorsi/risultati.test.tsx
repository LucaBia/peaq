import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { RaceRankingScreen } from "@/components/app/RaceRanking";
import { CityMoveScreen, RaceResultScreen } from "@/components/app/RaceResult";
import { toCityMove, toRaceClub, toRaceGroups, type MyRaceResult, type RankingRowDb } from "@/lib/app/results";
import { gara, mostra } from "@/test/aiuti";

/**
 * Dopo la gara: «Risultato della gara» (RaceResult.tsx) e «Risultati», la classifica partenza per partenza
 * (RaceRanking.tsx). Regole controllate: conta l'ordine d'arrivo tra chi parte insieme, i tempi degli altri non si
 * vedono mai, sotto i 5 classificati il rating non cambia, chi non parte o è squalificato non cambia niente.
 */
const corsa = gara({ startsAt: "2026-11-14T18:15:00Z" });
const riga = (over: Partial<RankingRowDb>): RankingRowDb =>
  ({ user_id: "x", username: "x", bib_number: null, status: "finished", place: null, league: "collina", wave_number: 1, wave_leagues: ["valle", "collina"], delta: null, classified: 6, is_me: false, ...over });
// La classifica come la dà il database: due partenze, io terza nella prima; una atleta della prima non è visibile.
const classifica = toRaceGroups([
  riga({ user_id: "u1", username: "marcot", bib_number: 204, place: 1, delta: 31 }),
  riga({ user_id: "u2", username: "giuliar", bib_number: 151, place: 2, league: "valle", delta: 28 }),
  riga({ user_id: "io", username: "elenab", bib_number: 236, place: 3, delta: 26, is_me: true }),
  riga({ user_id: "u4", username: "paolov", bib_number: 410, place: 4, delta: -9 }),
  riga({ user_id: "u5", username: "annam", bib_number: 502, status: "dnf", place: null, delta: -30 }),
  riga({ user_id: "u6", username: "sarac", bib_number: 318, place: 1, league: "passo", wave_number: 2, wave_leagues: ["passo"], delta: null, classified: 3 }),
  riga({ user_id: "u7", username: "lucap", bib_number: 377, place: 2, league: "passo", wave_number: 2, wave_leagues: ["passo"], delta: null, classified: 3 }),
  // Non partiti e squalificati non entrano in classifica.
  riga({ user_id: "u8", username: "assente", status: "dns" }),
  riga({ user_id: "u9", username: "fuori", status: "dsq" }),
]);
const mio = (over: Partial<MyRaceResult> = {}): MyRaceResult => ({
  status: "finished", sport: "run", place: 3, classified: 6, km: 10, timeMs: 2_730_000, ratingBefore: 312, ratingAfter: 338, leagueBefore: "collina", leagueAfter: "collina", rated: true, move: null,
  xp: 227, xpLines: [{ k: "finished", xp: 100 }, { k: "km", xp: 50 }, { k: "podium", xp: 25 }, { k: "rating", xp: 52 }], stage: { stage: 2, up: true, progress: { have: 27, need: 250 } }, publishedAt: "2026-11-15T08:00:00Z", ...over,
});
const risultato = (r: MyRaceResult, altro: Partial<Parameters<typeof RaceResultScreen>[0]> = {}) =>
  <RaceResultScreen event={corsa} result={r} bib={236} username="elenab" groups={classifica} athleteLinks {...altro} />;

beforeEach(() => { localStorage.clear(); });

describe("risultato della gara", () => {
  it("terza nella mia partenza: posto, podio, rating prima e dopo, XP riga per riga e Tappa", async () => {
    await mostra(risultato(mio(), { cityMove: toCityMove({ city_id: "it-milano", city: "Milano", discipline: "run", rank_before: 41, rank_after: 20, total_after: 180 }) }));
    expect(screen.getByText("3°")).toBeTruthy();
    expect(screen.getByText("Terzo posto")).toBeTruthy();
    expect(screen.getByText("su 6 nella tua partenza")).toBeTruthy();
    expect(screen.getByText("Collina · 6 atleti")).toBeTruthy();
    // Il rating: da quanto a quanto (anche per chi usa un lettore di schermo), la variazione e i punti alla lega dopo.
    expect(screen.getByText("Rating da 312 a 338")).toBeTruthy();
    expect(screen.getAllByText("+26").length).toBeGreaterThan(0);
    expect(screen.getByText("Collina · 12 punti a Passo")).toBeTruthy();
    // Il podio è disegnato 2-1-3: chi usa un lettore di schermo sente il posto di ognuno.
    const podio = screen.getByRole("heading", { name: "Podio" }).closest("section")!;
    expect(podio.textContent).toContain("1° posto: marcot");
    expect(podio.textContent).toContain("3° posto: Tu");
    // Gli XP: 100 a gara finita, 5 per km di corsa, 25 per il terzo posto, 2 per ogni punto di rating.
    expect(screen.getByText("+227 XP")).toBeTruthy();
    const xp = Object.fromEntries([...document.querySelectorAll("ul li")].map((li) => [li.firstElementChild!.textContent, li.lastElementChild!.textContent]));
    expect(xp).toMatchObject({ "Gara finita": "+100", "10 km": "+50", "3° nella tua partenza": "+25", "Punti di rating (+26)": "+52" });
    expect(screen.getByText(/^Tappa 2/).textContent).toContain("Sei salito!");
    expect(screen.getByText("27 / 250 XP")).toBeTruthy();
    // La classifica della città: da dove a dove.
    const citta = screen.getByRole("link", { name: /Classifica di Milano/ });
    expect(citta.textContent).toContain("#41 › #20");
    expect(citta.textContent).toContain("▲ 21 posizioni");
    expect(screen.getByRole("link", { name: "Condividi il risultato" })).toBeTruthy();
  });

  it("i tempi degli altri non si vedono mai: c'è solo il mio, con il mio ritmo", async () => {
    await mostra(risultato(mio()));
    expect(screen.getByText("45:30")).toBeTruthy();
    expect(screen.getByText("4:33/km")).toBeTruthy();
    // Nella classifica della mia partenza: posto, nome, pettorale e lega, variazione di rating. Nessun altro tempo.
    expect(screen.getAllByText(/^\d{1,2}:\d{2}(:\d{2})?$/)).toHaveLength(1);
    const io = screen.getByText("elenab (tu)").closest("li")!;
    expect(io.textContent).toContain("#236 · Collina");
    expect(io.textContent).toContain("+26");
    expect(screen.getByText("paolov").closest("li")!.textContent).toContain("−9");
    // Chi si è ritirato è dopo chi è arrivato, senza posto.
    expect(screen.getByText("annam").closest("li")!.textContent).toContain("Rit.");
    expect(screen.queryByText("sarac")).toBeNull();
    expect(screen.queryByText("assente")).toBeNull();
    expect(screen.getByText("Partenza Valle e Collina · 6 atleti")).toBeTruthy();
    // Sei classificati, cinque visibili: l'altra ha il profilo non pubblico.
    expect(screen.getByText("Un altro atleta in classifica non è visibile.")).toBeTruthy();
  });

  it("scheda del club: nome, punti, compagni con il posto e «Classifica club»; senza tempi né posizione in città", async () => {
    const club = toRaceClub({ club_id: "c1", name: "Whyrun Milano", color: "blue", sport: "run", members: 8, in_race: 3, counted: 3, finish_points: 10, user_ids: ["io", "u1", "u4", "u5"] });
    await mostra(risultato(mio(), { club }));
    const scheda = screen.getByRole("heading", { name: "Whyrun Milano" }).closest("section")!;
    expect(scheda.textContent).toContain("+30 punti club");
    // Solo chi è arrivato (annam si è ritirata) e non io; mai i tempi.
    expect(scheda.textContent).toContain("Compagni in gara: marcot 1°, paolov 4°");
    expect(scheda.textContent).not.toMatch(/#\d|\d:\d\d/);
    expect(scheda.querySelector("a")!.textContent).toBe("Classifica club");
  });

  it("senza club (o con il database non aggiornato) la scheda non c'è", async () => {
    await mostra(risultato(mio(), { club: null }));
    expect(screen.queryByText("Classifica club")).toBeNull();
  });

  it("pari merito sul podio: tutti e due sullo stesso gradino, il terzo resta vuoto (posti 1, 2, 2, 4)", async () => {
    const pari = toRaceGroups([
      riga({ user_id: "u1", username: "marcot", place: 1 }), riga({ user_id: "u2", username: "giuliar", place: 2 }),
      riga({ user_id: "io", username: "elenab", place: 2, is_me: true }), riga({ user_id: "u4", username: "paolov", place: 4 }),
    ]);
    await mostra(risultato(mio({ place: 2 }), { groups: pari }));
    const podio = screen.getByRole("heading", { name: "Podio" }).closest("section")!;
    expect(podio.textContent).toContain("2° posto: Tu, giuliar");
    expect(podio.textContent).not.toContain("3° posto");
  });

  it("primo posto: lo dice in grande", async () => {
    await mostra(risultato(mio({ place: 1 })));
    expect(screen.getByText("1°")).toBeTruthy();
    expect(screen.getByText("Primo posto")).toBeTruthy();
  });

  it("bici: la velocità media al posto del ritmo; il secondo posto ha il suo nome", async () => {
    await mostra(risultato(mio({ sport: "bike", place: 2, km: 18, timeMs: 1_905_000 })));
    expect(screen.getByText("Secondo posto")).toBeTruthy();
    expect(screen.getByText(/· 14 nov · Bici$/)).toBeTruthy();
    expect(screen.getByText("Velocità media")).toBeTruthy();
    expect(screen.getByText("34 km/h")).toBeTruthy();
    expect(screen.queryByText(/\/km$/)).toBeNull();
    expect(screen.getByRole("link", { name: "Risultati completi" }).getAttribute("href")).toContain("/ranking");
  });

  it("meno di 5 classificati nella partenza: il rating resta, e spiega perché; gli XP ci sono lo stesso", async () => {
    await mostra(risultato(mio({ classified: 3, rated: false, ratingAfter: 312, xpLines: [{ k: "finished", xp: 100 }, { k: "km", xp: 50 }], xp: 150 })));
    expect(screen.getByText("Il rating non cambia: servono almeno 5 atleti classificati nella stessa partenza.")).toBeTruthy();
    expect(screen.queryByText(/^Rating da /)).toBeNull();
    expect(screen.getByText("+150 XP")).toBeTruthy();
  });

  it("ritirato: 30 XP più i km fatti, in classifica dopo chi è arrivato", async () => {
    await mostra(risultato(mio({ status: "dnf", place: null, timeMs: null, km: 4, ratingAfter: 282, xp: 50, xpLines: [{ k: "dnf", xp: 30 }, { k: "km", xp: 20 }], stage: null })));
    expect(screen.getByText("Ti sei ritirato: in classifica sei dopo chi è arrivato.")).toBeTruthy();
    expect(screen.getByText("+50 XP")).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Condividi il risultato" })).toBeNull();
  });

  it("non partito o squalificato: rating e XP restano come prima, e non c'è niente da festeggiare", async () => {
    await mostra(risultato(mio({ status: "dns", place: null, timeMs: null, ratingAfter: null, xp: 0, xpLines: [], stage: null })));
    expect(screen.getByText("Non sei partito: rating e XP restano come prima.")).toBeTruthy();
    expect(screen.queryByText("XP guadagnati")).toBeNull();
    expect(screen.queryByText("Rating corsa")).toBeNull();
    cleanup();
    await mostra(risultato(mio({ status: "dsq", place: null, timeMs: null, ratingAfter: null, xp: 0, xpLines: [], stage: null })));
    expect(screen.getByText("Squalifica: rating e XP restano come prima.")).toBeTruthy();
    expect(screen.queryByText("XP guadagnati")).toBeNull();
  });

  it("promozione: prima la schermata nel colore della nuova lega, una volta sola per gara", async () => {
    const promosso = mio({ ratingBefore: 338, ratingAfter: 361, leagueAfter: "passo", move: "up", xpLines: [{ k: "finished", xp: 100 }, { k: "promotion", xp: 150 }], xp: 250 });
    await mostra(risultato(promosso), { pagina: false });
    const festa = await screen.findByRole("dialog");
    expect(festa.textContent).toContain("Promosso");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Sei in\nPasso");
    expect(screen.getByText("Il tuo nuovo pettorale")).toBeTruthy();
    expect(screen.getByRole("img", { name: "PEAQ 236 — elenab — Corsa — Passo" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Continua" }));
    // Sotto c'è il risultato, con i 150 XP della promozione e il modo di rivedere la schermata.
    expect(await screen.findByRole("heading", { name: "Risultato della gara" })).toBeTruthy();
    expect(screen.getByText("Promozione di lega").parentElement!.textContent).toContain("+150");
    expect(screen.getByRole("button", { name: /Promosso in Passo/ })).toBeTruthy();
    expect(screen.getByText("Nuovo pettorale sbloccato")).toBeTruthy();
    expect(screen.getByText("Pettorale Passo")).toBeTruthy();
    // Chiusa la schermata, il focus va al titolo; riaperta dalla riga del rating, torna a quella riga.
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Risultato della gara" })));
    fireEvent.click(screen.getByRole("button", { name: /Promosso in Passo/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Continua" }));
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: /Promosso in Passo/ })));
    cleanup();
    // Alla seconda apertura si va dritti al risultato.
    await mostra(risultato(promosso));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("retrocessione: stessa schermata, senza festa, con il pettorale della prossima gara", async () => {
    await mostra(risultato(mio({ ratingBefore: 205, ratingAfter: 174, leagueAfter: "valle", move: "down" })), { pagina: false });
    const avviso = await screen.findByRole("dialog");
    expect(avviso.textContent).toContain("Retrocessione");
    expect(screen.getByText("Il tuo pettorale alla prossima gara")).toBeTruthy();
    expect(screen.getByText("Si risale una gara alla volta.")).toBeTruthy();
  });
});

describe("la tua nuova posizione (Figma E5)", () => {
  it("dopo una promozione: «promosso in…», i posti guadagnati sul mio rigo e «1 punto avanti»", async () => {
    const promosso = mio({ ratingBefore: 338, ratingAfter: 361, leagueAfter: "passo", move: "up" });
    const vicini = [
      { userId: "u1", username: "marcot", rating: 362, league: "passo" as const, rank: 19 },
      { userId: "io", username: "elenab", rating: 361, league: "passo" as const, rank: 20 },
      { userId: "u3", username: "paolov", rating: 355, league: "passo" as const, rank: 21 },
    ];
    await mostra(<CityMoveScreen event={corsa} result={promosso} move={toCityMove({ city_id: "it-milano", city: "Milano", discipline: "run", rank_before: 41, rank_after: 20, total_after: 180 })}
      today={{ near: vicini, mine: vicini[1]!, ahead: vicini[0] }} userId="io" athleteLinks />);
    expect(screen.getByText("Rating 338 › 361 · promosso in Passo")).toBeTruthy();
    expect(screen.getByText("Tu · elenab").closest("li")!.textContent).toContain("▲ 21");
    expect(screen.getByText("1 punto avanti")).toBeTruthy();
  });
});

describe("classifica della gara", () => {
  it("si apre sulla mia partenza; «Tutte» le mostra una sotto l'altra, ognuna con i suoi posti", async () => {
    await mostra(<RaceRankingScreen event={corsa} groups={classifica} athleteLinks />);
    expect(screen.getByText("14 nov · 10 km · 9 atleti")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Valle e Collina" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByText("elenab (tu)")).toBeTruthy();
    expect(screen.queryByText("sarac")).toBeNull();
    // Gli altri atleti si aprono; il mio rigo no.
    expect(screen.getByText("marcot").closest("a")!.getAttribute("href")).toBe("/app/athletes/u1");
    expect(screen.getByText("elenab (tu)").closest("a")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Tutti" }));
    expect(screen.getByRole("heading", { name: /Partenza Valle e Collina.*6 atleti/ })).toBeTruthy();
    expect(screen.getByRole("heading", { name: /Partenza Passo.*3 atleti/ })).toBeTruthy();
    // Due primi posti, uno per partenza: ci si confronta solo con chi parte insieme.
    expect(screen.getByText("marcot").closest("li")!.textContent).toMatch(/^1marcot/);
    expect(screen.getByText("sarac").closest("li")!.textContent).toMatch(/^1sarac/);
    // In una partenza con meno di 5 classificati il rating non si muove: trattino al posto della variazione.
    expect(screen.getByText("sarac").closest("li")!.textContent).toMatch(/—$/);
    expect(screen.getByText("Altri 2 atleti in classifica non sono visibili.")).toBeTruthy();
    expect(screen.getByText("Conta l'ordine d'arrivo tra chi parte insieme. I tempi degli altri non si vedono.")).toBeTruthy();
  });

  it("prima della pubblicazione dice quando arriva", async () => {
    await mostra(<RaceRankingScreen event={corsa} groups={[]} athleteLinks />);
    expect(screen.getByText("La classifica arriva quando i risultati vengono pubblicati.")).toBeTruthy();
  });
});
