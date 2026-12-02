import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { EventsList } from "@/components/app/Events";
import { byRelevance, eventsService } from "@/lib/app/events";

export const Route = createFileRoute("/_authenticated/app/events")({
  head: () => ({ meta: [
    { title: "Eventi — PEAQ" }, { name: "description", content: "Le gare PEAQ in programma." },
    { property: "og:title", content: "Eventi — PEAQ" }, { property: "og:description", content: "Le gare PEAQ in programma." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" },
  ] }),
  component: Page,
});

function Page() {
  // Everything here is published from the admin panel, the pilot race included.
  const published = useQuery({ queryKey: ["events", "published"], queryFn: eventsService.listPublished });
  // The error box only when there is nothing to show: a failed refresh in the background keeps the races already on screen.
  return <EventsList events={byRelevance(published.data ?? [])} loading={published.isLoading} onRetry={published.isError && !published.data ? () => published.refetch() : undefined} />;
}
