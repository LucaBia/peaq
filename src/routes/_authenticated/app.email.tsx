import { createFileRoute } from "@tanstack/react-router";
import { EmailScreen } from "@/components/app/Account";

export const Route = createFileRoute("/_authenticated/app/email")({
  head: () => ({ meta: [{ title: "Email — PEAQ" }, { name: "robots", content: "noindex" }] }),
  component: Page,
});

function Page() {
  const { user } = Route.useRouteContext();
  return <EmailScreen email={user.email ?? ""} />;
}
