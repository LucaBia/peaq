import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { RacesScreen } from "@/components/app/Stats";
import { BackHeader, Notice, PrimaryButton } from "@/components/app/ui";
import { eventsService, isUpcoming } from "@/lib/app/events";
import { statsService } from "@/lib/app/stats";
import { appDict, useAppLang } from "@/lib/app/i18n";

export const Route = createFileRoute("/_authenticated/app/races")({
  head: () => ({ meta: [{ title: appDict.it.titles.races }, { name: "robots", content: "noindex" }] }),
  component: Page,
});

function Page() {
  const { user } = Route.useRouteContext();
  const { t } = useAppLang();
  // Upcoming = the published races that are mine: a spot held, a payment to make, the waiting list or an offered spot.
  const events = useQuery({ queryKey: ["events", "published"], queryFn: eventsService.listPublished });
  const mine = useQuery({ queryKey: ["my-events", user.id], queryFn: () => eventsService.myEvents(user.id) });
  const stats = useQuery({ queryKey: ["stats", user.id], queryFn: () => statsService.load(user.id) });
  if (stats.isLoading || events.isLoading || mine.isLoading) return <div role="status" className="flex flex-1 items-center justify-center"><Loader2 className="size-8 animate-spin text-muted-foreground" aria-hidden /><span className="sr-only">{t.common.loading}</span></div>;
  // A failed load is not "no races": say so, with a way to try again (a failed refresh in the background keeps what is on screen).
  const failed = [events, mine, stats].filter((q) => q.isError && !q.data);
  if (failed.length > 0) return (
    <main className="flex flex-1 flex-col">
      <BackHeader title={t.races.title} to="/app" />
      <div className="space-y-4 px-4 pt-2"><Notice tone="error">{t.common.networkError}</Notice><PrimaryButton variant="outline" onClick={() => failed.forEach((q) => q.refetch())}>{t.common.retry}</PrimaryButton></div>
    </main>
  );
  return <RacesScreen upcoming={(events.data ?? []).filter((e) => isUpcoming(e) && e.id in (mine.data ?? {}))} mine={mine.data} results={stats.data?.results ?? []} />;
}
