import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { EventDetail, type Rsvp } from "@/components/app/Events";
import { Notice, PrimaryButton } from "@/components/app/ui";
import { athleteService } from "@/lib/app/athlete";
import { eventsService, hasStarted, signupIsFull } from "@/lib/app/events";
import { useAppLang } from "@/lib/app/i18n";
import type { League } from "@/lib/app/rating";

// "events_" keeps this page a sibling of the Events list (same tab bar) instead of nesting it inside the list.
export const Route = createFileRoute("/_authenticated/app/events_/$eventId")({
  head: () => ({ meta: [
    { title: "Gara — PEAQ" }, { name: "description", content: "Dettaglio della gara PEAQ." },
    { property: "og:title", content: "Gara — PEAQ" }, { property: "og:description", content: "Dettaglio della gara PEAQ." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" },
  ] }),
  component: Page,
});

function Page() {
  const { eventId } = Route.useParams();
  const { user } = Route.useRouteContext();
  const { t } = useAppLang();
  const qc = useQueryClient();
  const athlete = useQuery({ queryKey: ["athlete", user.id], queryFn: () => athleteService.loadAll(user.id) });
  const fromDb = useQuery({ queryKey: ["events", "published", eventId], queryFn: () => eventsService.getPublished(eventId) });
  const event = fromDb.data;

  // My place in the race is asked for every race (an admin can add athletes by hand to any of them); the bar that confirms
  // shows only where athletes pick their start league, and open or closed is the admin's switch on the race.
  const signup = useQuery({ queryKey: ["event-signup", eventId, user.id], queryFn: () => eventsService.signup(eventId), enabled: !!event });
  // My result is asked for once the race is over for me, and also for anyone still "confirmed" or "checked in" after the start:
  // publishing results leaves the registration of a disqualified athlete as it was (docs/sql/11), so only the result says it.
  const status = signup.data?.status ?? "";
  const done = ["finished", "dnf", "dns"].includes(status) || (!!event && hasStarted(event) && (status === "confirmed" || status === "checked_in"));
  const result = useQuery({ queryKey: ["event-result", eventId, user.id], queryFn: () => eventsService.myResult(eventId, user.id), enabled: done });
  const save = useMutation({
    mutationFn: (league: League | null) => (league ? eventsService.confirm(eventId, league) : eventsService.cancel(eventId)),
    // Returned, so the buttons stay busy until the fresh state has arrived (no second tap on stale buttons).
    onSettled: () => Promise.all([
      qc.invalidateQueries({ queryKey: ["event-signup", eventId] }), qc.invalidateQueries({ queryKey: ["events"] }), qc.invalidateQueries({ queryKey: ["my-events"] }),
    ]),
  });
  const message = (save.error as { message?: string } | null)?.message ?? "";
  const rsvp: Rsvp | undefined = event && signup.data
    ? { name: athlete.data?.profile?.username ?? "", status: signup.data.status, league: signup.data.league, taken: signup.data.taken, open: event.signupOpen, saving: save.isPending,
        // "closed" is also the database's answer once the race has started: then say that, not "confirmations closed".
        error: save.isError && (signupIsFull(save.error) ? "full" : /\bclosed\b/.test(message) ? (hasStarted(event) ? "started" : "closed") : "generic"), onConfirm: (l) => save.mutate(l), onCancel: () => save.mutate(null) }
    : undefined;

  if (fromDb.isLoading) return <div className="flex flex-1 items-center justify-center"><Loader2 className="size-8 animate-spin text-muted-foreground" /></div>;
  if (!event) return (
    <div className="space-y-4 p-6 pt-10">
      <Notice tone={fromDb.isError ? "error" : "muted"}>{fromDb.isError ? t.common.networkError : t.ev.notFound}</Notice>
      <Link to="/app/events"><PrimaryButton tabIndex={-1}>{t.ev.backToEvents}</PrimaryButton></Link>
    </div>
  );
  return (
    <EventDetail event={event} bib={athlete.data?.profile?.bib_number} rsvp={rsvp} rsvpLoading={signup.isLoading}
      onRsvpRetry={signup.isError ? () => signup.refetch() : undefined} onBibRetry={athlete.isError && !athlete.data ? () => athlete.refetch() : undefined} result={result.data} />
  );
}
