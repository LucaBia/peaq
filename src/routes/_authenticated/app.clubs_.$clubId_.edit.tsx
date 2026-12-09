import { createFileRoute, redirect } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { useRef } from "react";
import { ClubForm } from "@/components/app/Clubs";
import { ButtonLink, Notice } from "@/components/app/ui";
import { CLUBS_OPEN, clubError, clubLinkLabel, clubsService, type ClubInput } from "@/lib/app/clubs";
import { changeClubCover, changeClubLogo, type LogoChange } from "@/lib/app/clubLogos";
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
  // The cover the club has after the last save of this page (the club read above is not read again while the form is open).
  const coverNow = useRef<string | null | undefined>(undefined);
  const save = useMutation({
    mutationFn: async ({ input, logo, cover }: { input: ClubInput; logo: LogoChange; cover: LogoChange }) => {
      await clubsService.update(clubId, input);
      // Description, web site and cover (docs/sql/52) only when the database knows them: before that script the form doesn't show them.
      if (club.data?.identityReady) await clubsService.saveIdentity(clubId, input.description, input.website);
      await changeClubLogo(clubId, logo);
      if (club.data?.identityReady) coverNow.current = await changeClubCover(clubId, cover, coverNow.current === undefined ? club.data.coverPath : coverNow.current);
    },
    // Also after a refusal: the name may be saved and the description not.
    onSettled: () => qc.invalidateQueries({ queryKey: ["clubs"], refetchType: "inactive" }),
  });
  if (club.isLoading) return <div className="flex flex-1 items-center justify-center"><Loader2 className="size-8 animate-spin text-muted-foreground" aria-label={t.common.loading} /></div>;
  const c = club.data;
  if (!c || c.status !== "active" || c.myRole !== "captain") return (
    <div className="space-y-4 p-6 pt-10">
      <Notice tone={club.isError ? "error" : "muted"}>{club.isError ? t.common.networkError : c ? t.club.err.forbidden : t.club.notFound}</Notice>
      <ButtonLink to="/app/clubs">{t.club.backToClubs}</ButtonLink>
    </div>
  );
  return (
    <ClubForm mode="edit" backTo={`/app/clubs/${clubId}/manage`} minMembers={c.minMembers} busy={save.isPending} error={save.isError ? clubError(save.error) : null} saved={save.isSuccess} clubId={clubId} identity={c.identityReady} onSubmit={(input, logo, cover) => save.mutate({ input, logo, cover })}
      initial={{ name: c.name, cityId: c.cityId, cityLabel: c.city, sport: c.sport, entry: c.entry, color: c.color, whatsapp: c.whatsappUrl ?? "",
        instagram: c.instagramUrl ? clubLinkLabel("instagram", c.instagramUrl) : "", strava: c.stravaUrl ? clubLinkLabel("strava", c.stravaUrl) : "",
        description: c.description ?? "", website: c.websiteUrl ? clubLinkLabel("website", c.websiteUrl) : "", coverPath: c.coverPath }} />
  );
}
