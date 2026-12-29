import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { EventPeopleScreen } from "@/components/app/EventPeople";
import { linkButton } from "@/components/app/EventsBrowse";
import { Notice } from "@/components/app/ui";
import { eventsService } from "@/lib/app/events";
import { appDict, useAppLang } from "@/lib/app/i18n";

// «Chi partecipa» of a race (Figma C2b, docs/sql/30): a page of its own, not a child of the race page.
export const Route = createFileRoute("/_authenticated/app/events_/$eventId_/people")({
  head: () => ({ meta: [{ title: appDict.it.titles.people }, { name: "robots", content: "noindex" }] }),
  component: Page,
});

function Page() {
  const { eventId } = Route.useParams();
  const { user } = Route.useRouteContext();
  const { t } = useAppLang();
  const event = useQuery({ queryKey: ["events", "published", eventId], queryFn: () => eventsService.getPublished(eventId) });
  // Same keys as the race page: who is shown depends on who looks.
  const people = useQuery({ queryKey: ["event-friends", eventId, user.id], queryFn: () => eventsService.friends(eventId), enabled: !!event.data, retry: false });
  const summaries = useQuery({ queryKey: ["events", "summaries"], queryFn: eventsService.summaries, retry: false });
  if (event.isLoading || (!!event.data && people.isLoading)) return <div role="status" aria-label={t.common.loading} className="flex flex-1 items-center justify-center"><Loader2 className="size-8 animate-spin text-muted-foreground" aria-hidden /></div>;
  if (!event.data) return (
    <div className="space-y-4 p-6 pt-10">
      <Notice tone={event.isError ? "error" : "muted"}>{event.isError ? t.common.networkError : t.ev.notFound}</Notice>
      <Link to="/app/events" className={linkButton()}>{t.ev.backToEvents}</Link>
    </div>
  );
  return <EventPeopleScreen event={event.data} people={people.data ?? null} taken={summaries.data?.[eventId]?.taken} onRetry={() => void people.refetch()} />;
}
