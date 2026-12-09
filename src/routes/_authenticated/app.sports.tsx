import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { correctableSports, sportsHeldByRaces, SportsScreen } from "@/components/app/Account";
import { eventsService } from "@/lib/app/events";
import { supabase } from "@/integrations/supabase/client";
import { Notice, PrimaryButton } from "@/components/app/ui";
import { athleteService, type Discipline } from "@/lib/app/athlete";
import { appDict, useAppLang } from "@/lib/app/i18n";

export const Route = createFileRoute("/_authenticated/app/sports")({
  head: () => ({ meta: [{ title: appDict.it.titles.sports }, { name: "robots", content: "noindex" }] }),
  component: Page,
});

function Page() {
  const { user } = Route.useRouteContext();
  const { t } = useAppLang();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["athlete", user.id], queryFn: () => athleteService.loadAll(user.id) });
  // Sport and outcome of my published results: after the first race run in a sport, what was declared is locked
  // (docs/sql/29). Until they are read, nothing is offered to fix.
  const raced = useQuery({ queryKey: ["raced-sports", user.id], queryFn: async () => {
    const { data, error } = await supabase.from("results").select("discipline, status").eq("user_id", user.id).eq("state", "published");
    if (error) throw error;
    return data ?? [];
  } });
  // A place in a race still to come with several starts holds the correction (decided on 9 December): until the races
  // and my registrations are read, nothing is offered to fix.
  const races = useQuery({ queryKey: ["sports-held", user.id], queryFn: async () => sportsHeldByRaces(await eventsService.listPublished(), await eventsService.myRegistrations(user.id)) });
  const held = races.data;
  if (q.isLoading) return <div role="status" className="flex flex-1 items-center justify-center"><Loader2 className="size-8 animate-spin text-muted-foreground" aria-hidden /><span className="sr-only">{t.common.loading}</span></div>;
  // Not read: no cards, because "no sport chosen" would be a guess.
  if (!q.data) return <div className="flex flex-1 flex-col justify-center gap-4 p-6"><Notice tone="error">{t.common.networkError}</Notice><PrimaryButton loading={q.isFetching} onClick={() => q.refetch()}>{t.common.retry}</PrimaryButton></div>;
  // Not keyed on the saved sport: the screen stays mounted through a save, so its "Salvato." stays visible.
  return <SportsScreen discipline={(q.data.profile?.discipline as Discipline | null) ?? null} rated={q.data.ratings.map((r) => r.discipline)} perf={q.data.perf}
    correctable={raced.data && held ? correctableSports(q.data.ratings, raced.data).filter((s) => !held.includes(s)) : []} held={raced.data && held ? correctableSports(q.data.ratings, raced.data).filter((s) => held.includes(s)) : []}
    onSettled={() => qc.invalidateQueries({ queryKey: ["athlete", user.id] })} />;
}
