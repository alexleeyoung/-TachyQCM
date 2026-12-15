import { vi } from "vitest";

/**
 * Mocks of the Next.js modules a Server Action imports, for unit tests.
 *
 *   vi.mock("next/navigation", async () => (await import("../helpers/next")).navigationMock());
 *   vi.mock("next/cache", async () => (await import("../helpers/next")).cacheMock());
 *
 * redirect() / notFound() throw like the real ones, so assert them with
 * `await expect(action(input)).rejects.toThrow(redirectError("/alger/dashboard"))`.
 */

export function redirectError(url: string): string {
  return `REDIRECT:${url}`;
}

export function navigationMock() {
  return {
    redirect: vi.fn((url: string) => {
      throw new Error(redirectError(url));
    }),
    permanentRedirect: vi.fn((url: string) => {
      throw new Error(redirectError(url));
    }),
    notFound: vi.fn(() => {
      throw new Error("NOT_FOUND");
    }),
  };
}

export function cacheMock() {
  return {
    updateTag: vi.fn(),
    revalidateTag: vi.fn(),
    revalidatePath: vi.fn(),
    refresh: vi.fn(),
    cacheTag: vi.fn(),
    cacheLife: vi.fn(),
  };
}
