import { createFileRoute } from "@tanstack/react-router";
import { appDict } from "@/lib/app/i18n";
import { useAppLang } from "@/lib/app/i18n";
import { PageHead } from "@/components/admin/ui";
import { DiscountsPanel } from "@/components/admin/Discounts";

export const Route = createFileRoute("/_authenticated/admin/discounts")({ head: () => ({ meta: [{ title: appDict.it.titles.adminDiscounts }, { name: "robots", content: "noindex" }] }), component: DiscountsPage });

/** «Codici sconto» (docs/sql/27): the codes athletes type in the paid signup. */
function DiscountsPage() {
  const { t } = useAppLang();
  return (
    <>
      <PageHead title={t.gara.admin.title} sub={t.gara.admin.sub} />
      <DiscountsPanel />
    </>
  );
}
