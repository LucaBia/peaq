import { createFileRoute, Link, redirect, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { useState } from "react";
import { ManageScreen } from "@/components/app/ClubPage";
import { Notice, PrimaryButton } from "@/components/app/ui";
import { CLUBS_OPEN, clubLink, clubsService, shareOrCopy } from "@/lib/app/clubs";
import { appDict, fmt, useAppLang } from "@/lib/app/i18n";

/** Manage club (Figma G8): for captain and vice. */
export const Route = createFileRoute("/_authenticated/app/clubs_/$clubId_/manage")({
  beforeLoad: () => { if (!CLUBS_OPEN) throw redirect({ to: "/app/rankings" }); },
  head: () => ({ meta: [{ title: appDict.it.club.titles.club }, { name: "robots", content: "noindex" }] }),
  component: Page,
});

function Page() {
  const { clubId } = Route.useParams();
  const { t } = useAppLang();
  const qc = useQueryClient();
  const nav = useNavigate();
  const [shared, setShared] = useState<"copied" | "failed" | null>(null);
  const club = useQuery({ queryKey: ["clubs", "detail", clubId, null], queryFn: () => clubsService.detail(clubId) });
  if (club.isLoading) return <div className="flex flex-1 items-center justify-center"><Loader2 className="size-8 animate-spin text-muted-foreground" aria-label={t.common.loading} /></div>;
  const c = club.data;
  if (!c || c.status !== "active" || (c.myRole !== "captain" && c.myRole !== "vice")) return (
    <div className="space-y-4 p-6 pt-10">
      <Notice tone={club.isError ? "error" : "muted"}>{club.isError ? t.common.networkError : c ? t.club.err.forbidden : t.club.notFound}</Notice>
      <Link to="/app/clubs" className="block rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"><PrimaryButton tabIndex={-1}>{t.club.backToClubs}</PrimaryButton></Link>
    </div>
  );
  const share = async () => {
    if (!c.slug) return;
    const r = await shareOrCopy(clubLink(c.slug, c.inviteCode), fmt(t.club.shareText, { name: c.name }));
    setShared(r === "shared" ? null : r);
  };
  const leave = () => clubsService.leave().finally(() => qc.invalidateQueries({ queryKey: ["clubs"] })).then(() => nav({ to: "/app/clubs" }));
  return <ManageScreen club={c} onShareInvite={share} shareState={shared} onLeave={leave} onReset={() => clubsService.resetInvite().finally(() => qc.invalidateQueries({ queryKey: ["clubs", "detail"] }))} />;
}
