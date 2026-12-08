import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { StatsScreen } from "@/components/app/Stats";
import { Notice, PrimaryButton } from "@/components/app/ui";
import { athleteService } from "@/lib/app/athlete";
import { appDict, useAppLang } from "@/lib/app/i18n";
import { statsService } from "@/lib/app/stats";

export const Route = createFileRoute("/_authenticated/app/stats")({
  head: () => ({ meta: [{ title: appDict.it.titles.stats }, { name: "robots", content: "noindex" }] }),
  component: Page,
});

function Page() {
  const { user } = Route.useRouteContext();
  const { t } = useAppLang();
  const q = useQuery({ queryKey: ["athlete", user.id], queryFn: () => athleteService.loadAll(user.id) });
  const stats = useQuery({ queryKey: ["stats", user.id], queryFn: () => statsService.load(user.id) });
  if (q.isLoading || stats.isLoading) return <div role="status" className="flex flex-1 items-center justify-center"><Loader2 className="size-8 animate-spin text-muted-foreground" aria-hidden /><span className="sr-only">{t.common.loading}</span></div>;
  // Not read is not "no races yet": the empty numbers are only for an athlete who really has not raced.
  if (!q.data || !stats.data) return (
    <div className="flex flex-1 flex-col justify-center gap-4 p-6">
      <Notice tone="error">{t.common.networkError}</Notice>
      <PrimaryButton loading={q.isFetching || stats.isFetching} onClick={() => { if (!q.data) q.refetch(); if (!stats.data) stats.refetch(); }}>{t.common.retry}</PrimaryButton>
    </div>
  );
  const p = q.data.profile;
  return <StatsScreen bib={p?.bib_number ?? null} username={p?.username ?? ""} ratings={q.data.ratings} points={stats.data.points} results={stats.data.results} />;
}
