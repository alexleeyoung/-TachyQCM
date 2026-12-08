import "server-only";

import { Prisma } from "@/generated/prisma/client";
import { AdminError } from "@/lib/admin/action-result";
import { moveItem, type MoveDirection, type Ordered } from "@/lib/admin/reorder";
import { writeAudit } from "@/server/audit";

// Shared by the admin services. Faculty years and levels: `src/server/admin/faculties.ts`.

type Tx = Prisma.TransactionClient;

export const CHANGED_MEANWHILE = "Modifié par quelqu'un d'autre entre-temps. Recharge la page.";

/** Order computed on the server from the real rows (never from the client's list), one audit row per moved row. */
export async function applyMoves(
  tx: Tx,
  list: Ordered[],
  id: string,
  direction: MoveDirection,
  entityType: string,
  actorId: string,
  /** The faculty the rows belong to (null for global levels; a faculty row is its own). */
  facultyId: string | null,
  update: (id: string, sortOrder: number) => Promise<unknown>,
): Promise<void> {
  if (!list.some((row) => row.id === id)) throw new AdminError("Élément introuvable.");
  const before = new Map(list.map((row) => [row.id, row.sortOrder]));
  for (const change of moveItem(list, id, direction)) {
    await update(change.id, change.sortOrder);
    await writeAudit(tx, {
      actorId,
      action: "UPDATE",
      entityType,
      entityId: change.id,
      facultyId: entityType === "faculty" ? change.id : facultyId,
      before: { sortOrder: before.get(change.id)! },
      after: { sortOrder: change.sortOrder },
    });
  }
}

export function rethrowUnique(message: string) {
  return (error: unknown): never => {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") throw new AdminError(message);
    throw error;
  };
}
