import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState, useSyncExternalStore } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, Loader2, Search, Settings, Shield } from "lucide-react";
import { OfflineBar, ProfileScreen } from "@/components/app/Profile";
import { StageNoticeScreen } from "@/components/app/StageNotice";
import { Notice, PrimaryButton } from "@/components/app/ui";
import { accountService } from "@/lib/app/account";
import { athleteService } from "@/lib/app/athlete";
import { currentUserIsAdmin } from "@/lib/admin/api";
import { CLUBS_OPEN, clubsService } from "@/lib/app/clubs";
import { SOCIAL_OPEN, socialService } from "@/lib/app/social";
import { lastRaceMoves } from "@/lib/app/results";
import { statsService, useMyUpcoming } from "@/lib/app/stats";
import { appDict, fmt, useAppLang } from "@/lib/app/i18n";

export const Route = createFileRoute("/_authenticated/app/")({
  head: () => ({ meta: [
    { title: appDict.it.titles.profile }, { name: "description", content: "Il tuo pettorale, rating e progressione su PEAQ." },
    { property: "og:title", content: appDict.it.titles.profile }, { property: "og:description", content: "Il tuo pettorale, rating e progressione su PEAQ." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" },
  ] }),
  component: Profile,
});

/** Whether the device says it has a connection; true where that can't be known (first render on the server). */
const onlineStore = (cb: () => void) => { window.addEventListener("online", cb); window.addEventListener("offline", cb); return () => { window.removeEventListener("online", cb); window.removeEventListener("offline", cb); }; };
const useOnline = () => useSyncExternalStore(onlineStore, () => navigator.onLine, () => true);

function Profile() {
  const { user } = Route.useRouteContext();
  const { t } = useAppLang();
  const qc = useQueryClient();
  const online = useOnline();
  const q = useQuery({ queryKey: ["athlete", user.id], queryFn: () => athleteService.loadAll(user.id) });
  const isAdmin = useQuery({ queryKey: ["is-admin", user.id], queryFn: () => currentUserIsAdmin() });
  // Only the count of unread notifications, for the number on the bell; refreshed every minute and when the app comes back.
  const inbox = useQuery({ queryKey: ["inbox-unread", user.id], queryFn: () => accountService.notifications(), refetchInterval: 60_000 });
  const social = useQuery({ queryKey: ["social", "counts", user.id], queryFn: () => socialService.counts(user.id), enabled: SOCIAL_OPEN });
  // «Prossime gare» (Figma B1): my races still to come, with the status of each, the league I start with and my place on
  // the waiting list (decided on 9 December: my races, not all the published ones).
  const next = useMyUpcoming(user.id);
  // «Nuova Tappa» (docs/sql/23): shown once, in place of the Profile, until «Grande!» marks it read.
  const stage = useQuery({ queryKey: ["stage-notice", user.id], queryFn: () => accountService.stageNotice(user.id) });
  const [closing, setClosing] = useState(false);
  // The line «Club» under the counters. If it can't be read the Profile simply has no such line.
  const club = useQuery({ queryKey: ["clubs", "mine", user.id], queryFn: clubsService.mine, enabled: CLUBS_OPEN, retry: false });
  // «▲ +24 nell'ultima gara» on the rating card (Figma B1): my last race, also when it did not move the rating
  // («invariato»), from `my_races` (same request and key as «Le mie gare»). Without it, the rating history of «I miei
  // numeri» (the last race that moved the rating); without both the line isn't there.
  const myRaces = useQuery({ queryKey: ["my-races", user.id], queryFn: statsService.myRaces, retry: false });
  const history = useQuery({ queryKey: ["stats", user.id], queryFn: () => statsService.load(user.id), enabled: myRaces.isSuccess && !myRaces.data });
  const lastDelta = myRaces.data ? lastRaceMoves(Object.values(myRaces.data))
    : history.data ? { run: history.data.points.run.at(-1)?.delta, bike: history.data.points.bike.at(-1)?.delta } : undefined;

  // Who arrived from an invite link gets linked to who invited them, once.
  useEffect(() => { accountService.redeemInvite(); }, []);

  if (q.isLoading) return <div role="status" className="flex flex-1 items-center justify-center"><Loader2 className="size-8 animate-spin text-muted-foreground" aria-hidden /><span className="sr-only">{t.common.loading}</span></div>;
  // Without anything read there is only the error. With data read before (the app was open, then the connection went)
  // the Profile stays, with «Sei offline» and the time of the data (Figma B1 · Offline).
  if (!q.data?.profile) return <div className="space-y-4 p-6"><Notice tone="error">{t.common.networkError}</Notice><PrimaryButton onClick={() => q.refetch()}>{t.common.retry}</PrimaryButton></div>;

  const { profile: p, ratings, progression } = q.data;
  const icon = "flex size-11 items-center justify-center rounded-full hover:bg-black/10 focus-visible:outline-2 focus-visible:outline-current";
  const unread = (inbox.data ?? []).filter((n) => n.unread).length;
  const offline = !online || q.isError || q.fetchStatus === "paused";
  const retry = () => { void q.refetch(); next.retry(); void inbox.refetch(); if (SOCIAL_OPEN) void social.refetch(); };
  if (stage.data) {
    const notice = stage.data;
    // If marking it read fails the notice closes all the same, and comes back at the next visit.
    const done = async () => {
      setClosing(true);
      await Promise.all([notice.id, ...(notice.alsoRead ?? [])].map((id) => accountService.markNotificationRead(id).catch(() => {})));
      qc.setQueryData(["stage-notice", user.id], null);
      void qc.invalidateQueries({ queryKey: ["inbox-unread", user.id] }); void qc.invalidateQueries({ queryKey: ["inbox", user.id] });
      setClosing(false);
    };
    return <StageNoticeScreen stage={notice.stage} level={progression?.level ?? 1} xp={progression?.xp ?? 0} earned={notice.xp} race={notice.race} busy={closing} onDone={done} />;
  }
  return (
    <>
    <ProfileScreen bib={p.bib_number} username={p.username ?? ""} ratings={ratings} level={progression?.level ?? 1} xp={progression?.xp ?? 0}
      racesDone={progression?.events_completed ?? 0} followers={social.data?.followers ?? 0} following={social.data?.following ?? 0} socialLinks={SOCIAL_OPEN}
      upcoming={next.upcoming} mine={next.mine} onUpcomingRetry={next.failed ? next.retry : undefined}
      club={club.isSuccess ? club.data : undefined} lastDelta={lastDelta}
      actions={<>
        {isAdmin.data && <Link to="/admin" aria-label={t.set.admin} className={icon}><Shield className="size-5" /></Link>}
        {SOCIAL_OPEN && <Link to="/app/athletes" search={{ tab: "following" }} aria-label={t.soc.search} className={icon}><Search className="size-6" /></Link>}
        <Link to="/app/inbox" aria-label={unread ? `${t.inbox.title}, ${fmt(unread === 1 ? t.inbox.unread1 : t.inbox.unreadN, { n: unread })}` : t.inbox.title} className={`${icon} relative`}>
          <Bell className="size-6" />
          {/* Black with a light ring: readable on every league colour of the header (red on Cresta would disappear). */}
          {unread > 0 && <span className="absolute right-0.5 top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-black px-1 text-xs font-semibold leading-none text-white tabular-nums ring-2 ring-white/70" aria-hidden>{unread > 99 ? "99+" : unread}</span>}
        </Link>
        <Link to="/app/settings" aria-label={t.set.title} className={icon}><Settings className="size-6" /></Link>
      </>} />
    {offline && <OfflineBar at={q.dataUpdatedAt} busy={q.isFetching && online} onRetry={retry} />}
    </>
  );
}
