import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { CheckinScreen, type LobbyMe } from "@/components/app/Lobby";
import { Notice, PrimaryButton } from "@/components/app/ui";
import { athleteService } from "@/lib/app/athlete";
import type { EventDiscipline } from "@/lib/app/events";
import { appDict, useAppLang } from "@/lib/app/i18n";
import { lobbyService } from "@/lib/app/lobby";

// The code to show to the staff on race day, on a page of its own: one tap from the race page (Figma D3).
export const Route = createFileRoute("/_authenticated/app/events_/$eventId_/checkin")({
  head: () => ({ meta: [{ title: `${appDict.it.lobby.checkinTitle} — PEAQ` }, { name: "robots", content: "noindex" }] }),
  component: Page,
});

function Page() {
  const { eventId } = Route.useParams();
  const { user } = Route.useRouteContext();
  const { t } = useAppLang();
  // Same query (and key) as the lobby: the two pages always agree. The panel asks more often while waiting for the staff.
  const state = useQuery({ queryKey: ["lobby", "state", eventId], queryFn: () => lobbyService.state(eventId), refetchInterval: 30_000 });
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
  return <CheckinScreen eventId={eventId} state={state.data} me={me} />;
}
