import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { ClubHome, type ClubSearch } from "@/components/app/ClubHome";
import { CLUBS_OPEN, clubsService } from "@/lib/app/clubs";
import { appDict } from "@/lib/app/i18n";

/**
 * The page of a club (Figma G3, G3b, G4, G5b, G6, G6b, G10, G12). "clubs_" keeps it a sibling of the list.
 * `from=discover`: opened from «Scopri i club», where the back arrow returns (otherwise to the ranking of the clubs).
 * The athlete's own club has no arrow: it is the root of the «Club» tab (see ClubHome).
 */
export const Route = createFileRoute("/_authenticated/app/clubs_/$clubId")({
  validateSearch: z.object({ tab: z.enum(["board", "events", "ranking"]).optional(), sport: z.enum(["run", "bike"]).optional(), from: z.enum(["discover"]).optional() }),
  beforeLoad: () => { if (!CLUBS_OPEN) throw redirect({ to: "/app/rankings" }); },
  head: () => ({ meta: [{ title: appDict.it.club.titles.club }, { name: "robots", content: "noindex" }] }),
  component: Page,
});

function Page() {
  const { clubId } = Route.useParams();
  const { tab = "board", sport, from } = Route.useSearch();
  const { user } = Route.useRouteContext();
  const nav = useNavigate();
  // Same key as ClubHome: read once. Who has a club finds «Scopri i club» on its own page, who has none at the root of the tab.
  const mine = useQuery({ queryKey: ["clubs", "mine", user.id], queryFn: clubsService.mine });
  const go = (next: ClubSearch) => nav({ to: "/app/clubs/$clubId", params: { clubId }, search: { tab, ...(sport ? { sport } : {}), ...(from ? { from } : {}), ...next }, replace: true });
  return (
    <ClubHome clubId={clubId} userId={user.id} tab={tab} sport={sport} onSearch={go}
      backTo={from === "discover" ? (mine.data ? "/app/club/discover" : "/app/club") : "/app/clubs"}
      onLeft={() => nav({ to: "/app/club" })} onHidden={() => nav({ to: "/app/clubs" })} />
  );
}
