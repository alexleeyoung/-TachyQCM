import { describe, expect, it } from "vitest";

import { inboxTabFromParams, inboxTabLabels } from "@/lib/comments/moderation";
import { publicIdentity, shortName, type IdentitySource } from "@/lib/profile/identity";
import { mainProfileReason } from "@/lib/profile/moderation";
import { avatarKeyFor, bioFirstLine, checkBio, checkDisplayName, isHandle, makeHandle, nextRenameAt, profilePath } from "@/lib/profile/rules";

const BASE = "https://cdn.example.test";

function user(over: Partial<IdentitySource> = {}): IdentitySource {
  return { id: "u1", name: "Amine Benali", displayName: null, image: null, avatarKey: null, showGooglePhoto: true, showFullName: true, ...over };
}

describe("publicIdentity", () => {
  it("prefers the uploaded photo, then the Google photo, then initials", () => {
    expect(publicIdentity(user({ avatarKey: "avatars/u1/a.webp", image: "https://g/p" }), BASE).avatarUrl).toBe(`${BASE}/avatars/u1/a.webp`);
    expect(publicIdentity(user({ image: "https://g/p" }), BASE).avatarUrl).toBe("https://g/p");
    expect(publicIdentity(user({ image: "https://g/p", showGooglePhoto: false }), BASE).avatarUrl).toBeNull();
    expect(publicIdentity(user(), BASE).initials).toBe("AB");
  });

  it("uses the display name, then the account name, then the anonymous name", () => {
    expect(publicIdentity(user({ displayName: "Dr Mina" }), BASE).name).toBe("Dr Mina");
    expect(publicIdentity(user({ displayName: "  " }), BASE).name).toBe("Amine Benali");
    expect(publicIdentity(user({ name: null }), BASE).name).toBe("Étudiant TachyQCM");
  });

  it("shortens the name when the full name is off", () => {
    expect(publicIdentity(user({ showFullName: false }), BASE).name).toBe("Amine B.");
    expect(publicIdentity(user({ name: null, showFullName: false }), BASE).name).toBe("Étudiant TachyQCM");
    expect(shortName("Amine")).toBe("Amine");
  });

  it("ignores the uploaded photo without a public URL", () => {
    expect(publicIdentity(user({ avatarKey: "avatars/u1/a.webp" }), undefined).avatarUrl).toBeNull();
  });
});

describe("checkDisplayName", () => {
  it("checks the length and needs a letter", () => {
    expect(checkDisplayName("A").ok).toBe(false);
    expect(checkDisplayName("x".repeat(41)).ok).toBe(false);
    expect(checkDisplayName("1234").ok).toBe(false);
    expect(checkDisplayName("  Amine   B.  ")).toEqual({ ok: true, value: "Amine B." });
  });

  it("refuses team-looking names, links and phone numbers", () => {
    expect(checkDisplayName("Équipe TachyQCM").ok).toBe(false);
    expect(checkDisplayName("Le vrai A.d.m.i.n").ok).toBe(false);
    expect(checkDisplayName("Mina www.site.com").ok).toBe(false);
    expect(checkDisplayName("Mina 0555 12 34 56").ok).toBe(false);
  });
});

describe("checkBio", () => {
  it("allows empty and refuses too long or links", () => {
    expect(checkBio("")).toEqual({ ok: true, value: "" });
    expect(checkBio("x".repeat(161)).ok).toBe(false);
    expect(checkBio("Voir https://x.dz").ok).toBe(false);
  });
});

describe("nextRenameAt", () => {
  const now = new Date("2026-12-12T10:00:00Z");
  it("locks the name for 30 days", () => {
    expect(nextRenameAt(null, now)).toBeNull();
    expect(nextRenameAt(new Date("2026-12-01T10:00:00Z"), now)?.toISOString()).toBe("2026-12-31T10:00:00.000Z");
    expect(nextRenameAt(new Date("2026-11-01T10:00:00Z"), now)).toBeNull();
  });
});

describe("handles", () => {
  it("uses the first name only, without accents", () => {
    expect(makeHandle("Amine Benali", "7k2p9x")).toBe("amine-7k2p9x");
    expect(makeHandle("Éléa", "abcdef")).toBe("elea-abcdef");
    expect(makeHandle(null, "abcdef")).toBe("etudiant-abcdef");
    expect(makeHandle("محمد", "abcdef")).toBe("etudiant-abcdef");
  });

  it("validates handles", () => {
    expect(isHandle("amine-7k2p9x")).toBe(true);
    expect(isHandle("Amine")).toBe(false);
    expect(isHandle("a--b")).toBe(false);
    expect(isHandle("ab")).toBe(false);
  });

  it("builds paths and keys", () => {
    expect(profilePath("oran", "amine-7k2p9x")).toBe("/oran/profil/amine-7k2p9x");
    expect(avatarKeyFor("u1", "abc", "webp")).toBe("avatars/u1/abc.webp");
    expect(bioFirstLine("Interne\nsuite")).toBe("Interne");
    expect(bioFirstLine("  ")).toBeNull();
  });
});

describe("profile reports", () => {
  it("picks the most reported reason", () => {
    expect(mainProfileReason({ BIO: 1, PHOTO: 2 })).toBe("PHOTO");
    expect(mainProfileReason({})).toBeNull();
  });

  it("adds the Profils tab to the inbox", () => {
    expect(inboxTabFromParams({ tab: "profiles" })).toBe("profiles");
    expect(inboxTabFromParams({ tab: "nope" })).toBe("reported");
    expect(inboxTabLabels({ reported: 1, hidden: 0, profiles: 2 }).profiles).toBe("Profils (2)");
  });
});
