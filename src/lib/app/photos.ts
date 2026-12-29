import { supabase } from "@/integrations/supabase/client";
import { rows, rpc, type DbFunction } from "@/lib/app/rpc";

/**
 * «Foto della gara» (docs/sql/42-foto-della-gara.sql, Figma E1 «48 foto · 6 con te»). Le foto stanno in una cartella
 * PRIVATA: l'app le legge con link firmati che durano poco. Le funzioni sono più nuove dei tipi generati: i cast
 * spariscono quando i tipi si rigenerano. Finché lo script non è nel database `list` fallisce e l'app non mostra niente.
 */
export const RACE_PHOTOS = "race-photos";
/** Lunghezza del lato lungo dopo la riduzione, e peso massimo accettato dalla cartella. */
export const PHOTO_SIDE = 2000;
export const PHOTO_MAX_BYTES = 5 * 1024 * 1024;
/** Quanto dura il link di una foto (secondi). */
const LINK_SECONDS = 3600;

const fn = (name: string) => name as DbFunction;
const run = async (name: string, args?: Record<string, unknown>) => {
  const { data, error } = await rpc(fn(name), args);
  if (error) throw error;
  return data;
};

/** Una foto come la manda il database: `bibs` solo a un admin (agli atleti dice solo se ci sono «con te»). */
export type RacePhoto = { id: string; storage_path: string; created_at: string; mine: boolean; bibs: number[] | null };
export type PhotoWithUrl = RacePhoto & { url: string | null };
/** Cosa ha fatto il salvataggio dei pettorali: quelli tolti perché senza consenso o senza atleta. */
export type TagResult = { saved: number[]; no_consent: number[]; unknown: number[] };

export const photoCounts = (list: RacePhoto[]) => ({ total: list.length, mine: list.filter((p) => p.mine).length });

/** «12, 7 300;45» → [7, 12, 45, 300]: numeri da 1 a 9999, senza doppi. */
export function parseBibs(text: string): number[] {
  const out = new Set<number>();
  for (const part of text.split(/[^0-9]+/)) {
    if (!part) continue;
    const n = Number(part);
    if (Number.isInteger(n) && n >= 1 && n <= 9999) out.add(n);
  }
  return [...out].sort((a, b) => a - b);
}

export const isPhotoFile = (f: { type: string }) => f.type === "image/jpeg" || f.type === "image/webp";

/** Fa un link firmato per ogni foto; una foto senza link resta nell'elenco (l'immagine non si vedrà, il testo sì). */
async function withUrls(list: RacePhoto[]): Promise<PhotoWithUrl[]> {
  if (list.length === 0) return [];
  const { data } = await supabase.storage.from(RACE_PHOTOS).createSignedUrls(list.map((p) => p.storage_path), LINK_SECONDS);
  const byPath = new Map((data ?? []).map((d) => [d.path, d.signedUrl] as const));
  return list.map((p) => ({ ...p, url: byPath.get(p.storage_path) ?? null }));
}

/**
 * Riduce una foto a 2000 px sul lato lungo (JPG o WebP, come l'originale). Se il browser non sa farlo, o la foto è già
 * più piccola, restituisce l'originale: la cartella rifiuta comunque oltre 5 MB.
 */
export async function shrinkPhoto(file: File): Promise<Blob> {
  try {
    if (typeof createImageBitmap !== "function" || typeof document === "undefined") return file;
    const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, PHOTO_SIDE / Math.max(bmp.width, bmp.height));
    if (scale === 1 && file.size <= PHOTO_MAX_BYTES) { bmp.close?.(); return file; }
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale); canvas.height = Math.round(bmp.height * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) { bmp.close?.(); return file; }
    ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    bmp.close?.();
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, file.type, 0.85));
    return blob && blob.type === file.type ? blob : file;
  } catch { return file; }
}

export const photosService = {
  /** Le foto della gara che posso vedere. Se lo script 42 non c'è, lancia: chi chiama nasconde la scheda. */
  list: (eventId: string) => rows<RacePhoto>(fn("list_race_photos"), { _event_id: eventId }),
  withUrls,
  /** Elenco più link, per il foglio e per il pannello. */
  async listWithUrls(eventId: string): Promise<PhotoWithUrl[]> { return withUrls(await photosService.list(eventId)); },

  // Solo admin (le funzioni rifiutano gli altri con «forbidden»).
  /** Riduce, carica nella cartella e registra la foto. Lancia «too_big» se resta sopra i 5 MB. */
  async upload(eventId: string, file: File): Promise<string> {
    const body = await shrinkPhoto(file);
    if (body.size > PHOTO_MAX_BYTES) throw new Error("too_big");
    const path = `${eventId}/${crypto.randomUUID()}.${file.type === "image/webp" ? "webp" : "jpg"}`;
    const up = await supabase.storage.from(RACE_PHOTOS).upload(path, body, { contentType: file.type, cacheControl: "3600" });
    if (up.error) throw up.error;
    try { return (await run("add_race_photo", { _event_id: eventId, _path: path })) as string; }
    catch (e) { await supabase.storage.from(RACE_PHOTOS).remove([path]); throw e; }
  },
  async tag(photoId: string, bibs: number[]): Promise<TagResult> { return (await run("tag_race_photo", { _photo_id: photoId, _bibs: bibs })) as TagResult; },
  /** Toglie la riga e poi il file (se il file non si toglie, la foto è comunque sparita dall'elenco). */
  async remove(photoId: string): Promise<void> {
    const path = (await run("delete_race_photo", { _photo_id: photoId })) as string | null;
    if (path) await supabase.storage.from(RACE_PHOTOS).remove([path]);
  },
};
