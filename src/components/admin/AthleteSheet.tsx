import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { adminExtra, day, registrationStatus, when } from "@/lib/admin/extra";
import { fmt, useAppLang } from "@/lib/app/i18n";
import { Notice, Sheet } from "@/components/app/ui";
import { Badge, Spinner } from "./ui";
import { btnOutline, LeagueChip } from "./extra";

function Block({ title, children }: { title: string; children: ReactNode }) {
  return <section className="border-t px-6 py-4 first:border-t-0"><h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{title}</h3>{children}</section>;
}
function Line({ name, children }: { name: string; children: ReactNode }) {
  return <div className="flex items-baseline justify-between gap-4 py-1 text-sm"><dt className="shrink-0 text-muted-foreground">{name}</dt><dd className="min-w-0 break-words text-right font-medium">{children}</dd></div>;
}

/** Everything the panel knows about one athlete, read-only; `userId` null keeps it closed. */
export function AthleteSheet({ userId, onClose, onChangeBib }: { userId: string | null; onClose: () => void; onChangeBib: () => void }) {
  const { t, lang } = useAppLang();
  const ta = t.admin.athlete, td = t.admin.documents, tr = t.admin.roster;
  const q = useQuery({ queryKey: ["admin", "athlete", userId], queryFn: () => adminExtra.athlete(userId!), enabled: !!userId });
  const a = q.data;
  const docStatus = (s: string) =>
    s === "approved" ? <Badge tone="success">{td.stApproved}</Badge> : s === "rejected" ? <Badge tone="danger">{td.stRejected}</Badge>
    : s === "expired" ? <Badge tone="danger">{td.stExpired}</Badge> : <Badge tone="warning">{td.stPending}</Badge>;
  const genders: Record<string, string> = ta.genders;
  const name = [a?.first_name, a?.last_name].filter(Boolean).join(" ");

  return (
    <Sheet open={!!userId} onOpenChange={(o) => { if (!o) onClose(); }} title={a?.username ?? ta.title}>
      {q.isError ? <div className="px-6 pb-6"><Notice tone="error">{t.admin.loadError}</Notice></div> : !a ? <Spinner /> : (
        <div className="overflow-y-auto pb-4">
          <div className="flex flex-wrap items-center justify-between gap-3 px-6 pb-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-3xl font-bold tabular-nums leading-none">{a.bib_number != null ? `#${a.bib_number}` : ta.noBib}</span>
              {a.is_admin && <Badge tone="success">{ta.admin}</Badge>}
              {!a.onboarding_completed_at && <Badge>{t.admin.users.pending}</Badge>}
            </div>
            <button type="button" onClick={onChangeBib} className={btnOutline}>{ta.changeBib}</button>
          </div>

          <Block title={ta.sport}>
            {a.ratings.length === 0 ? <p className="text-sm text-muted-foreground">{ta.noRating}</p> : (
              <ul className="space-y-2">
                {a.ratings.map((r) => (
                  <li key={r.discipline} className="flex items-center justify-between gap-3 text-sm">
                    <span className="font-medium">{t.disc[r.discipline]}</span>
                    <span className="flex items-center gap-2"><span className="text-xs text-muted-foreground">{[r.provisional ? ta.provisional : null, fmt(ta.races, { n: r.races })].filter(Boolean).join(" · ")}</span><span className="font-bold tabular-nums">{r.rating}</span><LeagueChip league={r.league}>{t.leagues[r.league]}</LeagueChip></span>
                  </li>
                ))}
              </ul>
            )}
            {a.stage != null && <p className="mt-2 text-xs text-muted-foreground">{fmt(ta.stage, { n: a.stage, xp: a.xp ?? 0 })}</p>}
          </Block>

          <Block title={ta.person}>
            <dl>
              <Line name={ta.name}>{name || ta.none}</Line>
              <Line name={ta.born}>{a.date_of_birth ? day(a.date_of_birth, lang) : ta.none}</Line>
              <Line name={ta.gender}>{a.gender ? genders[a.gender] ?? a.gender : ta.none}</Line>
              <Line name={ta.city}>{a.city || ta.none}</Line>
              {/* Optional (docs/sql/17): no line when it is missing. */}
              {a.nationality && <Line name={ta.nationality}>{a.nationality}</Line>}
              {a.photo_consent != null && <Line name={ta.photos}>{a.photo_consent ? ta.photosYes : ta.photosNo}</Line>}
            </dl>
          </Block>

          <Block title={ta.emergency}>
            {a.emergency_contact_name || a.emergency_contact_phone ? (
              <p className="flex flex-wrap items-center gap-x-3 text-sm font-medium">{a.emergency_contact_name}{a.emergency_contact_phone && <a href={`tel:${a.emergency_contact_phone.replace(/\s+/g, "")}`} className="inline-flex min-h-11 items-center underline underline-offset-2">{a.emergency_contact_phone}</a>}</p>
            ) : <p className="text-sm text-muted-foreground">{ta.none}</p>}
          </Block>

          <Block title={ta.account}>
            <dl>
              <Line name={ta.email}>{a.email}<span className="ml-2 text-xs font-normal text-muted-foreground">{a.email_confirmed ? ta.emailOk : ta.emailNo}</span></Line>
              <Line name={ta.joined}>{day(a.created_at, lang)}</Line>
              <Line name={ta.lastLogin}>{a.last_sign_in_at ? when(a.last_sign_in_at, lang) : ta.never}</Line>
            </dl>
            <p className="mt-2 text-xs text-muted-foreground">{[fmt(ta.social, { a: a.followers, b: a.following }), a.reports > 0 ? fmt(ta.reports, { n: a.reports }) : null].filter(Boolean).join(" · ")}</p>
          </Block>

          <Block title={ta.documents}>
            {a.documents.length === 0 ? <p className="text-sm text-muted-foreground">{ta.noDocs}</p> : (
              <ul className="space-y-2">
                {a.documents.map((d, i) => (
                  <li key={i} className="flex items-center justify-between gap-3 text-sm">
                    <span><span className="font-medium">{d.type === "medical_certificate" ? td.tMedical : td.tMembership}</span>{d.expires_on && <span className="ml-2 text-xs text-muted-foreground">{fmt(ta.expires, { d: day(d.expires_on, lang) })}</span>}</span>
                    {docStatus(d.status)}
                  </li>
                ))}
              </ul>
            )}
          </Block>

          <Block title={ta.racesTitle}>
            {a.registrations.length === 0 ? <p className="text-sm text-muted-foreground">{ta.noRaces}</p> : (
              <ul>
                {a.registrations.map((r) => (
                  <li key={r.event_id} className="flex items-center justify-between gap-3 text-sm">
                    <Link to="/admin/events/$eventId" params={{ eventId: r.event_id }} className="flex min-h-11 min-w-0 items-center font-medium underline underline-offset-2"><span className="truncate">{r.title}</span></Link>
                    <span className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">{registrationStatus(r.status, tr)}{r.league && <LeagueChip league={r.league}>{t.leagues[r.league]}</LeagueChip>}</span>
                  </li>
                ))}
              </ul>
            )}
          </Block>
        </div>
      )}
    </Sheet>
  );
}
