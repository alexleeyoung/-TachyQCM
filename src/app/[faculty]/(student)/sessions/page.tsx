import { redirect } from "next/navigation";

import { facultyPath } from "@/lib/faculty/paths";
import { HISTORY_PATH } from "@/lib/sessions/history";

type Props = PageProps<"/[faculty]/sessions">;

/** `/sessions` (dashboard "Tout voir", bottom nav) opens the past QCM sessions, keeping the year. */
export default async function SessionsPage({ params, searchParams }: Props) {
  const [{ faculty }, { year }] = await Promise.all([params, searchParams]);
  const query = typeof year === "string" ? `?${new URLSearchParams({ year })}` : "";
  redirect(facultyPath(faculty, `${HISTORY_PATH}${query}`));
}
