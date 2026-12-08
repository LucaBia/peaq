import { createFileRoute, Link, redirect, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { OutingForm } from "@/components/app/ClubOutings";
import { Notice, PrimaryButton } from "@/components/app/ui";
import { CLUBS_OPEN, clubsService } from "@/lib/app/clubs";
import { appDict, useAppLang } from "@/lib/app/i18n";
import { outingError, outingsService, type OutingInput } from "@/lib/app/outings";

/** New outing (Figma G14): captain and vice; the database refuses anyone else. */
export const Route = createFileRoute("/_authenticated/app/clubs_/$clubId_/outings/new")({
  beforeLoad: () => { if (!CLUBS_OPEN) throw redirect({ to: "/app/rankings" }); },
  head: () => ({ meta: [{ title: appDict.it.outing.titles.form }, { name: "robots", content: "noindex" }] }),
  component: Page,
});

function Page() {
  const { clubId } = Route.useParams();
  const { t } = useAppLang();
  const nav = useNavigate();
  const qc = useQueryClient();
  const club = useQuery({ queryKey: ["clubs", "detail", clubId, null], queryFn: () => clubsService.detail(clubId) });
  const save = useMutation({
    mutationFn: (i: OutingInput) => outingsService.create(i),
    onSuccess: async () => { await qc.invalidateQueries({ queryKey: ["clubs", "outings", clubId] }); nav({ to: "/app/clubs/$clubId", params: { clubId }, search: { tab: "board" } }); },
  });
  if (club.isLoading) return <div className="flex flex-1 items-center justify-center"><Loader2 className="size-8 animate-spin text-muted-foreground" aria-label={t.common.loading} /></div>;
  const c = club.data;
  if (!c || c.status !== "active" || (c.myRole !== "captain" && c.myRole !== "vice")) return (
    <div className="space-y-4 p-6 pt-10">
      <Notice tone={club.isError ? "error" : "muted"}>{club.isError ? t.common.networkError : c ? t.outing.err.forbidden : t.club.notFound}</Notice>
      <Link to="/app/clubs" className="block rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"><PrimaryButton tabIndex={-1}>{t.club.backToClubs}</PrimaryButton></Link>
    </div>
  );
  const initial: OutingInput = { title: "", when: "", meetingPoint: "", details: "", sport: c.sport === "bike" ? "bike" : "run", route: "" };
  return <OutingForm clubId={clubId} clubSport={c.sport} initial={initial} busy={save.isPending} error={save.isError ? outingError(save.error) : null} onSave={(i) => save.mutate(i)} />;
}
