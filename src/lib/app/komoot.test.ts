import { describe, expect, it } from "vitest";
import { komootEmbedUrl, komootTour, komootTourUrl, normalizeKomootLink } from "./komoot";

describe("komootTour", () => {
  it("reads the tour from the links Komoot gives", () => {
    expect(komootTour("https://www.komoot.com/tour/123456789")).toEqual({ id: "123456789", shareToken: null });
    expect(komootTour("  https://www.komoot.com/it-it/tour/42?ref=wtd ")).toEqual({ id: "42", shareToken: null });
    expect(komootTour("https://komoot.de/tour/42?share_token=aBc-12_3&ref=wtd")).toEqual({ id: "42", shareToken: "aBc-12_3" });
    expect(komootTour("https://www.komoot.com/tour/42/embed?profile=1")).toEqual({ id: "42", shareToken: null });
    expect(komootTour("https://www.komoot.com/it-IT/tour/42?share_token=abc")).toEqual({ id: "42", shareToken: "abc" });
  });
  it("refuses what is not a Komoot tour, as the database does", () => {
    for (const bad of ["", null, "http://www.komoot.com/tour/1", "https://www.strava.com/routes/1", "https://www.komoot.com/user/1",
      "https://www.komoot.com.evil.com/tour/1", "https://evil.com/?x=https://www.komoot.com/tour/1", "javascript:alert(1)", `https://www.komoot.com/tour/1?x=${"a".repeat(500)}`])
      expect(komootTour(bad)).toBeNull();
  });
  it("drops a share token with strange characters instead of putting it in the address", () => {
    expect(komootTour("https://www.komoot.com/tour/42?share_token=a%22%3E%3Cscript")?.shareToken).toBeNull();
  });
});

describe("normalizeKomootLink", () => {
  it("writes the language in lowercase and leaves the rest as it is", () => {
    expect(normalizeKomootLink(" https://www.komoot.com/it-IT/tour/42?share_token=aBc ")).toBe("https://www.komoot.com/it-it/tour/42?share_token=aBc");
    expect(normalizeKomootLink("https://komoot.de/tour/42")).toBe("https://komoot.de/tour/42");
  });
});

describe("komoot addresses", () => {
  it("builds the map and the link, keeping the share token", () => {
    const shared = { id: "42", shareToken: "abc" }, open = { id: "42", shareToken: null };
    expect(komootEmbedUrl(shared)).toBe("https://www.komoot.com/tour/42/embed?share_token=abc&profile=1");
    expect(komootEmbedUrl(open)).toBe("https://www.komoot.com/tour/42/embed?profile=1");
    expect(komootTourUrl(shared)).toBe("https://www.komoot.com/tour/42?share_token=abc");
    expect(komootTourUrl(open)).toBe("https://www.komoot.com/tour/42");
  });
});
