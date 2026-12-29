import { rows, rpc, type DbFunction } from "@/lib/app/rpc";

/**
 * Blocked words (docs/sql/49): a text written by an athlete (lobby message, club post, club name, club outing,
 * username) that contains one of them as a whole word is refused by the database with «blocked_word» before it is
 * published. Admins read, add and remove the words from Admin › Segnalazioni. The functions are newer than the
 * generated types: they go through a cast until the types are regenerated.
 */
const fn = (name: string) => name as DbFunction;

/** A row of `admin_blocked_words`: `created_by_username` is null for the words of the starting list. */
export type BlockedWord = { word: string; created_at: string; created_by_username: string | null };

/** The same limits as the database (`admin_add_blocked_word` refuses anything else with «invalid_word»). */
export const WORD_MIN = 3, WORD_MAX = 40;
/** A word as the database stores it: no spaces around, lower case. */
export const cleanWord = (v: string) => v.trim().toLowerCase();
/** What is wrong with the word typed in the field, or null: it is what the switched-off button says. */
export type WordProblem = "needWord" | "noSpaces" | "tooShort" | "tooLong";
export function wordProblem(v: string): WordProblem | null {
  const w = cleanWord(v);
  if (!w) return "needWord";
  if (/\s/.test(w)) return "noSpaces";
  if (w.length < WORD_MIN) return "tooShort";
  return w.length > WORD_MAX ? "tooLong" : null;
}
/** True when the database refused the word itself («invalid_word»), not the network or the permissions. */
export const isInvalidWord = (e: unknown) => String((e as { message?: unknown } | null)?.message ?? "").includes("invalid_word");

export const adminBlockedWords = {
  /** In alphabetical order. Throws when the functions are not on the database yet: the section then stays hidden. */
  list: () => rows<BlockedWord>(fn("admin_blocked_words")),
  /** true when the word was added, false when it was already in the list. Throws «invalid_word». */
  async add(word: string): Promise<boolean> {
    const { data, error } = await rpc(fn("admin_add_blocked_word"), { _word: cleanWord(word) });
    if (error) throw error;
    return data !== false;
  },
  /** true when the word was removed, false when it was not in the list any more. */
  async remove(word: string): Promise<boolean> {
    const { data, error } = await rpc(fn("admin_remove_blocked_word"), { _word: word });
    if (error) throw error;
    return data !== false;
  },
};
