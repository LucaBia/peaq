import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { SportsScreen } from "@/components/app/Account";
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
  if (q.isLoading) return <div role="status" className="flex flex-1 items-center justify-center"><Loader2 className="size-8 animate-spin text-muted-foreground" aria-hidden /><span className="sr-only">{t.common.loading}</span></div>;
  // Not read: no cards, because "no sport chosen" would be a guess.
  if (!q.data) return <div className="flex flex-1 flex-col justify-center gap-4 p-6"><Notice tone="error">{t.common.networkError}</Notice><PrimaryButton loading={q.isFetching} onClick={() => q.refetch()}>{t.common.retry}</PrimaryButton></div>;
  // Not keyed on the saved sport: the screen stays mounted through a save, so its "Salvato." stays visible.
  return <SportsScreen discipline={(q.data.profile?.discipline as Discipline | null) ?? null} rated={q.data.ratings.map((r) => r.discipline)} perf={q.data.perf}
    onSettled={() => qc.invalidateQueries({ queryKey: ["athlete", user.id] })} />;
}
