"use client";

import { ArrowDown, ArrowUp, EllipsisVertical } from "lucide-react";

import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { MoveDirection } from "@/lib/admin/reorder";

interface ReorderButtonsProps {
  /** Row name, for the buttons' accessible names. */
  name: string;
  isFirst: boolean;
  isLast: boolean;
  /** Reorder makes no sense on a filtered or re-sorted list. */
  disabled?: boolean;
  onMove: (direction: MoveDirection) => void;
}

/** ↑ / ↓ buttons (keyboard friendly alternative to drag and drop). */
export function ReorderButtons({ name, isFirst, isLast, disabled = false, onMove }: ReorderButtonsProps) {
  return (
    <div className="flex shrink-0 flex-col md:flex-row">
      <Button variant="ghost" size="icon-xs" disabled={disabled || isFirst} onClick={() => onMove("up")} aria-label={`Monter ${name}`}>
        <ArrowUp />
      </Button>
      <Button variant="ghost" size="icon-xs" disabled={disabled || isLast} onClick={() => onMove("down")} aria-label={`Descendre ${name}`}>
        <ArrowDown />
      </Button>
    </div>
  );
}

/** The row's ⋮ menu; children are `DropdownMenuItem`s. */
export function RowMenu({ name, children }: { name: string; children: React.ReactNode }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={`Actions pour ${name}`}>
          <EllipsisVertical />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-44">
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
