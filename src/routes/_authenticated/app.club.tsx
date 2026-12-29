import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { ClubDiscover } from "@/components/app/ClubDiscover";
import { ClubHome, ClubSkeleton, type ClubSearch } from "@/components/app/ClubHome";
import { Notice, PrimaryButton } from "@/components/app/ui";
import { CLUBS_OPEN, clubsService } from "@/lib/app/clubs";
import { appDict, useAppLang } from "@/lib/app/i18n";

/**
 * The root of the «Club» tab of the bottom bar. Who is in a club lands on the page of their club (the same screen as
 * `/app/clubs/$clubId`, without the back arrow and with «Altri club»); who is in none finds «Scopri i club»: the clubs
 * of their city as big cards, the search by name and «Crea il tuo club». The ranking of the clubs stays in
 * Classifiche › Club (`/app/clubs`).
 */
export const Route = createFileRoute("/_authenticated/app/club")({
  validateSearch: z.object({ tab: z.enum(["board", "events", "ranking"]).optional(), sport: z.enum(["run", "bike"]).optional() }),
  beforeLoad: () => { if (!CLUBS_OPEN) throw redirect({ to: "/app/rankings" }); },
  head: () => ({ meta: [{ title: appDict.it.club.titles.list }, { name: "robots", content: "noindex" }] }),
  component: Page,
});

function Page() {
  const { user } = Route.useRouteContext();
  const { tab = "board", sport } = Route.useSearch();
  const { t } = useAppLang();
  const nav = useNavigate();
  const mine = useQuery({ queryKey: ["clubs", "mine", user.id], queryFn: clubsService.mine });
  if (mine.isLoading) return <ClubSkeleton />;
  if (mine.isError) return <div className="space-y-4 p-6 pt-10"><Notice tone="error">{t.common.networkError}</Notice><PrimaryButton onClick={() => mine.refetch()}>{t.common.retry}</PrimaryButton></div>;
  const home = () => nav({ to: "/app/club", replace: true });
  if (mine.data) {
    const go = (next: ClubSearch) => nav({ to: "/app/club", search: { tab, ...(sport ? { sport } : {}), ...next }, replace: true });
    // After leaving, the same address shows «Scopri i club» (the club is no longer mine).
    return <ClubHome clubId={mine.data.id} userId={user.id} tab={tab} sport={sport} onSearch={go} onLeft={home} onHidden={home} />;
  }
  return <ClubDiscover userId={user.id} sport={sport} onSport={(s) => nav({ to: "/app/club", search: { sport: s }, replace: true })} onJoined={home} />;
}
