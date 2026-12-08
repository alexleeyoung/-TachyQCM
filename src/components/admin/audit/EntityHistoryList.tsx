"use client";

import { useState } from "react";

import { AuditEntryRow } from "@/components/admin/audit/AuditEntryRow";
import { AuditEntrySheet } from "@/components/admin/audit/AuditEntrySheet";
import type { AuditListItem } from "@/types/admin-audit";

/** Rows of an "Historique" card; each opens the same diff sheet as the log. */
export function EntityHistoryList({ items }: { items: AuditListItem[] }) {
  const [openId, setOpenId] = useState<string | null>(null);
  return (
    <>
      <ul className="divide-y border-t">
        {items.map((item) => (
          <li key={item.id}>
            <AuditEntryRow item={item} onOpen={setOpenId} compact />
          </li>
        ))}
      </ul>
      <AuditEntrySheet entryId={openId} onClose={() => setOpenId(null)} />
    </>
  );
}
