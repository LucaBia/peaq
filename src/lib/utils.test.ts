import { expect, test } from "vitest";
import { cn } from "@/lib/utils";
test("cn", () => {
  expect(cn("text-body-sm", "text-muted-foreground")).toBe("text-body-sm text-muted-foreground");
  expect(cn("text-lead", "text-body")).toBe("text-body");
  expect(cn("text-lead text-primary", "text-white")).toBe("text-lead text-white");
  expect(cn("rounded-card", "rounded-full")).toBe("rounded-full");
  expect(cn("min-h-cta", "min-h-button")).toBe("min-h-button");
  expect(cn("px-4", "px-page")).toBe("px-page");
  expect(cn("shadow-sm", "shadow-raised")).toBe("shadow-raised");
  expect(cn("size-tap", "size-12")).toBe("size-12");
  expect(cn("tracking-tight", "tracking-label")).toBe("tracking-label");
  expect(cn("bg-muted", "bg-disabled")).toBe("bg-disabled");
  expect(cn("text-ink", "text-disabled-foreground")).toBe("text-disabled-foreground");
  expect(cn("text-label", "text-ink")).toBe("text-label text-ink");
  expect(cn("rounded-t-sheet", "rounded-t-card")).toBe("rounded-t-card");
});
