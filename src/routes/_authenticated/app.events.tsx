import { useEffect, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { EventsList } from "@/components/app/Events";
import { ChallengesHome } from "@/components/app/Challenges";
import { Loading } from "@/components/app/ui";
import { CHALLENGES_OPEN, challengesService } from "@/lib/app/challenges";
import { byRelevance, eventsService } from "@/lib/app/events";
import { parseEventsSearch, rememberEventsSearch, savedLayout, saveLayout, type EventsLayout, type EventsSearch } from "@/lib/app/eventViews";
import { appDict } from "@/lib/app/i18n";

export const Route = createFileRoute("/_authenticated/app/events")({
  head: () => ({ meta: [
    { title: appDict.it.titles.events }, { name: "description", content: "Le gare PEAQ in programma." },
    { property: "og:title", content: "Eventi — PEAQ" }, { property: "og:description", content: "Le gare PEAQ in programma." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" },
  ] }),
  // "?view=calendar&m=2027-01" and "?view=search&q=…": the calendar and the search are states of this page, not pages of
  // their own, so the tab bar and its «Eventi» (which opens the posters or the list) stay as they are.
  validateSearch: (s: Record<string, unknown>): EventsSearch => parseEventsSearch(s),
  component: Page,
});

function Page() {
  const { user } = Route.useRouteContext();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  // Posters or list: the athlete's choice is remembered on this phone (decision of 11 November).
  const [layout, setLayout] = useState<EventsLayout>(savedLayout);
  // Kept for the back arrow of a race, which returns to the same month or the same search.
  useEffect(() => rememberEventsSearch(search), [search]);

  // Everything here is published from the admin panel, the pilot race included.
  const published = useQuery({ queryKey: ["events", "published"], queryFn: eventsService.listPublished });
  // The tags on the races: my own registrations, and the numbers of docs/sql/24 (spots taken, waiting list, signup dates).
  // Both are extras: if one fails the races are shown without it (the second one also before the script has been run).
  const mine = useQuery({ queryKey: ["my-events", user.id, "league"], queryFn: () => eventsService.myRegistrations(user.id) });
  const summaries = useQuery({ queryKey: ["events", "summaries"], queryFn: eventsService.summaries, retry: false });
  // Eventi › Sfide: only with the switch of the code on (CHALLENGES_OPEN), and then only if the database says they are on
  // (peaq_challenges_on, docs/sql/55). With either off nothing is asked and the page stays as it was.
  const challenges = useQuery({ queryKey: ["challenges", "status", user.id], queryFn: challengesService.status, enabled: CHALLENGES_OPEN, retry: false });
  const challengesTab = !CHALLENGES_OPEN || !challenges.data ? undefined
    : <ChallengesHome userId={user.id} status={challenges.data} />;
  return (
    <EventsList events={byRelevance(published.data ?? [])} loading={published.isLoading}
      // The error box only when there is nothing to show: a failed refresh in the background keeps the races already on screen.
      onRetry={published.isError && !published.data ? () => published.refetch() : undefined}
      mine={mine.data} summaries={summaries.data}
      layout={layout} onLayout={(v) => { saveLayout(v); setLayout(v); }}
      // Always in place of the current address: the phone's back button leaves the Events tab, it does not walk through the views.
      search={search} onSearch={(s) => void navigate({ search: s, replace: true })}
      challenges={challengesTab ?? (CHALLENGES_OPEN && search.view === "challenges" && challenges.isLoading ? <Loading /> : undefined)} />
  );
}
