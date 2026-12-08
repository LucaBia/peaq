import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { AbsencesScreen } from "@/components/app/Absences";
import { appDict, useAppLang } from "@/lib/app/i18n";
import { registrationService } from "@/lib/app/registration";

export const Route = createFileRoute("/_authenticated/app/absences")({
  head: () => ({ meta: [{ title: appDict.it.titles.absences }, { name: "robots", content: "noindex" }] }),
  component: Page,
});

function Page() {
  const { user } = Route.useRouteContext();
  const { t } = useAppLang();
  // Same key as the race pages, which read it for the pause.
  const absences = useQuery({ queryKey: ["absences", user.id], queryFn: () => registrationService.absences(), retry: false });
  if (absences.isLoading) return <div role="status" className="flex flex-1 items-center justify-center"><Loader2 className="size-8 animate-spin text-muted-foreground" aria-hidden /><span className="sr-only">{t.common.loading}</span></div>;
  return <AbsencesScreen absences={absences.data ?? null} onRetry={() => void absences.refetch()} />;
}
