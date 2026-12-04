import { Suspense } from "react";

import { ADMIN_ROOT } from "@/lib/faculty/paths";
import type { Params } from "@/lib/sessions/url";
import { redirectLegacyAdminPath } from "@/server/admin/legacy-redirect";

/** Old bookmarks: `/admin/exams[/…]` → `/admin/<faculty>/exams[/…]`. */
export default function LegacyExamsPage({ params, searchParams }: PageProps<"/admin/exams/[[...rest]]">) {
  return (
    <Suspense fallback={null}>
      <Redirect params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Redirect({ params, searchParams }: { params: Promise<{ rest?: string[] }>; searchParams: Promise<Params> }) {
  const { rest = [] } = await params;
  const path = [`${ADMIN_ROOT}/exams`, ...rest.map(encodeURIComponent)].join("/");
  return redirectLegacyAdminPath(path, searchParams);
}
