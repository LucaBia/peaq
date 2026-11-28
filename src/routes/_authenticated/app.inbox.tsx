import { createFileRoute } from "@tanstack/react-router";
import { InboxScreen } from "@/components/app/Stats";

export const Route = createFileRoute("/_authenticated/app/inbox")({
  head: () => ({ meta: [{ title: "Notifiche — PEAQ" }, { name: "robots", content: "noindex" }] }),
  component: InboxScreen,
});
