import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { LobbyScreen, type LobbyMe, type LobbyTab } from "@/components/app/Lobby";
import { Notice, PrimaryButton } from "@/components/app/ui";
import { athleteService } from "@/lib/app/athlete";
import { eventsService, type EventDiscipline } from "@/lib/app/events";
import { appDict, useAppLang } from "@/lib/app/i18n";
import { lobbyService } from "@/lib/app/lobby";

// "$eventId_" keeps this page out of the race page (which has no place to draw a child): same tab bar, its own screen.
export const Route = createFileRoute("/_authenticated/app/events_/$eventId_/lobby")({
  head: () => ({ meta: [{ title: `${appDict.it.lobby.title} — PEAQ` }, { name: "robots", content: "noindex" }] }),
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
  const me: LobbyMe | null = p ? { userId: user.id, username: p.username ?? "", bib: p.bib_number, discipline: (p.discipline ?? "run") as EventDiscipline } : null;

  if (state.isLoading) return <div className="flex flex-1 items-center justify-center"><Loader2 className="size-8 animate-spin text-muted-foreground" /></div>;
  if (!state.data) return (
    <div className="space-y-4 p-6 pt-10">
      <Notice tone={state.isError ? "error" : "muted"}>{state.isError ? t.common.networkError : t.ev.notFound}</Notice>
      {state.isError ? <PrimaryButton variant="outline" onClick={() => state.refetch()}>{t.common.retry}</PrimaryButton> : <Link to="/app/events"><PrimaryButton tabIndex={-1}>{t.ev.backToEvents}</PrimaryButton></Link>}
    </div>
  );
  return <LobbyScreen eventId={eventId} state={state.data} event={event.data ?? null} me={me} tab={tab} onTab={setTab} />;
}
