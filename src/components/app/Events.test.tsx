import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PILOT_EVENT_ID, type AppEvent, type EventSummary, type MyReg } from "@/lib/app/events";
import { appDict, AppLangProvider } from "@/lib/app/i18n";
import type { Registration } from "@/lib/app/registration";
import { EventDetail, EventsList, type Rsvp } from "./Events";
import { lobbyInBar, OfferCard, RegisterBar, registerPill } from "./EventSignup";

/** Renders a screen inside a router (its links need one), the language provider and a query client. */
async function show(ui: ReactNode, opts: { /** False when the screen opens straight on a sheet, which hides the page behind it. */ page?: boolean } = {}) {
  const router = createRouter({ routeTree: createRootRoute({ component: () => <>{ui}</> }), history: createMemoryHistory({ initialEntries: ["/"] }) });
  render(<QueryClientProvider client={new QueryClient()}><AppLangProvider><RouterProvider router={router as never} /></AppLangProvider></QueryClientProvider>);
  if (opts.page !== false) await screen.findByRole("main");
}
// Far in the future, so the races are "to come" whenever the tests run.
const race = (over: Partial<AppEvent>): AppEvent => ({
  id: "night", title: "Night 10K", discipline: "run", startsAt: "2031-01-14T18:15:00Z", location: "Milano", description: null, capacity: 60, image: "x.jpg", inviteOnly: false,
  free: false, priceCents: 1000, format: "classic", lapM: null, laps: null, distanceM: 10000, meetingPoint: null, briefing: null, route: null, signup: "register", signupOpen: true, waves: [], ...over,
});
const night = race({}), grappa = race({ id: "grappa", title: "Monte Grappa Hill Run", startsAt: "2031-01-19T08:00:00Z", location: "Bassano", distanceM: 12000 });
const crit = race({ id: "crit", title: "Sempione Crit", discipline: "bike", startsAt: "2031-02-01T13:00:00Z", capacity: null, distanceM: 40000 });
const tbd = race({ id: "tbd", title: "Gara pilota", startsAt: null, signup: "choose_league" });
const mine: Record<string, MyReg> = { night: { status: "confirmed", league: "cresta" } };
const summaries: Record<string, EventSummary> = {
  night: { taken: 34, waiting: 0, opensAt: null, opensAtAll: null, closesAt: null }, grappa: { taken: 60, waiting: 4, opensAt: null, opensAtAll: null, closesAt: null },
  crit: { taken: 18, waiting: 0, opensAt: null, opensAtAll: null, closesAt: null },
};
const all = [night, grappa, crit, tbd];

