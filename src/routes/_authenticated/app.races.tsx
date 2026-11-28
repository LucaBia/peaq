import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { RacesScreen } from "@/components/app/Stats";
import { pilotEvent } from "@/lib/app/events";
import { useAppLang } from "@/lib/app/i18n";
import { statsService } from "@/lib/app/stats";

export const Route = createFileRoute("/_authenticated/app/races")({
  head: () => ({ meta: [{ title: "Le mie gare — PEAQ" }, { name: "robots", content: "noindex" }] }),
  component: Page,
});

function Page() {
  const { user } = Route.useRouteContext();
  const { t } = useAppLang();
  const stats = useQuery({ queryKey: ["stats", user.id], queryFn: () => statsService.load(user.id) });
  if (stats.isLoading) return <div className="flex flex-1 items-center justify-center"><Loader2 className="size-8 animate-spin text-muted-foreground" /></div>;
  return <RacesScreen upcoming={[pilotEvent(t)]} results={stats.data?.results ?? []} />;
}
