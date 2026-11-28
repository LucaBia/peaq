import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { SportsScreen } from "@/components/app/Account";
import { athleteService, type Discipline } from "@/lib/app/athlete";

export const Route = createFileRoute("/_authenticated/app/sports")({
  head: () => ({ meta: [{ title: "I miei sport — PEAQ" }, { name: "robots", content: "noindex" }] }),
  component: Page,
});

function Page() {
  const { user } = Route.useRouteContext();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["athlete", user.id], queryFn: () => athleteService.loadAll(user.id) });
  if (q.isLoading) return <div className="flex flex-1 items-center justify-center"><Loader2 className="size-8 animate-spin text-muted-foreground" /></div>;
  const d = (q.data?.profile?.discipline as Discipline | null) ?? null;
  return <SportsScreen key={d} discipline={d} onSaved={() => qc.invalidateQueries({ queryKey: ["athlete", user.id] })} />;
}
