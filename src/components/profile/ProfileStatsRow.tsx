import type { ProfileStats } from "@/types/profile";

/** Numbers of the profile in this faculty. */
export function ProfileStatsRow({ stats }: { stats: ProfileStats }) {
  const items = [
    { label: stats.comments > 1 ? "Commentaires" : "Commentaire", value: stats.comments },
    { label: "▲ reçus", value: stats.ups },
    { label: stats.repliesReceived > 1 ? "Réponses reçues" : "Réponse reçue", value: stats.repliesReceived },
    { label: "Meilleur commentaire", value: stats.bestUps, suffix: " ▲" },
  ];
  return (
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {items.map((item) => (
        <div key={item.label} className="grid gap-0.5 rounded-2xl border bg-card p-3 shadow-card">
          <dt className="text-xs text-muted-foreground">{item.label}</dt>
          <dd className="text-xl font-semibold tabular-nums">
            {item.value}
            {item.suffix}
          </dd>
        </div>
      ))}
    </dl>
  );
}
