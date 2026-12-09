import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { RacesScreen } from "@/components/app/Stats";
import { BackHeader, Notice, PrimaryButton } from "@/components/app/ui";
import { statsService, useMyUpcoming } from "@/lib/app/stats";
import { appDict, useAppLang } from "@/lib/app/i18n";

export const Route = createFileRoute("/_authenticated/app/races")({
  head: () => ({ meta: [{ title: appDict.it.titles.races }, { name: "robots", content: "noindex" }] }),
  component: Page,
});

function Page() {
  const { user } = Route.useRouteContext();
  const { t } = useAppLang();
  // Upcoming = the published races that are mine: a spot held, a payment to make, the waiting list or an offered spot.
  const next = useMyUpcoming(user.id);
  const stats = useQuery({ queryKey: ["stats", user.id], queryFn: () => statsService.load(user.id) });
  // How each race moved the rating and its XP (docs/sql/34): null, never an error, until the script is in the database.
  const extra = useQuery({ queryKey: ["my-races", user.id], queryFn: statsService.myRaces, retry: false });
  if (stats.isLoading || next.loading || extra.isLoading) return <div role="status" className="flex flex-1 items-center justify-center"><Loader2 className="size-8 animate-spin text-muted-foreground" aria-hidden /><span className="sr-only">{t.common.loading}</span></div>;
  // A failed load is not "no races": say so, with a way to try again (a failed refresh in the background keeps what is on screen).
  const statsFailed = stats.isError && !stats.data;
  if (next.failed || statsFailed) return (
    <main className="flex flex-1 flex-col">
      <BackHeader title={t.races.title} to="/app" />
      <div className="space-y-4 px-4 pt-2"><Notice tone="error">{t.common.networkError}</Notice><PrimaryButton variant="outline" onClick={() => { if (next.failed) next.retry(); if (statsFailed) void stats.refetch(); }}>{t.common.retry}</PrimaryButton></div>
    </main>
  );
  return <RacesScreen upcoming={next.upcoming ?? []} mine={next.mine} results={stats.data?.results ?? []} extra={extra.data} />;
}
