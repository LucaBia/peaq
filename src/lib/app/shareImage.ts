import type { League } from "@/lib/app/rating";
import { LEAGUE_HEX } from "@/lib/app/results";

/**
 * The image of my result to share (Figma E2): drawn on a canvas, 1080 × 1920 like a phone story, then turned into a
 * PNG. Two versions: with my bib on white, or on a photo the athlete picks from the phone (it never leaves the browser:
 * it is only drawn here). Browser only. Everything written on it is decided by the caller, already in the app's language.
 */
export type ShareCard = {
  /** Race, place and date, on top. */
  header: string;
  bib: { number: number | null; username: string; league: League; label: string };
  /** The place ("1°") and the line under it ("nella partenza Cresta"). */
  big: string; sub: string;
  /** Up to three small boxes: value and label. */
  stats: { value: string; label: string }[];
  /** On the band at the bottom ("Cresta · Rating 633"). */
  footer: string;
  /** Photo version: the league in the pill at the bottom ("Cresta") and the line on the right ("Reach your peaq"). */
  pill?: string; tagline?: string;
};
/** What can be drawn as the photo: a decoded picture with its size. */
export type SharePhoto = CanvasImageSource & { width: number; height: number };

const W = 1080, H = 1920, MUTED = "#6b7080", LINE = "#d9d9d9";
const ink = (l: League) => (l === "cresta" || l === "peaq" ? "#ffffff" : "#000000");
const font = (weight: number, px: number, italic = false) => `${italic ? "italic " : ""}${weight} ${px}px Kanit, system-ui, sans-serif`;

/** Writes one line, made smaller until it fits `max` pixels. */
function text(c: CanvasRenderingContext2D, s: string, x: number, y: number, o: { weight: number; px: number; max: number; color: string; align?: CanvasTextAlign; italic?: boolean; baseline?: CanvasTextBaseline }) {
  let px = o.px;
  c.font = font(o.weight, px, o.italic);
  while (px > 12 && c.measureText(s).width > o.max) { px -= 2; c.font = font(o.weight, px, o.italic); }
  c.fillStyle = o.color; c.textAlign = o.align ?? "left"; c.textBaseline = o.baseline ?? "alphabetic";
  c.fillText(s, x, y);
}

