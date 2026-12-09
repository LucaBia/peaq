import { createFileRoute, redirect } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { AthleteScreen } from "@/components/app/AthleteProfile";
import { ButtonLink, Notice } from "@/components/app/ui";
import { athleteService } from "@/lib/app/athlete";
import { appDict, useAppLang } from "@/lib/app/i18n";
import { SOCIAL_OPEN, socialService } from "@/lib/app/social";
import { statsService } from "@/lib/app/stats";

// "athletes_" keeps this page a sibling of the athletes list instead of nesting it inside the list.
export const Route = createFileRoute("/_authenticated/app/athletes_/$userId")({
  beforeLoad: () => { if (!SOCIAL_OPEN) throw redirect({ to: "/app" }); },
  head: () => ({ meta: [{ title: appDict.it.titles.athlete }, { name: "robots", content: "noindex" }] }),
  component: Page,
});

function Page() {
  const { userId } = Route.useParams();
  const { user } = Route.useRouteContext();
  const { t } = useAppLang();
  const qc = useQueryClient();
  const athlete = useQuery({ queryKey: ["social", "athlete", userId], queryFn: () => socialService.athlete(userId) });
  // Races, rating history and place in the city: a request of its own, so the page opens without waiting for it.
  const stats = useQuery({ queryKey: ["social", "athlete-stats", userId], queryFn: () => statsService.athlete(userId) });
  // «Prossima gara» (Figma B9, docs/sql/31): its own request, never an error.
  const next = useQuery({ queryKey: ["social", "athlete-next", userId], queryFn: () => statsService.nextRace(userId), enabled: userId !== user.id });
  // The club with the role (Figma B9, docs/sql/36): a request of its own, never an error.
  const club = useQuery({ queryKey: ["social", "athlete-club", userId], queryFn: () => statsService.club(userId), enabled: userId !== user.id });
  // My own ratings, to put the two side by side on the other athlete's page.
  const me = useQuery({ queryKey: ["athlete", user.id], queryFn: () => athleteService.loadAll(user.id), enabled: userId !== user.id });
  const mine = Object.fromEntries((me.data?.ratings ?? []).map((r) => [r.discipline, r.rating])) as Partial<Record<"run" | "bike", number>>;
  const toggle = useMutation({
    mutationFn: () => (athlete.data?.following ? socialService.unfollow(userId) : socialService.follow(userId)),
    onSettled: () => qc.invalidateQueries({ queryKey: ["social"] }),
  });

  if (athlete.isLoading) return <div role="status" className="flex flex-1 items-center justify-center"><Loader2 className="size-8 animate-spin text-muted-foreground" aria-hidden /><span className="sr-only">{t.common.loading}</span></div>;
  if (!athlete.data) return (
    <div className="space-y-4 p-6 pt-10">
      <Notice tone={athlete.isError ? "error" : "muted"}>{athlete.isError ? t.common.networkError : t.soc.notFound}</Notice>
      <ButtonLink to="/app">{t.common.back}</ButtonLink>
    </div>
  );
  return <AthleteScreen athlete={athlete.data} isMe={userId === user.id} busy={toggle.isPending} error={toggle.isError} mine={mine} onToggle={() => toggle.mutate()}
    stats={stats.isPending || (stats.isFetching && !stats.data) ? undefined : stats.data ?? null} onStatsRetry={() => stats.refetch()}
    nextRace={next.data} club={club.data} onReport={(reason, details) => socialService.report(userId, reason, details)} onBlock={() => socialService.block(userId).then(() => { qc.invalidateQueries({ queryKey: ["social"] }); })} />;
}
