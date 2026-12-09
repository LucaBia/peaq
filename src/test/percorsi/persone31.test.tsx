import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PersonalScreen, PrivacyScreen } from "@/components/app/Account";
import { AthleteScreen } from "@/components/app/AthleteProfile";
import { ClubsScreen } from "@/components/app/Clubs";
import { Rankings } from "@/components/app/Rankings";
import { InboxScreen } from "@/components/app/Stats";
import { openWhileSuspended, SuspendedScreen } from "@/components/app/Suspended";
import { SuspensionBlock } from "@/components/admin/Suspension";
import { numberBand, suspensionError } from "@/lib/admin/people";
import { cityLockedUntil, lockedDay } from "@/lib/app/athlete";
import { toAthleteStats, type AthleteStatsDb } from "@/lib/app/stats";
import { clubsService, toClubRow, weekMove } from "@/lib/app/clubs";
import { rankingsService, toRankEntry } from "@/lib/app/rankings";
import { socialService, toAthletePublic } from "@/lib/app/social";
import { mostra } from "@/test/aiuti";
import { azzeraDb, chiamate, erroreDb, quandoRpc } from "@/test/dbFinto";

vi.mock("@/integrations/supabase/client", async () => ({ supabase: (await import("@/test/dbFinto")).supabase }));

/**
 * Blocco 31 (docs/sql/31): sospensione di un account, segnalazioni con il motivo e limiti, «Prossima gara» nel profilo
 * di un altro atleta, città di casa e «ospite», frecce della classifica dei club, avviso della Tessera PEAQ, numeri 1–100.
 */
beforeEach(() => { azzeraDb(); });
const mai = () => Promise.resolve();

describe("regole del blocco 31, senza schermate", () => {
  it("frecce dei club: posto di lunedì meno posto di adesso", () => {
    expect(weekMove(3, 1)).toEqual({ dir: "up", n: 2 });
    expect(weekMove(1, 2)).toEqual({ dir: "down", n: 1 });
    expect(weekMove(2, 2)).toEqual({ dir: "same", n: 0 });
    // Lunedì non era in classifica, o non lo è adesso: niente freccia.
    expect(weekMove(undefined, 2)).toBeNull();
    expect(weekMove(2, null)).toBeNull();
  });
  it("città: si cambia di nuovo 6 mesi dopo l'ultimo cambio; il primo cambio è libero", () => {
    const ora = Date.parse("2026-12-08T10:00:00Z");
    expect(cityLockedUntil(null, ora)).toBeNull();
    expect(cityLockedUntil("2026-10-01T10:00:00Z", ora)).toBe("2027-04-01");
    expect(cityLockedUntil("2026-05-01T10:00:00Z", ora)).toBeNull();
    expect(lockedDay({ message: "city_locked", details: "2027-04-01" })).toBe("2027-04-01");
    expect(lockedDay({ message: "city_locked" })).toBeNull();
  });
  it("numeri da 1 a 100: 1–50 amici, 51–100 premio della Tappa 20", () => {
    expect([1, 50, 51, 100].map(numberBand)).toEqual(["friends", "friends", "prize", "prize"]);
  });
  it("classifica: «ospite» solo quando il database lo dice", () => {
    expect(toRankEntry({ user_id: "u", username: "x", rating: 300, league: "collina", rank: "2", guest: true }).guest).toBe(true);
    expect("guest" in toRankEntry({ user_id: "u", username: "x", rating: 300, league: "collina", rank: 2, guest: false })).toBe(false);
  });
  it("sospensione: i rifiuti del database che il pannello sa spiegare", () => {
    expect(suspensionError(new Error("is_admin"))).toBe("is_admin");
    expect(suspensionError(new Error("Failed to fetch"))).toBeNull();
  });
});

