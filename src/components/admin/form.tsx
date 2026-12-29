import { cloneElement, isValidElement, type InputHTMLAttributes, type ReactElement, type ReactNode, type TextareaHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

/**
 * Form pieces for the admin pages (Figma page «Admin»): white cards with a title, labels above the fields,
 * 44 px controls. Kept apart from the athlete app's inset-label fields, which are made for a phone.
 */
export const fieldCls =
  "h-11 w-full rounded-xl border border-input bg-background px-3.5 text-sm outline-none transition-colors placeholder:text-muted-foreground focus:border-foreground disabled:opacity-60 aria-[invalid=true]:border-destructive";
/** The label above a field (Figma F2, rule «Etichetta»): 12 px, grey, upper case. */
export const labelAbove = "mb-1.5 flex items-baseline justify-between gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground";

export function Section({ title, sub, children, className }: { title: string; sub?: string; children: ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-2xl border bg-background", className)}>
      <header className="border-b px-5 py-4">
        <h2 className="text-lg font-normal">{title}</h2>
        {sub && <p className="mt-0.5 text-sm text-muted-foreground">{sub}</p>}
      </header>
      <div className="space-y-4 p-5">{children}</div>
    </section>
  );
}

/**
 * A label above its control; `note` marks the field (for example "optional"), `hint` explains it.
 * With `group` the children are a set of buttons, not one control: the label becomes plain text with that id, and the
 * set names itself with `aria-labelledby` (a `<label for>` would point to nothing).
 * The hint (or the error written in its place) has the id `${id}-hint`: a single field inside gets it in
 * `aria-describedby`, so a screen reader reads it with the field; a field wrapped in something else can point to it itself.
 */
export function FormField({ id, label, note, hint, children, className, group }: { id: string; label: string; note?: string; hint?: ReactNode; children: ReactNode; className?: string; group?: boolean }) {
  // The labels above the fields as in Figma F2 and in the rules (Etichetta: small, grey, upper case); the note keeps its case.
  const labelCls = labelAbove;
  const noteEl = note && <span className="font-normal normal-case tracking-normal">{note}</span>;
  const hintId = hint ? `${id}-hint` : undefined;
  const field = !group && hintId && isField(children)
    ? cloneElement(children, { "aria-describedby": [children.props["aria-describedby"], hintId].filter(Boolean).join(" ") })
    : children;
  return (
    <div className={className}>
      {group ? <p id={id} className={labelCls}>{label}{noteEl}</p> : <label htmlFor={id} className={labelCls}>{label}{noteEl}</label>}
      {field}
      {hint && <p id={hintId} className="mt-1.5 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

/** A lone input, textarea or select (ours or the browser's): the element that should carry `aria-describedby`. */
function isField(node: ReactNode): node is ReactElement<{ "aria-describedby"?: string }> {
  return isValidElement(node) && (node.type === Input || node.type === Textarea || node.type === "input" || node.type === "textarea" || node.type === "select");
}

export function Input({ className, ...p }: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...p} className={cn(fieldCls, className)} />;
}

export function Textarea({ className, ...p }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...p} className={cn(fieldCls, "h-auto min-h-24 py-2.5 leading-relaxed", className)} />;
}

/** One choice out of a few, side by side. `labelledBy` is the id of the text that names the set (a `FormField` with `group`). */
export function Choice<T extends string>({ labelledBy, value, onChange, options }: { labelledBy: string; value: T; onChange: (v: T) => void; options: { value: T; label: string }[] }) {
  return (
    <div role="group" aria-labelledby={labelledBy} className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            "min-h-11 flex-1 rounded-xl border px-4 text-sm font-medium transition-colors",
            value === o.value ? "border-primary bg-primary-soft text-primary" : "bg-background hover:border-foreground",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/**
 * One choice out of a few, each with a line of explanation. Pressed buttons in a group, like `Choice`: a real
 * radiogroup would also need arrow keys and a roving tabindex, which these don't have.
 */
export function ChoiceCards<T extends string>({ labelledBy, value, onChange, options }: { labelledBy: string; value: T; onChange: (v: T) => void; options: { value: T; label: string; sub: string }[] }) {
  return (
    <div role="group" aria-labelledby={labelledBy} className="grid gap-2 sm:grid-cols-2">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn("rounded-xl border p-4 text-left transition-colors", value === o.value ? "border-primary bg-primary-soft" : "bg-background hover:border-foreground")}
        >
          <span className={cn("block text-sm font-semibold", value === o.value && "text-primary")}>{o.label}</span>
          {/* On the pale blue of the chosen card the usual grey stops at 4.3:1: a darker grey there. */}
          <span className={cn("mt-1 block text-xs", value === o.value ? "text-muted-strong" : "text-muted-foreground")}>{o.sub}</span>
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
