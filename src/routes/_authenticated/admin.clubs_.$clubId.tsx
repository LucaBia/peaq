import { useState, type ReactNode } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { appDict } from "@/lib/app/i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft } from "lucide-react";
import { adminClubs, clubHasLogo, type AdminClubMember, type AdminClubPost, type ContentReportStatus } from "@/lib/admin/clubs";
import { day, errorCode, when } from "@/lib/admin/extra";
import { clubCoverUrl, loadClubLogos, useClubLogo } from "@/lib/app/clubLogos";
import { clubPublicPath, isClubName, thousands, type ClubStatus } from "@/lib/app/clubs";
import { fmt, useAppLang } from "@/lib/app/i18n";
import { backCls, Badge, Spinner, titleCls } from "@/components/admin/ui";
import { actionCls, btnOutline, btnPrimary } from "@/components/admin/extra";
import { FormField, Input, Section, Textarea } from "@/components/admin/form";
import { Notice, Sheet } from "@/components/app/ui";

export const Route = createFileRoute("/_authenticated/admin/clubs_/$clubId")({ head: () => ({ meta: [{ title: appDict.it.titles.adminClub }, { name: "robots", content: "noindex" }] }), component: ClubDetailPage });

/** What the reason sheet is about to do. Every action of this page asks why and ends in the activity log. */
type Ask = { k: "status"; status: ClubStatus } | { k: "rename" } | { k: "logo" } | { k: "cover" } | { k: "captain"; m: AdminClubMember } | { k: "post"; p: AdminClubPost };