function rounded(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

/** The PEAQ wordmark of components/peaq/core.tsx (446 × 110), `h` pixels tall with its top-left corner at x, y. `paper` is the colour behind it. */
function wordmark(c: CanvasRenderingContext2D, x: number, y: number, h: number, color: string, peakColor: string, paper: string) {
  const peak = new Path2D("M368 110L400 64L413 80L428 56L446 110Z");
  c.save();
  c.translate(x, y); c.scale(h / 110, h / 110);
  c.fillStyle = color;
  c.fill(new Path2D("M0 4h58c26 0 42 14 42 37s-16 37-42 37H30v28H0V4Zm30 26v22h24c9 0 14-4 14-11s-5-11-14-11H30Z"), "evenodd");
  c.fill(new Path2D("M110 4h86v26h-56v12h50v24h-50v14h58v26h-88V4Z"));
  c.fill(new Path2D("M250 4h30l44 102h-32l-27-66-27 66h-32L250 4Z"));
  c.fill(new Path2D("M386 4a51 51 0 1 1 0 102a51 51 0 1 1 0-102Zm0 27a24 24 0 1 0 0 48a24 24 0 1 0 0-48Z"), "evenodd");
  // The peak breaks through the ring of the Q: first a gap in the colour of the paper, then the peak.
  c.strokeStyle = paper; c.fillStyle = paper; c.lineWidth = 14; c.lineJoin = "round";
  c.stroke(peak); c.fill(peak);
  c.fillStyle = peakColor; c.fill(peak);
  c.restore();
}

export function drawShareCard(canvas: HTMLCanvasElement, card: ShareCard) {
  canvas.width = W; canvas.height = H;
  const c = canvas.getContext("2d");
  if (!c) throw new Error("no_canvas");
  const league = card.bib.league, color = LEAGUE_HEX[league];
  c.fillStyle = "#ffffff"; c.fillRect(0, 0, W, H);

  text(c, card.header.toUpperCase(), W / 2, 150, { weight: 400, px: 34, max: 900, color: MUTED, align: "center" });

  // The bib, as components/app/Bib.tsx draws it (400 × 260): paper, logo and league on top, number, name on the league band.
  const bx = 90, by = 220, bw = 900, bh = 585, k = bw / 400;
  c.save();
  rounded(c, bx, by, bw, bh, 63); c.fillStyle = "#ffffff"; c.fill(); c.clip();
  c.translate(bx, by); c.scale(k, k);
  c.fillStyle = color;
  c.fill(new Path2D("M0 200 C 50 180, 95 214, 150 196 S 250 172, 300 192 S 370 204, 400 184 L400 260 L0 260Z"));
  c.restore();
  rounded(c, bx, by, bw, bh, 63); c.strokeStyle = LINE; c.lineWidth = 4; c.stroke();
  wordmark(c, bx + 45, by + 42, 50, "#000000", "#0c3ef2", "#ffffff");
  c.font = font(600, 29);
  const pill = Math.min(c.measureText(card.bib.label.toUpperCase()).width, 420) + 54;
  rounded(c, bx + bw - 45 - pill, by + 38, pill, 58, 29); c.fillStyle = color; c.fill();
  text(c, card.bib.label.toUpperCase(), bx + bw - 45 - pill / 2, by + 69, { weight: 600, px: 29, max: 420, color: ink(league), align: "center", baseline: "middle" });
  if (card.bib.number != null) text(c, String(card.bib.number), W / 2, by + 262, { weight: 900, px: card.bib.number >= 1000 ? 200 : 225, max: 800, color: "#000000", align: "center", italic: true, baseline: "middle" });
  text(c, card.bib.username.toUpperCase(), bx + 45, by + bh - 42, { weight: 600, px: 56, max: 810, color: ink(league) });

  text(c, card.big, W / 2, 1090, { weight: 500, px: 320, max: 900, color: "#000000", align: "center" });
  text(c, card.sub, W / 2, 1200, { weight: 300, px: 44, max: 900, color: MUTED, align: "center" });

  const stats = card.stats.slice(0, 3), gap = 30, sw = 280, sh = 210;
  const x0 = (W - (stats.length * sw + (stats.length - 1) * gap)) / 2;
  stats.forEach((s, i) => {
    const x = x0 + i * (sw + gap), y = 1300;
    rounded(c, x, y, sw, sh, 44); c.strokeStyle = LINE; c.lineWidth = 3; c.stroke();
    text(c, s.value, x + sw / 2, y + 108, { weight: 500, px: 68, max: sw - 40, color: "#000000", align: "center" });
    text(c, s.label, x + sw / 2, y + 162, { weight: 300, px: 32, max: sw - 40, color: MUTED, align: "center" });
  });

  c.fillStyle = color; c.fillRect(0, 1650, W, H - 1650);
  text(c, card.footer.toUpperCase(), 90, 1785, { weight: 600, px: 38, max: 620, color: ink(league), baseline: "middle" });
  wordmark(c, W - 90 - 223, 1785 - 27, 55, ink(league), ink(league), color);
}

/** Where to draw a picture so that it fills `w` × `h` without stretching (the middle is kept, the edges cut). */
export function coverRect(iw: number, ih: number, w: number, h: number): { x: number; y: number; w: number; h: number } {
  const k = Math.max(w / iw, h / ih);
  return { x: (w - iw * k) / 2, y: (h - ih * k) / 2, w: iw * k, h: ih * k };
}

/**
 * The photo version (Figma E2 with a photo): the picture fills the story, darker at the top and at the bottom so the
 * white writing reads on any photo; the wordmark and the race on top, the place, the numbers, the league and my bib below.
 */
export function drawSharePhoto(canvas: HTMLCanvasElement, card: ShareCard, photo: SharePhoto) {
  canvas.width = W; canvas.height = H;
  const c = canvas.getContext("2d");
  if (!c) throw new Error("no_canvas");
  const league = card.bib.league, color = LEAGUE_HEX[league];
  c.fillStyle = "#0a0f1e"; c.fillRect(0, 0, W, H);
  const r = coverRect(photo.width, photo.height, W, H);
  c.drawImage(photo, r.x, r.y, r.w, r.h);
  const top = c.createLinearGradient(0, 0, 0, 520);
  top.addColorStop(0, "rgba(0,0,0,0.6)"); top.addColorStop(1, "rgba(0,0,0,0)");
  c.fillStyle = top; c.fillRect(0, 0, W, 520);
  const bottom = c.createLinearGradient(0, 980, 0, H);
  bottom.addColorStop(0, "rgba(0,0,0,0)"); bottom.addColorStop(0.35, "rgba(0,0,0,0.55)"); bottom.addColorStop(1, "rgba(0,0,0,0.85)");
  c.fillStyle = bottom; c.fillRect(0, 980, W, H - 980);

  wordmark(c, 90, 110, 66, "#ffffff", "#ffffff", "#1f2430");
  text(c, card.header.toUpperCase(), 90, 245, { weight: 400, px: 30, max: 900, color: "rgba(255,255,255,0.9)" });

  text(c, card.big, 80, 1370, { weight: 900, px: 300, max: 900, color: "#ffffff", italic: true });
  text(c, card.sub, 90, 1450, { weight: 300, px: 44, max: 900, color: "#ffffff" });
  c.fillStyle = "rgba(255,255,255,0.35)"; c.fillRect(90, 1505, W - 180, 3);
  card.stats.slice(0, 3).forEach((s, i) => {
    const x = 90 + i * 300;
    text(c, s.value, x, 1610, { weight: 500, px: 64, max: 270, color: "#ffffff" });
    text(c, s.label, x, 1660, { weight: 300, px: 30, max: 270, color: "rgba(255,255,255,0.8)" });
  });

  const pillText = (card.pill ?? league).toUpperCase();
  c.font = font(600, 30);
  const pw = Math.min(c.measureText(pillText).width, 300) + 64;
  rounded(c, 90, 1740, pw, 64, 32); c.fillStyle = color; c.fill();
  text(c, pillText, 90 + pw / 2, 1773, { weight: 600, px: 30, max: 300, color: ink(league), align: "center", baseline: "middle" });
  const me = [card.bib.number != null ? `#${card.bib.number}` : null, card.bib.username.toUpperCase()].filter(Boolean).join(" ");
  text(c, me, 90 + pw + 28, 1773, { weight: 600, px: 36, max: card.tagline ? 430 - pw : 870 - pw, color: "#ffffff", baseline: "middle" });
  if (card.tagline) text(c, card.tagline, W - 90, 1773, { weight: 300, px: 30, max: 330, color: "rgba(255,255,255,0.85)", align: "right", baseline: "middle" });
}

/** A picture chosen on the phone, decoded in the browser (turned upright where the phone says so). Nothing is uploaded. */
export async function loadSharePhoto(file: Blob): Promise<SharePhoto> {
  if (typeof createImageBitmap === "function") {
    try { return await createImageBitmap(file, { imageOrientation: "from-image" }); } catch { /* older browsers: through an <img> below */ }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally { URL.revokeObjectURL(url); }
}

/** The image as a PNG, with my bib or on my photo. Waits for Kanit first, so the canvas doesn't fall back to another font. */
export async function renderShareCard(card: ShareCard, photo?: SharePhoto | null): Promise<Blob> {
  try { await Promise.all([[300, ""], [400, ""], [500, ""], [600, ""], [900, "italic "]].map(([w, i]) => document.fonts.load(`${i}${w} 40px Kanit`))); } catch { /* drawn with the system font */ }
  const canvas = document.createElement("canvas");
  if (photo) drawSharePhoto(canvas, card, photo); else drawShareCard(canvas, card);
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("no_image"))), "image/png"));
}
