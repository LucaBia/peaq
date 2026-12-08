import { createFileRoute } from "@tanstack/react-router";
import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { InboxScreen } from "@/components/app/Stats";
import { Notice, PrimaryButton } from "@/components/app/ui";
import { accountService } from "@/lib/app/account";
import { appDict, useAppLang } from "@/lib/app/i18n";

export const Route = createFileRoute("/_authenticated/app/inbox")({
  head: () => ({ meta: [{ title: appDict.it.titles.notifications }, { name: "robots", content: "noindex" }] }),
  component: Page,
});

function Page() {
  const { user } = Route.useRouteContext();
  const { t } = useAppLang();
  const q = useQuery({ queryKey: ["inbox", user.id], queryFn: () => accountService.notifications() });
  const unread = q.data?.some((n) => n.unread) ?? false;
  // Opening the page reads them: the dots stay for this visit and are gone at the next one.
  const qc = useQueryClient();
  // The number on the bell goes away once they are read.
  useEffect(() => { if (unread) accountService.markNotificationsRead().then(() => { qc.setQueryData(["stage-notice", user.id], null); return qc.invalidateQueries({ queryKey: ["inbox-unread", user.id] }); }).catch(() => {}); }, [unread, qc, user.id]);
  if (q.isLoading) return <div role="status" className="flex flex-1 items-center justify-center"><Loader2 className="size-8 animate-spin text-muted-foreground" aria-hidden /><span className="sr-only">{t.common.loading}</span></div>;
  // Not read is not "nothing yet": the empty page is only for an athlete who really has no notifications.
  if (!q.data) return <div className="flex flex-1 flex-col justify-center gap-4 p-6"><Notice tone="error">{t.common.networkError}</Notice><PrimaryButton loading={q.isFetching} onClick={() => q.refetch()}>{t.common.retry}</PrimaryButton></div>;
  return <InboxScreen items={q.data} />;
}
