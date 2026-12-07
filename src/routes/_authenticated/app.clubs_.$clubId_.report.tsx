import { createFileRoute, redirect } from "@tanstack/react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { ReportScreen } from "@/components/app/ClubPage";
import { CLUBS_OPEN, clubError, clubsService, type ReportReason } from "@/lib/app/clubs";
import { appDict } from "@/lib/app/i18n";

/** Report a club, or one of its posts with ?post=… (Figma G12b, G12c). */
export const Route = createFileRoute("/_authenticated/app/clubs_/$clubId_/report")({
  validateSearch: z.object({ post: z.string().uuid().optional() }),
  beforeLoad: () => { if (!CLUBS_OPEN) throw redirect({ to: "/app/rankings" }); },
  head: () => ({ meta: [{ title: appDict.it.club.titles.club }, { name: "robots", content: "noindex" }] }),
  component: Page,
});

function Page() {
  const { clubId } = Route.useParams();
  const { post } = Route.useSearch();
  const club = useQuery({ queryKey: ["clubs", "detail", clubId, null], queryFn: () => clubsService.detail(clubId) });
  const send = useMutation({ mutationFn: ({ reason, details }: { reason: ReportReason; details: string }) => clubsService.report(post ? "club_post" : "club", post ?? clubId, reason, details) });
  return <ReportScreen clubId={clubId} clubName={club.data?.name ?? ""} isPost={!!post} busy={send.isPending} error={send.isError ? clubError(send.error) : null} sent={send.isSuccess} onSend={(reason, details) => send.mutate({ reason, details })} />;
}
