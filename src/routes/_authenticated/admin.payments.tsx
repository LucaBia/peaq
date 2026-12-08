import { createFileRoute } from "@tanstack/react-router";
import { appDict } from "@/lib/app/i18n";
import { z } from "zod";
import { useAppLang } from "@/lib/app/i18n";
import { PageHead } from "@/components/admin/ui";
import { PaymentsPanel } from "@/components/admin/Payments";

// `q` fills the search box when the page is opened from an athlete card or from the search page.
export const Route = createFileRoute("/_authenticated/admin/payments")({ head: () => ({ meta: [{ title: appDict.it.titles.adminPayments }, { name: "robots", content: "noindex" }] }), validateSearch: z.object({ q: z.string().max(80).optional() }), component: PaymentsPage });

/** «Pagamenti» (Figma «Admin» F9): every payment of the races with full signup. The same list, of one race, is in the race page. */
function PaymentsPage() {
  const { t } = useAppLang();
  const tp = t.admin.payments;
  const { q } = Route.useSearch();
  return (
    <>
      <PageHead title={tp.title} sub={tp.sub} />
      <PaymentsPanel key={q ?? ""} initialQuery={q} />
    </>
  );
}
