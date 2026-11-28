import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { PersonalScreen } from "@/components/app/Account";
import { athleteService } from "@/lib/app/athlete";

export const Route = createFileRoute("/_authenticated/app/personal")({
  head: () => ({ meta: [{ title: "Dati personali — PEAQ" }, { name: "robots", content: "noindex" }] }),
  component: Page,
});

function Page() {
  const { user } = Route.useRouteContext();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["athlete", user.id], queryFn: () => athleteService.loadAll(user.id) });
  const cityId = q.data?.profile?.city_id ?? null;
  const city = useQuery({ queryKey: ["city", cityId], queryFn: () => athleteService.city(cityId), enabled: !!cityId });
  if (q.isLoading || (!!cityId && city.isLoading)) return <div className="flex flex-1 items-center justify-center"><Loader2 className="size-8 animate-spin text-muted-foreground" /></div>;
  const p = q.data?.profile, priv = q.data?.priv, c = city.data;
  // Keyed on the saved values: after a save the form starts again from what is in the database.
  return <PersonalScreen key={`${priv?.date_of_birth}${priv?.gender}${p?.nationality}${p?.city_id}`} username={p?.username ?? ""} dob={priv?.date_of_birth ?? ""} gender={priv?.gender ?? ""}
    nationality={p?.nationality ?? ""} cityId={p?.city_id ?? ""} cityLabel={c ? `${c.name}${c.region ? `, ${c.region}` : ""}` : ""}
    onSaved={() => qc.invalidateQueries({ queryKey: ["athlete", user.id] })} />;
}