describe("servizi del blocco 31 con il database finto", () => {
  it("segnalare con il motivo; prima dello script 31 la segnalazione parte lo stesso, senza motivo", async () => {
    quandoRpc("report_athlete", null);
    await socialService.report("u1", "fake", "  finge di essere un altro ");
    expect(chiamate("report_athlete")).toEqual([{ _user_id: "u1", _reason: "fake", _details: "finge di essere un altro" }]);
    azzeraDb();
    quandoRpc("report_athlete", (a: Record<string, unknown>) => { if ("_reason" in a) throw new Error("Could not find the function public.report_athlete(_details, _reason, _user_id) in the schema cache"); return null; });
    await socialService.report("u1", "spam");
    expect(chiamate("report_athlete")).toEqual([{ _user_id: "u1", _reason: "spam", _details: null }, { _user_id: "u1" }]);
  });
  it("il limite delle segnalazioni arriva all'app come errore", async () => {
    quandoRpc("report_athlete", erroreDb("too_many_reports"));
    await expect(socialService.report("u1", "spam")).rejects.toThrow("too_many_reports");
  });
  it("frecce dei club: prima si salva la classifica della settimana, poi si legge; senza lo script 31 niente frecce", async () => {
    quandoRpc("save_club_week", true);
    quandoRpc("club_week_moves", [{ club_id: "a", week_rank: 2 }, { club_id: "b", week_rank: 1 }]);
    expect(await clubsService.weekRanks("run", "it-milano")).toEqual({ a: 2, b: 1 });
    expect(chiamate("save_club_week")).toEqual([{ _discipline: "run", _city_id: "it-milano" }]);
    azzeraDb();
    expect(await clubsService.weekRanks("run", "it-milano")).toEqual({});
  });
  it("classifica della città con gli ospiti; prima dello script 31 quella di chi ci abita", async () => {
    quandoRpc("city_ranking_guests", [{ user_id: "u1", username: "ospite", rating: 400, league: "passo", rank: 1, guest: true }]);
    expect((await rankingsService.city("run", "it-padova"))[0]).toMatchObject({ username: "ospite", guest: true });
    azzeraDb();
    quandoRpc("city_ranking", [{ user_id: "u2", username: "casa", rating: 300, league: "collina", rank: 1 }]);
    expect((await rankingsService.city("run", "it-padova")).map((e) => e.username)).toEqual(["casa"]);
  });
});

const atleta = toAthletePublic({
  user_id: "u2", username: "elenab", bib_number: 204, league: "cresta", discipline: "run", city: "Milano", following: false,
  run_rating: 598, run_league: "cresta", bike_rating: null, bike_league: null, level: 6, xp: 1400, races_done: 14, followers: 312, following_count: 205,
});

