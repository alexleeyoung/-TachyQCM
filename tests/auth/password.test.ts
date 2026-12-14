import { describe, expect, it } from "vitest";

import { afterResetLoginPath, forgotPasswordHref, prefillEmail } from "@/lib/auth/password";
import { changePasswordSchema, fieldErrorsOf } from "@/lib/auth/validation";

describe("forgotPasswordHref", () => {
  it("carries a plausible email, lowercased and encoded", () => {
    expect(forgotPasswordHref(" Amine+Test@Example.com ")).toBe("/forgot-password?email=amine%2Btest%40example.com");
  });
  it("drops an empty or malformed email", () => {
    expect(forgotPasswordHref("")).toBe("/forgot-password");
    expect(forgotPasswordHref("amine")).toBe("/forgot-password");
    expect(forgotPasswordHref(null)).toBe("/forgot-password");
  });
});

describe("afterResetLoginPath", () => {
  it("prefills the email on the login page", () => {
    expect(afterResetLoginPath("a@b.dz")).toBe("/login?reset=1&email=a%40b.dz");
    expect(afterResetLoginPath(undefined)).toBe("/login?reset=1");
  });
});

describe("prefillEmail", () => {
  it("keeps only one plausible address", () => {
    expect(prefillEmail("a@b.dz")).toBe("a@b.dz");
    expect(prefillEmail(["a@b.dz", "c@d.dz"])).toBeUndefined();
    expect(prefillEmail("<script>@x")).toBeUndefined();
    expect(prefillEmail(`${"a".repeat(250)}@b.dz`)).toBeUndefined();
  });
});

describe("changePasswordSchema", () => {
  const errorsFor = (input: Record<string, unknown>) => {
    const result = changePasswordSchema.safeParse(input);
    return result.success ? {} : fieldErrorsOf(result.error);
  };

  it("accepts a valid change", () => {
    expect(errorsFor({ currentPassword: "ancien-mdp1", password: "nouveau-mdp2", confirmPassword: "nouveau-mdp2" })).toEqual({});
  });
  it("requires the current password", () => {
    expect(errorsFor({ currentPassword: "", password: "nouveau-mdp2", confirmPassword: "nouveau-mdp2" }).currentPassword).toBeDefined();
  });
  it("applies the new-password rules and the confirmation", () => {
    expect(errorsFor({ currentPassword: "x", password: "court1", confirmPassword: "court1" }).password).toBeDefined();
    expect(errorsFor({ currentPassword: "x", password: "nouveau-mdp2", confirmPassword: "autre-mdp2" }).confirmPassword).toBeDefined();
  });
  it("refuses the same password", () => {
    expect(errorsFor({ currentPassword: "meme-mdp1", password: "meme-mdp1", confirmPassword: "meme-mdp1" }).password).toEqual([
      "Choisis un mot de passe différent de l'actuel.",
    ]);
  });
});
