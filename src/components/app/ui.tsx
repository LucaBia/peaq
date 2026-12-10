import { createContext, forwardRef, useContext, useId, useState, type AnchorHTMLAttributes, type ButtonHTMLAttributes, type HTMLAttributes, type InputHTMLAttributes, type KeyboardEvent, type ReactNode } from "react";
import { createLink, Link } from "@tanstack/react-router";
import { Drawer } from "vaul";
import { Check, ChevronDown, ChevronLeft, Eye, EyeOff, Loader2, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAppLang } from "@/lib/app/i18n";
import { LEAGUES } from "@/lib/app/rating";

/*
 * The common pieces of the athlete app. The measures come from the rules of src/styles.css (table at its top); the
 * classes below put them together once, so that a page does not rebuild a title, a card or a row by hand:
 *   focusCls · labelCls · pageTitleCls · sectionTitleCls · iconBtnCls · roundBtnCls · chipCls · linkCls
 *   cardCls · bigCardCls · listCls · rowCls · mainButtonCls · <Tag> · <EmptyState> · <Loading> · <Notice>
 *   <BackHeader> · backHeaderCls · <TabHeader> · pageHeadCls · pageCls
 */

/** Focus ring of what can be pressed. */
export const focusCls = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
/** Upper-case label, 11 px: above a block, a state, a column («Etichetta» of Figma). The colour is added where it is used. */
export const labelCls = "text-label font-semibold uppercase tracking-label";
/** Title of a page: 28 Regular («Titolo pagina» of Figma). */
export const pageTitleCls = "text-page-title font-normal tracking-tight";
/** Title of a section inside a page: 22 Medium («Titolo sezione» of Figma). */
export const sectionTitleCls = "text-section-title font-semibold tracking-tight";
/** Round 44 px button with only an icon, no border: back arrow, close. */
export const iconBtnCls = "flex size-tap shrink-0 items-center justify-center rounded-full hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring";
/** Round 44 px button with a border: the «…» menu, the view switches. */
export const roundBtnCls = cn("flex size-tap shrink-0 items-center justify-center rounded-full border bg-background transition-colors hover:bg-muted", focusCls);
/** Filter chip (leagues, groups): a 44 px pill with a border; the chosen one adds its own colours. */
export const chipCls = cn("min-h-tap shrink-0 rounded-full border px-4 text-body-sm font-medium transition-colors", focusCls);
/** Blue text link inside a page, 44 px high. */
export const linkCls = cn("inline-flex min-h-tap items-center gap-1 text-body-sm font-medium text-primary underline-offset-4 hover:underline", focusCls);
/** Card: 24 px corners, thin border. The padding is added where it is used (p-5 for text, p-4 for rows). */
export const cardCls = "rounded-card border";
/** Big card: 28 px corners, 1.5 px border (numbers of the Profile, result of a race, documents, choices of the sign-up). */
export const bigCardCls = "rounded-sheet border-[1.5px]";
/** A list in a card: rows divided by a line. */
export const listCls = "divide-y overflow-hidden rounded-card border";
/** Row of a list that can be pressed (settings, menus): 56 px, name on the left, arrow or value on the right. */
export const rowCls = "flex min-h-row items-center justify-between gap-3 px-5 text-card-title hover:bg-muted/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring";
/** The box around the header of a page opened from a tab bar (title, switches, filters). */
export const pageHeadCls = "pt-safe bg-background px-page pb-3";
/** The content of a page under its header: the page gutter, 16 px between the cards. */
export const pageCls = "space-y-4 px-page pb-8 pt-2";

/** True inside AppFrame: lets portalled sheets take the athlete look, while sheets opened from the admin panel keep theirs. */
/** True inside the athlete app and the admin shell: Figma look (Kanit, blue, pill buttons) for sheets, fields and buttons. */
export const AthleteTheme = createContext(false);

/** Mobile-sized app frame. Centered card on desktop, fullscreen on phones. */
export function AppFrame({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-secondary sm:flex sm:items-center sm:justify-center sm:py-8 theme-app theme-athlete">
      <div className="theme-app theme-athlete relative mx-auto flex min-h-dvh w-full max-w-[430px] flex-col bg-background sm:min-h-[min(860px,calc(100dvh-4rem))] sm:overflow-hidden sm:rounded-sheet sm:border sm:shadow-xl">
        <AthleteTheme.Provider value>{children}</AthleteTheme.Provider>
      </div>
    </div>
  );
}

