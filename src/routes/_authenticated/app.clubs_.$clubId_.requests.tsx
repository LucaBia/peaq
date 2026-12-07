import { createFileRoute, redirect } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { RequestsScreen } from "@/components/app/ClubPage";
import { CLUBS_OPEN, clubError, clubsService, type ClubRequest } from "@/lib/app/clubs";
import { appDict } from "@/lib/app/i18n";

/** Join requests (Figma G9): for captain and vice. Anyone else gets an empty list from the database. */
export const Route = createFileRoute("/_authenticated/app/clubs_/$clubId_/requests")({
  beforeLoad: () => { if (!CLUBS_OPEN) throw redirect({ to: "/app/rankings" }); },
  head: () => ({ meta: [{ title: appDict.it.club.titles.club }, { name: "robots", content: "noindex" }] }),
  component: Page,
});

function Page() {
  const { clubId } = Route.useParams();
  const qc = useQueryClient();
  const club = useQuery({ queryKey: ["clubs", "detail", clubId, null], queryFn: () => clubsService.detail(clubId) });
  const list = useQuery({ queryKey: ["clubs", "requests", clubId], queryFn: () => clubsService.requests(clubId) });
  const decide = useMutation({
    mutationFn: ({ r, accept }: { r: ClubRequest; accept: boolean }) => clubsService.decide(r.id, accept),
    onSettled: () => qc.invalidateQueries({ queryKey: ["clubs"] }),
  });
  return (
    <RequestsScreen clubId={clubId} color={club.data?.color ?? "blue"} requests={list.data} onRetry={list.isError && !list.data ? () => list.refetch() : undefined}
      busyId={decide.isPending ? decide.variables.r.id : null} error={decide.isError ? clubError(decide.error) : null} elsewhere={decide.data === "already_in_club"}
      onDecide={(r, accept) => decide.mutate({ r, accept })} />
  );
}
