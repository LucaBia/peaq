import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { z } from "zod";
import { ClubDiscover } from "@/components/app/ClubDiscover";
import { CLUBS_OPEN } from "@/lib/app/clubs";
import { appDict } from "@/lib/app/i18n";

/**
 * «Scopri i club» as a page of its own: what «Altri club» opens from the page of one's club (for who is in no club the
 * same screen is the root of the tab, `/app/club`). "club_" keeps it a sibling of the root, not a page inside it.
 */
export const Route = createFileRoute("/_authenticated/app/club_/discover")({
  validateSearch: z.object({ sport: z.enum(["run", "bike"]).optional() }),
  beforeLoad: () => { if (!CLUBS_OPEN) throw redirect({ to: "/app/rankings" }); },
  head: () => ({ meta: [{ title: appDict.it.club.titles.discover }, { name: "robots", content: "noindex" }] }),
  component: Page,
});

function Page() {
  const { user } = Route.useRouteContext();
  const { sport } = Route.useSearch();
  const nav = useNavigate();
  return <ClubDiscover userId={user.id} sport={sport} nested onSport={(s) => nav({ to: "/app/club/discover", search: { sport: s }, replace: true })} onJoined={() => nav({ to: "/app/club" })} />;
}
