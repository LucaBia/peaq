import { createFileRoute } from "@tanstack/react-router";
import { PasswordScreen } from "@/components/app/Account";
import { appDict } from "@/lib/app/i18n";

export const Route = createFileRoute("/_authenticated/app/password")({
  head: () => ({ meta: [{ title: appDict.it.titles.password }, { name: "robots", content: "noindex" }] }),
  component: Page,
});

function Page() {
  const { user } = Route.useRouteContext();
  return <PasswordScreen email={user.email ?? ""} />;
}
