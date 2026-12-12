import { describe, expect, it } from "vitest";

import {
  checkCommentBody,
  commentsOpenTo,
  decodeCursor,
  displayName,
  encodeCursor,
  isNewComment,
  mergePages,
  nameInitials,
  needsFold,
  normalizeBody,
  topLevel,
} from "@/lib/comments/rules";
import { shortcutFor } from "@/lib/sessions/shortcuts";

const key = (k: string) => ({ key: k, shiftKey: false, ctrlKey: false, metaKey: false, altKey: false });

describe("checkCommentBody", () => {
  it("cleans line breaks and spaces", () => {
    expect(normalizeBody("  Bonjour \r\n\r\n\r\n\r\nB est juste  ")).toBe("Bonjour\n\nB est juste");
    expect(checkCommentBody("  La réponse est B car… ")).toEqual({ ok: true, body: "La réponse est B car…" });
  });

  it("refuses too short and too long bodies", () => {
    expect(checkCommentBody("  ok ").ok).toBe(false);
    expect(checkCommentBody("a".repeat(1001)).ok).toBe(false);
    expect(checkCommentBody("a".repeat(1000)).ok).toBe(true);
  });

  it("refuses links, phone numbers and approval codes", () => {
    for (const body of [
      "Voir https://exemple.org/cours",
      "Cherche www.medecine-qcm sur Google",
      "Tout est sur monsite.com",
      "Écris-moi au 0661 23 45 67",
      "Appelle le +213 661234567",
      "Code dispo : TQ-ALG-7K2P-9XWD",
      "ancien code TQ-7K2P-9XWD à vendre",
    ]) {
      expect(checkCommentBody(body).ok, body).toBe(false);
    }
  });

  it("keeps medical text with numbers and dots", () => {
    for (const body of [
      "Na+ à 135 mmol/L, cf. Harrison chap. 12. La B est fausse.",
      "Dose : 0.5 mg/kg, puis 2 fois par jour pendant 10 jours (2019 P2).",
      "Le score est de 0612 points sur l'échelle ? Non, la C.",
    ]) {
      expect(checkCommentBody(body).ok, body).toBe(true);
    }
  });
});

describe("author display", () => {
  it("falls back when there is no name", () => {
    expect(displayName("  Amine   Benali ")).toBe("Amine Benali");
    expect(displayName(null)).toBe("Étudiant TachyQCM");
    expect(nameInitials("amine benali kader")).toBe("AB");
    expect(nameInitials("")).toBe("É");
  });

  it("picks the highest level", () => {
    expect(topLevel([{ slug: "3a", sortOrder: 3 }, { slug: "residanat", sortOrder: 7 }])?.slug).toBe("residanat");
    expect(topLevel([])).toBeNull();
  });
});

describe("cursor", () => {
  it("round-trips and refuses junk", () => {
    const c = { up: 4, at: "2026-12-12T10:00:00.000Z", id: "cmabc12345" };
    expect(decodeCursor(encodeCursor(c))).toEqual(c);
    expect(decodeCursor("x~y~z")).toBeNull();
    expect(decodeCursor("-1~2026-12-12T10:00:00.000Z~cmabc12345")).toBeNull();
    expect(decodeCursor("1~2026-12-12T10:00:00.000Z~bad id!")).toBeNull();
    expect(decodeCursor(null)).toBeNull();
  });

  it("merges pages without duplicates", () => {
    expect(mergePages([{ id: "a" }, { id: "b" }], [{ id: "b" }, { id: "c" }]).map((c) => c.id)).toEqual(["a", "b", "c"]);
  });
});

describe("display rules", () => {
  const now = Date.parse("2026-12-12T12:00:00Z");
  it("tags new comments without votes", () => {
    expect(isNewComment("2026-12-12T01:00:00Z", 0, now)).toBe(true);
    expect(isNewComment("2026-12-12T01:00:00Z", 1, now)).toBe(false);
    expect(isNewComment("2026-12-10T12:00:00Z", 0, now)).toBe(false);
  });

  it("folds long comments", () => {
    expect(needsFold("court")).toBe(false);
    expect(needsFold("a".repeat(361))).toBe(true);
    expect(needsFold("1\n2\n3\n4\n5\n6\n7")).toBe(true);
  });
});

describe("commentsOpenTo (beta flag)", () => {
  const student = { role: "USER", email: "Amine@Exemple.dz" };
  it("opens to everyone with mode all", () => {
    expect(commentsOpenTo(student, { mode: "all", betaEmails: undefined })).toBe(true);
  });
  it("beta: staff and listed students only", () => {
    expect(commentsOpenTo(student, { mode: undefined, betaEmails: undefined })).toBe(false);
    expect(commentsOpenTo(student, { mode: "beta", betaEmails: " autre@x.dz , amine@exemple.dz" })).toBe(true);
    expect(commentsOpenTo({ role: "SUB_ADMIN", email: "s@x.dz" }, { mode: undefined, betaEmails: "" })).toBe(true);
  });
});

describe("shortcut", () => {
  it("O opens the comments, C stays option C", () => {
    expect(shortcutFor(key("o"))).toEqual({ type: "comments" });
    expect(shortcutFor(key("c"))).toEqual({ type: "toggle", label: "C" });
  });
});
