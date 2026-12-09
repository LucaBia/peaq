import { membershipService } from "@/lib/app/membership";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { SettingsScreen } from "@/components/app/Settings";
import { Notice, PrimaryButton } from "@/components/app/ui";
import { currentUserIsAdmin } from "@/lib/admin/api";
import { accountService } from "@/lib/app/account";
import { athleteService } from "@/lib/app/athlete";
import { authService } from "@/lib/app/auth";
import { appDict, useAppLang } from "@/lib/app/i18n";

export const Route = createFileRoute("/_authenticated/app/settings")({
  head: () => ({ meta: [{ title: appDict.it.titles.settings }, { name: "robots", content: "noindex" }] }),
  component: Page,
});

function Page() {
  const { user } = Route.useRouteContext();
  const { t } = useAppLang();
  const nav = useNavigate();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["athlete", user.id], queryFn: () => athleteService.loadAll(user.id) });
  const isAdmin = useQuery({ queryKey: ["is-admin", user.id], queryFn: () => currentUserIsAdmin() });
  // Only to say «Richiesta ricevuta» on the card row: if it can't be read the row just says what the documents say.
  const membership = useQuery({ queryKey: ["membership", user.id], queryFn: () => membershipService.load(user.id) });

  async function logout() {
    await qc.cancelQueries(); qc.clear(); await authService.signOut(); nav({ to: "/welcome", replace: true });
  }
  if (q.isLoading) return <div role="status" className="flex flex-1 items-center justify-center"><Loader2 className="size-8 animate-spin text-muted-foreground" aria-hidden /><span className="sr-only">{t.common.loading}</span></div>;
  // Not read: an error, not settings that say "no bib, no documents". Logging out stays possible.
  if (!q.data) return (
    <div className="flex flex-1 flex-col justify-center gap-4 p-6">
      <Notice tone="error">{t.common.networkError}</Notice>
      <PrimaryButton loading={q.isFetching} onClick={() => q.refetch()}>{t.common.retry}</PrimaryButton>
      <PrimaryButton variant="outline" onClick={logout}>{t.set.logout}</PrimaryButton>
    </div>
  );
  const p = q.data.profile;
  // Deleting is offered only once the admin check has answered: an admin is refused by the database, and gets the
  // explanation instead of the button. deleteAccount throws at the first step that fails, so logout runs only after
  // the account is really gone. Races still to run and refunds still to make are checked first (docs/sql/35).
  return <SettingsScreen bib={p?.bib_number ?? null} username={p?.username ?? ""} discipline={(p?.discipline as "run" | null) ?? null}
    documents={q.data.documents} email={user.email ?? null} isAdmin={!!isAdmin.data} onLogout={logout}
    membershipRequested={membership.data?.request?.status === "received"}
    onCheckDelete={isAdmin.data === false ? () => accountService.deleteBlocks(user.id) : undefined}
    onDelete={isAdmin.data === false ? async () => { await athleteService.deleteAccount(user.id); await logout(); } : undefined} />;
}
