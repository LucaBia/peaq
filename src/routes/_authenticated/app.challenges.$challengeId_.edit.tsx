import { useState } from "react";
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ChallengeForm } from "@/components/app/ChallengeForm";
import { ChallengeMissing } from "@/components/app/ChallengePage";
import { Loading } from "@/components/app/ui";
import { athleteService } from "@/lib/app/athlete";
import { CHALLENGES_OPEN, challengeError, challengesService, inputOf, type ChallengeError, type ChallengeInput } from "@/lib/app/challenges";
import { appDict, useAppLang } from "@/lib/app/i18n";

/**
 * Cambia la sfida (Figma «Sfide · proposta» screen B): only whoever created it, only before PEAQ approves it and before the
 * start. After a refusal saving sends it to PEAQ again; whoever had accepted gets a notice with what changed.
 */
export const Route = createFileRoute("/_authenticated/app/challenges/$challengeId_/edit")({
  beforeLoad: () => { if (!CHALLENGES_OPEN) throw redirect({ to: "/app/events" }); },
  head: () => ({ meta: [{ title: appDict.it.sfide.titles.edit }, { name: "robots", content: "noindex" }] }),
  component: Page,
});

function Page() {
  const { challengeId } = Route.useParams();
  const { user } = Route.useRouteContext();
  const { t } = useAppLang();
  const nav = useNavigate();
  const qc = useQueryClient();
  const status = useQuery({ queryKey: ["challenges", "status", user.id], queryFn: challengesService.status });
  const detail = useQuery({ queryKey: ["challenges", "detail", challengeId, null], queryFn: () => challengesService.detail(challengeId) });
  const athlete = useQuery({ queryKey: ["athlete", user.id], queryFn: () => athleteService.loadAll(user.id) });
  const cityId = athlete.data?.profile?.city_id ?? null;
  const city = useQuery({ queryKey: ["city", cityId], queryFn: () => athleteService.city(cityId), enabled: !!cityId });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ChallengeError | null>(null);
  const toPage = () => void nav({ to: "/app/challenges/$challengeId", params: { challengeId } });

  if (detail.isLoading || status.isLoading) return <Loading page />;
  const d = detail.data, s = status.data;
  if (!d || !s || d.access !== "creator" || (d.status !== "pending" && d.status !== "rejected") || Date.parse(d.starts_at) <= Date.now()) {
    return <ChallengeMissing onBack={d ? toPage : () => void nav({ to: "/app/events", search: { view: "challenges" } })} />;
  }
  const rating = athlete.data?.ratings.find((r) => r.discipline === "run")?.rating ?? null;
  const save = async (v: ChallengeInput) => {
    setBusy(true); setError(null);
    try {
      await challengesService.update(challengeId, v);
      await qc.invalidateQueries({ queryKey: ["challenges"] });
      toast.success(d.status === "rejected" ? t.sfide.form.resent : t.sfide.form.saved);
      toPage();
    } catch (e) { setError(challengeError(e)); } finally { setBusy(false); }
  };
  return (
    <ChallengeForm rules={s.rules} initial={inputOf(d)} editing={d.status} canRated={s.canCreateRated || d.kind === "rated"} city={city.data?.name ?? null} rating={rating}
      rejection={d.status === "rejected" && d.last_rejection ? { reason: d.last_rejection.reason, note: d.last_rejection.note } : null}
      busy={busy} error={error} onSave={(v) => void save(v)} back={toPage} />
  );
}
