import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { AuthScreen } from "@/components/app/AuthScreen";
import { SocialAuth } from "@/components/app/SocialAuth";
import { Body, BottomBar, Field, Notice, PasswordInput, PrimaryButton, TextInput, Title } from "@/components/app/ui";
import { appDict, useAppLang } from "@/lib/app/i18n";
import { usePageTitle } from "@/lib/app/pageTitle";
import { authService, mapAuthError } from "@/lib/app/auth";
import { isEmail } from "@/lib/app/validation";
import { z } from "zod";

export const Route = createFileRoute("/auth")({
  validateSearch: z.object({ email: z.string().optional() }),
  head: () => ({ meta: [
    { title: appDict.it.titles.login }, { name: "description", content: "Accedi al tuo profilo atleta PEAQ." },
    { property: "og:title", content: appDict.it.titles.login }, { property: "og:description", content: "Accedi al tuo profilo atleta PEAQ." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: Login,
});

function Login() {
  usePageTitle();
  const { t } = useAppLang();
  const nav = useNavigate();
  const [email, setEmail] = useState(Route.useSearch().email ?? "");
  const [pw, setPw] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<{ msg: string; unconfirmed?: boolean } | null>(null);
  const emailErr = submitted && !isEmail(email) ? t.auth.errEmail : null;
  // An empty password said nothing on «Accedi»: now the field says what is missing, as the email does.
  const pwErr = submitted && !pw ? t.auth.needPassword : null;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSubmitted(true); setErr(null);
    if (!isEmail(email) || !pw || loading) return;
    setLoading(true);
    try {
      await authService.signIn(email, pw);
      nav({ to: "/onboarding", replace: true });
    } catch (e) {
      const k = mapAuthError(e as never);
      setErr({ msg: k === "network" ? t.common.networkError : t.auth[k], unconfirmed: k === "errNotConfirmed" });
    } finally { setLoading(false); }
  }

  return (
    <AuthScreen backTo="/welcome">
      <form onSubmit={submit} noValidate className="flex flex-1 flex-col">
        <Body>
          <Title bars sub={t.auth.loginSub}>{t.auth.loginTitle}</Title>
          <div className="space-y-3">
            <Field id="email" label={t.auth.email} error={emailErr}>
              <TextInput id="email" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" value={email} invalid={!!emailErr} onChange={(e) => setEmail(e.target.value)} />
            </Field>
            <Field id="pw" label={t.auth.password} error={pwErr}>
              <PasswordInput id="pw" autoComplete="current-password" value={pw} invalid={!!pwErr} onChange={(e) => setPw(e.target.value)} />
            </Field>
            <div className="-mt-1 flex justify-end"><Link to="/forgot-password" className="inline-flex min-h-11 items-center text-[0.9375rem] font-medium text-primary underline-offset-4 hover:underline">{t.auth.forgot}</Link></div>
            {err && (
              <Notice tone="error">
                {err.msg}
                {err.unconfirmed && <> <Link to="/verify-email" search={{ email }} className="font-semibold underline">{t.auth.resend}</Link></>}
              </Notice>
            )}
            <PrimaryButton type="submit" loading={loading}>{t.auth.loginCta}</PrimaryButton>
            <SocialAuth />
          </div>
        </Body>
        <BottomBar>
          <p className="pb-1 text-center text-[0.9375rem] text-muted-foreground">{t.auth.noAccount} <Link to="/signup" search={{}} className="inline-flex min-h-11 items-center font-medium text-primary underline-offset-4 hover:underline">{t.auth.signup}</Link></p>
        </BottomBar>
      </form>
    </AuthScreen>
  );
}
