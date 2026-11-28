import { createFileRoute } from "@tanstack/react-router";
import { PasswordScreen } from "@/components/app/Account";

export const Route = createFileRoute("/_authenticated/app/password")({
  head: () => ({ meta: [{ title: "Cambia password — PEAQ" }, { name: "robots", content: "noindex" }] }),
  component: Page,
});

function Page() {
  const { user } = Route.useRouteContext();
  return <PasswordScreen email={user.email ?? ""} />;
}