export function LangSwitch() {
  const { lang, setLang, t } = useAppLang();
  return (
    <div role="group" aria-label={t.common.language} className="flex rounded-full border p-0.5 text-note font-medium">
      {(["it", "en"] as const).map((l) => (
        <button key={l} type="button" lang={l} aria-label={l === "it" ? "IT, italiano" : "EN, English"} onClick={() => setLang(l)} aria-pressed={lang === l}
          className={cn("relative min-h-8 min-w-tap rounded-full px-3 uppercase transition-colors before:absolute before:inset-x-0 before:-inset-y-1.5 before:content-[''] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring", lang === l ? "bg-primary text-primary-foreground" : "text-muted-foreground")}>{l}</button>
      ))}
    </div>
  );
}

export function TopBar({ onBack, backTo, right, children }: { onBack?: (() => void) | undefined; backTo?: string | undefined; right?: ReactNode; children?: ReactNode }) {
  const { t } = useAppLang();
  const cls = cn(iconBtnCls, "-ml-2");
  return (
    <header className="pt-safe sticky top-0 z-20 bg-background/95 px-page pb-2 backdrop-blur">
      <div className="flex h-tap items-center justify-between gap-3">
        <div className="w-11">
          {onBack ? <button type="button" onClick={onBack} aria-label={t.common.back} className={cls}><ChevronLeft className="size-6" /></button>
            : backTo ? <Link to={backTo} aria-label={t.common.back} className={cls}><ChevronLeft className="size-6" /></Link> : null}
        </div>
        <div className="flex-1">{children}</div>
        <div className="flex min-w-tap justify-end">{right}</div>
      </div>
    </header>
  );
}

export function Progress({ step, total }: { step: number; total: number }) {
  const { t } = useAppLang();
  return (
    <div role="progressbar" aria-valuemin={1} aria-valuemax={total} aria-valuenow={step} aria-label={t.ob.step.replace("{n}", String(step)).replace("{t}", String(total))} className="h-1 overflow-hidden rounded-full bg-border">
      <div className="h-1 rounded-full bg-foreground transition-all duration-300" style={{ width: `${(step / total) * 100}%` }} />
    </div>
  );
}

/** The six league colours as small bars: the mark above the titles of the welcome and account screens (Figma A3–A7). */
export function LeagueBars({ className }: { className?: string }) {
  return <div className={cn("flex gap-1", className)} aria-hidden>{LEAGUES.map((l) => <span key={l} className="h-1.5 w-7 rounded-full" style={{ background: `var(--league-${l})` }} />)}</div>;
}

export function Title({ children, sub, className, bars }: { children: ReactNode; sub?: ReactNode; className?: string; bars?: boolean }) {
  return (
    <div className={cn("mb-7", className)}>
      {bars && <LeagueBars className="mb-4" />}
      <h1 className="whitespace-pre-line text-[clamp(2rem,9.2vw,2.5rem)] font-bold leading-[1.12] tracking-tight">{children}</h1>
      {sub && <p className="mt-2 text-body text-muted-foreground">{sub}</p>}
    </div>
  );
}

export function Body({ children, className }: { children: ReactNode; className?: string }) {
  return <main className={cn("flex-1 px-sheet pb-6 pt-4 animate-in fade-in slide-in-from-right-4 duration-300", className)}>{children}</main>;
}

/** Bottom action area that stays reachable above the keyboard. */
export function BottomBar({ children }: { children: ReactNode }) {
  return <div className="pb-safe sticky bottom-0 z-20 mt-auto space-y-2 bg-background/95 px-sheet pt-3 backdrop-blur">{children}</div>;
}

type ButtonVariant = "primary" | "ghost" | "outline";
/**
 * The look of PrimaryButton and ButtonLink: pill buttons and blue text links only in the athlete app (Figma), the admin
 * panel keeps its own look. 64 px high with the text at 20 (Figma; it grows rather than cut a long disabled message; the ghost one is 48 and 16), focus visible.
 */
