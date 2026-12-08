import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { DocumentsScreen } from "@/components/app/Documents";
import { Notice, PrimaryButton } from "@/components/app/ui";
import { athleteService } from "@/lib/app/athlete";
import { appDict, useAppLang } from "@/lib/app/i18n";

// `doc` opens one page of Figma: «medical» (Certificato medico), «card» (Tessera), «peaq» (Tessera PEAQ); none shows both.
export const Route = createFileRoute("/_authenticated/app/documents")({
  validateSearch: z.object({ doc: z.enum(["medical", "card", "peaq"]).optional().catch(undefined) }),
  head: () => ({ meta: [{ title: appDict.it.titles.documents }, { name: "robots", content: "noindex" }] }),
  component: Page,
});

function Page() {
  const { user } = Route.useRouteContext();
  const { doc } = Route.useSearch();
  const { t } = useAppLang();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["athlete", user.id], queryFn: () => athleteService.loadAll(user.id) });
  if (q.isLoading) return <div role="status" className="flex flex-1 items-center justify-center"><Loader2 className="size-8 animate-spin text-muted-foreground" aria-hidden /><span className="sr-only">{t.common.loading}</span></div>;
  // Not read is not "no documents": the athlete would upload again a certificate that is already there.
  if (!q.data) return <div className="flex flex-1 flex-col justify-center gap-4 p-6"><Notice tone="error">{t.common.networkError}</Notice><PrimaryButton loading={q.isFetching} onClick={() => q.refetch()}>{t.common.retry}</PrimaryButton></div>;
  // Settings reads the same cached data: refresh it after every upload or removal.
  return <DocumentsScreen userId={user.id} documents={q.data.documents} onDocs={() => qc.invalidateQueries({ queryKey: ["athlete", user.id] })} doc={doc} />;
}
