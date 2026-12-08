import { createFileRoute, Link, redirect, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { OutingForm } from "@/components/app/ClubOutings";
import { Notice, PrimaryButton } from "@/components/app/ui";
import { CLUBS_OPEN } from "@/lib/app/clubs";
import { appDict, useAppLang } from "@/lib/app/i18n";
import { outingError, outingInput, outingsService, type OutingInput } from "@/lib/app/outings";

/** Edit an outing (Figma G14, same form): captain and vice, while it is scheduled and has not started. */
export const Route = createFileRoute("/_authenticated/app/clubs_/$clubId_/outings/$outingId_/edit")({
  beforeLoad: () => { if (!CLUBS_OPEN) throw redirect({ to: "/app/rankings" }); },
  head: () => ({ meta: [{ title: appDict.it.outing.titles.form }, { name: "robots", content: "noindex" }] }),
  component: Page,
});

function Page() {
  const { clubId, outingId } = Route.useParams();
  const { t } = useAppLang();
  const nav = useNavigate();
  const qc = useQueryClient();
  const outing = useQuery({ queryKey: ["clubs", "outing", outingId], queryFn: () => outingsService.detail(outingId) });
  const save = useMutation({
    mutationFn: (i: OutingInput) => outingsService.update(outingId, i),
    onSuccess: async () => { await qc.invalidateQueries({ queryKey: ["clubs"] }); nav({ to: "/app/clubs/$clubId/outings/$outingId", params: { clubId, outingId }, replace: true }); },
  });
  if (outing.isLoading) return <div className="flex flex-1 items-center justify-center"><Loader2 className="size-8 animate-spin text-muted-foreground" aria-label={t.common.loading} /></div>;
  const o = outing.data;
  if (!o || !o.canManage) return (
    <div className="space-y-4 p-6 pt-10">
      <Notice tone={outing.isError ? "error" : "muted"}>{outing.isError ? t.common.networkError : o ? t.outing.err.closed : t.outing.notFound}</Notice>
      <Link to="/app/clubs/$clubId" params={{ clubId }} className="block rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"><PrimaryButton tabIndex={-1}>{t.outing.backToClub}</PrimaryButton></Link>
    </div>
  );
  return <OutingForm clubId={clubId} clubSport={o.clubSport} initial={outingInput(o)} editing busy={save.isPending} error={save.isError ? outingError(save.error) : null} onSave={(i) => save.mutate(i)} />;
}