const buttonCls = (athlete: boolean, variant: ButtonVariant, link = false) =>
  cn("flex w-full items-center justify-center gap-2 font-semibold transition-all active:scale-[0.98] disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
    athlete ? "min-h-cta rounded-full px-6 py-2 text-lead leading-tight text-balance" : "h-row rounded-box text-body",
    variant === "primary" && cn("bg-primary text-primary-foreground", athlete ? "disabled:bg-disabled disabled:text-muted-strong" : "disabled:bg-muted disabled:text-muted-foreground"),
    variant === "outline" && (athlete ? "border-[1.5px] border-foreground bg-background disabled:border-border disabled:text-muted-strong" : "border bg-background disabled:opacity-50"),
    variant === "ghost" && (athlete ? cn("min-h-button text-body font-medium text-primary disabled:text-muted-foreground", link ? "hover:underline" : "enabled:hover:underline") : "h-button text-muted-foreground hover:text-foreground disabled:opacity-50"));

/**
 * The look of the main button of the athlete app for what is neither a PrimaryButton nor a router link: a link to
 * another site (payment, download), a button that is always off and says why. 64 px, text at 20, like the others.
 */
export const mainButtonCls = (variant: ButtonVariant = "primary") => buttonCls(true, variant, true);

export const PrimaryButton = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { loading?: boolean; variant?: ButtonVariant }>(
  ({ loading, disabled, children, className, variant = "primary", ...p }, ref) => {
    const athlete = useContext(AthleteTheme);
    return (
      <button ref={ref} disabled={disabled || loading} aria-busy={loading} className={cn(buttonCls(athlete, variant), className)} {...p}>
        {loading && <Loader2 className="size-5 animate-spin" />}{children}
      </button>
    );
  },
);
PrimaryButton.displayName = "PrimaryButton";

const ButtonAnchor = forwardRef<HTMLAnchorElement, AnchorHTMLAttributes<HTMLAnchorElement> & { variant?: ButtonVariant }>(
  ({ variant = "primary", className, ...p }, ref) => {
    const athlete = useContext(AthleteTheme);
    return <a ref={ref} className={cn(buttonCls(athlete, variant, true), className)} {...p} />;
  },
);
ButtonAnchor.displayName = "ButtonAnchor";

/**
 * A link that looks like PrimaryButton (same variants: primary, outline, ghost), for a «button» that only opens another
 * page: `<ButtonLink to="/app/events">Trova una gara</ButtonLink>`. It takes the place of
 * `<Link><PrimaryButton tabIndex={-1}>…</PrimaryButton></Link>`, a button inside a link: not valid HTML, and screen
 * readers found two things to press. Same props as the router's Link (to, params, search…).
 */
export const ButtonLink = createLink(ButtonAnchor);

/** True inside a Field with the label in the box: its inputs are taller and leave room for the label. */
const FieldInset = createContext(false);
/** The id of the Field and of the text under it (error, else hint): its input points to it with aria-describedby. */
const FieldDesc = createContext<{ id: string; desc?: string | undefined } | null>(null);
const useDescribedBy = (id: string | undefined, invalid?: boolean) => {
  const f = useContext(FieldDesc);
  return f && id && f.id === id ? f.desc : invalid ? `${id}-err` : undefined;
};

/**
 * A form field. In the athlete app the label sits inside the box, small and upper-case, as in Figma. `labelAbove` keeps
 * it above, as it always is outside the athlete app (admin panel), where a field can hold a textarea or several buttons.
 */
