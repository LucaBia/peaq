import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { LobbyScreen, type LobbyMe, type LobbyTab } from "@/components/app/Lobby";
import { Spinner } from "@/components/app/RaceRanking";
import { ButtonLink, Notice, PrimaryButton } from "@/components/app/ui";
import { athleteService } from "@/lib/app/athlete";
import { eventsService, type EventDiscipline } from "@/lib/app/events";
import { appDict, useAppLang } from "@/lib/app/i18n";
import { leagueFor } from "@/lib/app/rating";
import { lobbyService } from "@/lib/app/lobby";

// "$eventId_" keeps this page out of the race page (which has no place to draw a child): same tab bar, its own screen.
export const Route = createFileRoute("/_authenticated/app/events_/$eventId_/lobby")({
  head: () => ({ meta: [{ title: appDict.it.titles.lobby }, { name: "robots", content: "noindex" }] }),
  component: Page,
});

function Page() {
  const { eventId } = Route.useParams();
  const { user } = Route.useRouteContext();
  const { t } = useAppLang();
  const [tab, setTab] = useState<LobbyTab>("chat");
  // The database says where the lobby is for me (docs/sql/21); asked again now and then, so it opens and closes by itself.
  const state = useQuery({ queryKey: ["lobby", "state", eventId], queryFn: () => lobbyService.state(eventId), refetchInterval: 30_000 });
  // The race itself, for the briefing; the same query (and key) as the race page.
  const event = useQuery({ queryKey: ["events", "published", eventId], queryFn: () => eventsService.getPublished(eventId), enabled: state.data?.phase === "open" });
  const athlete = useQuery({ queryKey: ["athlete", user.id], queryFn: () => athleteService.loadAll(user.id) });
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
  return <LobbyScreen eventId={eventId} state={state.data} event={event.data ?? null} me={me} tab={tab} onTab={setTab} />;
}
