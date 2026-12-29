import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { z } from "zod";
import { AuthScreen } from "@/components/app/AuthScreen";
import { Body, BottomBar, Field, Notice, PrimaryButton, TextInput, Title } from "@/components/app/ui";
import { appDict, fmt, useAppLang } from "@/lib/app/i18n";
import { usePageTitle } from "@/lib/app/pageTitle";
import { authService, mapAuthError } from "@/lib/app/auth";
import { isEmail } from "@/lib/app/validation";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/verify-email")({
  validateSearch: z.object({ email: z.string().optional() }),
  head: () => ({ meta: [
    { title: appDict.it.titles.verify }, { name: "description", content: "Conferma il tuo indirizzo email per attivare l'account PEAQ." },
    { property: "og:title", content: appDict.it.titles.verify }, { property: "og:description", content: "Conferma il tuo indirizzo email per attivare l'account PEAQ." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: Verify,
});

function Verify() {
  usePageTitle();
  const { t } = useAppLang();
  const search = Route.useSearch();
  // Opened without an address (an expired link from /confirm): the athlete writes it, nothing has been sent yet.
  const ask = !search.email;
  const [email, setEmail] = useState(search.email ?? "");
  const nav = useNavigate();
  const [wait, setWait] = useState(ask ? 0 : 60);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "success" | "error" | "muted"; text: string } | null>(null);

  useEffect(() => { if (wait <= 0) return; const id = setTimeout(() => setWait(wait - 1), 1000); return () => clearTimeout(id); }, [wait]);
  // Continue automatically once a verified session appears (e.g. link opened in another tab).
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((ev, s) => { if (s?.user?.email_confirmed_at && ev === "SIGNED_IN") nav({ to: "/onboarding", replace: true }); });
    return () => data.subscription.unsubscribe();
  }, [nav]);

  const [emailErr, setEmailErr] = useState(false);
  async function resend() {
    if (!isEmail(email)) return setEmailErr(true);
    setBusy(true); setMsg(null); setEmailErr(false);
    try { await authService.resendConfirmation(email.trim()); setMsg({ tone: "success", text: t.auth.resent }); setWait(60); }
    catch (e) { const k = mapAuthError(e as never); setMsg({ tone: "error", text: k === "network" ? t.common.networkError : t.auth[k] }); }
    finally { setBusy(false); }
  }
  async function confirmed() {
    setBusy(true);
    const { data: sess } = await supabase.auth.getSession();
    // Link opened in another browser/app: this tab has no session, so go log in.
    if (!sess.session) { setBusy(false); nav({ to: "/auth", search: { email }, replace: true }); return; }
    await supabase.auth.refreshSession();
    const { data } = await supabase.auth.getUser();
    setBusy(false);
    if (data.user?.email_confirmed_at) nav({ to: "/onboarding", replace: true });
    else setMsg({ tone: "muted", text: t.auth.notYet });
  }

  return (
    <AuthScreen backTo="/signup">
      <Body>
        <Title bars sub={ask ? t.auth.verifyAsk : <>{t.auth.verifySub} <strong className="text-foreground [overflow-wrap:anywhere]">{email}</strong>.</>}>{t.auth.verifyTitle}</Title>
        {ask ? (
          <Field id="email" label={t.auth.email} error={emailErr ? t.auth.errEmail : null}>
            <TextInput id="email" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" value={email} invalid={emailErr} onChange={(e) => setEmail(e.target.value)} />
          </Field>
        ) : <p className="text-muted-foreground">{t.auth.verifyHint}</p>}
        {msg && <div className="mt-6"><Notice tone={msg.tone}>{msg.text}{msg.tone === "muted" && <> <Link to="/auth" className="font-semibold text-foreground underline">{t.auth.login}</Link></>}</Notice></div>}
      </Body>
      <BottomBar>
        {!ask && <PrimaryButton onClick={confirmed} loading={busy}>{t.auth.confirmed}</PrimaryButton>}
        <PrimaryButton variant={ask ? "primary" : "ghost"} onClick={resend} loading={ask && busy} disabled={wait > 0 || busy}>{wait > 0 ? fmt(t.auth.resendWait, { s: wait }) : t.auth.resend}</PrimaryButton>
        <Link to="/signup" search={{ email }} className="flex min-h-tap items-center justify-center text-body-sm text-muted-foreground hover:text-foreground">{t.auth.changeEmail}</Link>
      </BottomBar>
    </AuthScreen>
  );
}