describe("profilo di un altro atleta (B9)", () => {
  it("la prossima gara porta alla pagina della gara", async () => {
    await mostra(<AthleteScreen athlete={atleta} isMe={false} stats={null} nextRace={{ eventId: "e1", title: "Night 10K", startsAt: "2031-01-14T18:15:00Z", city: "Milano" }} onToggle={() => {}} onReport={mai} onBlock={mai} />);
    const link = screen.getByRole("link", { name: "Apri la gara Night 10K" });
    expect(link.getAttribute("href")).toBe("/app/events/e1");
    expect(link.textContent).toContain("Prossima gara");
    expect(link.textContent).toContain("Milano");
  });
  it("l'ultima gara è l'ultima corsa, anche se non ha mosso il rating: «invariato», non «• 0» (P42)", async () => {
    const stats = toAthleteStats({ member_since: "2026-10-01T00:00:00Z", follows_me: false, city_rank: {},
      points: [{ discipline: "run", at: "2027-02-01T08:00:00Z", rating: 628, delta: 30, event_title: "Pilota" }],
      results: [
        { discipline: "run", status: "finished", position: 2, km: 2.37, delta: 30, event_title: "Pilota", at: "2027-01-31T15:05:00Z" },
        { discipline: "run", status: "finished", position: 3, km: 5, delta: 0, event_title: "Gara piccola", at: "2027-03-14T09:00:00Z" },
      ] } as AthleteStatsDb);
    await mostra(<AthleteScreen athlete={atleta} isMe={false} stats={stats} onToggle={() => {}} onReport={mai} onBlock={mai} />);
    expect(screen.getByText("invariato nell'ultima gara")).toBeTruthy();
    // Il grafico del rating parla delle sole gare con rating, e lo dice.
    expect(screen.getByText("+30 nell'ultima gara con rating")).toBeTruthy();
    expect(screen.getByText("Gara piccola").closest("li")!.textContent).toContain("invariato");
    expect(screen.getByText("Pilota").closest("li")!.textContent).toContain("▲ +30");
  });
  it("il club con il ruolo porta alla pagina del club; senza club (o senza lo script 36) la riga non c'è (Figma B9)", async () => {
    const { unmount } = await mostra(<AthleteScreen athlete={atleta} isMe={false} stats={null} club={{ id: "k1", name: "Whyrun Milano", color: "blue", role: "vice" }} onToggle={() => {}} onReport={mai} onBlock={mai} />);
    const link = screen.getByRole("link", { name: /Whyrun Milano/ });
    expect(link.getAttribute("href")).toBe("/app/clubs/k1");
    expect(link.textContent).toContain("Whyrun Milano · Vice");
    unmount();
    await mostra(<AthleteScreen athlete={atleta} isMe={false} stats={null} club={null} onToggle={() => {}} onReport={mai} onBlock={mai} />);
    expect(screen.queryByRole("link", { name: /Whyrun/ })).toBeNull();
  });
  it("segnalare: prima il motivo (il pulsante spento dice cosa manca), poi i dettagli facoltativi", async () => {
    const segnala = vi.fn(mai);
    await mostra(<AthleteScreen athlete={atleta} isMe={false} stats={null} onToggle={() => {}} onReport={segnala} onBlock={mai} />);
    expect(screen.queryByRole("link", { name: /Apri la gara/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Segnala o blocca" }));
    fireEvent.click(await screen.findByRole("button", { name: "Segnala il profilo" }));
    expect((screen.getByRole("button", { name: "Scegli un motivo" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getAllByRole("radio").map((r) => r.textContent)).toEqual(["Offese", "Spam", "Profilo falso", "Altro"]);
    fireEvent.click(screen.getByRole("radio", { name: "Profilo falso" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Racconta cosa è successo (facoltativo)" }), { target: { value: "Usa le foto di un altro" } });
    fireEvent.click(screen.getByRole("button", { name: "Invia segnalazione" }));
    await waitFor(() => expect(segnala).toHaveBeenCalledWith("fake", "Usa le foto di un altro"));
    expect(await screen.findByText("Segnalazione inviata: la guardiamo e rispondiamo entro 48 ore.")).toBeTruthy();
  });
  it("oltre le 20 segnalazioni del giorno l'app lo dice", async () => {
    await mostra(<AthleteScreen athlete={atleta} isMe={false} stats={null} onToggle={() => {}} onReport={() => Promise.reject(new Error("too_many_reports"))} onBlock={mai} />);
    fireEvent.click(screen.getByRole("button", { name: "Segnala o blocca" }));
    fireEvent.click(await screen.findByRole("button", { name: "Segnala il profilo" }));
    fireEvent.click(screen.getByRole("radio", { name: "Spam" }));
    fireEvent.click(screen.getByRole("button", { name: "Invia segnalazione" }));
    expect(await screen.findByText("Oggi hai già fatto 20 segnalazioni, il massimo. Riprova domani.")).toBeTruthy();
  });
});

describe("classifiche", () => {
  it("club: ▲ e ▼ rispetto a lunedì, – se è uguale", async () => {
    const club = (id: string, name: string, rank: number) => toClubRow({ club_id: id, name, slug: id, color: "blue", sport: "run", entry_mode: "open", members: 5, best: 1000, finishes: 0, score: 3000 - rank * 100, rank, mine: false, requested: false });
    await mostra(<ClubsScreen city="Milano" sport="run" onSport={() => {}} mine={null} onJoin={() => {}}
      clubs={[club("a", "Sempione Striders", 1), club("b", "CityLife Run Crew", 2), club("c", "Parco Nord Runners", 3), club("d", "Nuovi", 4)]} weekRanks={{ a: 2, b: 1, c: 3 }} />);
    expect(screen.getByLabelText("Salito di 1 da lunedì").textContent).toBe("▲ 1");
    expect(screen.getByLabelText("Sceso di 1 da lunedì").textContent).toBe("▼ 1");
    expect(screen.getByLabelText("Stessa posizione di lunedì").textContent).toBe("–");
    expect(screen.getAllByText(/[▲▼–]/).length).toBeGreaterThanOrEqual(3);
  });
  it("città: chi ha corso qui e abita altrove ha il segno «Ospite»", async () => {
    const e = (id: string, username: string, rating: number, rank: number, guest = false) => ({ userId: id, username, rating, league: "collina" as const, rank, ...(guest ? { guest } : {}) });
    await mostra(<Rankings me={{ userId: "me", username: "giometto", city: "Padova", ratings: { run: { rating: 300, league: "collina" } } }}
      entries={{ run: [e("a", "anna", 340, 1), e("b", "bruno", 330, 2), e("c", "carla", 320, 3), e("d", "dario", 310, 4, true)], bike: [] }} />);
    fireEvent.click(screen.getByRole("button", { name: "Vista elenco" }));
    expect(await screen.findByText("Collina · Ospite")).toBeTruthy();
    expect(screen.getByText(/«Ospite»: abita in un'altra città/)).toBeTruthy();
  });
  it("città: con un punto di distanza il singolare («1 punto avanti», «1 punto a Passo»)", async () => {
    await mostra(<Rankings me={{ userId: "me", username: "giometto", city: "Padova", ratings: { run: { rating: 349, league: "collina" } } }}
      entries={{ run: [{ userId: "a", username: "anna", rating: 350, league: "passo", rank: 1 }, { userId: "me", username: "giometto", rating: 349, league: "collina", rank: 2 }], bike: [] }} />);
    fireEvent.click(screen.getByRole("button", { name: "Vista elenco" }));
    expect(await screen.findByText("1 punto avanti")).toBeTruthy();
    expect(screen.getByText("1 punto a Passo")).toBeTruthy();
    expect(screen.getByText("su 2 runner")).toBeTruthy();
  });
});

describe("impostazioni", () => {
  it("Dati personali: la città cambiata da poco resta bloccata e dice da quando si può cambiare", async () => {
    await mostra(<PersonalScreen username="giometto" dob="1990-01-01" gender="male" cityId="it-padova" cityLabel="Padova, Veneto" cityLockedUntil="2027-06-01"
      details={{ first_name: null, last_name: null, emergency_contact_name: null, emergency_contact_phone: null }} onSettled={mai} />, { pagina: false });
    await screen.findByText("Dati personali");
    expect(screen.getByText("Puoi cambiarla dal 1 giugno 2027")).toBeTruthy();
    expect((screen.getByDisplayValue("Padova, Veneto") as HTMLInputElement).disabled).toBe(true);
    expect(screen.getByText("La città decide in quale classifica sei. Puoi cambiarla una volta ogni 6 mesi.")).toBeTruthy();
  });
  it("Privacy: l'interruttore «Mostra la mia prossima gara»", async () => {
    const cambia = vi.fn();
    await mostra(<PrivacyScreen privacy={{ public_profile: true, show_in_rankings: true, accept_followers: true, photo_consent: false }} nextRace={{ on: true, onChange: cambia }} />);
    const sw = screen.getByRole("switch", { name: /Mostra la mia prossima gara/ });
    expect(sw.getAttribute("aria-checked")).toBe("true");
    fireEvent.click(sw);
    expect(cambia).toHaveBeenCalledWith(false);
  });
  it("Privacy senza lo script 31: niente interruttore", async () => {
    await mostra(<PrivacyScreen privacy={{ public_profile: true, show_in_rankings: true, accept_followers: true, photo_consent: false }} />);
    expect(screen.queryByRole("switch", { name: /prossima gara/ })).toBeNull();
  });
});

describe("account sospeso e tessera", () => {
  it("il sospeso vede da quando, cosa non può fare e l'email per scriverci", async () => {
    const esci = vi.fn(mai);
    await mostra(<SuspendedScreen since="2026-12-01T10:00:00Z" onSignOut={esci} />);
    expect(screen.getByText("Account sospeso")).toBeTruthy();
    expect(screen.getByText(/sospeso dal 1 dicembre 2026/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Scrivi a peaqrace@gmail.com" }).getAttribute("href")).toMatch(/^mailto:peaqrace@gmail\.com\?subject=/);
    fireEvent.click(screen.getByRole("button", { name: "Esci" }));
    expect(esci).toHaveBeenCalled();
  });
  it("il sospeso può ancora scaricare i suoi dati ed eliminare l'account: Privacy e Impostazioni restano aperte, il resto no", async () => {
    await mostra(<SuspendedScreen since="2026-12-01T10:00:00Z" onSignOut={vi.fn(mai)} />);
    expect(screen.getByText("Anche da sospeso puoi scaricare i tuoi dati o eliminare l'account.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Scarica i miei dati" }).getAttribute("href")).toBe("/app/privacy");
    expect(screen.getByRole("link", { name: "Elimina account" }).getAttribute("href")).toBe("/app/settings");
    for (const aperta of ["/app/settings", "/app/privacy", "/app/settings/", "/app/events/431dd231"]) expect(openWhileSuspended(aperta)).toBe(true);
    for (const chiusa of ["/app", "/app/events", "/app/events/", "/app/events/431dd231/lobby", "/app/personal", "/app/settings-x", "/app/privacy/altro"]) expect(openWhileSuspended(chiusa)).toBe(false);
  });
  it("campanella: tessera pronta o non accettata, tutte e due aprono la pagina della Tessera PEAQ", async () => {
    const n = (id: string, kind: string) => ({ id, kind, actor_id: null, actor_username: null, event_id: null, event_title: null, unread: true, created_at: "2026-12-08T09:00:00Z" });
    await mostra(<InboxScreen items={[n("n1", "membership_done"), n("n2", "membership_rejected")]} />);
    expect(screen.getByRole("link", { name: /La tua Tessera PEAQ è pronta/ }).getAttribute("href")).toBe("/app/documents?doc=peaq");
    expect(screen.getByRole("link", { name: /non accettata: leggi il motivo/ }).getAttribute("href")).toBe("/app/documents?doc=peaq");
  });
});

describe("pannello · sospensione nella scheda atleta", () => {
  it("sospendere con il motivo: senza motivo il pulsante è spento e lo dice", async () => {
    quandoRpc("admin_suspension", { active: null, history: [] });
    quandoRpc("admin_suspend_account", null);
    await mostra(<SuspensionBlock userId="u1" username="prova_a" />, { pagina: false });
    fireEvent.click(await screen.findByRole("button", { name: "Sospendi l'account" }));
    expect((screen.getByRole("button", { name: "Scrivi il motivo (almeno 3 caratteri)" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText(/^Motivo/), { target: { value: "Offese in chat" } });
    fireEvent.click(screen.getByRole("button", { name: "Sospendi prova_a" }));
    await waitFor(() => expect(chiamate("admin_suspend_account")).toEqual([{ _user_id: "u1", _reason: "Offese in chat" }]));
  });
  it("un admin non si sospende: il pannello spiega perché", async () => {
    quandoRpc("admin_suspension", { active: null, history: [] });
    quandoRpc("admin_suspend_account", erroreDb("is_admin"));
    await mostra(<SuspensionBlock userId="u1" username="luca" />, { pagina: false });
    fireEvent.click(await screen.findByRole("button", { name: "Sospendi l'account" }));
    fireEvent.change(screen.getByLabelText(/^Motivo/), { target: { value: "Prova" } });
    fireEvent.click(screen.getByRole("button", { name: "Sospendi luca" }));
    expect(await screen.findByText("È un admin: prima togli il ruolo.")).toBeTruthy();
  });
  it("già sospeso: motivo, chi e quando; togliere la sospensione con una nota facoltativa", async () => {
    quandoRpc("admin_suspension", { active: { reason: "Offese in chat", at: "2026-12-01T10:00:00Z", by: "giometto" }, history: [{ reason: "Spam", at: "2026-10-01T10:00:00Z", by: "giometto", lifted_at: "2026-10-05T10:00:00Z", lifted_by: "giometto", note: null }] });
    quandoRpc("admin_lift_suspension", null);
    await mostra(<SuspensionBlock userId="u1" username="prova_a" />, { pagina: false });
    expect(await screen.findByText("Offese in chat")).toBeTruthy();
    expect(screen.getByText(/Sospeso dal .* da giometto/)).toBeTruthy();
    expect(screen.getByText(/: Spam$/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Togli la sospensione" }));
    fireEvent.click(screen.getByRole("button", { name: "Togli la sospensione a prova_a" }));
    await waitFor(() => expect(chiamate("admin_lift_suspension")).toEqual([{ _user_id: "u1", _note: null }]));
  });
  it("senza lo script 31 il blocco lo dice e la scheda resta", async () => {
    await mostra(<SuspensionBlock userId="u1" username="prova_a" />, { pagina: false });
    expect(await screen.findByText("La sospensione non si legge: lo script 31 non è ancora nel database.")).toBeTruthy();
  });
});
