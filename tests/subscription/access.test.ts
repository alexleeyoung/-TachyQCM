import { describe, expect, it, vi } from "vitest";

// getAccessibleStudyYearIds must ignore a renewal period that hasn't started yet
const findUnique = vi.hoisted(() => vi.fn());
vi.mock("@/lib/prisma", () => ({
  prisma: { user: { findUnique }, studyYear: { findMany: vi.fn(async () => []) } },
}));

const { getAccessibleStudyYearIds } = await import("@/server/access");

describe("getAccessibleStudyYearIds", () => {
  it("only counts subscriptions that have started and not expired", async () => {
    findUnique.mockResolvedValue({ role: "USER", subscriptions: [{ studyYear: { id: "y3", unlocksAllYears: false } }] });
    expect(await getAccessibleStudyYearIds("u1")).toEqual(["y3"]);

    const where = findUnique.mock.calls[0][0].select.subscriptions.where;
    expect(where.startsAt.lte).toBeInstanceOf(Date);
    expect(where.expiresAt.gt).toBeInstanceOf(Date);
  });
});
