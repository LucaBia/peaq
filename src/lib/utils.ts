import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

/**
 * The names of the design rules of src/styles.css (table at the top of that file). tailwind-merge has to know them:
 * without this it would take `text-body-sm` for a colour and drop it next to `text-muted-foreground`, and it would
 * not let `rounded-full` or `min-h-button` of a variant win over `rounded-card` or `min-h-cta` of the base.
 */
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      text: ["giant", "hero", "figure", "page-title", "section-title", "lead", "card-title", "body", "body-sm", "note", "label"],
      tracking: ["label"],
      radius: ["mark", "box", "card", "sheet"],
      spacing: ["tap", "button", "row", "cta", "page", "sheet", "poster-band"],
      aspect: ["photo", "photo-strip"],
      shadow: ["raised", "floating", "bar"],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
