"use client";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import type { FavoriteRow } from "@/types/favorites";

interface RemoveFavoriteDialogProps {
  /** The favorite asked to be removed; null = closed. */
  row: FavoriteRow | null;
  onCancel: () => void;
  onConfirm: (row: FavoriteRow) => void;
}

/** ⭐ on a favorite asks first: nothing is removed until "Retirer". */
export function RemoveFavoriteDialog({ row, onCancel, onConfirm }: RemoveFavoriteDialogProps) {
  return (
    <AlertDialog open={row !== null} onOpenChange={(open) => !open && onCancel()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Retirer cette question des favoris ?</AlertDialogTitle>
          <AlertDialogDescription className="line-clamp-3 break-words">
            {row ? `« ${row.excerpt} » · ${row.courseName}` : ""}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Garder</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={() => row && onConfirm(row)}>
            Retirer
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
