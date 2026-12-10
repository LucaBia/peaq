import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { toClubDetail, toClubMember, toClubPost, toClubRow, type ClubDetail } from "@/lib/app/clubs";
import { AppLangProvider } from "@/lib/app/i18n";
import { ClubScreen, RequestsScreen, type ClubActions } from "./ClubPage";
import { ClubForm, ClubsScreen } from "./Clubs";

/** Renders a screen inside a router (its links need one), the language provider and a query client. */
async function show(ui: ReactNode) {
  const router = createRouter({ routeTree: createRootRoute({ component: () => <>{ui}</> }), history: createMemoryHistory({ initialEntries: ["/"] }) });
  render(<QueryClientProvider client={new QueryClient()}><AppLangProvider><RouterProvider router={router as never} /></AppLangProvider></QueryClientProvider>);
  await screen.findByRole("main");
}
const never = () => Promise.resolve();
const actions: ClubActions = { join: never, cancelRequest: never, leave: never, member: never, post: never, hideClub: never };
const row = (over: Partial<Parameters<typeof toClubRow>[0]>) => toClubRow({ club_id: "k1", name: "Whyrun Milano", slug: "whyrun-milano", color: "blue", sport: "run", entry_mode: "open", members: 18, best: 3066, finishes: 14, score: 3206, rank: 3, mine: false, requested: false, ...over });
const detail = (over: Partial<Parameters<typeof toClubDetail>[0]>): ClubDetail => toClubDetail({
  id: "k1", name: "Whyrun Milano", slug: "whyrun-milano", color: "blue", sport: "run", entry_mode: "open", status: "active", city: "Milano", discipline: "run", my_role: "captain",
  members: 18, best: 3066, finishes: 14, score: 3206, rank: 3, ranked_clubs: 24, min_members: 3, finish_points: 10, best_ratings: 5, above: { name: "Navigli Runners", gap: 41 }, my_place: 4,
  board_open: true, invite_code: "abcdef0123", pending_requests: 2, whatsapp_url: "https://chat.whatsapp.com/x", ...over,
});
const members = [
  toClubMember({ user_id: "u1", username: "elisab", role: "vice", league: "vetta", rating: 671, joined_at: "2026-10-01T10:00:00Z", rank: 1 }),
  toClubMember({ user_id: "me", username: "giometto", role: "captain", league: "cresta", rating: 612, joined_at: "2026-09-01T10:00:00Z", rank: 2 }),
  toClubMember({ user_id: "u3", username: "nuovo", role: "member", league: null, rating: null, joined_at: "2026-11-01T10:00:00Z", rank: null }),
];
const posts = [toClubPost({ id: "p1", author_id: "me", author_username: "giometto", author_role: "captain", body: "Giovedì 19:00, corsa di gruppo.", pinned: true, created_at: "2026-11-13T10:00:00Z", can_delete: true })];

