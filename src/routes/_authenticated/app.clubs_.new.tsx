import { createFileRoute, redirect } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { useState } from "react";
import { ClubCreated, ClubForm } from "@/components/app/Clubs";
import { Notice, PrimaryButton } from "@/components/app/ui";
import { athleteService } from "@/lib/app/athlete";
import { CLUBS_OPEN, clubError, clubLink, clubsService, shareOrCopy, type ClubInput } from "@/lib/app/clubs";
import { changeClubCover, changeClubLogo, type LogoChange } from "@/lib/app/clubLogos";
import { appDict, fmt, useAppLang } from "@/lib/app/i18n";

/** Create a club (Figma G7, G7c) and, right after, «the club is online» (G7b). */
export const Route = createFileRoute("/_authenticated/app/clubs_/new")({
  beforeLoad: () => { if (!CLUBS_OPEN) throw redirect({ to: "/app/rankings" }); },
  head: () => ({ meta: [{ title: appDict.it.club.titles.create }, { name: "robots", content: "noindex" }] }),
  component: Page,
});

function Page() {
  const { user } = Route.useRouteContext();
  const { t } = useAppLang();
  const qc = useQueryClient();
  const [shared, setShared] = useState<"copied" | "failed" | null>(null);
  const athlete = useQuery({ queryKey: ["athlete", user.id], queryFn: () => athleteService.loadAll(user.id) });
  const profile = athlete.data?.profile;
  const cityId = profile?.city_id ?? null;
  const city = useQuery({ queryKey: ["city", cityId], queryFn: () => athleteService.city(cityId), enabled: !!cityId });
  const create = useMutation({
    mutationFn: async ({ input, logo, cover }: { input: ClubInput; logo: LogoChange; cover: LogoChange }) => {
      const id = await clubsService.create(input);
      // The club exists even if the logo, description, website or cover can't be saved (docs/sql/52: saved apart):
      // the page says so, and they can be added again from «Modifica club».
      let extrasNotSaved = false;
      if (logo) await changeClubLogo(id, logo).catch(() => { extrasNotSaved = true; });
      if (input.description || input.website) await clubsService.saveIdentity(id, input.description, input.website).catch(() => { extrasNotSaved = true; });
      if (cover) await changeClubCover(id, cover, null).catch(() => { extrasNotSaved = true; });
      // The club is made: if reading it back fails for a moment, one more try before saying so.
      const club = await clubsService.detail(id).catch(() => clubsService.detail(id));
      return { club, extrasNotSaved };
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["clubs"] }),
  });

  if (athlete.isLoading || (!!cityId && city.isLoading)) return <div className="flex flex-1 items-center justify-center"><Loader2 className="size-8 animate-spin text-muted-foreground" aria-label={t.common.loading} /></div>;
  if (athlete.isError || !profile) return <div className="space-y-4 p-6"><Notice tone="error">{t.common.networkError}</Notice><PrimaryButton onClick={() => athlete.refetch()}>{t.common.retry}</PrimaryButton></div>;
  const club = create.data?.club;
  if (club) {
    const share = async () => {
      if (!club.slug) return;
      const r = await shareOrCopy(clubLink(club.slug, club.inviteCode), fmt(t.club.shareText, { name: club.name }));
      setShared(r === "shared" ? null : r);
    };
    return <ClubCreated name={club.name} color={club.color} members={club.members} minMembers={club.minMembers} clubId={club.id} city={club.city} onShare={share} shareState={shared} extrasNotSaved={!!create.data?.extrasNotSaved} />;
  }
  const c = city.data;
  return (
    <ClubForm mode="create" backTo="/app/club" busy={create.isPending} error={create.isError ? clubError(create.error) : null} onSubmit={(input, logo, cover) => create.mutate({ input, logo, cover })}
      initial={{ name: "", cityId: c?.id ?? null, cityLabel: c ? `${c.name}${c.region ? `, ${c.region}` : ""}` : null, sport: profile.discipline === "bike" ? "bike" : profile.discipline === "both" ? "both" : "run", entry: "open", color: "blue", whatsapp: "", instagram: "", strava: "" }} />
  );
}
