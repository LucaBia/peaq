import { useState } from "react";
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ChallengeForm } from "@/components/app/ChallengeForm";
import { ButtonLink, Loading, Notice } from "@/components/app/ui";
import { athleteService } from "@/lib/app/athlete";
import { CHALLENGES_OPEN, challengeError, challengesService, emptyInput, inputOf, isChallengeId, type ChallengeError, type ChallengeInput } from "@/lib/app/challenges";
import { appDict, fmt, useAppLang } from "@/lib/app/i18n";

/**
 * Crea una sfida (Figma «Sfide · proposta» screen 2). `?rematch=<id>`: «Rivincita», the form filled with that challenge
 * (without day and time) and, once created, the invite to whoever had accepted it.
 */
export const Route = createFileRoute("/_authenticated/app/challenges/new")({
  beforeLoad: () => { if (!CHALLENGES_OPEN) throw redirect({ to: "/app/events" }); },
  validateSearch: (s: Record<string, unknown>): { rematch?: string } => (isChallengeId(s["rematch"]) ? { rematch: s["rematch"] } : {}),
  head: () => ({ meta: [{ title: appDict.it.sfide.titles.create }, { name: "robots", content: "noindex" }] }),
  component: Page,
});

function Page() {
  const { user } = Route.useRouteContext();
  const { rematch } = Route.useSearch();
  const { t } = useAppLang();
  const nav = useNavigate();
  const qc = useQueryClient();
  const status = useQuery({ queryKey: ["challenges", "status", user.id], queryFn: challengesService.status });
  const athlete = useQuery({ queryKey: ["athlete", user.id], queryFn: () => athleteService.loadAll(user.id) });
  const cityId = athlete.data?.profile?.city_id ?? null;
  const city = useQuery({ queryKey: ["city", cityId], queryFn: () => athleteService.city(cityId), enabled: !!cityId });
  const old = useQuery({ queryKey: ["challenges", "detail", rematch, null], queryFn: () => challengesService.detail(rematch!), enabled: !!rematch });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ChallengeError | null>(null);
  const back = () => void nav({ to: "/app/events", search: { view: "challenges" } });

  if (status.isLoading || (rematch && old.isLoading)) return <Loading page />;
  const s = status.data;
  if (!s) return (
    <div className="space-y-4 p-6 pt-10">
      <Notice tone={status.isError ? "error" : "muted"}>{status.isError ? t.sfide.loadError : t.sfide.err.off}</Notice>
      <ButtonLink to="/app/events">{t.sfide.toList}</ButtonLink>
    </div>
  );
  // The others who had accepted the old challenge: they get the invite as soon as the rematch is created.
  const again = (old.data?.participants ?? []).filter((p) => p.status === "accepted" && p.user_id !== user.id);
  const rating = athlete.data?.ratings.find((r) => r.discipline === "run")?.rating ?? null;
  const initial: ChallengeInput = old.data ? { ...inputOf(old.data, false), kind: old.data.kind === "rated" && !s.canCreateRated ? "friendly" : old.data.kind } : emptyInput(s.rules);
  if (initial.places < s.rules.places[initial.kind][0]) initial.places = s.rules.places[initial.kind][0];

  const save = async (v: ChallengeInput, accepted: boolean) => {
    setBusy(true); setError(null);
    try {
      const id = await challengesService.create(v, accepted);
      let invited = 0;
      if (again.length > 0) {
        // Only who can still be invited (not blocked, still on PEAQ): one refusal would stop the whole invite.
        const can = new Set((await challengesService.candidates(id).catch(() => [])).filter((c) => c.status == null).map((c) => c.user_id));
        const ids = again.map((p) => p.user_id).filter((u) => can.has(u));
        if (ids.length > 0) invited = await challengesService.invite(id, ids).catch(() => 0);
      }
      await qc.invalidateQueries({ queryKey: ["challenges"] });
      const sent = invited === 1 ? t.sfide.form.rematchInvited1 : fmt(t.sfide.form.rematchInvited, { n: invited });
      toast.success(invited > 0 ? `${t.sfide.form.created} ${sent}` : t.sfide.form.created);
      void nav({ to: "/app/challenges/$challengeId", params: { challengeId: id } });
    } catch (e) {
      setError(challengeError(e));
    } finally { setBusy(false); }
  };
  return (
    <ChallengeForm rules={s.rules} initial={initial} canRated={s.canCreateRated} city={city.data?.name ?? null} rating={rating}
      rematchNames={again.map((p) => p.username).filter((x): x is string => !!x)} busy={busy} error={error} onSave={(v, a) => void save(v, a)} back={back} />
  );
}
