import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { StageGuide } from "@/components/app/Guides";
import { Notice, PrimaryButton } from "@/components/app/ui";
import { athleteService } from "@/lib/app/athlete";
import { appDict, useAppLang } from "@/lib/app/i18n";
import { registrationService } from "@/lib/app/registration";

export const Route = createFileRoute("/_authenticated/app/stage")({
  head: () => ({ meta: [{ title: appDict.it.titles.stage }, { name: "robots", content: "noindex" }] }),
  component: Page,
});

function Page() {
  const { user } = Route.useRouteContext();
  const { t } = useAppLang();
  // Same cache key as the Profile page: no extra request when coming from there.
  const athlete = useQuery({ queryKey: ["athlete", user.id], queryFn: () => athleteService.loadAll(user.id) });
  // The free and half-price races still to use. The page shows without them; if they can't be read, it says so.
  const credits = useQuery({ queryKey: ["credits", user.id], queryFn: () => registrationService.credits() });
  if (athlete.isLoading) return <div role="status" className="flex flex-1 items-center justify-center"><Loader2 className="size-8 animate-spin text-muted-foreground" aria-hidden /><span className="sr-only">{t.common.loading}</span></div>;
  // Not read is not "Tappa 1 with 0 XP": the numbers are only shown once they have been read.
  if (!athlete.data) return (
    <div className="flex flex-1 flex-col justify-center gap-4 p-6">
      <Notice tone="error">{t.common.networkError}</Notice>
      <PrimaryButton loading={athlete.isFetching} onClick={() => athlete.refetch()}>{t.common.retry}</PrimaryButton>
    </div>
  );
  const p = athlete.data.progression;
  return <StageGuide level={p?.level ?? 1} xp={p?.xp ?? 0} credits={credits.data} creditsError={credits.isError && !credits.data} />;
}