export function Field({ label, error, hint, status, children, id, labelAbove }: { label: string; error?: string | null; hint?: ReactNode; status?: ReactNode; children: ReactNode; id: string; labelAbove?: boolean }) {
  const athlete = useContext(AthleteTheme);
  const desc = { id, desc: error ? `${id}-err` : hint ? `${id}-hint` : undefined };
  const live = <span aria-live="polite">{status}</span>;
  if (labelAbove || !athlete) return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between"><label id={`${id}-label`} htmlFor={id} className="text-body-sm font-medium">{label}</label>{live}</div>
      <FieldDesc.Provider value={desc}>{children}</FieldDesc.Provider>
      {error ? <p id={`${id}-err`} role="alert" className="text-body-sm text-destructive">{error}</p> : hint ? <p id={`${id}-hint`} className="text-body-sm text-muted-foreground">{hint}</p> : null}
    </div>
  );
  return (
    <div className="space-y-2">
      <div className="relative">
        <div className="pointer-events-none absolute inset-x-5 top-3 z-10 flex items-center justify-between gap-3 leading-none">
          <label id={`${id}-label`} htmlFor={id} className={cn("text-label font-medium uppercase tracking-label", error ? "text-destructive" : "text-muted-foreground")}>{label}</label>{live}
        </div>
        <FieldDesc.Provider value={desc}><FieldInset.Provider value>{children}</FieldInset.Provider></FieldDesc.Provider>
      </div>
      {error ? <p id={`${id}-err`} role="alert" className="px-1 text-body-sm text-destructive">{error}</p> : hint ? <p id={`${id}-hint`} className="px-1 text-body-sm text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

export const inputCls = (invalid?: boolean, ok?: boolean, inset?: boolean) =>
  cn("w-full border bg-background outline-none transition-colors placeholder:text-muted-foreground focus:border-foreground",
    inset ? "h-[4.5rem] rounded-card border-[1.5px] px-5 pb-2 pt-7 text-card-title" : "h-row rounded-box px-4 text-body",
    invalid && "border-destructive focus:border-destructive", ok && "border-success focus:border-success");

export const TextInput = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean; ok?: boolean }>(
  ({ invalid, ok, className, ...p }, ref) => {
    const inset = useContext(FieldInset);
    const describedBy = useDescribedBy(p.id, invalid);
    return <input ref={ref} aria-invalid={invalid || undefined} aria-describedby={describedBy} className={cn(inputCls(invalid, ok, inset), className)} {...p} />;
  },
);
TextInput.displayName = "TextInput";

/**
 * Password field with «Mostra» / «Nascondi» written on the right, in blue, as in Figma A4 and A6 (the eye icon only
 * outside the Figma look). Its name says what it does («Mostra password»), so it has no aria-pressed: the name changes.
 */
export function PasswordInput(p: InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }) {
  const [show, setShow] = useState(false);
  const { t } = useAppLang();
  const athlete = useContext(AthleteTheme);
  return (
    <div className="relative">
      <TextInput {...p} type={show ? "text" : "password"} className={athlete ? "pr-28" : "pr-14"} />
      <button type="button" onClick={() => setShow(!show)} aria-label={show ? t.auth.hide : t.auth.show}
        className={cn("absolute top-1/2 flex min-h-tap min-w-tap -translate-y-1/2 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-ring",
          athlete ? "right-3 px-2 text-body-sm font-normal text-primary hover:underline" : "right-2 size-12 text-muted-foreground hover:text-foreground")}>
        {athlete ? (show ? t.common.hide : t.common.show) : show ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
      </button>
    </div>
  );
}

/**
 * A field that opens a list in a Sheet. Inside its Field, the name read aloud is the label and then the value
 * («Città, Padova»): a button named by its <label> alone would hide what was chosen.
 */
export function SelectButton({ id, value, placeholder, onClick, invalid }: { id: string; value?: ReactNode; placeholder: string; onClick: () => void; invalid?: boolean }) {
  const inset = useContext(FieldInset);
  const describedBy = useDescribedBy(id);
  const inField = useContext(FieldDesc)?.id === id;
  return (
    <button id={id} type="button" onClick={onClick} aria-haspopup="dialog" aria-labelledby={inField ? `${id}-label ${id}-value` : undefined} aria-describedby={describedBy}
      className={cn(inputCls(invalid, false, inset), "flex items-center justify-between text-left")}>
      <span id={`${id}-value`} className={cn("truncate", !value && "text-muted-foreground")}>{value || placeholder}</span>
      <ChevronDown className={cn("size-5 shrink-0 text-muted-foreground", inset && "-mt-4")} />
    </button>
  );
}

/** The id of the title of the Sheet around: the lists inside it take it as their name. */
const SheetTitle = createContext<string | undefined>(undefined);

/**
 * Native-style bottom sheet: a dialog named by its title that keeps the focus inside, closes with Esc and gives the
 * focus back to what opened it (Radix Dialog, under vaul). No description: it would only repeat the title aloud.
 */
export function Sheet({ open, onOpenChange, title, children }: { open: boolean; onOpenChange: (o: boolean) => void; title: string; children: ReactNode }) {
  const athlete = useContext(AthleteTheme);
  const { t } = useAppLang();
  const titleId = useId();
  return (
    <Drawer.Root open={open} onOpenChange={onOpenChange} repositionInputs={false}>
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-50 bg-foreground/40" />
        <Drawer.Content aria-describedby={undefined} className={cn("theme-app fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[85dvh] max-w-[430px] flex-col rounded-t-sheet bg-background outline-none", athlete && "theme-athlete")}>
          <div className="mx-auto mt-3 h-1.5 w-10 rounded-full bg-border" aria-hidden />
          <div className="flex items-center justify-between gap-2 pb-1 pl-sheet pr-3 pt-2">
            <Drawer.Title className="text-section-title font-semibold"><span id={titleId}>{title}</span></Drawer.Title>
            <Drawer.Close aria-label={t.common.close} className="flex size-tap shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"><X className="size-5" /></Drawer.Close>
          </div>
          <SheetTitle.Provider value={titleId}><div className="pb-safe flex-1 overflow-y-auto">{children}</div></SheetTitle.Provider>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}

/**
 * The choices of a Sheet (gender, city…), as a listbox: one stop for Tab (the chosen option, else the first), then the
 * arrows, Home and End move between the options; Enter or Space chooses.
 */
export function OptionList<V extends string>({ options, value, onSelect }: { options: { value: V; label: ReactNode; sub?: ReactNode }[]; value?: V | null | undefined; onSelect: (v: V) => void }) {
  const { t } = useAppLang();
  const sheetTitle = useContext(SheetTitle);
  if (!options.length) return <p role="status" className="px-sheet py-8 text-center text-muted-foreground">{t.common.noResults}</p>;
  const tabStop = Math.max(0, options.findIndex((o) => o.value === value));
  const move = (e: KeyboardEvent<HTMLUListElement>) => {
    const items = [...e.currentTarget.querySelectorAll<HTMLButtonElement>("[role=option]")];
    const i = items.indexOf(document.activeElement as HTMLButtonElement);
    const to = e.key === "ArrowDown" ? i + 1 : e.key === "ArrowUp" ? i - 1 : e.key === "Home" ? 0 : e.key === "End" ? items.length - 1 : null;
    if (to === null) return;
    e.preventDefault();
    items[Math.min(items.length - 1, Math.max(0, to))]?.focus();
  };
  return (
    <ul role="listbox" aria-labelledby={sheetTitle} onKeyDown={move} className="px-2">
      {options.map((o, i) => (
        <li key={o.value} role="none">
          <button type="button" role="option" aria-selected={value === o.value} tabIndex={i === tabStop ? 0 : -1} onClick={() => onSelect(o.value)}
            className="flex min-h-row w-full items-center justify-between gap-3 rounded-box px-4 py-2 text-left hover:bg-muted">
            <span><span className="block text-body">{o.label}</span>{o.sub && <span className="block text-body-sm text-muted-foreground">{o.sub}</span>}</span>
            {value === o.value && <Check className="size-5" aria-hidden />}
          </button>
        </li>
      ))}
    </ul>
  );
}

export function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <div className="sticky top-0 bg-background px-sheet pb-3">
      <div className="relative">
        <Search className="absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <input autoFocus value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder}
          className="h-button w-full rounded-box bg-muted pl-12 pr-4 text-body outline-none focus:ring-2 focus:ring-ring" />
      </div>
    </div>
  );
}

