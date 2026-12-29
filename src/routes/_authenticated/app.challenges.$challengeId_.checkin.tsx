import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ChallengeCheckIn } from "@/components/app/ChallengeDay";
import { ChallengeMissing } from "@/components/app/ChallengePage";
import { Loading } from "@/components/app/ui";
import { CHALLENGES_OPEN, challengesService } from "@/lib/app/challenges";
import { appDict } from "@/lib/app/i18n";

/** The check-in of a challenge (Figma «Sfide · proposta» screens 9–10): only whoever created it. */
export const Route = createFileRoute("/_authenticated/app/challenges/$challengeId_/checkin")({
  beforeLoad: () => { if (!CHALLENGES_OPEN) throw redirect({ to: "/app/events" }); },
  head: () => ({ meta: [{ title: appDict.it.sfide.titles.checkin }, { name: "robots", content: "noindex" }] }),
  component: Page,
});

function Page() {
  const { challengeId } = Route.useParams();
  const nav = useNavigate();
  const detail = useQuery({ queryKey: ["challenges", "detail", challengeId, null], queryFn: () => challengesService.detail(challengeId) });
  if (detail.isLoading) return <Loading page />;
  const d = detail.data;
  if (!d || d.access !== "creator") return <ChallengeMissing onBack={() => void nav({ to: "/app/events", search: { view: "challenges" } })} />;
  return <ChallengeCheckIn detail={d} onChanged={() => detail.refetch()} />;
}
