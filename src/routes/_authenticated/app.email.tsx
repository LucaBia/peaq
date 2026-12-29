import { createFileRoute } from "@tanstack/react-router";
import { EmailScreen } from "@/components/app/Account";
import { appDict } from "@/lib/app/i18n";

export const Route = createFileRoute("/_authenticated/app/email")({
  head: () => ({ meta: [{ title: appDict.it.titles.email }, { name: "robots", content: "noindex" }] }),
  component: Page,
});

function Page() {
  const { user } = Route.useRouteContext();
  return <EmailScreen email={user.email ?? ""} />;
}
