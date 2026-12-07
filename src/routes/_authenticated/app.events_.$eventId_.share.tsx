import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Problem, Spinner } from "@/components/app/RaceRanking";
import { RaceShareScreen, shareCard } from "@/components/app/RaceShare";
import { athleteService } from "@/lib/app/athlete";
import { eventsService } from "@/lib/app/events";
import { appDict, useAppLang } from "@/lib/app/i18n";
import { myGroup, resultsService } from "@/lib/app/results";

export const Route = createFileRoute("/_authenticated/app/events_/$eventId_/share")({
  head: () => ({ meta: [{ title: appDict.it.titles.event }, { name: "robots", content: "noindex" }] }),
  component: Page,
});

function Page() {
  const { eventId } = Route.useParams();
  const { user } = Route.useRouteContext();
  const { t, lang } = useAppLang();
  const event = useQuery({ queryKey: ["events", "published", eventId], queryFn: () => eventsService.getPublished(eventId) });
  const athlete = useQuery({ queryKey: ["athlete", user.id], queryFn: () => athleteService.loadAll(user.id) });
  const result = useQuery({ queryKey: ["race-result", eventId, user.id], queryFn: () => resultsService.mine(eventId, user.id), enabled: !!event.data });
  // Only to write which start I raced in ("nella partenza Cresta"); without it the image says "nella mia partenza".
  const finished = result.data?.status === "finished";
  const ranking = useQuery({ queryKey: ["race-ranking", eventId, user.id], queryFn: () => resultsService.ranking(eventId), enabled: finished, retry: false });

  if (event.isLoading || athlete.isLoading || (!!event.data && result.isLoading) || (finished && ranking.isLoading)) return <Spinner />;
  if (!event.data) return <Problem tone={event.isError ? "error" : "muted"} onRetry={event.isError ? () => event.refetch() : undefined}>{event.isError ? t.common.networkError : t.ev.notFound}</Problem>;
  if (result.isError) return <Problem tone="error" onRetry={() => result.refetch()}>{t.common.networkError}</Problem>;
  // Only a finished race has something to share.
  if (!result.data || !finished) return <Problem eventId={eventId}>{t.res.notOut}</Problem>;
  const p = athlete.data?.profile;
  const card = shareCard(event.data, result.data, { bib: p?.bib_number ?? null, username: p?.username ?? "" }, ranking.data ? myGroup(ranking.data) : undefined, t, lang);
  return <RaceShareScreen card={card} title={event.data.title} />;
}