/** Club detail (Figma F19b): data, members, score, board, reports and the admin actions. Merge, notes and messages are not built. */
function ClubDetailPage() {
  const { clubId } = Route.useParams();
  const { t, lang } = useAppLang();
  const ta = t.club.admin, tc = t.club;
  const qc = useQueryClient();
  const [ask, setAsk] = useState<Ask | null>(null);
  const [reason, setReason] = useState("");
  const [name, setName] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const club = useQuery({ queryKey: ["admin", "club", clubId], queryFn: () => adminClubs.detail(clubId) });
  const logo = useClubLogo(clubId);
  // Outings (docs/sql/26): until the block runs the section is not there.
  const outings = useQuery({ queryKey: ["admin", "club", clubId, "outings"], queryFn: () => adminClubs.outings(clubId), retry: false });
  const refresh = () => { qc.invalidateQueries({ queryKey: ["admin", "club", clubId] }); qc.invalidateQueries({ queryKey: ["admin", "clubs"] }); };
  const fail = (e: unknown) => setErr(/name_taken/.test(errorCode(e)) ? ta.nameTaken : /already_open/.test(errorCode(e)) ? ta.alreadyOpen : t.admin.saveError);
  const apply = useMutation({
    // The logo also loses its file (lib/admin/clubs.ts): `false` when the file stayed in the folder.
    mutationFn: async (a: Ask): Promise<boolean | void> => a.k === "status" ? adminClubs.setStatus(clubId, a.status, reason.trim()) : a.k === "rename" ? adminClubs.rename(clubId, name, reason.trim())
      : a.k === "logo" ? adminClubs.removeLogo(clubId, reason.trim()).then(async (gone) => { await loadClubLogos(true); return gone; })
      : a.k === "cover" ? adminClubs.removeCover(clubId, reason.trim())
      : a.k === "captain" ? adminClubs.setCaptain(clubId, a.m.user_id, reason.trim()) : adminClubs.hidePost(a.p.id, !a.p.hidden, reason.trim()),
    onSuccess: (gone, a) => { setAsk(null); refresh(); if (gone === false) setErr(a.k === "cover" ? ta.coverFileLeft : ta.logoFileLeft); }, onError: fail,
  });
  const review = useMutation({ mutationFn: ({ id, status }: { id: string; status: ContentReportStatus }) => adminClubs.reviewReport(id, status), onSuccess: refresh, onError: (e) => { fail(e); refresh(); } });
  const open = (a: Ask) => { setReason(""); setName(club.data?.name ?? ""); setErr(null); apply.reset(); setAsk(a); };

  const back = <Link to="/admin/clubs" className={backCls}><ChevronLeft className="size-4" aria-hidden />{ta.back}</Link>;
  if (club.isLoading) return <>{back}<Spinner /></>;
  const c = club.data;
  if (!c) return <>{back}<Notice tone={club.isError ? "error" : "muted"}>{club.isError ? t.admin.loadError : ta.notFound}</Notice></>;

  const links = [c.whatsapp_url && "WhatsApp", c.instagram_url && "Instagram", c.strava_url && "Strava", c.website_url && tc.website].filter(Boolean).join(" · ");
  const info = (label: string, value: ReactNode) => <div><dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{label}</dt><dd className="mt-0.5 break-words text-sm">{value}</dd></div>;
  const reasonOk = reason.trim().length >= 3, nameOk = ask?.k !== "rename" || isClubName(name);
  const title = !ask ? "" : ask.k === "status" ? (ask.status === "hidden" ? ta.suspend : ask.status === "closed" ? ta.close : ta.restore) : ask.k === "rename" ? ta.rename : ask.k === "logo" ? ta.removeLogo : ask.k === "cover" ? ta.removeCover
    : ask.k === "captain" ? fmt(ta.captainTitle, { name: ask.m.username ?? "—" }) : ask.p.hidden ? ta.showTitle : ta.hideTitle;
  const reportStatus = { open: ta.stOpen, reviewed: ta.stReviewed, dismissed: ta.stDismissed };

  return (
    <>
      {back}
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <h1 className={titleCls}>{c.name}</h1>
        <Badge tone={c.status === "active" ? "success" : c.status === "hidden" ? "warning" : "neutral"}>{ta.st[c.status]}</Badge>
      </div>
      {err && !ask && <div className="mb-4"><Notice tone="error">{err}</Notice></div>}

      <div className="grid gap-4 lg:grid-cols-2">
        <Section title={ta.club}>
          <dl className="space-y-4">
            {info(ta.citySport, `${c.city ?? "—"} · ${ta.sport[c.sport]}`)}
            {info(ta.whoCanJoin, tc.entry[c.entry_mode])}
            {info(ta.created, c.created_by ? fmt(ta.createdBy, { d: day(c.created_at, lang), u: c.created_by }) : day(c.created_at, lang))}
            {info(ta.links, links || ta.noLinks)}
            {/* Identity (docs/sql/52): what the captain wrote and chose, as everybody sees it. */}
            {c.description && info(ta.description, c.description)}
            {c.website_url && info(tc.website, <a href={c.website_url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">{c.website_url}</a>)}
            {c.cover_path && info(ta.cover, <img src={clubCoverUrl(c.cover_path)} alt={fmt(tc.coverAlt, { name: c.name })} className="mt-1 aspect-video w-full max-w-sm rounded-xl object-cover" />)}
            {c.slug && info(ta.publicPage, <a href={clubPublicPath(c.slug)} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">{clubPublicPath(c.slug)}</a>)}
            {info(ta.inRankings, c.members.length >= c.min_members && c.status === "active" ? fmt(ta.inYes, { n: c.members.length }) : fmt(ta.inNo, { n: c.members.length, min: c.min_members }))}
          </dl>
        </Section>

        <Section title={ta.score} sub={ta.scoreSub}>
          {c.scores.length === 0 ? <p className="text-sm text-muted-foreground">{ta.noScore}</p> : c.scores.map((s) => (
            <div key={s.discipline}>
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{ta.sport[s.discipline]}</p>
              <p className="mt-1 flex items-baseline gap-3"><span className="text-3xl font-semibold tabular-nums">{s.score != null ? thousands(s.score, lang) : "—"}</span><span className="text-sm text-muted-foreground">{s.rank != null ? fmt(ta.rankIn, { n: Number(s.rank) }) : ta.noScore}</span></p>
              <p className="mt-2 text-sm">{fmt(ta.best, { n: thousands(s.best, lang) })}</p>
              <p className="text-sm">{fmt(ta.finishes, { n: s.finishes, pts: c.finish_points, tot: s.finishes * c.finish_points })}</p>
            </div>
          ))}
        </Section>

        <Section title={ta.members} sub={fmt(ta.membersSub, { n: c.members.length, r: c.pending_requests })}>
          {c.members.length === 0 ? <p className="text-sm text-muted-foreground">{ta.noMembers}</p> : (
            <ul className="-my-2 divide-y">
              {c.members.map((m) => (
                <li key={m.user_id} className="flex items-center gap-3 py-2">
                  <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{m.username ?? "—"}{m.bib != null && <span className="ml-2 font-normal tabular-nums text-muted-foreground">#{m.bib}</span>}</span>
                    <span className="block text-xs text-muted-foreground">{tc.roles[m.role]} · {day(m.joined_at, lang)}</span></span>
                  <span className="shrink-0 text-sm tabular-nums">{[m.run, m.bike].filter((x) => x != null).join(" / ") || "—"}</span>
                  {m.role !== "captain" && <button type="button" onClick={() => open({ k: "captain", m })} className={actionCls}>{ta.makeCaptain}</button>}
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section title={ta.tools}>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => open({ k: "rename" })} className={btnOutline}>{ta.rename}</button>
            {/* The club says whether it has a logo, also when suspended or closed (docs/sql/48); before that script, the list of the active clubs. */}
            {clubHasLogo(c, logo) && <button type="button" onClick={() => open({ k: "logo" })} className={btnOutline}>{ta.removeLogo}</button>}
            {c.cover_path && <button type="button" onClick={() => open({ k: "cover" })} className={btnOutline}>{ta.removeCover}</button>}
            {c.status === "active" ? <button type="button" onClick={() => open({ k: "status", status: "hidden" })} className={btnOutline}>{ta.suspend}</button>
              : <button type="button" onClick={() => open({ k: "status", status: "active" })} className={btnOutline}>{ta.restore}</button>}
            {c.status !== "closed" && <button type="button" onClick={() => open({ k: "status", status: "closed" })} className={`${btnOutline} border-destructive text-destructive`}>{ta.close}</button>}
          </div>
          <p className="text-xs text-muted-foreground">{ta.toolsNote}</p>
        </Section>

        <Section title={ta.board} sub={fmt(ta.boardSub, { n: c.posts.length })} className="lg:col-span-2">
          {c.posts.length === 0 ? <p className="text-sm text-muted-foreground">{ta.noPosts}</p> : (
            <ul className="-my-3 divide-y">
              {c.posts.map((p) => (
                <li key={p.id} className="flex items-start gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">{[p.author ?? ta.anon, p.pinned && ta.postPinned, when(p.created_at, lang)].filter(Boolean).join(" · ")}
                      {p.hidden && <Badge>{ta.postHidden}</Badge>}{p.open_reports > 0 && <Badge tone="danger">{p.open_reports === 1 ? ta.reports1 : fmt(ta.reportsN, { n: p.open_reports })}</Badge>}</p>
                    <p className="mt-1 whitespace-pre-line break-words text-sm">{p.body}</p>
                  </div>
                  <button type="button" onClick={() => open({ k: "post", p })} className={`${actionCls} ${p.hidden ? "" : "text-destructive"}`}>{p.hidden ? ta.showPost : ta.hidePost}</button>
                </li>
              ))}
            </ul>
          )}
        </Section>

        {outings.data && (
          <Section title={t.outing.admin.title} sub={t.outing.admin.sub} className="lg:col-span-2">
            {outings.data.length === 0 ? <p className="text-sm text-muted-foreground">{t.outing.admin.none}</p> : (
              <ul className="-my-3 divide-y">
                {outings.data.map((o) => (
                  <li key={o.id} className="flex flex-wrap items-center gap-3 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium">{o.title}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">{[when(o.starts_at, lang), o.meeting_point, ta.sport[o.sport], o.created_by && fmt(t.outing.admin.by, { u: o.created_by })].filter(Boolean).join(" · ")}</p>
                    </div>
                    {o.status === "cancelled" && <Badge>{t.outing.admin.cancelled}</Badge>}
                    <span className="shrink-0 text-sm tabular-nums">{fmt(t.outing.admin.going, { n: o.going })}</span>
                  </li>
                ))}
              </ul>
            )}
          </Section>
        )}

        <Section title={ta.reports} className="lg:col-span-2">
          {c.reports.length === 0 ? <p className="text-sm text-muted-foreground">{ta.noReports}</p> : (
            <ul className="-my-3 divide-y">
              {c.reports.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{r.target_type === "club" ? ta.onClub : ta.onPost}{r.reason && ` · ${tc.reasons[r.reason]}`}</p>
                    {r.details && <p className="mt-0.5 break-words text-sm">{r.details}</p>}
                    <p className="mt-0.5 text-xs text-muted-foreground">{when(r.created_at, lang)} · {r.reporter ?? ta.anon}</p>
                  </div>
                  <Badge tone={r.status === "open" ? "warning" : r.status === "reviewed" ? "success" : "neutral"}>{reportStatus[r.status]}</Badge>
                  <div className="flex gap-1">
                    {r.status === "open" ? (
                      <>
                        <button type="button" disabled={review.isPending} onClick={() => { setErr(null); review.mutate({ id: r.id, status: "reviewed" }); }} className={actionCls}>{ta.review}</button>
                        <button type="button" disabled={review.isPending} onClick={() => { setErr(null); review.mutate({ id: r.id, status: "dismissed" }); }} className={`${actionCls} text-muted-foreground`}>{ta.dismiss}</button>
                      </>
                    ) : <button type="button" disabled={review.isPending} onClick={() => { setErr(null); review.mutate({ id: r.id, status: "open" }); }} className={`${actionCls} text-muted-foreground`}>{ta.reopen}</button>}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>

      <Sheet open={!!ask} onOpenChange={(o) => !o && setAsk(null)} title={title}>
        <form className="space-y-4 px-6 pb-4" onSubmit={(e) => { e.preventDefault(); if (ask && reasonOk && nameOk && !apply.isPending) { setErr(null); apply.mutate(ask); } }}>
          {ask?.k === "rename" && <FormField id="club-new-name" label={ta.newName}><Input id="club-new-name" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} /></FormField>}
          <FormField id="club-reason" label={ta.reason}><Textarea id="club-reason" value={reason} maxLength={300} placeholder={ta.reasonPh} onChange={(e) => setReason(e.target.value)} /></FormField>
          {err && <Notice tone="error">{err}</Notice>}
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" onClick={() => setAsk(null)} className={btnOutline}>{t.set.cancel}</button>
            <button type="submit" disabled={!reasonOk || !nameOk || apply.isPending} className={btnPrimary}>{!nameOk ? ta.nameNeed : !reasonOk ? ta.reasonNeed : ta.apply}</button>
          </div>
        </form>
      </Sheet>
    </>
  );
}
