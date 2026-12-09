import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { z } from "zod";
import { ClubScreen, ClubStopped, type ClubActions } from "@/components/app/ClubPage";
import { ButtonLink, Notice, PrimaryButton } from "@/components/app/ui";
import { CLUBS_OPEN, clubsService, roleAfter } from "@/lib/app/clubs";
import { appDict, useAppLang } from "@/lib/app/i18n";
import { outingsService } from "@/lib/app/outings";
import { SOCIAL_OPEN } from "@/lib/app/social";

/** The page of a club (Figma G3, G3b, G4, G5b, G6, G6b, G10, G12). "clubs_" keeps it a sibling of the list. */
export const Route = createFileRoute("/_authenticated/app/clubs_/$clubId")({
  validateSearch: z.object({ tab: z.enum(["board", "events", "ranking"]).optional(), sport: z.enum(["run", "bike"]).optional() }),
  beforeLoad: () => { if (!CLUBS_OPEN) throw redirect({ to: "/app/rankings" }); },
  head: () => ({ meta: [{ title: appDict.it.club.titles.club }, { name: "robots", content: "noindex" }] }),
  component: Page,
});

function Page() {
  const { clubId } = Route.useParams();
  const { tab = "board", sport } = Route.useSearch();
  const { user } = Route.useRouteContext();
  const { t } = useAppLang();
  const nav = useNavigate();
  const qc = useQueryClient();
  const club = useQuery({ queryKey: ["clubs", "detail", clubId, sport ?? null], queryFn: () => clubsService.detail(clubId, sport) });
  const mine = useQuery({ queryKey: ["clubs", "mine", user.id], queryFn: clubsService.mine });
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
  const raceWho = useQuery({ queryKey: ["clubs", "next-race-who", clubId, user.id], queryFn: () => outingsService.nextRaceWho(clubId), enabled: active && tab === "board" && club.data?.myRole != null, retry: false });
  const refresh = () => qc.invalidateQueries({ queryKey: ["clubs"] });
  const go = (next: { tab?: "board" | "events" | "ranking"; sport?: "run" | "bike" }) => nav({ to: "/app/clubs/$clubId", params: { clubId }, search: { tab, ...(sport ? { sport } : {}), ...next }, replace: true });

  if (club.isLoading) return <div className="flex flex-1 items-center justify-center"><Loader2 className="size-8 animate-spin text-muted-foreground" aria-label={t.common.loading} /></div>;
  if (!club.data) return (
    <div className="space-y-4 p-6 pt-10">
      <Notice tone={club.isError ? "error" : "muted"}>{club.isError ? t.common.networkError : t.club.notFound}</Notice>
      {club.isError ? <PrimaryButton onClick={() => club.refetch()}>{t.common.retry}</PrimaryButton> : <ButtonLink to="/app/clubs">{t.club.backToClubs}</ButtonLink>}
    </div>
  );
  const c = club.data;
  // Every action refreshes what the page shows, also when it was refused (a refusal often means the page was stale).
  const after = <T,>(p: Promise<T>) => p.finally(refresh);
  const leave = () => after(clubsService.leave()).then(() => nav({ to: "/app/clubs" }));
  if (c.status !== "active") return <ClubStopped club={c} onLeave={leave} />;
  const actions: ClubActions = {
    join: () => after(clubsService.join(clubId)),
    cancelRequest: () => after(clubsService.cancelRequest(clubId)),
    leave,
    member: (m, a) => { const role = roleAfter(a); return after(role ? clubsService.setRole(m.userId, role) : a === "make_captain" ? clubsService.transferCaptain(m.userId) : clubsService.removeMember(m.userId)); },
    post: (p, a) => after(a === "delete" ? clubsService.deletePost(p.id) : a === "hide" ? clubsService.hide("club_post", p.id) : clubsService.pinPost(p.id, a === "pin")),
    hideClub: (hidden) => after(clubsService.hide("club", clubId, hidden)).then(() => { if (hidden) nav({ to: "/app/clubs" }); }),
  };
  return (
    <ClubScreen club={c} meId={user.id} inOtherClub={!!mine.data && mine.data.id !== c.id} athleteLinks={SOCIAL_OPEN}
      members={members.data} onMembersRetry={members.isError && !members.data ? () => members.refetch() : undefined}
      posts={posts.data} onPostsRetry={posts.isError && !posts.data ? () => posts.refetch() : undefined}
      tab={tab} onTab={(v) => go({ tab: v })} onSport={(s) => go({ sport: s })} actions={actions}
      outings={outings.data} nextRace={nextRace.data} onGoing={(o, going) => after(outingsService.setGoing(o.id, going))} events={eventsShown}
      numbers={numbers.data} recaps={recaps.data} raceWho={raceWho.data} />
  );
}
