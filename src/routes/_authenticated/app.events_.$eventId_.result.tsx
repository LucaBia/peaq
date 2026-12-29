import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Problem, Spinner } from "@/components/app/RaceRanking";
import { RaceResultScreen } from "@/components/app/RaceResult";
import { athleteService } from "@/lib/app/athlete";
import { eventsService } from "@/lib/app/events";
import { appDict, useAppLang } from "@/lib/app/i18n";
import { resultsService } from "@/lib/app/results";
import { SOCIAL_OPEN } from "@/lib/app/social";

// "$eventId_" keeps this page a sibling of the race page (which has no outlet) instead of nesting it inside.
export const Route = createFileRoute("/_authenticated/app/events_/$eventId_/result")({
  head: () => ({ meta: [{ title: appDict.it.titles.event }, { name: "robots", content: "noindex" }] }),
  component: Page,
});

function Page() {
  const { eventId } = Route.useParams();
  const { user } = Route.useRouteContext();
  const { t } = useAppLang();
  const event = useQuery({ queryKey: ["events", "published", eventId], queryFn: () => eventsService.getPublished(eventId) });
  const athlete = useQuery({ queryKey: ["athlete", user.id], queryFn: () => athleteService.loadAll(user.id) });
  const result = useQuery({ queryKey: ["race-result", eventId, user.id], queryFn: () => resultsService.mine(eventId, user.id), enabled: !!event.data });
  // The ranking and the place in the city come from functions newer than the page (docs/sql/20): if they can't be read
  // the page still shows my result, without podium, list and city card.
  const raced = result.data?.status === "finished" || result.data?.status === "dnf";
  const ranking = useQuery({ queryKey: ["race-ranking", eventId, user.id], queryFn: () => resultsService.ranking(eventId), enabled: raced, retry: false });
  const move = useQuery({ queryKey: ["race-city-move", eventId, user.id], queryFn: () => resultsService.cityMove(eventId), enabled: !!result.data?.rated, retry: false });
  // «My club» (docs/sql/26): not readable (no club, block not run yet) = no club card.
  const club = useQuery({ queryKey: ["race-club", eventId, user.id], queryFn: () => resultsService.myClub(eventId), enabled: raced, retry: false });

  if (event.isLoading || athlete.isLoading || (!!event.data && result.isLoading)) return <Spinner />;
  if (!event.data) return <Problem tone={event.isError ? "error" : "muted"} onRetry={event.isError ? () => event.refetch() : undefined}>{event.isError ? t.common.networkError : t.ev.notFound}</Problem>;
  if (result.isError) return <Problem tone="error" onRetry={() => result.refetch()}>{t.common.networkError}</Problem>;
  if (!result.data) return <Problem eventId={eventId}>{t.res.notOut}</Problem>;
  const p = athlete.data?.profile;
  return <RaceResultScreen event={event.data} result={result.data} bib={p?.bib_number ?? null} username={p?.username ?? ""}
    groups={ranking.data} cityMove={move.data} club={club.data ?? null} athleteLinks={SOCIAL_OPEN} />;
}
