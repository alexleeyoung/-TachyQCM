import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { plural } from "@/lib/format";
import type { ActivityNumbers, UserActivity } from "@/types/admin-users";

const rate = (n: ActivityNumbers) => (n.answered > 0 ? `${Math.round((n.correct / n.answered) * 100)} %` : "—");
const number = (n: number) => n.toLocaleString("fr-FR");

/** Read-only: answers, success rate and sessions per faculty with the total; the streak is global. */
export function UserActivityCard({ activity }: { activity: UserActivity }) {
  const { total } = activity;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Activité</CardTitle>
        <CardDescription>
          {plural(activity.streakDays, "jour")} de série · toutes facultés
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3">
        <dl className="grid grid-cols-3 gap-2 text-center">
          <Stat term="Réponses" value={number(total.answered)} />
          <Stat term="Réussite" value={rate(total)} />
          <Stat term="Sessions" value={number(total.sessions)} />
        </dl>
        {activity.byFaculty.length > 1 && (
          <table className="w-full text-sm">
            <caption className="sr-only">Activité par faculté</caption>
            <thead className="text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="py-1 text-left font-normal">
                  Faculté
                </th>
                <th scope="col" className="py-1 text-right font-normal">
                  Réponses
                </th>
                <th scope="col" className="py-1 text-right font-normal">
                  Réussite
                </th>
                <th scope="col" className="py-1 text-right font-normal">
                  Sessions
                </th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {activity.byFaculty.map((f) => (
                <tr key={f.facultyId} data-faculty-color={f.color} className="border-t">
                  <th scope="row" className="py-1.5 text-left font-medium">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="size-2 rounded-full bg-faculty" aria-hidden="true" />
                      {f.name}
                    </span>
                  </th>
                  <td className="text-right">{number(f.answered)}</td>
                  <td className="text-right">{rate(f)}</td>
                  <td className="text-right">{number(f.sessions)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {activity.byFaculty.length === 1 && <p className="text-xs text-muted-foreground">Tout à {activity.byFaculty[0].name}.</p>}
      </CardContent>
    </Card>
  );
}

function Stat({ term, value }: { term: string; value: string }) {
  return (
    <div className="rounded-xl bg-muted/50 p-2">
      <dt className="text-xs text-muted-foreground">{term}</dt>
      <dd className="text-lg font-semibold tabular-nums">{value}</dd>
    </div>
  );
}
