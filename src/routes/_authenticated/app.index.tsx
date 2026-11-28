import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { Bell, Loader2, Search, Settings, Shield } from "lucide-react";
import { ProfileScreen } from "@/components/app/Profile";
import { Notice, PrimaryButton } from "@/components/app/ui";
import { accountService } from "@/lib/app/account";
import { athleteService } from "@/lib/app/athlete";
import { currentUserIsAdmin } from "@/lib/admin/api";
import { eventsService, isUpcoming } from "@/lib/app/events";
import { SOCIAL_OPEN, socialService } from "@/lib/app/social";
import { useAppLang } from "@/lib/app/i18n";

export const Route = createFileRoute("/_authenticated/app/")({
  head: () => ({ meta: [
    { title: "Il tuo profilo — PEAQ" }, { name: "description", content: "Il tuo pettorale, rating e progressione su PEAQ." },
    { property: "og:title", content: "Il tuo profilo — PEAQ" }, { property: "og:description", content: "Il tuo pettorale, rating e progressione su PEAQ." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" },
  ] }),
  component: Profile,
});

function Profile() {
  const { user } = Route.useRouteContext();
  const { t } = useAppLang();
  const q = useQuery({ queryKey: ["athlete", user.id], queryFn: () => athleteService.loadAll(user.id) });
  const isAdmin = useQuery({ queryKey: ["is-admin", user.id], queryFn: () => currentUserIsAdmin() });
  const social = useQuery({ queryKey: ["social", "counts", user.id], queryFn: () => socialService.counts(user.id), enabled: SOCIAL_OPEN });
  const events = useQuery({ queryKey: ["events", "published"], queryFn: eventsService.listPublished });

  // Who arrived from an invite link gets linked to who invited them, once.
  useEffect(() => { accountService.redeemInvite(); }, []);

  if (q.isLoading) return <div className="flex flex-1 items-center justify-center"><Loader2 className="size-8 animate-spin text-muted-foreground" /></div>;
  if (q.isError || !q.data?.profile) return <div className="space-y-4 p-6"><Notice tone="error">{t.common.networkError}</Notice><PrimaryButton onClick={() => q.refetch()}>{t.common.retry}</PrimaryButton></div>;

  const { profile: p, ratings, progression } = q.data;
  const icon = "flex size-11 items-center justify-center rounded-full hover:bg-black/10 focus-visible:outline-2 focus-visible:outline-current";
  return (
    <ProfileScreen bib={p.bib_number} username={p.username ?? ""} ratings={ratings} level={progression?.level ?? 1} xp={progression?.xp ?? 0}
      racesDone={progression?.events_completed ?? 0} followers={social.data?.followers ?? 0} following={social.data?.following ?? 0} socialLinks={SOCIAL_OPEN} upcoming={(events.data ?? []).filter(isUpcoming).slice(0, 3)}
      actions={<>
        {isAdmin.data && <Link to="/admin" aria-label={t.set.admin} className={icon}><Shield className="size-5" /></Link>}
        {SOCIAL_OPEN && <Link to="/app/athletes" search={{ tab: "following" }} aria-label={t.soc.search} className={icon}><Search className="size-6" /></Link>}
        <Link to="/app/inbox" aria-label={t.inbox.title} className={icon}><Bell className="size-6" /></Link>
        <Link to="/app/settings" aria-label={t.set.title} className={icon}><Settings className="size-6" /></Link>
      </>} />
  );
}
