import { createFileRoute, redirect } from "@tanstack/react-router";
import { LegalPage } from "@/components/app/Legal";
import { LEGAL_PUBLISHED, legalVisible } from "@/lib/legal";
import { appDict } from "@/lib/app/i18n";

export const Route = createFileRoute("/privacy")({
  // Not public until the texts are final: see lib/legal.ts.
  beforeLoad: () => { if (!legalVisible) throw redirect({ to: "/" }); },
  head: () => ({ meta: [{ title: appDict.it.titles.privacyPolicy }, ...(LEGAL_PUBLISHED ? [{ name: "description", content: "Informativa sulla privacy di PEAQ Race." }] : [{ name: "robots", content: "noindex" }])] }),
  component: () => <LegalPage doc="privacy" />,
});
