import { useId, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Camera } from "lucide-react";
import type { AdminEvent } from "@/lib/admin/extra";
import { fmt, useAppLang } from "@/lib/app/i18n";
import { isPhotoFile, parseBibs, photosService, type PhotoWithUrl } from "@/lib/app/photos";
import { Notice } from "@/components/app/ui";
import { askConfirm } from "./confirm";
import { btnOutline, btnPrimary, Card } from "./extra";
import { EmptyState, Spinner } from "./ui";

const KEY = ["admin", "race-photos"] as const;

/**
 * La scheda «Foto» di una gara (docs/sql/42): carica più foto JPG o WebP (ridotte a 2000 px nel browser), scrive a mano
 * i pettorali che si vedono in ognuna e le cancella. Un pettorale di chi non ha dato il consenso alle foto, o che non è
 * di nessuno, il database lo toglie e qui lo si dice.
 */
export function EventPhotos({ event }: { event: AdminEvent }) {
  const { t } = useAppLang();
  const ta = t.res.photos.admin;
  const qc = useQueryClient();
  const list = useQuery({ queryKey: [...KEY, event.id], queryFn: () => photosService.listWithUrls(event.id), retry: false });
  const refresh = () => qc.invalidateQueries({ queryKey: KEY });
  const photos = list.data ?? [];
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[1fr_1.4fr]">
      <div>
        <Upload eventId={event.id} onDone={refresh} />
        <p className="mt-4 max-w-xl text-xs text-muted-foreground">{ta.consentNote}</p>
      </div>
      <Card title={ta.title} sub={photos.length === 1 ? ta.count1 : fmt(ta.count, { n: photos.length })}>
        {list.isError && !list.data ? <div className="p-5"><Notice tone="error">{ta.notReady}</Notice></div>
          : list.isLoading ? <Spinner />
          : photos.length === 0 ? <EmptyState icon={<Camera className="size-8" aria-hidden />}>{ta.empty}</EmptyState>
          : <ul className="divide-y">{photos.map((p, i) => <li key={p.id} className="px-5 py-4"><PhotoRow photo={p} index={i + 1} onChange={refresh} /></li>)}</ul>}
      </Card>
    </div>
  );
}

function Upload({ eventId, onDone }: { eventId: string; onDone: () => void }) {
  const { t } = useAppLang();
  const ta = t.res.photos.admin;
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<{ done: number; n: number } | null>(null);
  const [problems, setProblems] = useState<string[]>([]);
  const [ok, setOk] = useState(0);

  async function send(files: File[]) {
    setProblems([]); setOk(0);
    const bad: string[] = [];
    const good = files.filter((f) => (isPhotoFile(f) ? true : (bad.push(fmt(ta.badType, { name: f.name })), false)));
    let done = 0, saved = 0;
    setBusy({ done: 0, n: good.length });
    // One at a time: a phone or a slow line must not send fifty photos together.
    for (const f of good) {
      try { await photosService.upload(eventId, f); saved++; }
      catch (e) { bad.push(fmt((e as Error).message === "too_big" ? ta.tooBig : ta.failed, { name: f.name })); }
      setBusy({ done: ++done, n: good.length });
    }
    setBusy(null); setProblems(bad); setOk(saved);
    if (input.current) input.current.value = "";
    if (saved > 0) onDone();
  }

  return (
    <section className="rounded-[14px] border bg-background p-5">
      <h2 className="text-lg font-normal">{ta.title}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{ta.intro}</p>
      <input ref={input} type="file" accept="image/jpeg,image/webp" multiple hidden onChange={(e) => { const f = Array.from(e.target.files ?? []); if (f.length) void send(f); }} />
      <div className="mt-4">
        <button type="button" disabled={!!busy} onClick={() => input.current?.click()} className={btnPrimary}>
          {busy ? fmt(ta.uploading, { done: busy.done, n: busy.n }) : ta.pick}
        </button>
      </div>
      <div role="status" className="mt-3 text-sm text-[#166534]">{ok > 0 ? (ok === 1 ? ta.uploaded1 : fmt(ta.uploaded, { n: ok })) : ""}</div>
      {problems.length > 0 && <div className="mt-2 space-y-2">{problems.map((p) => <Notice key={p} tone="error">{p}</Notice>)}</div>}
    </section>
  );
}

function PhotoRow({ photo, index, onChange }: { photo: PhotoWithUrl; index: number; onChange: () => void }) {
  const { t } = useAppLang();
  const ta = t.res.photos.admin;
  const id = useId();
  const [text, setText] = useState((photo.bibs ?? []).join(", "));
  const [note, setNote] = useState<{ tone: "success" | "error"; lines: string[] } | null>(null);
  const tag = useMutation({
    mutationFn: () => photosService.tag(photo.id, parseBibs(text)),
    onSuccess: (r) => {
      const lines = [ta.saved];
      if (r.no_consent.length) lines.push(fmt(ta.noConsent, { list: r.no_consent.join(", ") }));
      if (r.unknown.length) lines.push(fmt(ta.unknown, { list: r.unknown.join(", ") }));
      setText(r.saved.join(", "));
      setNote({ tone: "success", lines });
      onChange();
    },
    onError: () => setNote({ tone: "error", lines: [ta.error] }),
  });
  const del = useMutation({
    mutationFn: () => photosService.remove(photo.id),
    onSuccess: onChange,
    onError: () => setNote({ tone: "error", lines: [ta.error] }),
  });
  return (
    <div className="flex flex-col gap-3 sm:flex-row">
      {photo.url
        ? <img src={photo.url} alt={fmt(ta.photoAlt, { n: index })} loading="lazy" className="aspect-[4/3] w-full shrink-0 rounded-lg bg-muted object-cover sm:w-40" />
        : <div role="img" aria-label={fmt(ta.photoAlt, { n: index })} className="aspect-[4/3] w-full shrink-0 rounded-lg bg-muted sm:w-40" />}
      <div className="min-w-0 flex-1">
        <label htmlFor={id} className="text-sm font-medium">{ta.bibsLabel}</label>
        <input id={id} value={text} onChange={(e) => { setText(e.target.value); setNote(null); }} inputMode="numeric" aria-describedby={`${id}-h`}
          className="mt-1 block min-h-11 w-full rounded-xl border bg-muted/50 px-3 text-sm outline-none focus:border-foreground" />
        <p id={`${id}-h`} className="mt-1 text-xs text-muted-foreground">{ta.bibsHint}</p>
        {note && <div role="status" className="mt-2 space-y-1">{note.lines.map((l) => <p key={l} className={note.tone === "error" ? "text-sm text-destructive" : "text-sm"}>{l}</p>)}</div>}
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" disabled={tag.isPending} onClick={() => { setNote(null); tag.mutate(); }} className={btnPrimary}>{tag.isPending ? ta.saving : ta.save}</button>
          <button type="button" disabled={del.isPending} onClick={async () => { if (await askConfirm(ta.delConfirm, { danger: true })) del.mutate(); }} className={btnOutline}>{ta.del}</button>
        </div>
      </div>
    </div>
  );
}
