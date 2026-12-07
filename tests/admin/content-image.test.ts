import { describe, expect, it } from "vitest";

import {
  checkContentImage,
  CONTENT_IMAGE_MAX_BYTES,
  contentImageKey,
  defaultImageAlt,
  isAllowedImageUrl,
  publicObjectUrl,
} from "@/lib/admin/content-image";
import { emptyForm, formFromSaved, isBlankForm } from "@/lib/admin/question-form";
import { caseFieldsSchema, caseFormErrors } from "@/lib/validations/admin/cases";
import { imageFields, questionFieldsSchema } from "@/lib/validations/admin/question";

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
const WEBP = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);
const PDF = new TextEncoder().encode("%PDF-1.7 …");

describe("checkContentImage", () => {
  it("accepts JPEG, PNG and WebP by their bytes", () => {
    expect(checkContentImage(PNG)).toMatchObject({ ok: true, type: { ext: "png" } });
    expect(checkContentImage(WEBP)).toMatchObject({ ok: true, type: { ext: "webp" } });
    expect(checkContentImage(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toMatchObject({ ok: true, type: { ext: "jpg" } });
  });

  it("refuses other files, empty ones and those over 1 MB", () => {
    expect(checkContentImage(PDF)).toEqual({ ok: false, problem: "not_image" });
    expect(checkContentImage(new Uint8Array())).toEqual({ ok: false, problem: "empty" });
    const big = new Uint8Array(CONTENT_IMAGE_MAX_BYTES + 1);
    big.set(WEBP);
    expect(checkContentImage(big)).toEqual({ ok: false, problem: "too_large" });
  });
});

describe("contentImageKey / isAllowedImageUrl", () => {
  const base = "https://img.example.com/";

  it("puts images under questions/<faculty>/<year>/", () => {
    expect(contentImageKey("fac1", new Date("2026-12-07T10:00:00Z"), "abc", "webp")).toBe("questions/fac1/2026/abc.webp");
    expect(publicObjectUrl(base, "questions/x.webp")).toBe("https://img.example.com/questions/x.webp");
  });

  it("accepts the faculty's own uploads and the stored value only", () => {
    const own = publicObjectUrl(base, "questions/fac1/2026/abc.webp");
    expect(isAllowedImageUrl(own, { publicBase: base, facultyId: "fac1", previous: null })).toBe(true);
    // Another faculty's image, an emblem, any other site
    expect(isAllowedImageUrl(own, { publicBase: base, facultyId: "fac2", previous: null })).toBe(false);
    expect(isAllowedImageUrl(publicObjectUrl(base, "faculties/fac1/e.png"), { publicBase: base, facultyId: "fac1", previous: null })).toBe(false);
    expect(isAllowedImageUrl("https://evil.example/x.png", { publicBase: base, facultyId: "fac1", previous: null })).toBe(false);
    // Already saved (e.g. the seed's /seed/… placeholders)
    expect(isAllowedImageUrl("/seed/ecg.png", { publicBase: undefined, facultyId: "fac1", previous: "/seed/ecg.png" })).toBe(true);
    expect(isAllowedImageUrl(own, { publicBase: undefined, facultyId: "fac1", previous: null })).toBe(false);
  });

  it("default alt texts", () => {
    expect(defaultImageAlt("question", 3)).toBe("Image de la question 3");
    expect(defaultImageAlt("case", 2)).toBe("Image du cas clinique 2");
  });
});

describe("image fields of the forms", () => {
  it("'' becomes null, and the alt text goes only with an image", () => {
    expect(imageFields({ imageUrl: "", imageAlt: "ECG" })).toEqual({ imageUrl: null, imageAlt: null });
    expect(imageFields({ imageUrl: "u", imageAlt: "" })).toEqual({ imageUrl: "u", imageAlt: null });
    expect(imageFields({ imageUrl: "u", imageAlt: "ECG" })).toEqual({ imageUrl: "u", imageAlt: "ECG" });
  });

  it("question form keeps the image, and an image alone is not a blank form", () => {
    const values = { ...emptyForm(), type: "QROC" as const, courseId: "c", statement: "Quel est le diagnostic ?", answerText: "IDM", imageUrl: "u", imageAlt: " ECG " };
    expect(questionFieldsSchema.parse(values)).toMatchObject({ imageUrl: "u", imageAlt: "ECG" });
    expect(isBlankForm({ ...emptyForm(), imageUrl: "u" })).toBe(false);
    const saved = formFromSaved({ type: "QROC", courseId: "c", statement: "s", options: [], answerText: "a", explanation: null, status: "DRAFT", imageUrl: "u", imageAlt: null });
    expect(saved).toMatchObject({ imageUrl: "u", imageAlt: "" });
  });

  it("case form: statement required, image optional", () => {
    expect(caseFieldsSchema.parse({ statement: "  Un homme de 54 ans, tabagique…  " })).toEqual({ statement: "Un homme de 54 ans, tabagique…", imageUrl: null, imageAlt: null });
    expect(caseFormErrors({ statement: "court" }).statement).toMatch(/au moins/);
    expect(caseFormErrors({ statement: "Un homme de 54 ans…", imageUrl: "u", imageAlt: "x".repeat(201) }).imageAlt).toMatch(/au plus/);
  });
});