describe("Events tab (Figma C1)", () => {
  it("list: every race is a row with its spots, my tag and the league I start with", async () => {
    await show(<EventsList events={all} mine={mine} summaries={summaries} layout="list" />);
    expect(screen.getByRole("link", { name: /Night 10K.*Corsa · 10 km · 34 \/ 60.*Iscritto.*Parti con Cresta/ })).toBeTruthy();
    expect(screen.getByRole("link", { name: /Monte Grappa Hill Run.*60 \/ 60.*Esaurito.*4 in lista d'attesa/ })).toBeTruthy();
    expect(screen.getByRole("link", { name: /Sempione Crit.*Bici · 40 km · 18 iscritti/ })).toBeTruthy();
    expect(screen.getByRole("link", { name: /Gara pilota.*Data in arrivo/ })).toBeTruthy();
    // The first button offers the other view.
    expect(screen.getByRole("button", { name: "Mostra come manifesti" })).toBeTruthy();
  });
  it("only the pilot to come and I am in: the text of Figma under it; with another race or not in, no text", async () => {
    const pilot = race({ id: PILOT_EVENT_ID, title: "Gara pilota PEAQ", signup: "choose_league" });
    await show(<EventsList events={[pilot]} mine={{ [PILOT_EVENT_ID]: { status: "confirmed", league: "collina" } }} summaries={{}} />);
    expect(screen.getByText(/Per ora c'è solo la gara pilota\. Le prossime gare arrivano dopo\. Ti avvisiamo quando aprono le iscrizioni/)).toBeTruthy();
    cleanup();
    await show(<EventsList events={[pilot, night]} mine={{ [PILOT_EVENT_ID]: { status: "confirmed", league: "collina" } }} summaries={{}} />);
    expect(screen.queryByText(/Per ora c'è solo/)).toBeNull();
    cleanup();
    await show(<EventsList events={[pilot]} mine={{}} summaries={{}} />);
    expect(screen.queryByText(/Per ora c'è solo/)).toBeNull();
  });
  it("posters without the extras: the races as they are, and the button for the list", async () => {
    await show(<EventsList events={all} />);
    // Figma C1: place · time · distance under the name, and a «Bici» chip on bike races only.
    expect(screen.getByRole("link", { name: /Night 10K.*Milano · 19:15 · 10 km$/ })).toBeTruthy();
    expect(screen.getByRole("link", { name: /Bici.*Sempione Crit.*Milano · 14:00 · 40 km$/ })).toBeTruthy();
    expect(screen.queryByText("Esaurito")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Mostra come lista" }));
    expect(screen.getByRole("link", { name: /Night 10K.*60 posti/ })).toBeTruthy();
  });
  it("calendar: opens on the month of the next race, a tap on a day shows its races, the races without a date are under it", async () => {
    await show(<EventsList events={all} mine={mine} summaries={summaries} />);
    fireEvent.click(screen.getByRole("button", { name: "Calendario" }));
    expect(screen.getByRole("heading", { name: "Gennaio 2031", level: 2 })).toBeTruthy();
    // The whole month at first: both races of January, not the one of February.
    expect(screen.getByRole("link", { name: /Monte Grappa Hill Run/ })).toBeTruthy();
    expect(screen.queryByRole("link", { name: /Sempione Crit/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "martedì 14 gennaio: Night 10K (Corsa). Sei iscritto." }));
    expect(screen.getByRole("link", { name: /Night 10K/ })).toBeTruthy();
    expect(screen.queryByRole("link", { name: /Monte Grappa Hill Run/ })).toBeNull();
    expect(screen.getByRole("link", { name: /Gara pilota/ })).toBeTruthy();
    // February is one tap away, and it is the last month with a race: the arrow forward goes off there.
    expect(screen.getByRole("button", { name: "Mese successivo" })).not.toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Mese successivo" }));
    expect(screen.getByRole("heading", { name: "Febbraio 2031", level: 2 })).toBeTruthy();
    expect(screen.getByRole("link", { name: /Sempione Crit/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Mese successivo" })).toBeDisabled();
  });
  it("search: looks in names and places as you type", async () => {
    await show(<EventsList events={all} mine={mine} summaries={summaries} />);
    fireEvent.click(screen.getByRole("button", { name: "Cerca" }));
    const field = screen.getByRole("searchbox", { name: "Cerca gare o città" });
    fireEvent.change(field, { target: { value: "bassano" } });
    expect(screen.getByRole("link", { name: /Monte Grappa Hill Run.*19 gen.*Bassano.*Esaurito/ })).toBeTruthy();
    expect(screen.queryByRole("link", { name: /Night 10K/ })).toBeNull();
    fireEvent.change(field, { target: { value: "roma" } });
    expect(screen.getByText("Nessuna gara trovata per «roma».")).toBeTruthy();
    // Closing the search goes back to the posters.
    fireEvent.click(screen.getByRole("button", { name: "Cerca" }));
    expect(screen.getByRole("group", { name: "Filtra per sport" })).toBeTruthy();
  });
});

describe("race page (Figma C2, C6, menu)", () => {
  const rsvp = (over: Partial<Rsvp>): Rsvp => ({ name: "giometto", status: null, league: null, taken: 12, open: true, saving: false, photos: false, own: ["collina"], error: false, onConfirm: () => {}, onCancel: () => {}, ...over });
  const pilot = race({ id: "pilot", title: "Gara pilota PEAQ", signup: "choose_league", free: true, priceCents: 0, capacity: 25, waves: [{ leagues: ["collina"], startsAt: null }] });

  it("confirmed: the green label under the title, and the menu with share, report and cancel", async () => {
    await show(<EventDetail event={pilot} bib={236} rsvp={rsvp({ status: "confirmed", league: "collina" })} />);
    expect(screen.getAllByText("Presenza confermata").length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: "Altre azioni" }));
    expect(await screen.findByRole("button", { name: /Condividi l'evento/ })).toBeTruthy();
    expect(screen.getByRole("link", { name: /Segnala un problema/ }).getAttribute("href")).toContain("mailto:");
    expect(screen.getByRole("button", { name: /Annulla la presenza.*Prima ti diciamo/ })).toBeTruthy();
  });
  it("not confirmed and full: the red label with the spots, and no cancel in the menu", async () => {
    await show(<EventDetail event={pilot} bib={236} rsvp={rsvp({ taken: 25 })} />);
    expect(screen.getByText("Posti finiti · 25 / 25")).toBeTruthy();
    // Figma C2: «Iscritti» with the spots taken, and my league already written (a single start takes everyone).
    expect(screen.getByText("Iscritti", { selector: "dt" }).nextElementSibling!.textContent).toBe("25 / 25");
    expect(screen.getByText("Parti con", { selector: "dt" }).nextElementSibling!.textContent).toBe("Partenza unica");
    fireEvent.click(screen.getByRole("button", { name: "Altre azioni" }));
    expect(await screen.findByRole("button", { name: /Condividi l'evento/ })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Annulla la presenza.*Prima ti diciamo/ })).toBeNull();
  });
  it("a label given by the page wins, and null means none", async () => {
    await show(<EventDetail event={night} bib={236} rsvp={rsvp({ status: "confirmed" })} bar={null} pill={{ tone: "info", text: "Sei 5° in lista d'attesa" }} />);
    expect(screen.getByText("Sei 5° in lista d'attesa")).toBeTruthy();
    expect(screen.queryByText("Presenza confermata")).toBeNull();
  });
});

describe("race with full signup: label, lobby bar, offered spot (Figma C2, C6, «Posto liberato»)", () => {
  const far = "2031-01-14T18:15:00Z";
  const reg = (over: Partial<Registration>): Registration => ({
    status: null, league: null, taken: 34, capacity: 60, priceCents: 1000, myPriceCents: null, halfCredits: 0, freeCredits: 0,
    opensAt: "2030-12-16T18:15:00Z", closesAt: "2031-01-13T18:15:00Z", refundUntil: "2031-01-12T18:15:00Z", offeredUntil: null, waitingPosition: null,
    paymentStatus: null, paymentUrl: null, emergencyName: null, emergencyPhone: null, ...over,
  });
  const t = appDict.it;
  const sum = (over: Partial<EventSummary>): EventSummary => ({ taken: 60, waiting: 0, opensAt: null, opensAtAll: null, closesAt: null, ...over });

  it("says where I stand under the title", () => {
    expect(registerPill(t, "it", "confirmed", reg({ status: "confirmed" }))).toEqual({ tone: "success", text: "Iscritto" });
    expect(registerPill(t, "it", "waiting", reg({ status: "waiting", waitingPosition: 5 }))).toEqual({ tone: "info", text: "Sei 5° in lista d'attesa" });
    expect(registerPill(t, "it", "full", reg({ taken: 60 }), sum({ waiting: 4 }))).toEqual({ tone: "danger", text: "Esaurito · 60 / 60 · 4 in lista d'attesa" });
    expect(registerPill(t, "it", "full", reg({ taken: 60 }))).toEqual({ tone: "danger", text: "Esaurito · 60 / 60" });
    // "For you" only with a real head start on the others.
    expect(registerPill(t, "it", "not_open", reg({}), sum({ opensAtAll: "2030-12-17T18:15:00Z" }))).toEqual({ tone: "muted", text: "Per te dal 16 dic" });
    expect(registerPill(t, "it", "not_open", reg({}), sum({ opensAtAll: "2030-12-16T18:15:00Z" }))).toEqual({ tone: "muted", text: "Iscrizioni dal 16 dic" });
    expect(registerPill(t, "it", "closed", reg({}))?.text).toBe("Iscrizioni chiuse");
    expect(registerPill(t, "it", "open", reg({}))).toBeNull();
    expect(registerPill(t, "it", null, null)).toBeNull();
  });
  it("signed up, lobby not open yet: no bar, and the cancel sheet opens when the page asks (the \"…\" menu)", async () => {
    const bar = (leaving: boolean) => <main><RegisterBar event={race({ startsAt: far })} reg={reg({ status: "confirmed", myPriceCents: 1000, paymentStatus: "paid" })} saving={false} onStart={() => {}} onCancel={() => {}} leaving={leaving} onLeaving={() => {}} /></main>;
    expect(lobbyInBar("confirmed", race({ startsAt: far }))).toBe(false);
    await show(bar(false));
    expect(screen.queryByRole("button", { name: "Annulla l'iscrizione" })).toBeNull();
    cleanup();
    await show(bar(true), { page: false });
    expect(await screen.findByRole("heading", { name: "Annullare l'iscrizione?" })).toBeTruthy();
    expect(screen.getByText(/PEAQ ti rimborsa/)).toBeTruthy();
  });
  it("signed up with the lobby open: the bar is the lobby", async () => {
    const soon = race({ startsAt: new Date(Date.now() + 3 * 3_600_000).toISOString() });
    expect(lobbyInBar("confirmed", soon)).toBe(true);
    await show(<main><RegisterBar event={soon} reg={reg({ status: "confirmed" })} saving={false} onStart={() => {}} onCancel={() => {}} /></main>);
    expect(screen.getByRole("link", { name: t.lobby.enter })).toBeTruthy();
  });
  it("before the opening: my date, and the one for everyone when mine is earlier", async () => {
    await show(<main><RegisterBar event={race({ startsAt: far })} reg={reg({})} saving={false} onStart={() => {}} onCancel={() => {}} opensAtAll="2030-12-17T18:15:00Z" /></main>);
    expect(screen.getByRole("button", { name: "Per te aprono lun 16 dic alle 19:15 · per tutti mar 17 dic" })).toBeDisabled();
  });
  it("offered spot: the time left to take it", async () => {
    const until = new Date(Date.now() + 11 * 3_600_000 + 42 * 60_000 + 30_000).toISOString();
    await show(<main><OfferCard reg={reg({ status: "offered", offeredUntil: until })} /></main>);
    expect(screen.getByRole("heading", { name: "Si è liberato un posto" })).toBeTruthy();
    expect(screen.getByText("11 h 42 m")).toBeTruthy();
  });
});

describe("graphic choices of 10 December: clean photo and the title once", () => {
  it("poster: the photo has nothing written on it, the words are under it and a long title stays on two lines", async () => {
    await show(<EventsList events={[race({ id: "long", title: "Gravel Crit Parco Nord · Seconda edizione" })]} />);
    const poster = screen.getByRole("link", { name: /Gravel Crit Parco Nord · Seconda edizione/ });
    // The photo is the first thing in the card and holds no text: date, title and details are its siblings below.
    expect(poster.firstElementChild!.tagName).toBe("IMG");
    expect(poster.firstElementChild).toHaveAttribute("alt", "");
    const title = screen.getByRole("heading", { level: 2, name: "Gravel Crit Parco Nord · Seconda edizione" });
    expect(title.className).toContain("line-clamp-2");
    expect(poster.className).not.toContain("bg-black");
  });
  it("race page: the title is written once, whole, under the photo; the bar holds only the arrow and the menu", async () => {
    await show(<EventDetail event={night} bib={236} bar={null} />);
    expect(screen.getAllByText("Night 10K")).toHaveLength(1);
    const title = screen.getByRole("heading", { level: 1, name: "Night 10K" });
    expect(title.className).not.toContain("truncate");
    const bar = screen.getByRole("banner");
    expect(bar.contains(title)).toBe(false);
    expect(bar.querySelectorAll("a, button")).toHaveLength(2);
  });
});
