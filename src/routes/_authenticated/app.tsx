import { createFileRoute, Link, Outlet, redirect, useLocation, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronRight } from "lucide-react";
import { openWhileSuspended, SuspendedScreen } from "@/components/app/Suspended";
import { AppFrame, Body, BottomBar, Checkbox, Notice, PrimaryButton, Title } from "@/components/app/ui";
import { useAppLang } from "@/lib/app/i18n";
import { supabase } from "@/integrations/supabase/client";
import { accountService } from "@/lib/app/account";
import { authService, rememberNext } from "@/lib/app/auth";
import { LEGAL_VERSION } from "@/lib/app/legalVersion";
import { LEGAL_PATH } from "@/lib/legal";
import { cn } from "@/lib/utils";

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
  const { t, lang } = useAppLang();
  const { user } = Route.useRouteContext();
  // The access emails (docs/email) follow the language of the app: it is kept on the account when it changes.
  useEffect(() => { void authService.keepEmailLang(); }, [lang]);
  const qc = useQueryClient();
  const legal = useQuery({ queryKey: ["legal", user.id], queryFn: () => accountService.legalVersion(user.id) });
  // A suspended account (docs/sql/31) sees only the screen that says so. A failed read never blocks the app.
  const suspension = useQuery({ queryKey: ["suspension", user.id], queryFn: () => accountService.suspension() });
  const nav = useNavigate();
  const tabs = [{ to: "/app", label: t.app.tabs.profile }, { to: "/app/events", label: t.app.tabs.events }, { to: "/app/rankings", label: t.app.tabs.rankings }] as const;
  // Pages opened from the Profile (settings, guides, athletes…) keep the Profile tab lit, as in Figma.
  const path = useLocation({ select: (l) => l.pathname });
  // The clubs are the second half of Rankings (Atleti | Club), so their pages keep that tab lit.
  const current = path.startsWith("/app/events") ? "/app/events" : path.startsWith("/app/rankings") || path.startsWith("/app/clubs") ? "/app/rankings" : "/app";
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
      {/* The tab bar of Figma (e.g. B4.7 – Unità): white with the top corners rounded and a soft shadow, the three
          names at 18 px, the lit one black with a short line under it. On its own page the router marks the tab
          aria-current="page"; on a page opened from it (settings, a race…) the tab says "true": current section. */}
      <nav aria-label={t.app.tabsNav} className="pb-safe sticky bottom-0 z-30 grid grid-cols-3 rounded-t-[2rem] bg-background px-2 pt-3 shadow-[0_-2px_12px_rgb(0_0_0/0.12)]">
        {tabs.map(({ to, label }) => (
          <Link key={to} to={to} activeOptions={{ exact: true }} aria-current={to === current ? "true" : undefined}
            className={cn("flex min-h-12 flex-col items-center justify-center gap-[3px] rounded-2xl text-lg focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring", to === current ? "font-normal text-foreground" : "text-muted-foreground")}>
            {label}<span aria-hidden className={cn("h-1 w-5 rounded-full", to === current ? "bg-foreground" : "bg-transparent")} />
          </Link>
        ))}
      </nav>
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
