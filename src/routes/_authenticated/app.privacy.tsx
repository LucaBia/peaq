import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PrivacyScreen } from "@/components/app/Account";
import { accountService, type Privacy } from "@/lib/app/account";
import { SOCIAL_OPEN, socialService } from "@/lib/app/social";

export const Route = createFileRoute("/_authenticated/app/privacy")({
  head: () => ({ meta: [{ title: "Privacy — PEAQ" }, { name: "robots", content: "noindex" }] }),
  component: Page,
});

function Page() {
  const qc = useQueryClient();
  const privacy = useQuery({ queryKey: ["privacy"], queryFn: () => accountService.privacy() });
  const blocked = useQuery({ queryKey: ["social", "blocked"], queryFn: () => socialService.blocked(), enabled: SOCIAL_OPEN });
  const unblock = useMutation({ mutationFn: (id: string) => socialService.unblock(id), onSettled: () => qc.invalidateQueries({ queryKey: ["social"] }) });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  // The switch moves at once; if saving fails it goes back and a message appears.
  async function change(next: Privacy) {
    const before = privacy.data;
    if (!before || saving) return;
    qc.setQueryData(["privacy"], next); setSaving(true); setError(false);
    try { await accountService.savePrivacy(next); } catch { qc.setQueryData(["privacy"], before); setError(true); } finally { setSaving(false); }
  }
  return <PrivacyScreen privacy={privacy.data} saving={saving} error={error || privacy.isError} onPrivacy={change} blocked={blocked.data ?? []} onUnblock={(id) => unblock.mutate(id)} />;
}
