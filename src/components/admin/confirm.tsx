import { useEffect, useRef, useSyncExternalStore } from "react";
import { useAppLang } from "@/lib/app/i18n";
import { cn } from "@/lib/utils";
import { btnOutline, btnPrimary } from "./extra";

/**
 * "Are you sure?" inside the page. The browser's own `confirm()` is not shown by embedded browsers and web views
 * (it just answers "no"), so the buttons that used it looked dead there. `askConfirm` opens the dialog drawn by
 * `ConfirmHost` (mounted once in `AdminFrame`) and resolves with the answer.
 */
type Pending = { text: string; danger: boolean; resolve: (ok: boolean) => void };
let pending: Pending | null = null;
const listeners = new Set<() => void>();
const set = (p: Pending | null) => { pending = p; listeners.forEach((l) => l()); };

/** Asks the admin to confirm. `danger` paints the confirm button red (delete, remove, cancel). A second question while one is open answers the first with "no". */
export function askConfirm(text: string, { danger = false }: { danger?: boolean } = {}): Promise<boolean> {
  pending?.resolve(false);
  return new Promise((resolve) => set({ text, danger, resolve }));
}

export function ConfirmHost() {
  const { t } = useAppLang();
  const p = useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, () => pending, () => null);
  const yes = useRef<HTMLButtonElement>(null);
  const no = useRef<HTMLButtonElement>(null);
  const answer = (ok: boolean) => { p?.resolve(ok); set(null); };
  useEffect(() => {
    if (!p) return;
    // Focus goes back where it was once the dialog closes. On a destructive question it starts on «Annulla», so a
    // stray Enter doesn't delete anything; Tab stays between the two buttons.
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    (p.danger ? no : yes).current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { p.resolve(false); set(null); }
      else if (e.key === "Tab") { e.preventDefault(); (document.activeElement === yes.current ? no : yes).current?.focus(); }
    };
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("keydown", onKey); if (before?.isConnected) before.focus(); };
  }, [p]);
  if (!p) return null;
  return (
    <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/40 p-4 animate-in fade-in duration-150 sm:items-center" onClick={() => answer(false)}>
      <div role="alertdialog" aria-modal="true" aria-labelledby="admin-confirm-text" onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-3xl bg-background p-6 shadow-[0_24px_60px_-20px_rgb(0_0_0/0.45)] animate-in zoom-in-95 duration-150">
        <p id="admin-confirm-text" className="whitespace-pre-line text-base leading-relaxed">{p.text}</p>
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <button ref={no} type="button" onClick={() => answer(false)} className={btnOutline}>{t.set.cancel}</button>
          <button ref={yes} type="button" onClick={() => answer(true)} className={cn(btnPrimary, p.danger && "bg-destructive text-white")}>{t.admin.confirm}</button>
        </div>
      </div>
    </div>
  );
}
