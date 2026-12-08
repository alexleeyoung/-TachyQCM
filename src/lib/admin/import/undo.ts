/** "Annuler l'import" stays possible this long after the import. */
export const UNDO_WINDOW_MS = 24 * 60 * 60 * 1000;

export function canUndoImport(imp: { createdAt: Date; undoneAt: Date | null }, now: Date): boolean {
  return imp.undoneAt === null && now.getTime() - imp.createdAt.getTime() <= UNDO_WINDOW_MS;
}