/**
 * Check box as in Figma (C3, A9c): 20 × 20, blue when ticked, text 14 px black. Empty, its border is the controls' grey
 * (--control, 3.2:1) instead of Figma's #B0B0B8 (2.2:1, too light for a control). The box can be touched in a 44 × 44
 * area around it (the whole text is touchable too) without changing the layout.
 */
export function Checkbox({ checked, onChange, children, id }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode; id: string }) {
  return (
    <label htmlFor={id} className="flex cursor-pointer items-start gap-3 text-body-sm text-foreground">
      <input id={id} type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
      <span aria-hidden className={cn("relative flex size-5 shrink-0 items-center justify-center rounded-mark border-[1.5px] transition-colors before:absolute before:-inset-3 before:content-[''] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring",
        checked ? "border-primary bg-primary text-primary-foreground" : "border-control bg-background")}>
        {checked && <Check className="size-3.5" strokeWidth={3} />}
      </span>
      <span>{children}</span>
    </label>
  );
}

/**
 * While a page or a block is being read: the spinner and, for screen readers, «Caricamento…» (a spinner alone says
 * nothing to them). Takes the place of the bare `<Loader2 className="… animate-spin" />` of the pages; `page` fills the
 * free height of the page and centres it.
 */
export function Loading({ page, className }: { page?: boolean; className?: string }) {
  const { t } = useAppLang();
  return (
    <div role="status" className={cn("flex items-center justify-center", page ? "flex-1 py-10" : "py-8", className)}>
      <Loader2 className="size-8 animate-spin text-muted-foreground" aria-hidden />
      <span className="sr-only">{t.common.loading}</span>
    </div>
  );
}

