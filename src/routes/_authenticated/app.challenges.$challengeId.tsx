import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ChallengeMissing, ChallengePage } from "@/components/app/ChallengePage";
import { Loading, Notice, PrimaryButton } from "@/components/app/ui";
import { CHALLENGES_OPEN, challengesService, inviteCodeOf } from "@/lib/app/challenges";
import { appDict, useAppLang } from "@/lib/app/i18n";

/**
 * The page of a challenge (Figma «Sfide · proposta» screens 3–8, B–E). `?code=` is the code of the invite link (WhatsApp):
 * whoever has it can open the challenge and accept it. Without login the athlete goes to /welcome and comes back here.
 */
export const Route = createFileRoute("/_authenticated/app/challenges/$challengeId")({
  beforeLoad: () => { if (!CHALLENGES_OPEN) throw redirect({ to: "/app/events" }); },
  validateSearch: (s: Record<string, unknown>): { code?: string } => { const code = inviteCodeOf(s["code"]); return code ? { code } : {}; },
  head: () => ({ meta: [{ title: appDict.it.sfide.titles.challenge }, { name: "robots", content: "noindex" }] }),
  component: Page,
});

function Page() {
  const { challengeId } = Route.useParams();
  const { code } = Route.useSearch();
  const { user } = Route.useRouteContext();
  const { t } = useAppLang();
  const nav = useNavigate();
  const status = useQuery({ queryKey: ["challenges", "status", user.id], queryFn: challengesService.status });
  const detail = useQuery({ queryKey: ["challenges", "detail", challengeId, code ?? null], queryFn: () => challengesService.detail(challengeId, code) });
  const back = () => void nav({ to: "/app/events", search: { view: "challenges" } });

  if (detail.isLoading || status.isLoading) return <Loading page />;
  if (detail.isError) return (
    <div className="space-y-4 p-6 pt-10">
      <Notice tone="error">{t.sfide.loadError}</Notice>
      <PrimaryButton onClick={() => detail.refetch()}>{t.common.retry}</PrimaryButton>
    </div>
  );
  // Off in the database, or a challenge I can't open: the same page, which says the link is no longer valid.
  if (!detail.data || (!status.data && !status.isError)) return <ChallengeMissing onBack={back} />;
  return <ChallengePage detail={detail.data} userId={user.id} code={code} status={status.data ?? null} onChanged={() => detail.refetch()} />;
}
