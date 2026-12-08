import { useEffect, useLayoutEffect, useRef, type ReactNode, type RefObject } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { cn } from "@/lib/utils";

if (typeof window !== "undefined") gsap.registerPlugin(ScrollTrigger);
export { gsap, ScrollTrigger };

const useIso = typeof window !== "undefined" ? useLayoutEffect : useEffect;

export const reducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Runs a GSAP setup scoped to ref and reverts it on unmount. */
export function useGsap(ref: RefObject<HTMLElement | null>, fn: (ctx: gsap.Context) => void, deps: unknown[] = []) {
  useIso(() => {
    if (!ref.current) return;
    if (reducedMotion()) return;
    const ctx = gsap.context((self) => fn(self), ref);
    return () => ctx.revert();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

/**
 * The official PEAQ logo, as in Figma «Grafica · Stili app» › «Tavola · logo» (1779:997): Betty's six league lines, from
 * the green of Valle at the bottom to the blue of PEAQ at the top, and «peaq race» in Arimo Bold (drawn as outlines, so
 * the font is not loaded). The lettering is provisional: a new one is being chosen (Figma page «Logo · scritta nuova»).
 */
const LOGO_LINES: ReadonlyArray<readonly [color: string, d: string]> = [
  ["#82D25A", "M1.85 167.54L23.71 164.46L43.36 166.06L72.87 164.46L88.08 166.43L119.19 164.46L154.73 166.24L172.46 164.58"],
  ["#F5C800", "M1.85 147.7L42.99 141.36L62.64 145.42L91.41 139.08L172.46 145.79"],
  ["#F58214", "M1.85 115.18L39.85 123.13L66.09 113.15L76.56 116.54L109.76 107.73L172.46 119.49"],
  ["#E1232D", "M1.85 96.4L41.76 99.23L63.63 87.03L77.42 89.87L106.25 75.82L138.34 89.37L172.46 94.98"],
  ["#3CB4F0", "M1.85 77.61L29.32 62.33L43.3 68.99L75.88 51L92.27 58.33L121.28 44.35L172.46 73.61"],
  ["#0C3EF2", "M1.85 43.98L34.99 21.56L56.73 33.63L72 34.37L114.44 2.4L172.46 47.98"],
];
const PEAQ_RACE = "M30.23 16.38C30.23 21.67 29.17 25.76 27.04 28.65C24.93 31.52 21.94 32.96 18.08 32.96C13.49 32.96 10.28 31.08 8.47 27.33H8.29C8.41 27.92 8.47 29.7 8.47 32.67V44.82H.23V7.97C.23 6.46.21 5.11.18 3.9C.14 2.69.08 1.61 0 .67H8C8.08.91 8.13 1.31 8.17 1.88C8.23 2.42 8.27 3.05 8.29 3.75C8.33 4.45 8.35 5.15 8.35 5.83H8.47C9.38 3.88 10.69 2.42 12.39 1.46C14.09.49 16.16 0 18.6 0C22.29 0 25.16 1.43 27.19 4.28C29.22 7.11 30.23 11.14 30.23 16.38ZM21.65 16.38C21.65 12.82 21.1 10.16 20.01 8.38C18.94 6.6 17.3 5.71 15.12 5.71C12.93 5.71 11.25 6.67 10.08 8.58C8.93 10.5 8.35 13.17 8.35 16.61C8.35 20.03 8.93 22.68 10.08 24.55C11.25 26.41 12.91 27.33 15.06 27.33C17.27 27.33 18.92 26.43 20.01 24.61C21.1 22.77 21.65 20.03 21.65 16.38ZM43.71 18.11C43.71 21.19 44.28 23.53 45.41 25.11C46.56 26.67 48.19 27.45 50.3 27.45C51.75 27.45 52.93 27.14 53.85 26.51C54.79 25.87 55.44 24.92 55.81 23.67L63.57 24.35C61.33 30.09 56.77 32.96 49.89 32.96C45.13 32.96 41.46 31.55 38.91 28.74C36.35 25.91 35.07 21.79 35.07 16.38C35.07 11.14 36.37 7.12 38.96 4.31C41.56 1.49 45.24.09 50.01.09C54.56.09 58.04 1.6 60.44 4.63C62.84 7.64 64.04 12.05 64.04 17.87V18.11H43.71ZM56.07 12.95C55.92 10.39 55.3 8.48 54.23 7.21C53.15 5.92 51.71 5.27 49.89 5.27C47.96 5.27 46.46 5.95 45.41 7.29C44.38 8.64 43.83 10.53 43.77 12.95H56.07ZM77.64 32.96C74.57 32.96 72.18 32.13 70.46 30.47C68.74 28.79 67.88 26.44 67.88 23.41C67.88 20.13 68.95 17.64 71.07 15.94C73.22 14.24 76.33 13.35 80.39 13.27L87.22 13.15V11.54C87.22 9.47 86.86 7.94 86.13 6.94C85.41 5.93 84.23 5.42 82.59 5.42C81.06 5.42 79.94 5.77 79.22 6.47C78.52 7.16 78.08 8.3 77.9 9.9L69.32 9.49C70.39 3.22 74.93.09 82.94.09C86.94.09 90.03 1.07 92.2 3.05C94.37 5.02 95.45 7.82 95.45 11.46V23C95.45 24.78 95.64 26.01 96.04 26.69C96.45 27.35 97.12 27.69 98.06 27.69C98.68 27.69 99.29 27.63 99.87 27.51V31.96C98.86 32.22 97.99 32.4 97.27 32.52C96.54 32.66 95.65 32.72 94.6 32.72C92.53 32.72 91 32.22 90 31.2C89.02 30.19 88.44 28.69 88.24 26.72H88.07C86.91 28.79 85.47 30.35 83.73 31.41C81.99 32.44 79.96 32.96 77.64 32.96ZM87.22 17.7L83 17.75C81.06 17.85 79.71 18.06 78.93 18.37C78.13 18.72 77.51 19.25 77.08 19.95C76.67 20.65 76.46 21.59 76.46 22.76C76.46 24.27 76.81 25.39 77.49 26.13C78.19 26.86 79.12 27.22 80.27 27.22C81.56 27.22 82.74 26.87 83.82 26.16C84.87 25.46 85.7 24.49 86.31 23.26C86.91 22.01 87.22 20.69 87.22 19.31V17.7ZM101.98 16.55C101.98 11.32 103.05 7.27 105.18 4.39C107.32 1.5 110.34.06 114.23.06C116.53.06 118.48.54 120.06 1.49C121.66 2.43 122.91 3.86 123.81 5.77C123.81 5.17 123.83 4.51 123.87 3.81C123.93 3.09 123.99 2.43 124.07 1.85C124.15 1.26 124.21.87 124.25.67H132.16C132.1 1.73 132.05 2.86 132.01 4.07C131.99 5.28 131.98 6.58 131.98 7.97V44.82H123.81V31.64L123.96 27.1H123.9C123 29.05 121.68 30.52 119.94 31.49C118.22 32.47 116.09 32.96 113.55 32.96C109.86 32.96 107.01 31.52 105 28.65C102.99 25.76 101.98 21.73 101.98 16.55ZM123.87 16.38C123.87 13 123.3 10.38 122.17 8.53C121.04 6.65 119.37 5.71 117.16 5.71C114.97 5.71 113.32 6.62 112.21 8.44C111.11 10.23 110.57 12.94 110.57 16.55C110.57 20.15 111.1 22.84 112.18 24.64C113.27 26.44 114.91 27.33 117.1 27.33C119.25 27.33 120.91 26.39 122.08 24.49C123.27 22.58 123.87 19.87 123.87 16.38ZM165.32 16.82V32.37H157.09V8.12C157.09 6.38 157.06 4.93 157 3.78C156.96 2.61 156.91 1.57 156.86.67H164.71C164.75.85 164.79 1.24 164.82 1.85C164.86 2.45 164.9 3.13 164.94 3.9C164.98 4.64 165.01 5.34 165.03 6.01C165.07 6.67 165.09 7.15 165.09 7.44H165.21C165.99 5.25 166.7 3.68 167.34 2.72C167.97 1.81 168.71 1.13 169.57.7C170.43.27 171.5.06 172.79.06C173.85.06 174.7.21 175.34.5V7.38C174.03 7.09 172.86 6.94 171.83 6.94C169.78 6.94 168.17 7.77 167.02 9.43C165.89 11.09 165.32 13.55 165.32 16.82ZM187.79 32.96C184.73 32.96 182.33 32.13 180.62 30.47C178.9 28.79 178.04 26.44 178.04 23.41C178.04 20.13 179.1 17.64 181.23 15.94C183.38 14.24 186.48 13.35 190.55 13.27L197.37 13.15V11.54C197.37 9.47 197.01 7.94 196.29 6.94C195.57 5.93 194.39 5.42 192.74 5.42C191.22 5.42 190.1 5.77 189.38 6.47C188.67 7.16 188.23 8.3 188.06 9.9L179.47 9.49C180.55 3.22 185.09.09 193.1.09C197.1.09 200.19 1.07 202.35 3.05C204.52 5.02 205.61 7.82 205.61 11.46V23C205.61 24.78 205.8 26.01 206.19 26.69C206.6 27.35 207.28 27.69 208.21 27.69C208.84 27.69 209.44 27.63 210.03 27.51V31.96C209.01 32.22 208.14 32.4 207.42 32.52C206.7 32.66 205.81 32.72 204.76 32.72C202.69 32.72 201.15 32.22 200.16 31.2C199.18 30.19 198.59 28.69 198.4 26.72H198.22C197.07 28.79 195.63 30.35 193.89 31.41C192.15 32.44 190.12 32.96 187.79 32.96ZM197.37 17.7L193.15 17.75C191.22 17.85 189.86 18.06 189.08 18.37C188.28 18.72 187.67 19.25 187.24 19.95C186.83 20.65 186.62 21.59 186.62 22.76C186.62 24.27 186.96 25.39 187.65 26.13C188.35 26.86 189.28 27.22 190.43 27.22C191.72 27.22 192.9 26.87 193.98 26.16C195.03 25.46 195.86 24.49 196.47 23.26C197.07 22.01 197.37 20.69 197.37 19.31V17.7ZM227.08 32.96C222.28 32.96 218.56 31.53 215.95 28.68C213.33 25.81 212.02 21.82 212.02 16.7C212.02 11.46 213.34 7.39 215.98 4.48C218.61 1.55 222.35.09 227.2.09C230.93.09 234.01 1.03 236.46 2.9C238.9 4.78 240.43 7.36 241.06 10.66L232.76 11.07C232.53 9.45 231.94 8.16 231.01 7.21C230.07 6.23 228.74 5.74 227.02 5.74C224.89 5.74 223.3 6.63 222.25 8.41C221.19 10.17 220.66 12.82 220.66 16.38C220.66 20.03 221.2 22.77 222.28 24.61C223.37 26.43 224.99 27.33 227.14 27.33C228.7 27.33 230.01 26.85 231.06 25.87C232.12 24.87 232.77 23.4 233.03 21.45L241.29 21.83C241 24.05 240.21 26.01 238.92 27.69C237.65 29.35 236 30.64 233.97 31.58C231.93 32.5 229.64 32.96 227.08 32.96ZM254.06 18.11C254.06 21.19 254.63 23.53 255.76 25.11C256.91 26.67 258.55 27.45 260.65 27.45C262.1 27.45 263.28 27.14 264.2 26.51C265.14 25.87 265.79 24.92 266.16 23.67L273.93 24.35C271.68 30.09 267.12 32.96 260.24 32.96C255.48 32.96 251.82 31.55 249.26 28.74C246.7 25.91 245.42 21.79 245.42 16.38C245.42 11.14 246.72 7.12 249.32 4.31C251.91 1.49 255.6.09 260.36.09C264.91.09 268.39 1.6 270.79 4.63C273.19 7.64 274.39 12.05 274.39 17.87V18.11H254.06ZM266.43 12.95C266.27 10.39 265.65 8.48 264.58 7.21C263.51 5.92 262.06 5.27 260.24 5.27C258.31 5.27 256.82 5.95 255.76 7.29C254.73 8.64 254.18 10.53 254.12 12.95H266.43Z";
const logoLines = (small: boolean) => LOGO_LINES.map(([color, d]) => (
  // Small, the lines stay 1px wide (non-scaling) so they do not fade out; big, they keep Figma's proportions.
  <path key={color} d={d} stroke={color} strokeWidth={small ? 1 : 3.2} strokeMiterlimit={8} vectorEffect={small ? "non-scaling-stroke" : undefined} />
));

/** The symbol alone (the six lines), as on the start screens in Figma (A1 Splash, A3, A14). Size it by width. */
export function LogoSymbol({ className }: { className?: string }) {
  return <svg viewBox="0 0 175 170" fill="none" className={cn("block h-auto", className)} role="img" aria-label="PEAQ Race">{logoLines(false)}</svg>;
}

/** The horizontal logo (Figma «Logo orizzontale», 1779:1010): the lines and «peaq race». The lettering takes the text colour. */
export function Wordmark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 375 72" fill="none" className={cn("block", className)} role="img" aria-label="PEAQ Race">
      <g transform="scale(0.423529)">{logoLines(true)}</g>
      <path transform="translate(99.78 22.63)" fill="currentColor" d={PEAQ_RACE} />
    </svg>
  );
}

export function Magnetic({ children, className, strength = 0.35 }: { children: ReactNode; className?: string; strength?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || reducedMotion() || window.matchMedia("(hover: none)").matches) return;
    const xTo = gsap.quickTo(el, "x", { duration: 0.6, ease: "power3" });
    const yTo = gsap.quickTo(el, "y", { duration: 0.6, ease: "power3" });
    const move = (e: MouseEvent) => {
      const r = el.getBoundingClientRect();
      xTo((e.clientX - r.left - r.width / 2) * strength);
      yTo((e.clientY - r.top - r.height / 2) * strength);
    };
    const leave = () => { xTo(0); yTo(0); };
    el.addEventListener("mousemove", move);
    el.addEventListener("mouseleave", leave);
    return () => { el.removeEventListener("mousemove", move); el.removeEventListener("mouseleave", leave); };
  }, [strength]);
  return <div ref={ref} className={cn("inline-block", className)}>{children}</div>;
}


