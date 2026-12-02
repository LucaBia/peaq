import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PrivacyScreen } from "@/components/app/Account";
import { accountService, type Privacy } from "@/lib/app/account";
import { SOCIAL_OPEN, socialService } from "@/lib/app/social";
import { appDict } from "@/lib/app/i18n";

export const Route = createFileRoute("/_authenticated/app/privacy")({
  head: () => ({ meta: [{ title: appDict.it.titles.privacy }, { name: "robots", content: "noindex" }] }),
  component: Page,
});

function Page() {
  const { user } = Route.useRouteContext();
  const qc = useQueryClient();
  // The athlete's id is in the keys: on a shared device the next athlete must never get the previous one's choices.
  const key = ["privacy", user.id];
  const privacy = useQuery({ queryKey: key, queryFn: () => accountService.privacy() });
  const blocked = useQuery({ queryKey: ["social", "blocked", user.id], queryFn: () => socialService.blocked(), enabled: SOCIAL_OPEN });
  const unblock = useMutation({ mutationFn: (id: string) => socialService.unblock(id), onSettled: () => qc.invalidateQueries({ queryKey: ["social"] }) });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  // The switch moves at once; if saving fails it goes back and a message appears.
  async function change(next: Privacy) {
    const before = privacy.data;
    if (!before || saving) return;
    qc.setQueryData(key, next); setSaving(true); setError(false);
    try { await accountService.savePrivacy(next); } catch { qc.setQueryData(key, before); setError(true); } finally { setSaving(false); }
  }
  // A part that could not be read (the choices, the blocked athletes) says so and can be tried again; the rest of the
  // page stays. A failed unblock shows too: the athlete is still in the list.
  return <PrivacyScreen privacy={privacy.data} saving={saving} error={error} onPrivacy={change}
    retry={privacy.isError && !privacy.data ? { run: () => privacy.refetch(), busy: privacy.isFetching } : undefined}
    blocked={blocked.data ?? []} blockedRetry={blocked.isError && !blocked.data ? { run: () => blocked.refetch(), busy: blocked.isFetching } : undefined}
    unblockError={unblock.isError} unblockingId={unblock.isPending ? unblock.variables : null} onUnblock={(id) => unblock.mutate(id)} />;
}
