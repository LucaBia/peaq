import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { ClubForm } from "@/components/app/Clubs";
import { Notice, PrimaryButton } from "@/components/app/ui";
import { CLUBS_OPEN, clubError, clubLinkLabel, clubsService, type ClubInput } from "@/lib/app/clubs";
import { appDict, useAppLang } from "@/lib/app/i18n";

/** Edit club (Figma G8b): only the captain. */
export const Route = createFileRoute("/_authenticated/app/clubs_/$clubId_/edit")({
  beforeLoad: () => { if (!CLUBS_OPEN) throw redirect({ to: "/app/rankings" }); },
  head: () => ({ meta: [{ title: appDict.it.club.titles.club }, { name: "robots", content: "noindex" }] }),
  component: Page,
});

function Page() {
  const { clubId } = Route.useParams();
  const { t } = useAppLang();
  const qc = useQueryClient();
  const club = useQuery({ queryKey: ["clubs", "detail", clubId, null], queryFn: () => clubsService.detail(clubId), staleTime: Infinity });
  const save = useMutation({ mutationFn: (i: ClubInput) => clubsService.update(clubId, i), onSuccess: () => qc.invalidateQueries({ queryKey: ["clubs"], refetchType: "inactive" }) });
  if (club.isLoading) return <div className="flex flex-1 items-center justify-center"><Loader2 className="size-8 animate-spin text-muted-foreground" aria-label={t.common.loading} /></div>;
  const c = club.data;
  if (!c || c.status !== "active" || c.myRole !== "captain") return (
    <div className="space-y-4 p-6 pt-10">
      <Notice tone={club.isError ? "error" : "muted"}>{club.isError ? t.common.networkError : c ? t.club.err.forbidden : t.club.notFound}</Notice>
      <Link to="/app/clubs" className="block rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"><PrimaryButton tabIndex={-1}>{t.club.backToClubs}</PrimaryButton></Link>
    </div>
  );
  return (
    <ClubForm mode="edit" backTo={`/app/clubs/${clubId}/manage`} minMembers={c.minMembers} busy={save.isPending} error={save.isError ? clubError(save.error) : null} saved={save.isSuccess} onSubmit={(i) => save.mutate(i)}
      initial={{ name: c.name, cityId: c.cityId, cityLabel: c.city, sport: c.sport, entry: c.entry, color: c.color, whatsapp: c.whatsappUrl ?? "",
        instagram: c.instagramUrl ? clubLinkLabel("instagram", c.instagramUrl) : "", strava: c.stravaUrl ? clubLinkLabel("strava", c.stravaUrl) : "" }} />
  );
}