describe("clubs list (G1, G2)", () => {
  it("without a club: the invitation to create one and a join button on every club that can be joined", async () => {
    await show(<ClubsScreen city="Milano" sport="run" onSport={() => {}} mine={null} onJoin={() => {}}
      clubs={[row({ club_id: "a", name: "PEAQ Racing", rank: 1, score: 3412, entry_mode: "request" }), row({ club_id: "b", name: "Navigli Runners", rank: 2, score: 3247 }), row({ club_id: "c", name: "Segreti", rank: null, score: null, members: 2, entry_mode: "invite" })]} />);
    expect(screen.getByText("Non sei ancora in un club")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Chiedi: PEAQ Racing" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Entra: Navigli Runners" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Segreti/ })).toBeNull();
    expect(screen.getByText("Non ancora in classifica")).toBeTruthy();
    expect(screen.getByText("3.412")).toBeTruthy();
  });
  it("in a club: the card with the place and the points to pass the club above, and no join buttons", async () => {
    await show(<ClubsScreen city="Milano" sport="run" onSport={() => {}} mine={{ id: "k1", name: "Whyrun Milano", slug: "whyrun-milano", color: "blue", sport: "run", role: "captain", status: "active", members: 18 }} detail={detail({})} onJoin={() => {}}
      clubs={[row({ club_id: "a", name: "PEAQ Racing", rank: 1, score: 3412 }), row({ club_id: "b", name: "Navigli Runners", rank: 2, score: 3247 }), row({ mine: true })]} />);
    expect(screen.getByText("41 per superare Navigli Runners")).toBeTruthy();
    expect(screen.getByText("18 membri · tu sei 4°")).toBeTruthy();
    expect(screen.getByText("su 24 club")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Entra/ })).toBeNull();
    // «Il tuo club» on the card and above my club on the podium (Figma G1); in a club the rows say only the members.
    expect(screen.getAllByText("Il tuo club")).toHaveLength(2);
    expect(screen.queryByText(/· Aperto/)).toBeNull();
  });
  it("says so when the list could not be read, instead of «no clubs»", async () => {
    await show(<ClubsScreen city="Milano" sport="run" onSport={() => {}} mine={null} clubs={undefined} onRetry={() => {}} onJoin={() => {}} />);
    expect(screen.getByRole("button", { name: "Riprova" })).toBeTruthy();
    expect(screen.queryByText("Ancora nessun club qui")).toBeNull();
  });
});

