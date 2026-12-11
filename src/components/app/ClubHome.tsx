import { useQuery, useQueryClient } from "@tanstack/react-query";
import { clubsService, roleAfter, type RankSport } from "@/lib/app/clubs";
import { useAppLang } from "@/lib/app/i18n";
import { outingsService } from "@/lib/app/outings";
import { SOCIAL_OPEN } from "@/lib/app/social";
import { ClubScreen, ClubStopped, type ClubActions, type ClubTab } from "./ClubPage";
import { ButtonLink, Notice, PrimaryButton } from "./ui";

export type ClubSearch = { tab?: ClubTab; sport?: RankSport };

/** While a club page is being read: the shape of the page (title, card, buttons, list) instead of a spinner on white. */
export function ClubSkeleton() {
  const { t } = useAppLang();
  return (
    <div role="status" className="flex flex-1 flex-col px-page pb-8">
      <span className="sr-only">{t.common.loading}</span>
      <div className="pt-safe pb-2"><div className="ml-2 h-tap w-28 animate-pulse rounded-full bg-muted/60" /></div>
      <div className="space-y-3">
        <div className="h-60 animate-pulse rounded-card bg-muted/60" />
        <div className="h-button animate-pulse rounded-full bg-muted/60" />
        <div className="h-28 animate-pulse rounded-card bg-muted/60" />
        <div className="h-28 animate-pulse rounded-card bg-muted/60" />
      </div>
    </div>
  );
}

/**
 * The page of one club with everything it reads: shared by `/app/clubs/$clubId` (any club) and by `/app/club`, the
 * root of the «Club» tab (the athlete's own club). The screen is the same `ClubScreen`.
 * The athlete's own club is shown as the root of the tab wherever it is opened from: no back arrow, «Altri club»
 * beside the title (so the pages opened from it, which go back to `/app/clubs/<id>`, return to the same page).
 * Another club keeps the arrow: to `backTo`.
 * `onSearch`: the route writes tab and sport in its own address. `onLeft`: where to go after leaving the club;
 * `onHidden`: after hiding it.
 */
