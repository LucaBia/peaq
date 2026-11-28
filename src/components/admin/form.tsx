import type { InputHTMLAttributes, ReactNode, TextareaHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

/**
 * Form pieces for the admin pages (Figma page «Admin»): white cards with a title, labels above the fields,
 * 44 px controls. Kept apart from the athlete app's inset-label fields, which are made for a phone.
 */
export const fieldCls =
  "h-11 w-full rounded-xl border border-input bg-background px-3.5 text-sm outline-none transition-colors placeholder:text-muted-foreground focus:border-foreground disabled:opacity-60";

export function Section({ title, sub, children, className }: { title: string; sub?: string; children: ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-[14px] border bg-background", className)}>
      <header className="border-b px-5 py-4">
        <h2 className="text-base font-bold">{title}</h2>
        {sub && <p className="mt-0.5 text-sm text-muted-foreground">{sub}</p>}
      </header>
      <div className="space-y-4 p-5">{children}</div>
    </section>
  );
}

/** A label above its control; `note` marks the field (for example "optional"), `hint` explains it. */
export function FormField({ id, label, note, hint, children, className }: { id: string; label: string; note?: string; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 flex items-baseline justify-between gap-2 text-sm font-medium">
        {label}
        {note && <span className="text-xs font-normal text-muted-foreground">{note}</span>}
      </label>
      {children}
      {hint && <p className="mt-1.5 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function Input({ className, ...p }: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...p} className={cn(fieldCls, className)} />;
}

export function Textarea({ className, ...p }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...p} className={cn(fieldCls, "h-auto min-h-24 py-2.5 leading-relaxed", className)} />;
}

/** One choice out of a few, side by side. */
export function Choice<T extends string>({ label, value, onChange, options }: { label: string; value: T; onChange: (v: T) => void; options: { value: T; label: string }[] }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            "min-h-11 flex-1 rounded-xl border px-4 text-sm font-medium transition-colors",
            value === o.value ? "border-primary bg-[#ebf0ff] text-primary" : "bg-background hover:border-foreground",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** One choice out of a few, each with a line of explanation. */
export function ChoiceCards<T extends string>({ label, value, onChange, options }: { label: string; value: T; onChange: (v: T) => void; options: { value: T; label: string; sub: string }[] }) {
  return (
    <div role="radiogroup" aria-label={label} className="grid gap-2 sm:grid-cols-2">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn("rounded-xl border p-4 text-left transition-colors", value === o.value ? "border-primary bg-[#ebf0ff]" : "bg-background hover:border-foreground")}
        >
          <span className={cn("block text-sm font-semibold", value === o.value && "text-primary")}>{o.label}</span>
          <span className="mt-1 block text-xs text-muted-foreground">{o.sub}</span>
        </button>
      ))}
    </div>
  );
}

/** An on/off switch with its label on the left; the whole row is the target. */
export function Toggle({ id, checked, onChange, label, sub, disabled }: { id: string; checked: boolean; onChange: (v: boolean) => void; label: string; sub?: string; disabled?: boolean }) {
  return (
    <label htmlFor={id} className={cn("flex min-h-11 cursor-pointer items-center justify-between gap-4", disabled && "cursor-default opacity-60")}>
      <span className="min-w-0">
        <span className="block text-sm font-medium">{label}</span>
        {sub && <span className="mt-0.5 block text-xs text-muted-foreground">{sub}</span>}
      </span>
      <span className="relative inline-flex shrink-0">
        <input id={id} type="checkbox" role="switch" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
        <span className="h-7 w-12 rounded-full bg-input transition-colors peer-checked:bg-primary peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring" />
        <span className="absolute left-0.5 top-0.5 size-6 rounded-full bg-white shadow transition-transform peer-checked:translate-x-5" />
      </span>
    </label>
  );
}
