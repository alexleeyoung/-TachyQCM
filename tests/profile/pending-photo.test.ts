import { describe, expect, it } from "vitest";

import { shownAvatarUrl, type PendingPhoto } from "@/lib/profile/pending-photo";

const GOOGLE = "https://lh3.googleusercontent.com/a/photo";
const UPLOADED = "https://pub.example.r2.dev/avatars/u1/abc.webp";
const upload: PendingPhoto = { kind: "upload", file: new File(["x"], "photo.webp", { type: "image/webp" }), previewUrl: "blob:preview" };

describe("shownAvatarUrl", () => {
  it("shows the saved photo while nothing waits", () => {
    expect(shownAvatarUrl({ avatarUrl: UPLOADED, googleImage: GOOGLE }, null)).toBe(UPLOADED);
  });

  it("shows the waiting choice instead of the saved photo", () => {
    const profile = { avatarUrl: UPLOADED, googleImage: GOOGLE };
    expect(shownAvatarUrl(profile, upload)).toBe("blob:preview");
    expect(shownAvatarUrl(profile, { kind: "google" })).toBe(GOOGLE);
    expect(shownAvatarUrl(profile, { kind: "none" })).toBeNull();
  });
});
