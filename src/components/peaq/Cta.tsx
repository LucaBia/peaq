import { useEffect, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useLang } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { APP_STORE_URL } from "@/lib/app/platform";
import { Magnetic } from "./core";

/** True when the visitor already has a session: the landing then offers "Open the app" instead of signing up. */
export function useSignedIn() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    try { supabase.auth.getSession().then(({ data }) => setOn(!!data.session)).catch(() => {}); } catch { /* no backend configured */ }
  }, []);
  return on;
}

/**
 * Where a main button of the site leads. With the app on the App Store (APP_STORE_URL) it is the store, for everybody:
 * «Scarica l'app». Before that day it is the web app: sign-up, or «Apri l'app» for who is already in. The web app stays
 * reachable from «Accedi» / «Apri l'app» in the bar at the top.
 */
export function MainLink({ label, className, children }: { label: string; className: string; children?: ReactNode }) {
  const { t } = useLang();
  const signedIn = useSignedIn();
  if (APP_STORE_URL) return <a href={APP_STORE_URL} target="_blank" rel="noopener" className={className}>{t.nav.download}{children}</a>;
  return signedIn ? <Link to="/app" className={className}>{t.nav.app}{children}</Link> : <Link to="/signup" search={{}} className={className}>{label}{children}</Link>;
}

/** The main action of the landing: create the account (or open the app, for who is already in). */
export function SignupCta({ label, tone = "blue", className }: { label: string; tone?: "blue" | "white"; className?: string }) {
  const cls = cn("group inline-flex min-h-row items-center gap-3 rounded-full pl-7 pr-2.5 text-card-title font-semibold transition-transform active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
    tone === "blue" ? "bg-primary text-primary-foreground" : "bg-white text-black", className);
  const arrow = <span className={cn("grid size-9 place-items-center rounded-full transition-transform duration-300 group-hover:translate-x-1", tone === "blue" ? "bg-white text-primary" : "bg-primary text-white")}><ArrowRight className="size-5" aria-hidden /></span>;
  return (
    <Magnetic strength={0.2}>
      <MainLink label={label} className={cls}>{arrow}</MainLink>
    </Magnetic>
  );
}

/** On phones, a bar with the main action that slides up once the opening has scrolled away and leaves before the last block. */
export function StickyCta() {
  const { t } = useLang();
  const [on, setOn] = useState(false);
  useEffect(() => {
    const f = () => setOn(window.scrollY > 520 && window.scrollY + window.innerHeight < document.documentElement.scrollHeight - 620);
    f(); window.addEventListener("scroll", f, { passive: true });
    return () => window.removeEventListener("scroll", f);
  }, []);
  const cls = "flex min-h-row w-full items-center justify-center gap-2 rounded-full bg-primary text-card-title font-semibold text-primary-foreground shadow-[0_18px_40px_-16px_rgb(12_62_242/0.7)] active:scale-[0.98]";
  return (
    <div inert={!on} className={cn("pb-safe fixed inset-x-0 bottom-0 z-40 px-4 transition-all duration-300 sm:hidden", on ? "translate-y-0 opacity-100" : "translate-y-full opacity-0")}>
      <MainLink label={t.screens.sticky} className={cls}><ArrowRight className="size-5" aria-hidden /></MainLink>
    </div>
  );
}
