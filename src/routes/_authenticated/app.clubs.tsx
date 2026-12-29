import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { z } from "zod";
import { ClubsScreen } from "@/components/app/Clubs";
import { Notice, PrimaryButton } from "@/components/app/ui";
import { athleteService } from "@/lib/app/athlete";
import { CLUBS_OPEN, clubError, clubsService, type ClubRow } from "@/lib/app/clubs";
import { appDict, useAppLang } from "@/lib/app/i18n";

/** Rankings › Club (Figma G1, G2): the clubs of the athlete's city, for one sport. */
export const Route = createFileRoute("/_authenticated/app/clubs")({
  validateSearch: z.object({ sport: z.enum(["run", "bike"]).optional() }),
  beforeLoad: () => { if (!CLUBS_OPEN) throw redirect({ to: "/app/rankings" }); },
  head: () => ({ meta: [{ title: appDict.it.club.titles.list }, { name: "robots", content: "noindex" }] }),
  component: Page,
});

function Page() {
  const { user } = Route.useRouteContext();
  const search = Route.useSearch();
  const { t } = useAppLang();
  const nav = useNavigate();
  const qc = useQueryClient();
  const athlete = useQuery({ queryKey: ["athlete", user.id], queryFn: () => athleteService.loadAll(user.id) });
  const profile = athlete.data?.profile;
  const cityId = profile?.city_id ?? null;
  const sport = search.sport ?? (profile?.discipline === "bike" ? "bike" : "run");
  const city = useQuery({ queryKey: ["city", cityId], queryFn: () => athleteService.city(cityId), enabled: !!cityId });
  const mine = useQuery({ queryKey: ["clubs", "mine", user.id], queryFn: clubsService.mine });
  const list = useQuery({ queryKey: ["clubs", "ranking", sport, cityId], queryFn: () => clubsService.ranking(sport, cityId), enabled: !!athlete.data });
  // The arrows ▲▼ (Figma G1): the place of each club in this week's saved ranking. Never an error (docs/sql/31).
  const week = useQuery({ queryKey: ["clubs", "week", sport, cityId], queryFn: () => clubsService.weekRanks(sport, cityId), enabled: !!athlete.data });
  const myId = mine.data?.status === "active" ? mine.data.id : null;
  // The numbers of the card on top (my place among the members, the club to pass): from the page of my own club.
  const detail = useQuery({ queryKey: ["clubs", "detail", myId, sport], queryFn: () => clubsService.detail(myId!, sport), enabled: !!myId });
  const hidden = useQuery({ queryKey: ["clubs", "hidden", user.id], queryFn: clubsService.hidden });
  const join = useMutation({
    mutationFn: (c: ClubRow) => clubsService.join(c.id),
    onSuccess: (r, c) => { if (r === "joined") nav({ to: "/app/clubs/$clubId", params: { clubId: c.id }, search: { sport } }); },
    onSettled: () => qc.invalidateQueries({ queryKey: ["clubs"] }),
  });
  const unhide = useMutation({ mutationFn: (id: string) => clubsService.hide("club", id, false), onSettled: () => qc.invalidateQueries({ queryKey: ["clubs"] }) });

  if (athlete.isLoading) return <div className="flex flex-1 items-center justify-center"><Loader2 className="size-8 animate-spin text-muted-foreground" aria-label={t.common.loading} /></div>;
  if (athlete.isError || !profile) return <div className="space-y-4 p-6"><Notice tone="error">{t.common.networkError}</Notice><PrimaryButton onClick={() => athlete.refetch()}>{t.common.retry}</PrimaryButton></div>;
  return (
    <ClubsScreen city={city.data?.name ?? null} sport={sport} onSport={(s) => nav({ to: "/app/clubs", search: { sport: s }, replace: true })}
      clubs={list.data} weekRanks={week.data} onRetry={list.isError && !list.data ? () => list.refetch() : undefined}
      mine={mine.isSuccess ? mine.data : undefined} detail={detail.data}
      onJoin={(c) => join.mutate(c)} busyId={join.isPending ? join.variables.id : null} error={join.isError ? clubError(join.error) : null}
      hidden={hidden.data ?? []} onUnhide={(id) => unhide.mutate(id)} />
  );
}
