import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PrivacyScreen } from "@/components/app/Account";
import { accountService, type Privacy } from "@/lib/app/account";
import { exportFileName, exportService } from "@/lib/app/export";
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
  // «Mostra la mia prossima gara» (docs/sql/31): its own switch and its own save, like the others it moves at once.
  const nextKey = ["privacy", "next-race", user.id];
  const nextRace = useQuery({ queryKey: nextKey, queryFn: () => accountService.nextRaceShown(user.id) });
  const [nextSaving, setNextSaving] = useState(false);
  async function changeNext(on: boolean) {
    if (nextSaving) return;
    qc.setQueryData(nextKey, on); setNextSaving(true); setError(false);
    try { await accountService.setNextRaceShown(on); } catch { qc.setQueryData(nextKey, !on); setError(true); } finally { setNextSaving(false); }
  }
  // The switch moves at once; if saving fails it goes back and a message appears.
  async function change(next: Privacy) {
    const before = privacy.data;
    if (!before || saving) return;
    qc.setQueryData(key, next); setSaving(true); setError(false);
    try { await accountService.savePrivacy(next); } catch { qc.setQueryData(key, before); setError(true); } finally { setSaving(false); }
  }
  // «Scarica i miei dati»: read now and saved as a file on this device. With nothing read at all (no connection) it is an error, not an empty file.
  async function download() {
    const file = await exportService.collect(user.id, user.email ?? null);
    if (Object.keys(file.data).length === 0) throw new Error("nothing_read");
    const profile = file.data["athlete_profiles"] as { username?: string | null }[] | undefined;
    exportService.download(file, exportFileName(profile?.[0]?.username));
    return file.not_read.length > 0;
  }
  // A part that could not be read (the choices, the blocked athletes) says so and can be tried again; the rest of the
  // page stays. A failed unblock shows too: the athlete is still in the list.
  return <PrivacyScreen privacy={privacy.data} saving={saving} error={error} onPrivacy={change}
    retry={privacy.isError && !privacy.data ? { run: () => privacy.refetch(), busy: privacy.isFetching } : undefined}
    blocked={blocked.data ?? []} blockedRetry={blocked.isError && !blocked.data ? { run: () => blocked.refetch(), busy: blocked.isFetching } : undefined}
    unblockError={unblock.isError} unblockingId={unblock.isPending ? unblock.variables : null} onUnblock={(id) => unblock.mutate(id)} onDownload={download}
    nextRace={typeof nextRace.data === "boolean" ? { on: nextRace.data, saving: nextSaving, onChange: changeNext } : undefined} />;
}
