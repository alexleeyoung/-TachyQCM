import { describe, expect, it } from "vitest";

import { fieldErrorsOf, registerSchema, resetPasswordSchema } from "@/lib/auth/validation";

const valid = {
  name: "Amine Benali",
  email: "  Amine.Benali@Example.com ",
  password: "motdepasse1",
  confirmPassword: "motdepasse1",
  acceptTerms: "on",
  deviceId: "",
};

function errorsFor(input: Record<string, unknown>) {
  const result = registerSchema.safeParse(input);
  return result.success ? {} : fieldErrorsOf(result.error);
}

describe("registerSchema", () => {
  it("accepts a valid registration and normalizes the email", () => {
    const result = registerSchema.safeParse(valid);
    expect(result.success).toBe(true);
    expect(result.data?.email).toBe("amine.benali@example.com");
  });

  it("rejects an invalid email", () => {
    expect(errorsFor({ ...valid, email: "pas-un-email" }).email).toBeDefined();
  });

  it.each([
    ["too short", "abc123"],
    ["no digit", "motdepasse"],
    ["no letter", "12345678"],
  ])("rejects a password with %s", (_label, password) => {
    expect(errorsFor({ ...valid, password, confirmPassword: password }).password).toBeDefined();
  });

  it("rejects passwords that don't match, on the confirmation field", () => {
    const errors = errorsFor({ ...valid, confirmPassword: "autrechose1" });
    expect(errors.confirmPassword).toEqual(["Les mots de passe ne correspondent pas."]);
  });

  it("requires the terms checkbox", () => {
    expect(errorsFor({ ...valid, acceptTerms: undefined }).acceptTerms).toBeDefined();
  });

  it("requires a name of at least 2 characters", () => {
    expect(errorsFor({ ...valid, name: " A " }).name).toBeDefined();
  });
});

describe("resetPasswordSchema", () => {
  it("applies the same password rules as registration", () => {
    const result = resetPasswordSchema.safeParse({ token: "t", password: "short", confirmPassword: "short" });
    expect(result.success).toBe(false);
  });
});
