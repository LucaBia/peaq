import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { sameName } from "@/lib/admin/overview";
import { useAppLang } from "@/lib/app/i18n";
import { cn } from "@/lib/utils";
import { btnOutline, btnPrimary } from "./extra";
import { fieldCls } from "./form";

/**
 * "Are you sure?" inside the page. The browser's own `confirm()` is not shown by embedded browsers and web views
 * (it just answers "no"), so the buttons that used it looked dead there. `askConfirm` opens the dialog drawn by
 * `ConfirmHost` (mounted once in `AdminFrame`) and resolves with the answer.
 */
/** A step more for what can't be undone: the admin writes a name (`value`) before the confirm button turns on. */
type Typed = { label: string; value: string; missing: string };
type Options = { danger?: boolean; yes?: string; no?: string; typed?: Typed | undefined };
type Pending = Options & { text: string; danger: boolean; resolve: (ok: boolean) => void };
let pending: Pending | null = null;
const listeners = new Set<() => void>();
const set = (p: Pending | null) => { pending = p; listeners.forEach((l) => l()); };

/**
 * Asks the admin to confirm. `danger` paints the confirm button red (delete, remove, cancel); `yes` and `no` name the
 * two buttons when «Conferma» and «Annulla» would be unclear; with `typed` the confirm button stays off (and says
 * what is missing) until the admin has written that name. A second question while one is open answers the first with "no".
 */
export function askConfirm(text: string, { danger = false, ...rest }: Options = {}): Promise<boolean> {
  pending?.resolve(false);
  return new Promise((resolve) => set({ ...rest, text, danger, resolve }));
}

export function ConfirmHost() {
  const { t } = useAppLang();
  const p = useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, () => pending, () => null);
  const box = useRef<HTMLDivElement>(null);
  const yes = useRef<HTMLButtonElement>(null);
  const no = useRef<HTMLButtonElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const [typed, setTyped] = useState("");
  // Every question starts with an empty field.
  useEffect(() => { setTyped(""); }, [p]);
  const ready = !p?.typed || sameName(typed, p.typed.value);
  const answer = (ok: boolean) => { p?.resolve(ok); set(null); };
  useEffect(() => {
    if (!p) return;
    // Focus goes back where it was once the dialog closes. On a destructive question it starts on «Annulla», so a
    // stray Enter doesn't delete anything (on the field to write in, when there is one); Tab stays inside the dialog.
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    (p.typed ? field : p.danger ? no : yes).current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { p.resolve(false); set(null); }
      else if (e.key === "Tab") {
        e.preventDefault();
        const stops = Array.from(box.current?.querySelectorAll<HTMLElement>("input, button:not([disabled])") ?? []);
        const i = stops.indexOf(document.activeElement as HTMLElement);
        stops[(i + (e.shiftKey ? stops.length - 1 : 1)) % stops.length]?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("keydown", onKey); if (before?.isConnected) before.focus(); };
  }, [p]);
  if (!p) return null;
  return (
    <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/40 p-4 animate-in fade-in duration-150 sm:items-center" onClick={() => answer(false)}>
      <div ref={box} role="alertdialog" aria-modal="true" aria-labelledby="admin-confirm-text" onClick={(e) => e.stopPropagation()}
        className="max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto rounded-3xl bg-background p-6 shadow-[0_24px_60px_-20px_rgb(0_0_0/0.45)] animate-in zoom-in-95 duration-150">
        <p id="admin-confirm-text" className="whitespace-pre-line text-base leading-relaxed">{p.text}</p>
        {p.typed && (
          <div className="mt-5">
            <label htmlFor="admin-confirm-typed" className="mb-1.5 block text-sm font-medium">{p.typed.label}</label>
            <input ref={field} id="admin-confirm-typed" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" autoCapitalize="off" spellCheck={false}
              onKeyDown={(e) => { if (e.key === "Enter" && ready) answer(true); }} className={fieldCls} />
          </div>
        )}
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <button ref={no} type="button" onClick={() => answer(false)} className={btnOutline}>{p.no ?? t.set.cancel}</button>
          <button ref={yes} type="button" disabled={!ready} onClick={() => answer(true)} className={cn(btnPrimary, p.danger && "bg-destructive text-white")}>
            {ready ? p.yes ?? t.admin.confirm : p.typed!.missing}
          </button>
        </div>
      </div>
    </div>
  );
}
