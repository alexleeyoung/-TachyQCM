import { Suspense } from "react";

import { ADMIN_ROOT } from "@/lib/faculty/paths";
import type { Params } from "@/lib/sessions/url";
import { redirectLegacyAdminPath } from "@/server/admin/legacy-redirect";

/** Old bookmark: `/admin/structure` → `/admin/<faculty>/structure`. */
export default function LegacyStructurePage({ searchParams }: PageProps<"/admin/structure">) {
  return (
    <Suspense fallback={null}>
      <Redirect searchParams={searchParams} />
    </Suspense>
  );
}

async function Redirect({ searchParams }: { searchParams: Promise<Params> }) {
  return redirectLegacyAdminPath(`${ADMIN_ROOT}/structure`, searchParams);
}
