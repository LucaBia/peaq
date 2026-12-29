/**
 * Movimento, colore tenue e stati vuoti: i pezzi comuni di ui.tsx (regole MOTION e TINT di styles.css).
 * Nelle prove, come con «Riduci movimento», tutto resta fermo: i numeri mostrano subito il valore vero.
 */
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mostra } from "@/test/aiuti";
import { LeagueChange } from "./RaceResult";
import { AppFrame, Bar, Confetti, CountUp, EmptyState, RaceBar, RaceHead, RacePhoto, motionOk, pageCls, staggerCls, tintCardCls, tintStyle } from "./ui";

/** Un telefono che dice «nessuna richiesta di ridurre il movimento»: solo qui l'app si muove. */
function conMovimento() {
  const prima = window.matchMedia;
  window.matchMedia = ((q: string) => ({ matches: q.includes("no-preference"), media: q, onchange: null, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent: () => false })) as typeof window.matchMedia;
  return () => { window.matchMedia = prima; };
}

afterEach(() => { cleanup(); vi.useRealTimers(); });

describe("Numero che conta (CountUp)", () => {
  it("fermo nelle prove e con «Riduci movimento»: il valore finale è scritto subito, una volta sola", () => {
    expect(motionOk()).toBe(false);
    render(<p data-testid="n"><CountUp value={531} from={480} /></p>);
    expect(screen.getByTestId("n").textContent).toBe("531");
    expect(screen.getByTestId("n").querySelector("[aria-hidden]")).toBeNull();
  });
  it("fermo anche dove `matchMedia` manca del tutto", () => {
    const prima = window.matchMedia;
    // @ts-expect-error: un browser senza matchMedia
    window.matchMedia = undefined;
    try {
      expect(motionOk()).toBe(false);
      render(<p data-testid="n"><CountUp value={120} /></p>);
      expect(screen.getByTestId("n").textContent).toBe("120");
    } finally { window.matchMedia = prima; }
  });
  it("mentre sale, il valore vero è già leggibile e le cifre che si muovono sono nascoste ai lettori di schermo", () => {
    const basta = conMovimento();
    vi.useFakeTimers();
    try {
      render(<p data-testid="n"><CountUp value={531} from={480} format={(n) => `${n} punti`} /></p>);
      const box = screen.getByTestId("n");
      // Dal primo momento: «531 punti» per chi ascolta, il numero di partenza solo per chi guarda.
      expect(box.querySelector(".sr-only")!.textContent).toBe("531 punti");
      expect(box.querySelector("[aria-hidden]")!.textContent).toBe("480 punti");
      expect(screen.getByText("531 punti")).toBeTruthy();
      // Finita la salita resta il solo valore vero, senza doppioni.
      act(() => { vi.advanceTimersByTime(1500); });
      expect(box.textContent).toBe("531 punti");
      expect(box.querySelector("[aria-hidden]")).toBeNull();
    } finally { basta(); }
  });
  it("un valore già uguale a quello di partenza non conta", () => {
    const basta = conMovimento();
    try {
      render(<p data-testid="n"><CountUp value={300} from={300} /></p>);
      expect(screen.getByTestId("n").textContent).toBe("300");
    } finally { basta(); }
  });
});

describe("Ingresso in sequenza, barre e schede tenui", () => {
  it("l'ingresso è solo una classe sul contenitore: nessun ritardo e nessuno stile scritto sugli elementi, quindi con movimento ridotto è tutto fermo", () => {
    expect(pageCls).toContain(staggerCls);
    render(<div data-testid="box" className={pageCls}><section>Uno</section><section>Due</section></div>);
    const box = screen.getByTestId("box");
    expect(box.className).toContain("stagger");
    for (const el of box.children) { expect(el.getAttribute("style")).toBeNull(); expect(el.className).toBe(""); }
  });
  it("la barra: con un nome è una barra di avanzamento con valore e massimo, senza nome è decorativa; il riempimento ha la larghezza giusta da subito", () => {
    render(<><Bar value={150} max={250} label="XP" /><div data-testid="muta"><Bar value={0.5} /></div><div data-testid="piena"><Bar value={30} max={25} /></div></>);
    const barra = screen.getByRole("progressbar", { name: "XP" });
    expect(barra).toHaveAttribute("aria-valuenow", "150");
    expect(barra).toHaveAttribute("aria-valuemax", "250");
    expect((barra.firstElementChild as HTMLElement).style.width).toBe("60%");
    expect(barra.firstElementChild!.className).toContain("bar-fill");
    expect(screen.getByTestId("muta").firstElementChild).toHaveAttribute("aria-hidden", "true");
    expect((screen.getByTestId("piena").firstElementChild!.firstElementChild as HTMLElement).style.width).toBe("100%");
  });
  it("la scheda tenue prende il colore da --tint (lega, club o stato)", () => {
    render(<section data-testid="s" className={tintCardCls} style={tintStyle("var(--league-cresta)")}>Rating</section>);
    const s = screen.getByTestId("s");
    expect(s.className).toContain("tint-card");
    expect(s.style.getPropertyValue("--tint")).toBe("var(--league-cresta)");
  });
});

