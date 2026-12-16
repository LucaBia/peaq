import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft } from "lucide-react";
import { adminChallengeError, adminChallenges } from "@/lib/admin/challenges";
import { CHALLENGES_OPEN } from "@/lib/app/challenges";
import { appDict, useAppLang } from "@/lib/app/i18n";
import { AdminChallengeView } from "@/components/admin/Challenges";
import { backCls, Spinner } from "@/components/admin/ui";
import { Notice } from "@/components/app/ui";

/** One challenge for PEAQ (Figma «Sfide · proposta», panel screens): approve, refuse, cancel, decide the finishing order. */
export const Route = createFileRoute("/_authenticated/admin/challenges_/$challengeId")({
  beforeLoad: () => { if (!CHALLENGES_OPEN) throw redirect({ to: "/admin" }); },
  head: () => ({ meta: [{ title: appDict.it.sfide.titles.adminOne }, { name: "robots", content: "noindex" }] }),
  component: Page,
});

function Page() {
  const { challengeId } = Route.useParams();
  const { t } = useAppLang();
  const ta = t.sfide.admin;
  const detail = useQuery({ queryKey: ["admin", "challenge", challengeId], queryFn: () => adminChallenges.detail(challengeId), retry: false });
  const back = <Link to="/admin/challenges" className={backCls}><ChevronLeft className="size-4" aria-hidden />{ta.back}</Link>;
  if (detail.isLoading) return <>{back}<Spinner /></>;
  if (!detail.data) {
    const notFound = detail.isError && adminChallengeError(detail.error) === "notFound";
    return <>{back}<Notice tone={notFound ? "muted" : "error"}>{notFound ? ta.errors.notFound : t.admin.loadError}</Notice></>;
  }
  return <>{back}<AdminChallengeView key={`${detail.data.id}-${detail.data.revision}-${detail.data.status}`} c={detail.data} onChanged={() => detail.refetch()} /></>;
}