export function Notice({ children, tone = "muted" }: { children: ReactNode; tone?: "muted" | "error" | "success" }) {
  return <div role={tone === "error" ? "alert" : "status"} className={cn("rounded-box p-4 text-body-sm", tone === "muted" && "bg-muted text-muted-foreground", tone === "error" && "bg-destructive/10 text-destructive", tone === "success" && "bg-success/10 text-success-ink")}>{children}</div>;
}

/**
 * Grey track with a black pill on the selected choice (Corsa/Bici, Tutte/Corsa/Bici): always the same look (rule 7).
 * `look="white"`: white track with a grey border, as the club's Bacheca / Classifica in Figma (G3, G4).
 */
export function Segmented<V extends string>({ options, value, onChange, label, look = "grey" }: { options: { value: V; label: ReactNode }[]; value: V; onChange: (v: V) => void; label: string; look?: "grey" | "white" }) {
  return (
    <div role="group" aria-label={label} className={cn("grid rounded-full p-1", look === "white" ? "border bg-background" : "bg-muted")} style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {options.map((o) => (
        <button key={o.value} type="button" onClick={() => onChange(o.value)} aria-pressed={value === o.value}
          className={cn("min-h-tap rounded-full text-body-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring", value === o.value ? "bg-foreground text-background" : "text-foreground")}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/**
 * Header of a page opened from a tab: back arrow + title. Give `to`, or `onBack` when the page is reached from several
 * places. Title at 28 px, as in the 182 frames of Figma with the back arrow («Titolo pagina · 28 · Regular»).
 */
export function BackHeader({ title, to, onBack }: { title: string; to?: string; onBack?: () => void }) {
  const { t } = useAppLang();
  return (
    <header className={backHeaderCls}>
      {to ? <Link to={to} aria-label={t.common.back} className={iconBtnCls}><ChevronLeft className="size-6" /></Link>
        : <button type="button" onClick={onBack} aria-label={t.common.back} className={iconBtnCls}><ChevronLeft className="size-6" /></button>}
      <h1 className={cn(pageTitleCls, "truncate")}>{title}</h1>
    </header>
  );
}
/** The row of BackHeader, for the pages that put their own link or a button on the right in it (race, lobby). */
export const backHeaderCls = "pt-safe flex items-center gap-1 px-2 pb-2";

/**
 * Title row of a page of the tab bar (Eventi, Classifiche, Club): the title at 28 px on the left, the page's switches
 * on the right. It goes inside a `pageHeadCls` box, so that the four tabs start at the same height.
 */
export function TabHeader({ title, children, titleClassName }: { title: ReactNode; children?: ReactNode; titleClassName?: string }) {
  return (
    <div className="flex min-h-tap items-center gap-2 pl-2 pt-4">
      <h1 className={cn(pageTitleCls, "flex-1", titleClassName)}>{title}</h1>
      {children}
    </div>
  );
}

/**
 * Small state pill (ISCRITTO, ESAURITO, a role): upper-case label on a colour. `tone` gives the colours of the states
 * that are the same everywhere (docs/04: registered green, full red, waiting list blue; grey = shut, soft = a neutral
 * note); with no tone, give the colours in className or style.
 */
const TAG_TONES = { success: "bg-success text-white", danger: "bg-league-cresta text-white", info: "bg-primary text-primary-foreground", muted: "bg-muted-foreground text-white", soft: "bg-muted text-foreground" } as const;
export type TagTone = keyof typeof TAG_TONES;
export const tagToneCls = (tone: TagTone) => TAG_TONES[tone];
export function Tag({ tone, className, ...p }: HTMLAttributes<HTMLSpanElement> & { tone?: TagTone }) {
  return <span className={cn(labelCls, "w-fit rounded-full px-2.5 py-1", tone && TAG_TONES[tone], className)} {...p} />;
}

/**
 * What a list or a block says when it has nothing to show. `look="plain"`: grey text centred on the page; `"box"`: in
 * a grey card; `"card"`: in a card with a border.
 */
export function EmptyState({ children, look = "plain", className }: { children: ReactNode; look?: "plain" | "box" | "card"; className?: string }) {
  return <p className={cn("text-muted-foreground", look === "plain" && "px-2 py-6 text-center", look === "box" && "rounded-card bg-muted p-5", look === "card" && "rounded-card border p-5", className)}>{children}</p>;
}
