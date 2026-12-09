import { useEffect, useSyncExternalStore } from "react";
import { supabase } from "@/integrations/supabase/client";
import { rpc, type DbFunction } from "@/lib/app/rpc";

/**
 * The logo of a club (docs/sql/39): a picture that takes the place of the crest with the initials. The logos of all the
 * active clubs are read once (`club_logos`), so every crest of the app can ask for its own without the club lists
 * changing shape. Before the script runs, or if reading fails, nobody has a logo and the crests show the initials.
 */
export const CLUB_LOGOS = "club-logos";
export const LOGO_SIZE = 256;
/** What the database accepts: JPG, PNG or WebP, up to 1 MB (the app resizes first, so it never gets close). */
export const LOGO_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const LOGO_MAX_BYTES = 1024 * 1024;
/** What an athlete may pick: bigger files are refused before being read (a phone photo is a few MB). */
export const LOGO_PICK_MAX_BYTES = 15 * 1024 * 1024;

export type LogoErrorKey = "type" | "size" | "read";
export class LogoError extends Error { constructor(readonly key: LogoErrorKey) { super(key); } }

/** What a form asks for when saved: a new picture, or taking the picture away. */
export type LogoChange = { file: Blob } | { remove: true } | null;

export const clubLogoUrl = (path: string) => supabase.storage.from(CLUB_LOGOS).getPublicUrl(path).data.publicUrl;

// ── The shared list of logos.
let logos = new Map<string, string>();
let loading: Promise<void> | null = null;
let failedAt = 0;
const listeners = new Set<() => void>();
const emit = () => { for (const l of listeners) l(); };
const RETRY_MS = 5 * 60_000;

/** Reads the logos once (again after a change, or five minutes after a failure). Never throws. */
export function loadClubLogos(force = false): Promise<void> {
  if (!force && loading) return loading;
  if (!force && failedAt && Date.now() - failedAt < RETRY_MS) return Promise.resolve();
  loading = (async () => {
    try {
      const { data, error } = await (rpc as (fn: DbFunction, args?: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message: string } | null }>)("club_logos" as DbFunction);
      if (error) { failedAt = Date.now(); return; }
      failedAt = 0;
      logos = new Map(((data ?? []) as { club_id: string; logo_path: string }[]).map((r) => [r.club_id, r.logo_path]));
      emit();
    } catch { failedAt = Date.now(); }
  })();
  return loading;
}
/** For tests: forget everything that was read. */
export function resetClubLogos() { logos = new Map(); loading = null; failedAt = 0; emit(); }

/** The address of the logo of a club, or null (initials). Reads the list on first use. */
export function useClubLogo(clubId: string | null | undefined): string | null {
  useEffect(() => { if (clubId) void loadClubLogos(); }, [clubId]);
  const path = useSyncExternalStore((cb) => { listeners.add(cb); return () => { listeners.delete(cb); }; }, () => (clubId ? logos.get(clubId) ?? null : null), () => null);
  return path ? clubLogoUrl(path) : null;
}

// ── Making the picture ready.
const loadImage = (file: Blob) => new Promise<HTMLImageElement>((ok, ko) => {
  const url = URL.createObjectURL(file), img = new Image();
  img.onload = () => { URL.revokeObjectURL(url); ok(img); };
  img.onerror = () => { URL.revokeObjectURL(url); ko(new LogoError("read")); };
  img.src = url;
});
const toBlob = (c: HTMLCanvasElement, type: string, q: number) => new Promise<Blob | null>((ok) => c.toBlob(ok, type, q));

/**
 * The picture cut to a square (centre) and brought to 256 × 256, as WebP (JPEG on a browser that can't write WebP).
 * Refuses what is not JPG, PNG or WebP, or is over 15 MB, with a `LogoError` the form explains.
 */
export async function resizeLogo(file: File): Promise<Blob> {
  if (!(LOGO_TYPES as readonly string[]).includes(file.type)) throw new LogoError("type");
  if (file.size > LOGO_PICK_MAX_BYTES) throw new LogoError("size");
  const img = await loadImage(file);
  const side = Math.min(img.naturalWidth, img.naturalHeight);
  if (!side) throw new LogoError("read");
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = LOGO_SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new LogoError("read");
  const draw = (white: boolean) => {
    if (white) { ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, LOGO_SIZE, LOGO_SIZE); } else ctx.clearRect(0, 0, LOGO_SIZE, LOGO_SIZE);
    ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, LOGO_SIZE, LOGO_SIZE);
  };
  draw(false);
  let blob = await toBlob(canvas, "image/webp", 0.9);
  if (!blob || blob.type !== "image/webp") { draw(true); blob = await toBlob(canvas, "image/jpeg", 0.9); }
  if (!blob || blob.size > LOGO_MAX_BYTES) throw new LogoError("read");
  return blob;
}

/** The file name in the club's folder: random, so a new logo never reuses the address (and the cache) of the old one. */
export const logoPath = (clubId: string, type: string) => `${clubId}/${Math.random().toString(36).slice(2, 12)}${Date.now().toString(36)}.${type === "image/webp" ? "webp" : type === "image/png" ? "png" : "jpg"}`;

/**
 * Saves or removes the logo of a club (captain or vice): the file goes to storage, then `set_club_logo` points the club
 * at it; if that fails the file is removed again. The old file is removed at the end (best effort).
 */
export async function changeClubLogo(clubId: string, change: LogoChange): Promise<void> {
  if (!change) return;
  const old = logos.get(clubId) ?? null;
  const bucket = supabase.storage.from(CLUB_LOGOS);
  let path: string | null = null;
  if ("file" in change) {
    path = logoPath(clubId, change.file.type);
    const up = await bucket.upload(path, change.file, { contentType: change.file.type, cacheControl: "31536000" });
    if (up.error) throw up.error;
  }
  const { error } = await rpc("set_club_logo" as DbFunction, { _club_id: clubId, _path: path });
  if (error) { if (path) await bucket.remove([path]); throw error; }
  if (old && old !== path) await bucket.remove([old]).catch(() => undefined);
  if (path) logos.set(clubId, path); else logos.delete(clubId);
  emit();
  void loadClubLogos(true);
}
