import { TriangleAlert } from "lucide-react";

/** A case mixing drafts and published questions: students get it without the drafts. */
export function MixedCaseWarning() {
  return (
    <p className="flex items-start gap-1.5 text-xs text-amber-700 dark:text-amber-400">
      <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
      Le cas sera servi incomplet : ses brouillons ne sont pas proposés aux étudiants tant qu&apos;ils ne sont pas publiés.
    </p>
  );
}
