import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { PersonalScreen } from "@/components/app/Account";
import { Notice, PrimaryButton } from "@/components/app/ui";
import { accountService } from "@/lib/app/account";
import { athleteService, cityLockedUntil } from "@/lib/app/athlete";
import { appDict, useAppLang } from "@/lib/app/i18n";

export const Route = createFileRoute("/_authenticated/app/personal")({
  head: () => ({ meta: [{ title: appDict.it.titles.personal }, { name: "robots", content: "noindex" }] }),
  component: Page,
});

function Page() {
  const { user } = Route.useRouteContext();
  const { t } = useAppLang();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["athlete", user.id], queryFn: () => athleteService.loadAll(user.id) });
  const cityId = q.data?.profile?.city_id ?? null;
  const city = useQuery({ queryKey: ["city", cityId], queryFn: () => athleteService.city(cityId), enabled: !!cityId });
  const details = useQuery({ queryKey: ["details", user.id], queryFn: () => accountService.details() });
  if (q.isLoading || details.isLoading || (!!cityId && city.isLoading)) return <div role="status" className="flex flex-1 items-center justify-center"><Loader2 className="size-8 animate-spin text-muted-foreground" aria-hidden /><span className="sr-only">{t.common.loading}</span></div>;
  const p = q.data?.profile, priv = q.data?.priv, d = details.data, c = city.data;
  // The form is built only from what was really read. With empty fields in place of a failed read, "Salva" would
  // write those empty fields over the name and the emergency contact that are stored.
  if (!p || !d || (!!cityId && c === undefined)) return (
    <div className="flex flex-1 flex-col justify-center gap-4 p-6">
      <Notice tone="error">{t.common.networkError}</Notice>
      <PrimaryButton loading={q.isFetching || details.isFetching || city.isFetching} onClick={() => { if (!p) q.refetch(); if (!d) details.refetch(); if (cityId && c === undefined) city.refetch(); }}>{t.common.retry}</PrimaryButton>
    </div>
  );
  // Not keyed on the saved values: the screen stays mounted through a save, so its "Salvato." stays visible.
  return <PersonalScreen details={d} username={p.username ?? ""} dob={priv?.date_of_birth ?? ""} gender={priv?.gender ?? ""}
    cityId={p.city_id ?? ""} cityLockedUntil={cityLockedUntil((p as { city_changed_at?: string | null }).city_changed_at)} cityLabel={c ? `${c.name}${c.region ? `, ${c.region}` : ""}` : ""}
    onSettled={() => Promise.all([qc.invalidateQueries({ queryKey: ["athlete", user.id] }), qc.invalidateQueries({ queryKey: ["details", user.id] })])} />;
}
