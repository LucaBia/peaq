import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Interruttori delle notifiche prima che gli script 23 e 28 siano nel database: le colonne che mancano si tolgono e il
 * resto si salva; accendere un interruttore che il database non conosce ancora è un errore (la pagina lo rimette com'era).
 */
const db = vi.hoisted(() => ({ columns: new Set<string>(), saved: [] as Record<string, unknown>[] }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: () => ({
      upsert: async (row: Record<string, unknown>) => {
        const unknown = Object.keys(row).find((k) => !db.columns.has(k));
        if (unknown) return { error: { message: `Could not find the '${unknown}' column of 'notification_preferences' in the schema cache` } };
        db.saved.push(row);
        return { error: null };
      },
    }),
  },
}));

const { athleteService } = await import("./athlete");
const BASE = ["user_id", "new_events", "lobby_opening", "results", "new_followers", "decided_at"];
const NEW23 = ["rank_passes", "friends_signup", "weekly_summary", "news_offers"];
const all = { new_events: true, lobby_opening: false, results: true, new_followers: true, rank_passes: false, friends_signup: false, weekly_summary: false, news_offers: false, chat_messages: false, club_posts: false };

beforeEach(() => { db.saved.length = 0; });

describe("notifiche · salvataggio con gli script 23 e 28", () => {
  it("con tutto il database: una sola scrittura con i dieci interruttori", async () => {
    db.columns = new Set([...BASE, ...NEW23, "chat_messages", "club_posts"]);
    await athleteService.saveNotifications("io", { ...all, chat_messages: true });
    expect(db.saved).toHaveLength(1);
    expect(db.saved[0]).toMatchObject({ chat_messages: true, club_posts: false });
  });

  it("senza lo script 28: si salva il resto; accendere «Messaggi in chat» è un errore", async () => {
    db.columns = new Set([...BASE, ...NEW23]);
    await athleteService.saveNotifications("io", all);
    expect(db.saved).toHaveLength(1);
    expect(db.saved[0]).not.toHaveProperty("chat_messages");
    await expect(athleteService.saveNotifications("io", { ...all, chat_messages: true })).rejects.toBeTruthy();
  });

  it("senza lo script 37: «Nuove gare» si toglie e il resto si salva; spegnerlo è un errore, tenerlo acceso no", async () => {
    db.columns = new Set([...BASE, ...NEW23, "chat_messages", "club_posts"]);
    await athleteService.saveNotifications("io", { ...all, new_races: true });
    expect(db.saved).toHaveLength(1);
    expect(db.saved[0]).not.toHaveProperty("new_races");
    expect(db.saved[0]).toMatchObject({ chat_messages: false });
    await expect(athleteService.saveNotifications("io", { ...all, new_races: false })).rejects.toBeTruthy();
  });

  it("con lo script 37 «Nuove gare» si salva con gli altri", async () => {
    db.columns = new Set([...BASE, ...NEW23, "chat_messages", "club_posts", "new_races"]);
    await athleteService.saveNotifications("io", { ...all, new_races: false });
    expect(db.saved[0]).toMatchObject({ new_races: false });
  });

  it("senza gli script 23 e 28: restano i quattro di prima", async () => {
    db.columns = new Set(BASE);
    await athleteService.saveNotifications("io", { ...all, results: false });
    expect(Object.keys(db.saved[0]!).sort()).toEqual([...BASE].sort());
    await expect(athleteService.saveNotifications("io", { ...all, rank_passes: true })).rejects.toBeTruthy();
  });
});