export function ClubHome({ clubId, userId, tab, sport, onSearch, backTo, onLeft, onHidden }: {
  clubId: string; userId: string; tab: ClubTab; sport: RankSport | undefined; onSearch: (next: ClubSearch) => void;
  backTo?: string | undefined; onLeft: () => void; onHidden: () => void;
}) {
  const { t } = useAppLang();
  const qc = useQueryClient();
  const club = useQuery({ queryKey: ["clubs", "detail", clubId, sport ?? null], queryFn: () => clubsService.detail(clubId, sport),
    // Corsa/Bici changes only the ranking: the page keeps showing the club meanwhile, instead of going grey.
    placeholderData: (prev) => (prev?.id === clubId ? prev : undefined) });
  const mine = useQuery({ queryKey: ["clubs", "mine", userId], queryFn: clubsService.mine });
  const active = club.data?.status === "active";
  const discipline = club.data?.discipline;
  const members = useQuery({ queryKey: ["clubs", "members", clubId, discipline ?? null], queryFn: () => clubsService.members(clubId, discipline), enabled: active });
  const posts = useQuery({ queryKey: ["clubs", "board", clubId], queryFn: () => clubsService.board(clubId), enabled: active && !!club.data?.boardOpen });
  // Outings and the next race together (docs/sql/26): if they can't be read (block not run yet, no network) the board shows without them.
  const outings = useQuery({ queryKey: ["clubs", "outings", clubId], queryFn: () => outingsService.list(clubId), enabled: active && club.data?.myRole != null, retry: false });
  const nextRace = useQuery({ queryKey: ["clubs", "next-race", clubId], queryFn: () => outingsService.nextRace(clubId), enabled: active && !!club.data?.boardOpen, retry: false });
  // The «Eventi» tab (docs/sql/52), read when it is opened: also for who is not a member. If it can't be read (script not
  // run yet, no network) a member still gets the outings read above, the others a line that says so: never an error.
  const events = useQuery({ queryKey: ["clubs", "events", clubId], queryFn: () => outingsService.events(clubId), enabled: active && tab === "events", retry: false });
  const eventsShown = events.data ?? (events.isLoading ? undefined : outings.data ? { member: true, upcoming: outings.data, past: [] } : outings.isLoading ? undefined : null);
  // The club's numbers, the recaps of the races and «Chi viene?» (docs/sql/53): if they can't be read (script not run yet,
  // no network) the page stays as it was, without them and without an error.
  const numbers = useQuery({ queryKey: ["clubs", "numbers", clubId, discipline ?? null], queryFn: () => clubsService.numbers(clubId, discipline), enabled: active && tab === "board", retry: false });
  const recaps = useQuery({ queryKey: ["clubs", "recaps", clubId], queryFn: () => clubsService.recaps(clubId), enabled: active && tab === "board" && !!club.data?.boardOpen, retry: false });
  const raceWho = useQuery({ queryKey: ["clubs", "next-race-who", clubId, userId], queryFn: () => outingsService.nextRaceWho(clubId), enabled: active && tab === "board" && club.data?.myRole != null, retry: false });
  const refresh = () => qc.invalidateQueries({ queryKey: ["clubs"] });

  if (club.isLoading) return <ClubSkeleton />;
  if (!club.data) return (
    <div className="space-y-4 p-6 pt-10">
      <Notice tone={club.isError ? "error" : "muted"}>{club.isError ? t.common.networkError : t.club.notFound}</Notice>
      {club.isError ? <PrimaryButton onClick={() => club.refetch()}>{t.common.retry}</PrimaryButton> : <ButtonLink to="/app/clubs">{t.club.backToClubs}</ButtonLink>}
    </div>
  );
  const c = club.data;
  // My own club is the root of the «Club» tab, from wherever it was opened.
  const home = c.myRole != null;
  // Every action refreshes what the page shows, also when it was refused (a refusal often means the page was stale).
  const after = <T,>(p: Promise<T>) => p.finally(refresh);
  const leave = () => after(clubsService.leave()).then(onLeft);
  if (c.status !== "active") return <ClubStopped club={c} onLeave={leave} home={home} backTo={backTo} />;
  const actions: ClubActions = {
    join: () => after(clubsService.join(clubId)),
    cancelRequest: () => after(clubsService.cancelRequest(clubId)),
    leave,
    member: (m, a) => { const role = roleAfter(a); return after(role ? clubsService.setRole(m.userId, role) : a === "make_captain" ? clubsService.transferCaptain(m.userId) : clubsService.removeMember(m.userId)); },
    post: (p, a) => after(a === "delete" ? clubsService.deletePost(p.id) : a === "hide" ? clubsService.hide("club_post", p.id) : clubsService.pinPost(p.id, a === "pin")),
    hideClub: (hidden) => after(clubsService.hide("club", clubId, hidden)).then(() => { if (hidden) onHidden(); }),
  };
  return (
    <ClubScreen club={c} meId={userId} inOtherClub={!!mine.data && mine.data.id !== c.id} athleteLinks={SOCIAL_OPEN} home={home} backTo={backTo}
      members={members.data} onMembersRetry={members.isError && !members.data ? () => members.refetch() : undefined}
      posts={posts.data} onPostsRetry={posts.isError && !posts.data ? () => posts.refetch() : undefined}
      tab={tab} onTab={(v) => onSearch({ tab: v })} onSport={(s) => onSearch({ sport: s })} actions={actions}
      outings={outings.data} nextRace={nextRace.data} onGoing={(o, going) => after(outingsService.setGoing(o.id, going))} events={eventsShown}
      numbers={numbers.data} recaps={recaps.data} raceWho={raceWho.data} />
  );
}
