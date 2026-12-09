"use client";

import Link from "next/link";
import { UserMinus } from "lucide-react";
import { useId, useState, useTransition } from "react";
import { toast } from "sonner";

import { assignExamsAction, unassignExamAction } from "@/actions/admin/team";
import { AssigneeChip } from "@/components/admin/team/AssigneeChip";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { teamPath } from "@/lib/admin/team";
import { formatShortDate } from "@/lib/format";
import type { ExamAssignee, TeamMemberRef } from "@/types/admin-team";

interface ExamAssignmentCardProps {
  faculty: string;
  examId: string;
  assignee: ExamAssignee | null | undefined;
  team: TeamMemberRef[];
}

/** T1 on the admin exam page: who types it, give it to a sub admin of the faculty, or take it back. */
export function ExamAssignmentCard({ faculty, examId, assignee, team }: ExamAssignmentCardProps) {
  const [userId, setUserId] = useState("");
  const [pending, start] = useTransition();
  const selectId = useId();
  const choices = team.filter((m) => m.id !== assignee?.id);

  function assign() {
    start(async () => {
      const result = await assignExamsAction({ faculty, userId, examIds: [examId] });
      if (!result.success) return void toast.error(result.error);
      toast.success(`Examen attribué à ${team.find((m) => m.id === userId)?.name ?? "ce sous-admin"}.`);
      setUserId("");
    });
  }

  function unassign() {
    start(async () => {
      const result = await unassignExamAction({ faculty, examId });
      if (!result.success) return void toast.error(result.error);
      toast.success("Attribution retirée.");
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Attribution</CardTitle>
        <CardDescription>
          {assignee
            ? assignee.doneAt
              ? `Terminé le ${formatShortDate(assignee.doneAt)}`
              : `En cours de saisie depuis le ${formatShortDate(assignee.assignedAt)}`
            : "Aucun sous-admin ne saisit cet examen."}
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3">
        {assignee && (
          <div className="flex items-center justify-between gap-2">
            <AssigneeChip assignee={assignee} />
            <Button variant="ghost" size="sm" onClick={unassign} disabled={pending}>
              <UserMinus /> Retirer
            </Button>
          </div>
        )}
        {team.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Aucun sous-admin dans l&apos;équipe.{" "}
            <Link href={teamPath(faculty)} className="text-primary hover:underline">
              Voir l&apos;équipe
            </Link>
          </p>
        ) : (
          choices.length > 0 && (
            <div className="grid gap-1.5">
              <Label htmlFor={selectId}>{assignee ? "Réattribuer à" : "Attribuer à"}</Label>
              <div className="flex gap-2">
                <Select value={userId} onValueChange={setUserId}>
                  <SelectTrigger id={selectId} className="min-w-0 flex-1">
                    <SelectValue placeholder="Choisis un sous-admin" />
                  </SelectTrigger>
                  <SelectContent>
                    {choices.map((m) => (
                      <SelectItem key={m.id} value={m.id}>
                        {m.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button onClick={assign} disabled={!userId} loading={pending}>
                  Attribuer
                </Button>
              </div>
            </div>
          )
        )}
      </CardContent>
    </Card>
  );
}
