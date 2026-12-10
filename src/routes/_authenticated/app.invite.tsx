import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { InviteScreen } from "@/components/app/Account";
import { Notice, PrimaryButton, Loading } from "@/components/app/ui";
import { accountService } from "@/lib/app/account";
import { appDict, useAppLang } from "@/lib/app/i18n";

export const Route = createFileRoute("/_authenticated/app/invite")({
  head: () => ({ meta: [{ title: appDict.it.titles.invite }, { name: "robots", content: "noindex" }] }),
  component: Page,
});

function Page() {
  const { user } = Route.useRouteContext();
  const { t } = useAppLang();
  const q = useQuery({ queryKey: ["invite-code", user.id], queryFn: () => accountService.inviteCode(), staleTime: Infinity });
  if (q.isLoading) return <Loading page />;
  if (!q.data) return <div className="space-y-4 p-6"><Notice tone="error">{t.common.networkError}</Notice><PrimaryButton onClick={() => q.refetch()}>{t.common.retry}</PrimaryButton></div>;
  return <InviteScreen code={q.data} />;
}
