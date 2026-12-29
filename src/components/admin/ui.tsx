import { useState, type ReactNode } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Calendar, CreditCard, FileCheck, Flag, Hash, LayoutDashboard, LogOut, Megaphone, ScrollText, Search, Shield, ShieldAlert, Swords, Tag, Users } from "lucide-react";
import { CHALLENGES_OPEN } from "@/lib/app/challenges";
import { cn } from "@/lib/utils";
import { useAppLang } from "@/lib/app/i18n";
import { AthleteTheme, LangSwitch } from "@/components/app/ui";
import { Wordmark } from "@/components/peaq/core";
import { authService } from "@/lib/app/auth";
import { PAYMENTS_PATH } from "@/lib/admin/payments";
import { DISCOUNTS_PATH } from "@/lib/admin/discounts";
import { ConfirmHost } from "./confirm";

/**
 * Wide desktop shell for the admin area. `theme-athlete` on top of `theme-app` gives it the Figma look (Kanit, blue,
 * league colours); the menu is grouped as on the Figma page «Admin», with only the sections that exist.
 */
export function AdminFrame({ children }: { children: ReactNode }) {
  const { t } = useAppLang();
  const navigate = useNavigate();
  const n = t.admin.nav, g = t.admin.groups;
  const groups = [
    { label: null, items: [{ to: "/admin", label: n.overview, Icon: LayoutDashboard, exact: true }] },
    // «Sfide» (docs/sql/55) next to the races, only while the challenges are open.
    { label: g.races, items: CHALLENGES_OPEN ? [{ to: "/admin/events", label: n.events, Icon: Calendar }, { to: "/admin/challenges", label: t.sfide.admin.nav, Icon: Swords }] : [{ to: "/admin/events", label: n.events, Icon: Calendar }] },
    { label: g.people, items: [{ to: "/admin/users", label: n.users, Icon: Users }, { to: "/admin/documents", label: n.documents, Icon: FileCheck }, { to: "/admin/numbers", label: n.numbers, Icon: Hash }, { to: "/admin/clubs", label: t.club.admin.nav, Icon: Flag }, { to: "/admin/moderation", label: n.moderation, Icon: ShieldAlert }] },
    { label: g.money, items: [{ to: PAYMENTS_PATH, label: n.payments, Icon: CreditCard }, { to: DISCOUNTS_PATH, label: t.gara.admin.nav, Icon: Tag }] },
    { label: g.comm, items: [{ to: "/admin/notifications", label: n.messages, Icon: Megaphone }] },
    { label: g.system, items: [{ to: "/admin/admins", label: n.admins, Icon: Shield }, { to: "/admin/activity", label: n.activity, Icon: ScrollText }] },
  ] as const;
  // As in Figma: 16 px, black and light; the page you are on in blue (Regular) on pale blue.
  const linkCls =
    "flex min-h-11 items-center gap-3 rounded-xl px-3 text-base text-foreground transition-colors hover:bg-muted data-[status=active]:bg-primary-soft data-[status=active]:font-normal data-[status=active]:text-primary";
  // The search of the whole panel (Figma «Admin» F17): the text goes to its own page, which keeps it in the address.
  const [q, setQ] = useState("");
  function search() {
    const text = q.trim();
    setQ("");
    void navigate({ to: "/admin/search", search: text ? { q: text } : {} });
  }
  async function logout() {
    await authService.signOut();
    navigate({ to: "/auth" });
  }
  return (
    <div className="theme-app theme-athlete min-h-dvh bg-[#f7f7f7] text-foreground">
      <div className="mx-auto flex min-h-dvh max-w-[1280px] flex-col md:flex-row">
        <aside className="flex flex-col gap-1 border-b bg-background p-4 md:sticky md:top-0 md:h-dvh md:w-60 md:shrink-0 md:overflow-y-auto md:border-b-0 md:border-r">
          {/* The logo and «Admin», as at the top of the Figma sidebar. In the 240 px column the language switch
              doesn't fit next to them: it wraps to the line below. */}
          <div className="mb-4 flex flex-wrap items-center justify-between gap-x-2 gap-y-3 px-2">
            <span className="flex items-center gap-2">
              <Wordmark className="h-5 w-auto shrink-0" />
              <span className="text-base text-muted-foreground">Admin</span>
            </span>
            <LangSwitch />
          </div>
          <form role="search" className="relative mb-2" onSubmit={(e) => { e.preventDefault(); search(); }}>
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <input value={q} onChange={(e) => setQ(e.target.value.slice(0, 80))} type="search" placeholder={t.admin.search.placeholder} aria-label={t.admin.search.sideLabel}
              className="h-11 w-full rounded-full border border-transparent bg-muted pl-10 pr-4 text-sm outline-none placeholder:text-muted-foreground focus:border-foreground focus:bg-background" />
          </form>
          <nav aria-label="Admin" className="flex gap-1 overflow-x-auto md:flex-col md:overflow-visible">
            {groups.map(({ label, items }) => (
              <div key={label ?? "top"} className="contents md:block md:space-y-1">
                {label && <p className="hidden px-3 pb-1 pt-4 text-xs font-semibold uppercase tracking-wide text-muted-foreground md:block">{label}</p>}
                {items.map(({ to, label: text, Icon, ...rest }) => (
                  <Link key={to} to={to} className={linkCls} activeOptions={{ exact: "exact" in rest }}>
                    <Icon className="size-5 shrink-0" aria-hidden />
                    <span className="whitespace-nowrap">{text}</span>
                  </Link>
                ))}
              </div>
            ))}
          </nav>
          <div className="mt-2 flex gap-1 border-t pt-2 md:mt-auto md:flex-col md:pt-4">
            <Link to="/app" className={linkCls}>
              <ArrowLeft className="size-5 shrink-0" aria-hidden />
              <span className="whitespace-nowrap">{t.admin.backToApp}</span>
            </Link>
            <button type="button" onClick={logout} className={cn(linkCls, "text-left")}>
              <LogOut className="size-5 shrink-0" aria-hidden />
              <span className="whitespace-nowrap">{t.auth.logout}</span>
            </button>
          </div>
        </aside>
        {/* Not overflow-x-hidden: it would stop the sticky save bar of the race form. Tables scroll inside their own Panel. */}
        <main className="min-w-0 flex-1 px-4 py-6 md:px-8"><AthleteTheme.Provider value>{children}</AthleteTheme.Provider></main>
        <ConfirmHost />
      </div>
    </div>
  );
}

