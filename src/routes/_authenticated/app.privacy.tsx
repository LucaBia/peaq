import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PrivacyScreen } from "@/components/app/Account";
import { SOCIAL_OPEN, socialService } from "@/lib/app/social";

export const Route = createFileRoute("/_authenticated/app/privacy")({
  head: () => ({ meta: [{ title: "Privacy — PEAQ" }, { name: "robots", content: "noindex" }] }),
  component: Page,
});

function Page() {
  const qc = useQueryClient();
  const blocked = useQuery({ queryKey: ["social", "blocked"], queryFn: () => socialService.blocked(), enabled: SOCIAL_OPEN });
  const unblock = useMutation({ mutationFn: (id: string) => socialService.unblock(id), onSettled: () => qc.invalidateQueries({ queryKey: ["social"] }) });
  return <PrivacyScreen blocked={blocked.data ?? []} onUnblock={(id) => unblock.mutate(id)} />;
}