/** Fades up every [data-reveal] inside ref as it scrolls into view. `data-reveal="0.2"` delays that element. */
export function useReveal(ref: RefObject<HTMLElement | null>, deps: unknown[] = []) {
  useGsap(ref, (self) => {
    (self.selector?.("[data-reveal]") as HTMLElement[] | undefined)?.forEach((el) =>
      gsap.from(el, { y: 36, opacity: 0, duration: 0.9, ease: "power3.out", delay: Number(el.dataset["reveal"]) || 0, scrollTrigger: { trigger: el, start: "top 90%" } }));
  }, deps);
}

/** Tilts its content towards the pointer, like a card held in the hand. Still on touch screens and with reduced motion. */
export function Tilt({ children, className, max = 9 }: { children: ReactNode; className?: string; max?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || reducedMotion() || window.matchMedia("(hover: none)").matches) return;
    const rx = gsap.quickTo(el, "rotationX", { duration: 0.5, ease: "power3" });
    const ry = gsap.quickTo(el, "rotationY", { duration: 0.5, ease: "power3" });
    const move = (e: MouseEvent) => {
      const r = el.getBoundingClientRect();
      ry(((e.clientX - r.left) / r.width - 0.5) * 2 * max);
      rx(-((e.clientY - r.top) / r.height - 0.5) * 2 * max);
    };
    const leave = () => { rx(0); ry(0); };
    el.addEventListener("mousemove", move);
    el.addEventListener("mouseleave", leave);
    return () => { el.removeEventListener("mousemove", move); el.removeEventListener("mouseleave", leave); };
  }, [max]);
  return <div className={cn("[perspective:1000px]", className)}><div ref={ref} className="[transform-style:preserve-3d]">{children}</div></div>;
}

/** Small upper-case label + big title of a landing section. */
export function Heading({ eyebrow, title, sub, className, light, strong }: { eyebrow?: string; title: string; sub?: string; className?: string; light?: boolean; /** Darker supporting text, for coloured backgrounds. */ strong?: boolean }) {
  return (
    <div className={cn("max-w-2xl", className)}>
      {eyebrow && <p data-reveal className={cn("mb-4 text-[0.8125rem] font-medium uppercase tracking-[0.12em]", light ? "text-white/75" : "text-primary")}>{eyebrow}</p>}
      <h2 data-reveal className="whitespace-pre-line text-[clamp(2.25rem,6vw,4rem)] font-bold leading-[1.04] tracking-tight">{title}</h2>
      {sub && <p data-reveal="0.1" className={cn("mt-5 text-lg", light ? "text-white/80" : strong ? "text-[#4a4f5c]" : "text-muted-foreground")}>{sub}</p>}
    </div>
  );
}

export const wrap = "mx-auto w-full max-w-6xl px-5 md:px-8";
