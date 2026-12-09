"use client";

import { Check, FilePlus2, FolderPlus, Inbox, X } from "lucide-react";
import { useId, useState, useTransition } from "react";
import { toast } from "sonner";

import { completeRequestAction, createRequestedCourseAction, rejectRequestAction } from "@/actions/admin/team";
import { ExamFormSheet, type ExamSheetTarget } from "@/components/admin/exams/ExamFormSheet";
import { RelativeTime } from "@/components/admin/kit/RelativeTime";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { REQUEST_NOTE_MAX, REQUEST_STATUS_LABELS, requestLabel } from "@/lib/admin/team";
import { cn } from "@/lib/utils";
import type { ExamFormOptions } from "@/types/admin-exams";
import type { ContentRequestRow, RequestLists } from "@/types/admin-team";

interface RequestsInboxProps {
  faculty: string;
  requests: RequestLists;
  options: ExamFormOptions;
  now: number;
}

/** T3 on the team page: the sub admins' requests; "Créer" opens the exam form or the course name, pre-filled. */
export function RequestsInbox({ faculty, requests, options, now }: RequestsInboxProps) {
  const [sheet, setSheet] = useState<{ target: ExamSheetTarget; requestId: string } | null>(null);
  const [course, setCourse] = useState<ContentRequestRow | null>(null);
  const [rejecting, setRejecting] = useState<ContentRequestRow | null>(null);
  const [pending, start] = useTransition();

  function complete(id: string, resultId: string | null, message: string) {
    start(async () => {
      const result = await completeRequestAction({ faculty, id, resultId });
      if (!result.success) return void toast.error(result.error);
      toast.success(message);
    });
  }

  function createExam(r: ContentRequestRow) {
    setSheet({
      requestId: r.id,
      target: {
        mode: "create",
        prefill: { facultyYearId: r.facultyYearId, moduleId: r.moduleId, kind: r.examKind ?? undefined, examYear: r.examYear ?? undefined, period: r.period ?? undefined },
      },
    });
  }

  return (
    <div className="grid gap-6">
      <section aria-labelledby="requests-open" className="grid gap-3">
        <h2 id="requests-open" className="text-sm font-semibold">
          En attente · {requests.open.length}
        </h2>
        {requests.open.length === 0 ? (
          <Empty className="rounded-2xl border">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <Inbox />
              </EmptyMedia>
              <EmptyTitle>Aucune demande en attente</EmptyTitle>
              <EmptyDescription>Les sous-admins demandent ici les examens et les cours qui manquent.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <ul className="grid gap-3">
            {requests.open.map((r) => (
              <li key={r.id}>
                <RequestCard request={r} now={now}>
                  {r.kind === "EXAM" ? (
                    <Button size="sm" onClick={() => createExam(r)}>
                      <FilePlus2 /> Créer l&apos;examen
                    </Button>
                  ) : (
                    <Button size="sm" onClick={() => setCourse(r)}>
                      <FolderPlus /> Créer le cours
                    </Button>
                  )}
                  <Button size="sm" variant="outline" disabled={pending} onClick={() => complete(r.id, null, "Demande marquée comme traitée.")}>
                    <Check /> Déjà fait
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setRejecting(r)}>
                    <X /> Refuser
                  </Button>
                </RequestCard>
              </li>
            ))}
          </ul>
        )}
      </section>

      {requests.handled.length > 0 && (
        <section aria-labelledby="requests-handled" className="grid gap-3">
          <h2 id="requests-handled" className="text-sm font-semibold text-muted-foreground">
            Traitées récemment
          </h2>
          <ul className="grid gap-3">
            {requests.handled.map((r) => (
              <li key={r.id}>
                <RequestCard request={r} now={now} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {sheet && (
        <ExamFormSheet
          key={sheet.requestId}
          target={sheet.target}
          options={options}
          onClose={() => setSheet(null)}
          // The request is done with the new exam (an exam that already exists: "Déjà fait")
          onCreated={(examId) => complete(sheet.requestId, examId, "Examen créé et demande traitée.")}
        />
      )}
      <CreateCourseDialog faculty={faculty} request={course} onClose={() => setCourse(null)} />
      <RejectRequestDialog faculty={faculty} request={rejecting} onClose={() => setRejecting(null)} />
    </div>
  );
}

const STATUS_TONE: Record<ContentRequestRow["status"], string> = {
  OPEN: "",
  DONE: "bg-correct/10 text-correct",
  REJECTED: "bg-wrong/10 text-wrong",
};

function RequestCard({ request: r, now, children }: { request: ContentRequestRow; now: number; children?: React.ReactNode }) {
  return (
    <Card className="gap-2 px-4 py-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-medium">
            <span className="text-muted-foreground">{r.kind === "EXAM" ? "Examen" : "Cours"} · </span>
            {requestLabel(r)}
          </p>
          <p className="text-xs text-muted-foreground">
            {r.studyYearName} · demandé par {r.requestedBy?.name ?? "un compte supprimé"} <RelativeTime iso={r.createdAt} now={now} />
          </p>
        </div>
        {r.status !== "OPEN" && (
          <Badge variant="secondary" className={cn(STATUS_TONE[r.status])}>
            {REQUEST_STATUS_LABELS[r.status]}
            {r.handledByName && ` par ${r.handledByName}`}
          </Badge>
        )}
      </div>
      {r.note && <p className="rounded-lg bg-muted/60 px-3 py-2 text-sm">« {r.note} »</p>}
      {r.responseNote && <p className="text-sm text-muted-foreground">Réponse : « {r.responseNote} »</p>}
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </Card>
  );
}

function CreateCourseDialog({ faculty, request, onClose }: { faculty: string; request: ContentRequestRow | null; onClose: () => void }) {
  return (
    <Dialog open={request !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">{request && <CreateCourseForm key={request.id} faculty={faculty} request={request} onClose={onClose} />}</DialogContent>
    </Dialog>
  );
}

function CreateCourseForm({ faculty, request, onClose }: { faculty: string; request: ContentRequestRow; onClose: () => void }) {
  const [name, setName] = useState(request.courseName ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const nameId = useId();

  function submit(event: React.FormEvent) {
    event.preventDefault();
    start(async () => {
      const result = await createRequestedCourseAction({ faculty, id: request.id, name });
      if (!result.success) return setError(result.fieldErrors?.name?.[0] ?? result.error);
      toast.success(`Cours « ${name.trim()} » créé dans ${request.moduleName}.`);
      onClose();
    });
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <DialogHeader>
        <DialogTitle>Créer le cours</DialogTitle>
        <DialogDescription>
          Dans {request.moduleName} ({request.studyYearName}). Corrige le nom si besoin : la demande sera marquée comme traitée.
        </DialogDescription>
      </DialogHeader>
      <div className="grid gap-1.5">
        <Label htmlFor={nameId}>Nom du cours</Label>
        <Input id={nameId} value={name} maxLength={120} onChange={(e) => setName(e.target.value)} aria-invalid={error ? true : undefined} />
        {error && <p className="text-sm text-destructive">{error}</p>}
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Annuler
        </Button>
        <Button type="submit" loading={pending} disabled={name.trim().length < 2}>
          Créer le cours
        </Button>
      </DialogFooter>
    </form>
  );
}

function RejectRequestDialog({ faculty, request, onClose }: { faculty: string; request: ContentRequestRow | null; onClose: () => void }) {
  const [note, setNote] = useState("");
  const [pending, start] = useTransition();
  const noteId = useId();

  function close() {
    setNote("");
    onClose();
  }

  function submit() {
    if (!request) return;
    start(async () => {
      const result = await rejectRequestAction({ faculty, id: request.id, note });
      if (!result.success) return void toast.error(result.error);
      toast.success("Demande refusée.");
      close();
    });
  }

  return (
    <Dialog open={request !== null} onOpenChange={(open) => !open && close()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Refuser la demande ?</DialogTitle>
          <DialogDescription>{request ? requestLabel(request) : ""}. Le sous-admin verra ta réponse sur son accueil.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-1.5">
          <Label htmlFor={noteId}>
            Réponse <span className="font-normal text-muted-foreground">(facultatif)</span>
          </Label>
          <Textarea id={noteId} value={note} rows={3} maxLength={REQUEST_NOTE_MAX} placeholder="Cet examen n'a pas eu lieu cette année-là…" onChange={(e) => setNote(e.target.value)} />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={close}>
            Annuler
          </Button>
          <Button variant="destructive" onClick={submit} loading={pending}>
            Refuser
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
