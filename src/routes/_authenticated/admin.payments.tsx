import { createFileRoute } from "@tanstack/react-router";
import { useAppLang } from "@/lib/app/i18n";
import { PageHead } from "@/components/admin/ui";
import { PaymentsPanel } from "@/components/admin/Payments";

// This route is newer than src/routeTree.gen.ts, which only the dev server rewrites: until it has been regenerated the
// path below is not among the known ones. Remove the next line once the tree knows "/_authenticated/admin/payments".
// @ts-ignore
export const Route = createFileRoute("/_authenticated/admin/payments")({ component: PaymentsPage });

/** «Pagamenti» (Figma «Admin» F9): every payment of the races with full signup. The same list, of one race, is in the race page. */
function PaymentsPage() {
  const { t } = useAppLang();
  const tp = t.admin.payments;
  return (
    <>
      <PageHead title={tp.title} sub={tp.sub} />
      <PaymentsPanel />
    </>
  );
}
