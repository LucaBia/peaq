import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { ChevronRight, Mail } from "lucide-react";
import { fmt, useAppLang } from "@/lib/app/i18n";
import { Body, BottomBar, PrimaryButton, Title } from "./ui";

/**
 * The pages a suspended account can still open: Settings (delete the account), Privacy (download the data) and the
 * page of one race, where a registration is cancelled: without it, who holds a spot could never delete the account
 * (docs/sql/35 asks to cancel first). The list of races and the pages under a race stay closed.
 */
export const openWhileSuspended = (path: string) => /^\/app\/(settings|privacy|events\/[^/]+)\/?$/.test(path);

const row = "flex min-h-14 items-center justify-between gap-3 px-5 text-[1.0625rem] font-medium hover:bg-muted/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring";

/**
 * What a suspended athlete sees instead of the app (docs/sql/31): since when, what they can't do, and the address to
 * write to. The reason stays with the team. Downloading the data (Privacy) and deleting the account (Settings) stay
 * possible: those two pages open also for a suspended account (routes/_authenticated/app.tsx).
 */
export function SuspendedScreen({ since, onSignOut }: { since: string; onSignOut: () => Promise<void> }) {
  const { t, lang } = useAppLang();
  const tp = t.persone31;
  const [busy, setBusy] = useState(false);
  const day = new Date(since).toLocaleDateString(lang === "it" ? "it-IT" : "en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Rome" });
  return (
    <>
      <Body>
        <Title sub={fmt(tp.suspendedBody, { d: day })}>{tp.suspendedTitle}</Title>
        <p className="px-1 text-[0.9375rem] text-muted-foreground">{tp.suspendedContact}</p>
        <a href={`mailto:peaqrace@gmail.com?subject=${encodeURIComponent(tp.suspendedSubject)}`}
          className="mt-5 flex min-h-[3.25rem] items-center justify-center gap-2 rounded-full border-[1.5px] font-medium hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
          <Mail className="size-5" aria-hidden />{tp.suspendedMail}
        </a>
        {/* The athlete's rights stay (privacy policy: «Impostazioni › Elimina account»): Privacy and Settings stay open. */}
        <p className="mt-6 px-1 text-[0.9375rem] text-muted-foreground">{tp.suspendedRights}</p>
        <div className="mt-3 divide-y overflow-hidden rounded-3xl border">
          <Link to="/app/privacy" className={row}>{t.acc.download}<ChevronRight className="size-5 text-muted-foreground" aria-hidden /></Link>
          <Link to="/app/settings" className={row}>{t.set.delete}<ChevronRight className="size-5 text-muted-foreground" aria-hidden /></Link>
        </div>
      </Body>
      <BottomBar><PrimaryButton variant="outline" loading={busy} onClick={() => { setBusy(true); onSignOut().finally(() => setBusy(false)); }}>{tp.signOut}</PrimaryButton></BottomBar>
    </>
  );
}
