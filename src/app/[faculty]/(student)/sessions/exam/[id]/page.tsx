import type { Metadata } from "next";

import { StatsRoute, statsMetadata } from "@/components/sessions/history/stats/StatsRoute";

type Props = PageProps<"/[faculty]/sessions/exam/[id]">;

export function generateMetadata({ params }: Props): Promise<Metadata> {
  return statsMetadata("exam", params);
}

export default function SessionStatsRoute({ params }: Props) {
  return <StatsRoute mode="exam" params={params} />;
}
