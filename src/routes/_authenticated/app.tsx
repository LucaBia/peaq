import { createFileRoute, Link, Outlet, redirect, useLocation, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronRight } from "lucide-react";
import { openWhileSuspended, SuspendedScreen } from "@/components/app/Suspended";
import { TabBar } from "@/components/app/TabBar";
import { AppFrame, Body, BottomBar, Checkbox, Notice, PrimaryButton, Title } from "@/components/app/ui";
import { useAppLang } from "@/lib/app/i18n";
import { supabase } from "@/integrations/supabase/client";
import { accountService } from "@/lib/app/account";
import { authService, rememberNext } from "@/lib/app/auth";
import { LEGAL_VERSION } from "@/lib/app/legalVersion";
import { LEGAL_PATH } from "@/lib/legal";

export const Route = createFileRoute("/_authenticated/app")({
  beforeLoad: async ({ context, location, cause }) => {
    const { data, error } = await supabase.from("athlete_profiles").select("onboarding_completed_at").eq("user_id", context.user.id).maybeSingle();
    // Without connection the profile can't be read: stay in the app (each page shows its own error) instead of reopening the signup.
    if (error) return;
    if (!data?.onboarding_completed_at) {
      // A race link opened before finishing the signup opens again at the end of it.
      if (cause === "enter") rememberNext(location.href);
      throw redirect({ to: "/onboarding" });
    }
  },
  component: AppLayout,
});

function AppLayout() {
  const { lang } = useAppLang();
  const { user } = Route.useRouteContext();
  // The access emails (docs/email) follow the language of the app: it is kept on the account when it changes.
  useEffect(() => { void authService.keepEmailLang(); }, [lang]);
  const qc = useQueryClient();
  const legal = useQuery({ queryKey: ["legal", user.id], queryFn: () => accountService.legalVersion(user.id) });
  // A suspended account (docs/sql/31) sees only the screen that says so. A failed read never blocks the app.
  const suspension = useQuery({ queryKey: ["suspension", user.id], queryFn: () => accountService.suspension() });
  const nav = useNavigate();
  // Which tab is lit on each page: `currentTab` in lib/app/tabs.ts.
  const path = useLocation({ select: (l) => l.pathname });
  // Terms and Privacy never accepted, or accepted in an older version (versions are dates, so they sort as text): the
  // app waits for the new yes. Asked only once the database has answered: while it reads, or when the read fails (no
  // connection), the app stays as it is.
  // A suspended account keeps its rights (privacy policy: «Impostazioni › Elimina account»): Settings, where the account
  // is deleted, and Privacy, where the data is downloaded, still open, without the tab bar; every other page shows the suspension.
  if (suspension.data && openWhileSuspended(path)) return <AppFrame><div className="flex flex-1 flex-col"><Outlet /></div></AppFrame>;
  if (suspension.data) return <AppFrame><SuspendedScreen since={suspension.data.since} onSignOut={async () => { await qc.cancelQueries(); qc.clear(); await authService.signOut(); await nav({ to: "/welcome", replace: true }); }} /></AppFrame>;
  if (legal.isSuccess && (legal.data ?? "") < LEGAL_VERSION) return <AppFrame><LegalGate onAccepted={() => qc.setQueryData(["legal", user.id], LEGAL_VERSION)} /></AppFrame>;
  return (
    <AppFrame>
      <div className="flex flex-1 flex-col"><Outlet /></div>
      <TabBar path={path} />
    </AppFrame>
  );
}

/** Blocks the app until the athlete accepts Terms and Privacy in the current version (accept_legal, docs/sql/17). */
function LegalGate({ onAccepted }: { onAccepted: () => void }) {
  const { t } = useAppLang();
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(false);
  async function accept() {
    if (!on || busy) return;
    setBusy(true); setErr(false);
    try { await accountService.acceptLegal(LEGAL_VERSION); onAccepted(); } catch { setErr(true); setBusy(false); }
  }
  const row = "flex min-h-14 items-center justify-between gap-3 px-5 text-[1.0625rem] hover:bg-muted/50";
  return (
    <>
      <Body>
        <Title sub={t.legal.gateSub}>{t.legal.gateTitle}</Title>
        <div className="space-y-5">
          <div className="divide-y overflow-hidden rounded-3xl border">
            <Link to={LEGAL_PATH.terms} className={row}>{t.acc.terms}<ChevronRight className="size-5 text-muted-foreground" aria-hidden /></Link>
            <Link to={LEGAL_PATH.privacy} className={row}>{t.acc.privacyPolicy}<ChevronRight className="size-5 text-muted-foreground" aria-hidden /></Link>
          </div>
          <Checkbox id="legal-accept" checked={on} onChange={(v) => { setOn(v); setErr(false); }}>{t.legal.gateCheck}</Checkbox>
          {err && <Notice tone="error">{t.common.networkError}</Notice>}
        </div>
      </Body>
      <BottomBar><PrimaryButton onClick={accept} disabled={!on} loading={busy}>{on ? t.legal.gateCta : t.legal.gateNeed}</PrimaryButton></BottomBar>
    </>
  );
}
