import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Problem, Spinner } from "@/components/app/RaceRanking";
import { CityMoveScreen } from "@/components/app/RaceResult";
import { athleteService } from "@/lib/app/athlete";
import { eventsService } from "@/lib/app/events";
import { appDict, useAppLang } from "@/lib/app/i18n";
import { rankingsService } from "@/lib/app/rankings";
import { around, resultsService } from "@/lib/app/results";
import { SOCIAL_OPEN } from "@/lib/app/social";

export const Route = createFileRoute("/_authenticated/app/events_/$eventId_/position")({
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
  const move = useQuery({ queryKey: ["race-city-move", eventId, user.id], queryFn: () => resultsService.cityMove(eventId), enabled: !!result.data });
  // Today's ranking of my city, with the same key as the Rankings tab. Only for the athletes around me: the page opens without it.
  const sport = result.data?.sport, cityId = athlete.data?.profile?.city_id ?? null;
  const city = useQuery({ queryKey: ["ranking", sport, cityId], queryFn: () => rankingsService.city(sport!, cityId), enabled: !!sport && !!cityId });

  if (event.isLoading || (!!event.data && (result.isLoading || move.isLoading))) return <Spinner />;
  if (!event.data) return <Problem tone={event.isError ? "error" : "muted"} onRetry={event.isError ? () => event.refetch() : undefined}>{event.isError ? t.common.networkError : t.ev.notFound}</Problem>;
  if (result.isError || move.isError) return <Problem tone="error" onRetry={() => { if (result.isError) result.refetch(); if (move.isError) move.refetch(); }}>{t.common.networkError}</Problem>;
  if (!result.data) return <Problem eventId={eventId}>{t.res.notOut}</Problem>;
  return <CityMoveScreen event={event.data} result={result.data} move={move.data ?? null} today={city.data ? around(city.data, user.id) : null} userId={user.id} athleteLinks={SOCIAL_OPEN} />;
}
