import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { OutingScreen } from "@/components/app/ClubOutings";
import { Notice, PrimaryButton } from "@/components/app/ui";
import { CLUBS_OPEN } from "@/lib/app/clubs";
import { appDict, useAppLang } from "@/lib/app/i18n";
import { outingsService } from "@/lib/app/outings";
import { SOCIAL_OPEN } from "@/lib/app/social";

/** The page of a club outing (Figma G15): members only. */
export const Route = createFileRoute("/_authenticated/app/clubs_/$clubId_/outings/$outingId")({
  beforeLoad: () => { if (!CLUBS_OPEN) throw redirect({ to: "/app/rankings" }); },
  head: () => ({ meta: [{ title: appDict.it.outing.titles.page }, { name: "robots", content: "noindex" }] }),
  component: Page,
});

function Page() {
  const { clubId, outingId } = Route.useParams();
  const { user } = Route.useRouteContext();
  const { t } = useAppLang();
  const qc = useQueryClient();
  const outing = useQuery({ queryKey: ["clubs", "outing", outingId], queryFn: () => outingsService.detail(outingId) });
  // A refusal often means the page was stale: refresh it either way.
  const after = <T,>(p: Promise<T>) => p.finally(() => qc.invalidateQueries({ queryKey: ["clubs"] }));

  if (outing.isLoading) return <div className="flex flex-1 items-center justify-center"><Loader2 className="size-8 animate-spin text-muted-foreground" aria-label={t.common.loading} /></div>;
  if (!outing.data) return (
    <div className="space-y-4 p-6 pt-10">
      <Notice tone={outing.isError ? "error" : "muted"}>{outing.isError ? t.common.networkError : t.outing.notFound}</Notice>
      {outing.isError ? <PrimaryButton onClick={() => outing.refetch()}>{t.common.retry}</PrimaryButton>
        : <Link to="/app/clubs/$clubId" params={{ clubId }} className="block rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"><PrimaryButton tabIndex={-1}>{t.outing.backToClub}</PrimaryButton></Link>}
    </div>
  );
  return <OutingScreen outing={outing.data} meId={user.id} athleteLinks={SOCIAL_OPEN}
    onGoing={(going) => after(outingsService.setGoing(outingId, going))} onCancel={() => after(outingsService.cancel(outingId))} />;
}
