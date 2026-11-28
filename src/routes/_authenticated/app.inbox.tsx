import { createFileRoute } from "@tanstack/react-router";
import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { InboxScreen } from "@/components/app/Stats";
import { accountService } from "@/lib/app/account";

export const Route = createFileRoute("/_authenticated/app/inbox")({
  head: () => ({ meta: [{ title: "Notifiche — PEAQ" }, { name: "robots", content: "noindex" }] }),
  component: Page,
});

function Page() {
  const { user } = Route.useRouteContext();
  const q = useQuery({ queryKey: ["inbox", user.id], queryFn: () => accountService.notifications() });
  const unread = q.data?.some((n) => n.unread) ?? false;
  // Opening the page reads them: the dots stay for this visit and are gone at the next one.
  useEffect(() => { if (unread) accountService.markNotificationsRead().catch(() => {}); }, [unread]);
  if (q.isLoading) return <div className="flex flex-1 items-center justify-center"><Loader2 className="size-8 animate-spin text-muted-foreground" /></div>;
  return <InboxScreen items={q.data ?? []} />;
}
