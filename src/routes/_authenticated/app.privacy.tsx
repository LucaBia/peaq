import { createFileRoute } from "@tanstack/react-router";
import { PrivacyScreen } from "@/components/app/Account";

export const Route = createFileRoute("/_authenticated/app/privacy")({
  head: () => ({ meta: [{ title: "Privacy — PEAQ" }, { name: "robots", content: "noindex" }] }),
  component: PrivacyScreen,
});
