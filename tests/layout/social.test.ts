import { describe, expect, it } from "vitest";

import { SOCIAL_LINKS, visibleSocialLinks } from "@/lib/constants/social";

describe("visibleSocialLinks", () => {
  it("keeps the four networks in order", () => {
    expect(visibleSocialLinks().map((l) => l.network)).toEqual(["facebook", "whatsapp", "instagram", "telegram"]);
  });

  it("hides a link without an address", () => {
    const links = SOCIAL_LINKS.map((l) => (l.network === "whatsapp" ? { ...l, href: "  " } : l));
    expect(visibleSocialLinks(links).map((l) => l.network)).toEqual(["facebook", "instagram", "telegram"]);
  });

  it("only uses https addresses", () => {
    for (const link of SOCIAL_LINKS) expect(link.href).toMatch(/^https:\/\//);
  });
});