describe("club page (G3, G4, G6)", () => {
  it("captain on the board: the quick actions (write, new outing, invite, requests), manage, and the pinned post", async () => {
    await show(<ClubScreen club={detail({})} meId="me" inOtherClub={false} members={members} posts={posts} tab="board" onTab={() => {}} onSport={() => {}} actions={actions} />);
    const quick = within(screen.getByRole("navigation", { name: "Azioni rapide" }));
    expect(quick.getByRole("link", { name: "Scrivi" }).getAttribute("href")).toBe("/app/clubs/k1/post");
    expect(quick.getByRole("link", { name: "Nuova uscita" }).getAttribute("href")).toBe("/app/clubs/k1/outings/new");
    // One «Invita» only: captain and vice invite from the quick actions, not from the button beside the members.
    expect(screen.getAllByRole("button", { name: "Invita" })).toHaveLength(1);
    expect(quick.getByRole("button", { name: "Invita" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Gestisci club" })).toBeTruthy();
    expect(screen.getByText("Fissato")).toBeTruthy();
    expect(screen.getByText("41 punti al #2 · Navigli Runners")).toBeTruthy();
    expect(screen.getByRole("link", { name: "WhatsApp" }).getAttribute("rel")).toBe("noopener noreferrer");
  });
  it("captain on the ranking: the score, the requests and the actions on the others only", async () => {
    await show(<ClubScreen club={detail({})} meId="me" inOtherClub={false} members={members} posts={posts} tab="ranking" onTab={() => {}} onSport={() => {}} actions={actions} />);
    expect(screen.getByText("14 arrivi × 10")).toBeTruthy();
    expect(screen.getByText("3.066")).toBeTruthy();
    expect(screen.getByRole("link", { name: /Richieste di ingresso/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Azioni su elisab" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Azioni su giometto" })).toBeNull();
    expect(screen.getByText("senza rating")).toBeTruthy();
  });
  it("ranking with more members than the ratings that count: a line after the 5th (Figma G4), my row says «tu»", async () => {
    const six = ["a", "b", "c", "d", "me", "f"].map((id, i) => toClubMember({ user_id: id, username: `atleta${i + 1}`, role: id === "me" ? "captain" : "member", league: "cresta", rating: 640 - i * 5, joined_at: "2026-10-01T10:00:00Z", rank: i + 1 }));
    await show(<ClubScreen club={detail({})} meId="me" inOtherClub={false} members={six} posts={posts} tab="ranking" onTab={() => {}} onSport={() => {}} actions={actions} />);
    expect(screen.getByText("I primi 5 contano per il punteggio")).toBeTruthy();
    expect(screen.getAllByRole("list").filter((l) => l.tagName === "OL")).toHaveLength(2);
    expect(screen.getByText("atleta5").closest("li")!.textContent).toContain("Cresta · tu");
  });
  it("visitor: joins an open club, asks an on-request one, can do neither when already in a club or invite only", async () => {
    const visitor = { my_role: null, invite_code: null, pending_requests: null, whatsapp_url: null };
    await show(<ClubScreen club={detail({ ...visitor, entry_mode: "request", board_open: false })} meId="x" inOtherClub={false} members={members} posts={undefined} tab="board" onTab={() => {}} onSport={() => {}} actions={actions} />);
    expect(screen.getByRole("button", { name: "Chiedi di entrare" })).toBeTruthy();
    expect(screen.getByText("Solo per i membri")).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Gestisci club" })).toBeNull();
    expect(screen.queryByRole("link", { name: "WhatsApp" })).toBeNull();
  });
  it("visitor already in another club: the button says why it is off", async () => {
    await show(<ClubScreen club={detail({ my_role: null, invite_code: null })} meId="x" inOtherClub members={members} posts={posts} tab="board" onTab={() => {}} onSport={() => {}} actions={actions} />);
    expect((screen.getByRole("button", { name: "Sei già in un altro club" }) as HTMLButtonElement).disabled).toBe(true);
  });
  it("under the minimum of members: no place, and how many are missing", async () => {
    await show(<ClubScreen club={detail({ members: 1, score: null, rank: null, above: null, best: 612, finishes: 0 })} meId="me" inOtherClub={false} members={members.slice(1, 2)} posts={[]} tab="board" onTab={() => {}} onSport={() => {}} actions={actions} />);
    expect(screen.getByText("Invita altri 2 membri per entrare in classifica")).toBeTruthy();
    expect(screen.getByText("non in classifica")).toBeTruthy();
    expect(screen.getByText("Ancora nessun post")).toBeTruthy();
  });
});

describe("create a club (G7) and join requests (G9)", () => {
  it("the button says what is missing", async () => {
    await show(<ClubForm mode="create" backTo="/app/clubs" onSubmit={() => {}} initial={{ name: "", cityId: null, cityLabel: null, sport: "run", entry: "open", color: "blue", whatsapp: "", instagram: "", strava: "" }} />);
    expect((screen.getByRole("button", { name: "Scrivi il nome del club (almeno 3 lettere)" }) as HTMLButtonElement).disabled).toBe(true);
  });
  it("with name and city it can be created; a taken name is said under the field", async () => {
    await show(<ClubForm mode="create" backTo="/app/clubs" error="nameTaken" onSubmit={() => {}} initial={{ name: "Whyrun Milano", cityId: "it-milano", cityLabel: "Milano", sport: "run", entry: "open", color: "blue", whatsapp: "", instagram: "@whyrun", strava: "" }} />);
    expect((screen.getByRole("button", { name: "Crea club" }) as HTMLButtonElement).disabled).toBe(false);
    expect(screen.getByRole("alert").textContent).toBe("Questo nome è già preso. Provane un altro.");
  });
  it("a wrong link stops the form", async () => {
    await show(<ClubForm mode="create" backTo="/app/clubs" onSubmit={() => {}} initial={{ name: "Whyrun Milano", cityId: "it-milano", cityLabel: "Milano", sport: "run", entry: "open", color: "blue", whatsapp: "https://example.com/x", instagram: "", strava: "" }} />);
    expect((screen.getByRole("button", { name: "Controlla i link" }) as HTMLButtonElement).disabled).toBe(true);
  });
  it("lists who asked to join, with accept and reject", async () => {
    await show(<RequestsScreen clubId="k1" color="blue" onDecide={() => {}} requests={[{ id: "r1", userId: "u9", username: "sarac", league: "cresta", rating: 590, racesDone: 12, createdAt: "2026-12-01T10:00:00Z" }]} />);
    expect(screen.getByText("Cresta · 590 · 12 gare")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Accetta" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Rifiuta" })).toBeTruthy();
  });
});
