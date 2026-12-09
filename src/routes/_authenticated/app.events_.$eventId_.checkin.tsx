import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { CheckinScreen, type LobbyMe } from "@/components/app/Lobby";
import { Spinner } from "@/components/app/RaceRanking";
import { ButtonLink, Notice, PrimaryButton } from "@/components/app/ui";
import { athleteService } from "@/lib/app/athlete";
import { eventsService, singleStart, type EventDiscipline } from "@/lib/app/events";
import { appDict, useAppLang } from "@/lib/app/i18n";
import { leagueFor } from "@/lib/app/rating";
import { lobbyService } from "@/lib/app/lobby";

// The code to show to the staff on race day, on a page of its own: one tap from the race page (Figma D3).
export const Route = createFileRoute("/_authenticated/app/events_/$eventId_/checkin")({
  head: () => ({ meta: [{ title: appDict.it.titles.checkin }, { name: "robots", content: "noindex" }] }),
  component: Page,
});

function Page() {
  const { eventId } = Route.useParams();
  const { user } = Route.useRouteContext();
  const { t } = useAppLang();
  // Same query (and key) as the lobby: the two pages always agree. The panel asks more often while waiting for the staff.
  const state = useQuery({ queryKey: ["lobby", "state", eventId], queryFn: () => lobbyService.state(eventId), refetchInterval: 30_000 });
  const athlete = useQuery({ queryKey: ["athlete", user.id], queryFn: () => athleteService.loadAll(user.id) });
  // The race itself, only to know whether it has one start («Partenza unica»); the page works without it.
  const event = useQuery({ queryKey: ["events", "published", eventId], queryFn: () => eventsService.getPublished(eventId), enabled: state.data?.phase === "open" });
  const p = athlete.data?.profile;
  // My league in the sport of the race, from my rating: the bib of a race with one start shows it.
  const mine = athlete.data?.ratings.find((r) => r.discipline === (state.data?.discipline === "bike" ? "bike" : "run"));
  const me: LobbyMe | null = p ? { userId: user.id, username: p.username ?? "", bib: p.bib_number, discipline: (p.discipline ?? "run") as EventDiscipline, ownLeague: mine ? leagueFor(mine.rating) : null } : null;

  if (state.isLoading) return <Spinner />;
  if (!state.data) return (
    <div className="space-y-4 p-6 pt-10">
      <Notice tone={state.isError ? "error" : "muted"}>{state.isError ? t.common.networkError : t.ev.notFound}</Notice>
      {state.isError ? <PrimaryButton variant="outline" onClick={() => state.refetch()}>{t.common.retry}</PrimaryButton> : <ButtonLink to="/app/events">{t.ev.backToEvents}</ButtonLink>}
    </div>
  );
  return <CheckinScreen eventId={eventId} state={state.data} me={me} single={!!event.data && singleStart(event.data)} />;
}
