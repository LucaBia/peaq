import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ChallengeOrder } from "@/components/app/ChallengeDay";
import { ChallengeMissing } from "@/components/app/ChallengePage";
import { Loading } from "@/components/app/ui";
import { CHALLENGES_OPEN, challengesService } from "@/lib/app/challenges";
import { appDict } from "@/lib/app/i18n";

/** The finishing order of a challenge (Figma «Sfide · proposta» screen 11): only whoever created it. */
export const Route = createFileRoute("/_authenticated/app/challenges/$challengeId_/order")({
  beforeLoad: () => { if (!CHALLENGES_OPEN) throw redirect({ to: "/app/events" }); },
  head: () => ({ meta: [{ title: appDict.it.sfide.titles.order }, { name: "robots", content: "noindex" }] }),
  component: Page,
});

function Page() {
  const { challengeId } = Route.useParams();
  const { user } = Route.useRouteContext();
  const nav = useNavigate();
  const status = useQuery({ queryKey: ["challenges", "status", user.id], queryFn: challengesService.status });
  const detail = useQuery({ queryKey: ["challenges", "detail", challengeId, null], queryFn: () => challengesService.detail(challengeId) });
  if (detail.isLoading) return <Loading page />;
  const d = detail.data;
  if (!d || d.access !== "creator") return <ChallengeMissing onBack={() => void nav({ to: "/app/events", search: { view: "challenges" } })} />;
  return <ChallengeOrder detail={d} rules={status.data?.rules} onSent={() => detail.refetch()} />;
}
