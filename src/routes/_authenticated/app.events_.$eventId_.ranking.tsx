import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Problem, RaceRankingScreen, Spinner } from "@/components/app/RaceRanking";
import { eventsService } from "@/lib/app/events";
import { appDict, useAppLang } from "@/lib/app/i18n";
import { resultsService } from "@/lib/app/results";
import { SOCIAL_OPEN } from "@/lib/app/social";

export const Route = createFileRoute("/_authenticated/app/events_/$eventId_/ranking")({
  head: () => ({ meta: [{ title: appDict.it.titles.event }, { name: "robots", content: "noindex" }] }),
  component: Page,
});

function Page() {
  const { eventId } = Route.useParams();
  const { user } = Route.useRouteContext();
  const { t } = useAppLang();
  const event = useQuery({ queryKey: ["events", "published", eventId], queryFn: () => eventsService.getPublished(eventId) });
  // Who is shown depends on who looks (blocks, profiles not public): the key carries the athlete.
  const ranking = useQuery({ queryKey: ["race-ranking", eventId, user.id], queryFn: () => resultsService.ranking(eventId), enabled: !!event.data });
  // «Il mio club» (docs/sql/26): not readable (no club, block not run yet) = the button is not there.
  const club = useQuery({ queryKey: ["race-club", eventId, user.id], queryFn: () => resultsService.myClub(eventId), enabled: !!event.data, retry: false });

  if (event.isLoading || (!!event.data && ranking.isLoading)) return <Spinner />;
  if (!event.data) return <Problem tone={event.isError ? "error" : "muted"} onRetry={event.isError ? () => event.refetch() : undefined}>{event.isError ? t.common.networkError : t.ev.notFound}</Problem>;
  // Not read is not "no results yet": the empty ranking is only for a race whose results are really not out.
  if (!ranking.data) return <Problem tone="error" onRetry={() => ranking.refetch()}>{t.common.networkError}</Problem>;
  return <RaceRankingScreen event={event.data} groups={ranking.data} athleteLinks={SOCIAL_OPEN} club={club.data ?? null} />;
}
