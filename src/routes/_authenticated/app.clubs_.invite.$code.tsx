import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { InviteScreen } from "@/components/app/ClubPage";
import { Notice, PrimaryButton } from "@/components/app/ui";
import { CLUBS_OPEN, clubError, clubsService, isClubCode } from "@/lib/app/clubs";
import { appDict, useAppLang } from "@/lib/app/i18n";

/**
 * An invite link opened by someone who is logged in (Figma G13). Who is not logged in is sent to the welcome page by the
 * layout, which remembers this address: after login or sign-up the app opens here.
 */
export const Route = createFileRoute("/_authenticated/app/clubs_/invite/$code")({
  beforeLoad: () => { if (!CLUBS_OPEN) throw redirect({ to: "/app/rankings" }); },
  head: () => ({ meta: [{ title: appDict.it.club.titles.club }, { name: "robots", content: "noindex" }] }),
  component: Page,
});

function Page() {
  const code = Route.useParams().code.toLowerCase();
  const { t } = useAppLang();
  const nav = useNavigate();
  const qc = useQueryClient();
  const invite = useQuery({ queryKey: ["clubs", "invite", code], queryFn: () => clubsService.byInvite(code), enabled: isClubCode(code) });
  const join = useMutation({
    mutationFn: (clubId: string) => clubsService.join(clubId, code),
    onSuccess: async (_r, clubId) => { await qc.invalidateQueries({ queryKey: ["clubs"] }); nav({ to: "/app/clubs/$clubId", params: { clubId } }); },
  });
  if (invite.isLoading) return <div className="flex flex-1 items-center justify-center"><Loader2 className="size-8 animate-spin text-muted-foreground" aria-label={t.common.loading} /></div>;
  if (invite.isError) return <div className="space-y-4 p-6 pt-10"><Notice tone="error">{t.common.networkError}</Notice><PrimaryButton onClick={() => invite.refetch()}>{t.common.retry}</PrimaryButton></div>;
  const i = invite.data ?? null;
  return <InviteScreen invite={i} busy={join.isPending} error={join.isError ? clubError(join.error) : null} onJoin={() => i && join.mutate(i.id)} />;
}
