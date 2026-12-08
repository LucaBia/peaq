import { useState } from "react";
import { Mail } from "lucide-react";
import { fmt, useAppLang } from "@/lib/app/i18n";
import { Body, BottomBar, PrimaryButton, Title } from "./ui";

/**
 * What a suspended athlete sees instead of the app (docs/sql/31): since when, what they can't do, and the address to
 * write to. The reason stays with the team. Signing out is the only other way out.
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
      </Body>
      <BottomBar><PrimaryButton variant="outline" loading={busy} onClick={() => { setBusy(true); onSignOut().finally(() => setBusy(false)); }}>{tp.signOut}</PrimaryButton></BottomBar>
    </>
  );
}