describe("Coriandoli", () => {
  const cambio = (kind: "up" | "down") => <AppFrame><main><LeagueChange kind={kind} league="vetta" rating={652} bib={236} username="giometto" sport="run" onClose={() => {}} /></main></AppFrame>;
  it("solo con la promozione, decorativi", async () => {
    await mostra(cambio("up"));
    const coriandoli = document.querySelector("[data-confetti]")!;
    expect(coriandoli).toHaveAttribute("aria-hidden", "true");
    expect(coriandoli.children.length).toBe(30);
    // Invisibili finché la regola `confetti-piece` non li muove: con «Riduci movimento» non si vede niente.
    expect(coriandoli.firstElementChild!.className).toContain("opacity-0");
  });
  it("niente coriandoli con la retrocessione", async () => {
    await mostra(cambio("down"));
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(document.querySelector("[data-confetti]")).toBeNull();
  });
  it("il pezzo da solo è nascosto ai lettori di schermo e non prende i tocchi", () => {
    render(<div className="relative"><Confetti /></div>);
    expect(document.querySelector("[data-confetti]")!.className).toContain("pointer-events-none");
  });
});

describe("Stati vuoti e testa della gara", () => {
  it("EmptyState ha il disegno, decorativo, e il testo resta leggibile", () => {
    render(<><EmptyState>Nessuna gara in programma.</EmptyState><EmptyState art="lens">Nessun risultato.</EmptyState><EmptyState art={false}>Senza disegno.</EmptyState></>);
    const vuoto = screen.getByText("Nessuna gara in programma.");
    const disegno = vuoto.querySelector("svg")!;
    expect(disegno).toHaveAttribute("aria-hidden", "true");
    expect(disegno).toHaveAttribute("data-art", "peak");
    expect(screen.getByText("Nessun risultato.").querySelector("svg")).toHaveAttribute("data-art", "lens");
    expect(screen.getByText("Senza disegno.").querySelector("svg")).toBeNull();
  });
  it("la testa: nella barra solo i comandi, il titolo una volta sola e intero", () => {
    render(<><RaceBar left={<button type="button">Indietro</button>} right={<button type="button">Altre azioni</button>} /><RaceHead kicker={<p>dom 31 gen · 16:05</p>} title="Gravel Crit Parco Nord · Seconda edizione" /></>);
    const titolo = screen.getByRole("heading", { level: 1, name: "Gravel Crit Parco Nord · Seconda edizione" });
    expect(screen.getAllByText("Gravel Crit Parco Nord · Seconda edizione")).toHaveLength(1);
    expect(titolo.className).not.toContain("truncate");
    expect(screen.getByRole("banner").contains(titolo)).toBe(false);
  });
  it("senza foto, o con una foto che non si carica: la fascia con il motivo, mai un riquadro nero", () => {
    render(<><div data-testid="senza"><RacePhoto src={null} /></div><div data-testid="rotta"><RacePhoto src="non-esiste.jpg" /></div></>);
    const senza = screen.getByTestId("senza").firstElementChild!;
    expect(senza.tagName).toBe("DIV");
    expect(senza.className).toContain("bg-primary");
    expect(senza.className).not.toContain("bg-black");
    expect(senza.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    const foto = screen.getByTestId("rotta").querySelector("img")!;
    expect(foto).toHaveAttribute("alt", "");
    act(() => { foto.dispatchEvent(new Event("error")); });
    expect(screen.getByTestId("rotta").querySelector("img")).toBeNull();
    expect(screen.getByTestId("rotta").firstElementChild!.className).toContain("bg-primary");
  });
});