/** Page title as in Figma «Admin»: 30 px Regular. */
export const titleCls = "text-3xl font-normal";
/** The link back to the list above a page title («‹ Events» in Figma): blue, 44 px tall; the icon is ChevronLeft. */
export const backCls = "mb-2 inline-flex min-h-11 items-center gap-1 text-sm font-medium text-primary hover:underline";

export function PageHead({ title, sub, action }: { title: string; sub?: string; action?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className={titleCls}>{title}</h1>
        {sub && <p className="mt-1 text-sm text-muted-foreground">{sub}</p>}
      </div>
      {action}
    </div>
  );
}

/**
 * Card container; wraps tables so they scroll horizontally on small screens. `relative` keeps inside it what is placed
 * absolutely in the table (the `sr-only` names of the action columns): otherwise it sticks out and the whole page
 * scrolls sideways on a phone.
 */
export function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("relative overflow-x-auto rounded-2xl border bg-background", className)}>{children}</div>;
}

export const headCls = "px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground";
export const cellCls = "px-4 py-3 align-middle text-sm";

type Tone = "neutral" | "success" | "warning" | "danger";
export function Badge({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold",
        tone === "neutral" && "bg-muted text-muted-foreground",
        tone === "success" && "bg-success/12 text-success-ink",
        // amber-800, not 700: on the pale amber the 700 stops at 4.46:1, under the 4.5:1 of the rule.
        tone === "warning" && "bg-amber-500/15 text-amber-800",
        tone === "danger" && "bg-destructive/12 text-destructive",
      )}
    >
      {children}
    </span>
  );
}

export function EmptyState({ icon, children }: { icon?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 px-6 py-16 text-center text-muted-foreground">
      {icon}
      <p className="max-w-sm text-sm">{children}</p>
    </div>
  );
}

export function AdminSearch({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <input
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      aria-label={placeholder}
      className="h-11 w-full max-w-xs rounded-xl border bg-background px-4 text-sm outline-none focus:border-foreground"
    />
  );
}

/** While a list loads: three dots to the eye, «Caricamento…» to a screen reader. */
export function Spinner() {
  const { t } = useAppLang();
  return <div role="status" className="flex items-center justify-center py-16 text-sm text-muted-foreground"><span aria-hidden>…</span><span className="sr-only">{t.common.loading}</span></div>;
}
