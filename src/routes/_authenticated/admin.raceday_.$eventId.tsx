import { createFileRoute, Link } from "@tanstack/react-router";
import { appDict } from "@/lib/app/i18n";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft } from "lucide-react";
import { adminExtra } from "@/lib/admin/extra";
import { useAppLang } from "@/lib/app/i18n";
import { backCls, EmptyState, Panel, Spinner } from "@/components/admin/ui";
import { RaceDayPhone } from "@/components/admin/RaceDay";
import { Notice } from "@/components/app/ui";

// The check-in desk of a race, made for a phone (Figma F7m): opened from the «Giorno di gara» section of the race page.
export const Route = createFileRoute("/_authenticated/admin/raceday_/$eventId")({ head: () => ({ meta: [{ title: appDict.it.titles.adminRaceday }, { name: "robots", content: "noindex" }] }), component: Page });

function Page() {
  const { eventId } = Route.useParams();
  const { t } = useAppLang();
  // Same query (and key) as the race page.
  const event = useQuery({ queryKey: ["admin", "event", eventId], queryFn: () => adminExtra.event(eventId) });
  if (event.data) return <RaceDayPhone key={eventId} event={event.data} />;
  if (event.isLoading) return <Spinner />;
  return (
    <>
      <Link to="/admin/events" className={backCls}><ChevronLeft className="size-4" aria-hidden />{t.admin.events.back}</Link>
      {event.isError ? <Notice tone="error">{t.admin.loadError}</Notice> : <Panel><EmptyState>{t.admin.events.notFound}</EmptyState></Panel>}
    </>
  );
}
