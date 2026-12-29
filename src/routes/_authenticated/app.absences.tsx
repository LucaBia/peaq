import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { AbsencesScreen } from "@/components/app/Absences";
import { appDict } from "@/lib/app/i18n";
import { registrationService } from "@/lib/app/registration";
import { Loading } from "@/components/app/ui";

export const Route = createFileRoute("/_authenticated/app/absences")({
  head: () => ({ meta: [{ title: appDict.it.titles.absences }, { name: "robots", content: "noindex" }] }),
  component: Page,
});

function Page() {
  const { user } = Route.useRouteContext();
  // Same key as the race pages, which read it for the pause.
  const absences = useQuery({ queryKey: ["absences", user.id], queryFn: () => registrationService.absences(), retry: false });
  if (absences.isLoading) return <Loading page />;
  return <AbsencesScreen absences={absences.data ?? null} onRetry={() => void absences.refetch()} />;
}
