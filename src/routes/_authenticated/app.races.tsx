import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { RacesScreen } from "@/components/app/Stats";
import { eventsService, isUpcoming } from "@/lib/app/events";
import { statsService } from "@/lib/app/stats";

export const Route = createFileRoute("/_authenticated/app/races")({
  head: () => ({ meta: [{ title: "Le mie gare — PEAQ" }, { name: "robots", content: "noindex" }] }),
  component: Page,
});

function Page() {
  const { user } = Route.useRouteContext();
  // Upcoming = the published races where I hold a spot.
  const events = useQuery({ queryKey: ["events", "published"], queryFn: eventsService.listPublished });
  const mine = useQuery({ queryKey: ["my-events", user.id], queryFn: () => eventsService.myEventIds(user.id) });
  const stats = useQuery({ queryKey: ["stats", user.id], queryFn: () => statsService.load(user.id) });
  if (stats.isLoading || events.isLoading || mine.isLoading) return <div className="flex flex-1 items-center justify-center"><Loader2 className="size-8 animate-spin text-muted-foreground" /></div>;
  return <RacesScreen upcoming={(events.data ?? []).filter((e) => isUpcoming(e) && (mine.data ?? []).includes(e.id))} results={stats.data?.results ?? []} />;
}
