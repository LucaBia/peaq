import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { Rankings } from "@/components/app/Rankings";
import { RankingCitySheet, type RankCity } from "@/components/app/RankingCity";
import { Notice, PrimaryButton } from "@/components/app/ui";
import { accountService } from "@/lib/app/account";
import { athleteService } from "@/lib/app/athlete";
import { CLUBS_OPEN } from "@/lib/app/clubs";
import { appDict, useAppLang } from "@/lib/app/i18n";
import { rankingsService, type RankMe, type RankSport } from "@/lib/app/rankings";
import type { League } from "@/lib/app/rating";
import { SOCIAL_OPEN, socialService } from "@/lib/app/social";

export const Route = createFileRoute("/_authenticated/app/rankings")({
  head: () => ({ meta: [
    { title: appDict.it.titles.rankings }, { name: "description", content: "La classifica PEAQ della tua città." },
    { property: "og:title", content: appDict.it.titles.rankings }, { property: "og:description", content: "La classifica PEAQ della tua città." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" },
  ] }),
  component: Page,
});

function Page() {
  const { user } = Route.useRouteContext();
  const { t } = useAppLang();
  const athlete = useQuery({ queryKey: ["athlete", user.id], queryFn: () => athleteService.loadAll(user.id) });
  const homeId = athlete.data?.profile?.city_id ?? null;
  const city = useQuery({ queryKey: ["city", homeId], queryFn: () => athleteService.city(homeId), enabled: !!homeId });
  // Another city picked from the sheet (Figma E4 · Scelta città): only what is looked at changes, for this visit.
  const [away, setAway] = useState<RankCity | null>(null);
  const [picking, setPicking] = useState(false);
  const cityId = away?.id ?? homeId;
  const ranking = (sport: RankSport) => ({ queryKey: ["ranking", sport, cityId], queryFn: () => rankingsService.city(sport, cityId), enabled: !!athlete.data, placeholderData: keepPreviousData });
  const run = useQuery(ranking("run")), bike = useQuery(ranking("bike"));
  // While the ranking of the city just picked is being read the one on screen stays, dimmed: the page keeps view and sport.
  const switching = run.isPlaceholderData || bike.isPlaceholderData;
  // «Seguiti»: you and who you follow, from every city (docs/sql/23). If it can't be read only that filter says so.
  const followed = (sport: RankSport) => ({ queryKey: ["ranking", "following", sport, user.id], queryFn: () => rankingsService.following(sport), enabled: SOCIAL_OPEN && !!athlete.data });
  const runF = useQuery(followed("run")), bikeF = useQuery(followed("bike"));
  // How many people you follow (same key as the Profile): with zero, «Seguiti» says so instead of «nobody is ranked».
  const social = useQuery({ queryKey: ["social", "counts", user.id], queryFn: () => socialService.counts(user.id), enabled: SOCIAL_OPEN });
  // Same key as the Privacy page. Only to say why you are not in the list: if it can't be read the page still opens.
  const privacy = useQuery({ queryKey: ["privacy", user.id], queryFn: () => accountService.privacy() });

  const loader = <div className="flex flex-1 items-center justify-center"><Loader2 className="size-8 animate-spin text-muted-foreground" aria-label={t.common.loading} /></div>;
  if (athlete.isLoading) return loader;
  const profile = athlete.data?.profile;
  if (athlete.isError || !profile) return <div className="space-y-4 p-6"><Notice tone="error">{t.common.networkError}</Notice><PrimaryButton onClick={() => athlete.refetch()}>{t.common.retry}</PrimaryButton></div>;
  if (run.isPending || bike.isPending) return loader;
  // Not read is not "nobody has raced yet": the empty ranking is only for a city where really nobody has raced.
  if (!run.data || !bike.data) return (
    <div className="flex flex-1 flex-col justify-center gap-4 p-6">
      <Notice tone="error">{t.common.networkError}</Notice>
      <PrimaryButton loading={run.isFetching || bike.isFetching} onClick={() => { if (!run.data) run.refetch(); if (!bike.data) bike.refetch(); }}>{t.common.retry}</PrimaryButton>
      {away && <PrimaryButton variant="outline" onClick={() => setAway(null)}>{t.rank.awayBack}</PrimaryButton>}
    </div>
  );

  const ratings: RankMe["ratings"] = {};
  for (const r of athlete.data?.ratings ?? []) if (r.discipline === "run" || r.discipline === "bike") ratings[r.discipline] = { rating: r.rating, league: r.league as League };
  const me: RankMe = {
    userId: user.id, username: profile.username ?? "", city: city.data?.name ?? null, ratings,
    // Why you are not in the list: hidden by choice, or raced without a race that moved the rating (fewer than 5 classified).
    hidden: privacy.data?.show_in_rankings === false, raced: (athlete.data?.progression?.events_completed ?? 0) > 0,
  };
  const home = homeId && city.data ? { id: homeId, name: city.data.name } : null;
  return (
    <>
      <div className={switching ? "flex flex-1 flex-col opacity-50 transition-opacity" : "flex flex-1 flex-col"} aria-busy={switching || undefined}>
      <Rankings me={me} entries={{ run: run.data, bike: bike.data }} athleteLinks={SOCIAL_OPEN} clubsTab={CLUBS_OPEN} onCity={() => setPicking(true)}
        away={away ? { city: away.name, onHome: () => setAway(null) } : undefined}
        following={SOCIAL_OPEN ? { count: social.data?.following, entries: runF.data && bikeF.data ? { run: runF.data, bike: bikeF.data } : undefined, error: runF.isError || bikeF.isError, onRetry: () => { if (!runF.data) runF.refetch(); if (!bikeF.data) bikeF.refetch(); } } : undefined} />
      </div>
      <RankingCitySheet open={picking} onOpenChange={setPicking} home={home} value={cityId} onSelect={(c) => setAway(c.id === homeId ? null : c)} />
    </>
  );
}
