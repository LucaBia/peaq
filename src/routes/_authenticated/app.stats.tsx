import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { StatsScreen } from "@/components/app/Stats";
import { athleteService } from "@/lib/app/athlete";
import { statsService } from "@/lib/app/stats";

export const Route = createFileRoute("/_authenticated/app/stats")({
  head: () => ({ meta: [{ title: "I miei numeri — PEAQ" }, { name: "robots", content: "noindex" }] }),
  component: Page,
});

function Page() {
  const { user } = Route.useRouteContext();
  const q = useQuery({ queryKey: ["athlete", user.id], queryFn: () => athleteService.loadAll(user.id) });
  const stats = useQuery({ queryKey: ["stats", user.id], queryFn: () => statsService.load(user.id) });
  if (q.isLoading || stats.isLoading) return <div className="flex flex-1 items-center justify-center"><Loader2 className="size-8 animate-spin text-muted-foreground" /></div>;
  const p = q.data?.profile;
  return <StatsScreen bib={p?.bib_number ?? null} username={p?.username ?? ""} ratings={q.data?.ratings ?? []} points={stats.data?.points ?? { run: [], bike: [] }} results={stats.data?.results ?? []} />;
}
