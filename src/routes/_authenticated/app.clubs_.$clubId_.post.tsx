import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { PostScreen } from "@/components/app/ClubPage";
import { CLUBS_OPEN, clubError, clubsService } from "@/lib/app/clubs";
import { appDict } from "@/lib/app/i18n";

/** New post on the board (Figma G11): captain and vice; the database refuses anyone else. */
export const Route = createFileRoute("/_authenticated/app/clubs_/$clubId_/post")({
  beforeLoad: () => { if (!CLUBS_OPEN) throw redirect({ to: "/app/rankings" }); },
  head: () => ({ meta: [{ title: appDict.it.club.titles.club }, { name: "robots", content: "noindex" }] }),
  component: Page,
});

function Page() {
  const { clubId } = Route.useParams();
  const nav = useNavigate();
  const qc = useQueryClient();
  const publish = useMutation({
    mutationFn: ({ body, pinned }: { body: string; pinned: boolean }) => clubsService.post(body, pinned),
    onSuccess: async () => { await qc.invalidateQueries({ queryKey: ["clubs", "board"] }); nav({ to: "/app/clubs/$clubId", params: { clubId }, search: { tab: "board" } }); },
  });
  return <PostScreen clubId={clubId} busy={publish.isPending} error={publish.isError ? clubError(publish.error) : null} onPublish={(body, pinned) => publish.mutate({ body, pinned })} />;
}
