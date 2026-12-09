"use client";

import Link from "next/link";
import {
  ArrowRightFromLine,
  FileQuestion,
  FileWarning,
  Flag,
  FolderInput,
  Image as ImageIcon,
  ListOrdered,
  Plus,
  Stethoscope,
  TriangleAlert,
  UserRound,
} from "lucide-react";

import { MoveToPositionDialog } from "@/components/admin/cases/MoveToPositionDialog";
import { useOrdering, type Ordering } from "@/components/admin/cases/use-ordering";
import { ReorderButtons, RowMenu } from "@/components/admin/kit/RowControls";
import { StatusBadge } from "@/components/admin/kit/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from "@/components/ui/dropdown-menu";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { TYPE_FILTER_META } from "@/lib/constants/question-types";
import type { Role } from "@/lib/auth/roles";
import { plural } from "@/lib/format";
import { can, canEditCase, canEditQuestion } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import type { OutlineItem, OutlineQuestion } from "@/types/admin-exams";

export interface OutlinePaths {
  /** The editor of a new question in this exam. */
  newQuestion: string;
  /** Prefix of a question's editor: `${questionBase}${id}`. */
  questionBase: string;
  /** A new clinical case in this exam. */
  newCase: string;
  /** Prefix of a case page: `${caseBase}${id}`. */
  caseBase: string;
}

interface ExamOutlineProps {
  examId: string;
  items: OutlineItem[];
  deleted: number;
  paths: OutlinePaths;
  /** Who looks: admins move anything; sub admins add, and move their own items only. */
  viewer: Viewer;
}

type Viewer = { id: string; role: Role };

type CaseItem = Extract<OutlineItem, { kind: "case" }>;

/** Some questions published, some drafts: students get the case without the drafts. */
export function isMixedCase(questions: Pick<OutlineQuestion, "status">[]): boolean {
  return questions.some((q) => q.status === "PUBLISHED") && questions.some((q) => q.status === "DRAFT");
}

function caseLabel(c: CaseItem): string {
  return `Cas clinique ${c.number}`;
}

/** Someone else's item (sub admins): who typed it, instead of the move controls. */
function AuthorChip({ name }: { name: string | null }) {
  return (
    <span className="inline-flex max-w-32 items-center gap-1 rounded-md bg-muted px-1.5 py-0.5 text-xs text-muted-foreground" title={`Saisie par ${name ?? "un admin"} · lecture seule`}>
      <UserRound className="size-3 shrink-0" aria-hidden="true" />
      <span className="truncate">{name ?? "Admin"}</span>
    </span>
  );
}

/**
 * Questions and clinical cases in exam order, as students get them. Numbers follow that
 * order; a row opens the editor. Blocks (a standalone question or a whole case) and the
 * questions inside a case move with ↑ / ↓ or "Déplacer en position…".
 */
export function ExamOutline({ examId, items, deleted, paths, viewer }: ExamOutlineProps) {
  const ordering = useOrdering();
  const ordered = items.flatMap((item) => (item.kind === "question" ? [item.question] : item.questions));
  const numbers = new Map(ordered.map((q, i) => [q.id, i + 1]));
  const cases = items.filter((i): i is CaseItem => i.kind === "case");
  const canEdit = can(viewer.role, "question.create");
  const ownQuestion = (q: OutlineQuestion) => canEditQuestion(viewer, q.createdById);
  const ownCase = (c: CaseItem) => canEditCase(viewer, c.createdById);
  // A question goes only into a case the viewer may change
  const targetCases = cases.filter(ownCase);

  return (
    <Card className="gap-0 py-0">
      <CardHeader className="border-b py-4">
        <CardTitle>Contenu</CardTitle>
        <CardAction className="flex gap-2">
          <Button size="sm" asChild>
            <Link href={paths.newQuestion}>
              <Plus aria-hidden="true" /> Question
            </Link>
          </Button>
          {canEdit && (
            <Button size="sm" variant="outline" asChild>
              <Link href={paths.newCase}>
                <Plus aria-hidden="true" /> Cas
              </Link>
            </Button>
          )}
        </CardAction>
      </CardHeader>
      <CardContent className="px-0">
        {items.length === 0 ? (
          <Empty className="py-10">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <FileQuestion aria-hidden="true" />
              </EmptyMedia>
              <EmptyTitle>Aucune question pour l&apos;instant</EmptyTitle>
              <EmptyDescription>Ajoute la première avec « + Question », ou un cas clinique avec « + Cas ».</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <ol className="divide-y" aria-label="Contenu de l'examen" aria-busy={ordering.pending || undefined}>
            {items.map((item, index) =>
              item.kind === "question" ? (
                <QuestionRow
                  key={item.question.id}
                  q={item.question}
                  number={numbers.get(item.question.id)!}
                  href={`${paths.questionBase}${item.question.id}`}
                  controls={
                    ownQuestion(item.question) ? (
                      <BlockControls
                        ordering={ordering}
                        examId={examId}
                        block={{ kind: "question", id: item.question.id }}
                        name={`la question ${numbers.get(item.question.id)}`}
                        index={index}
                        count={items.length}
                      >
                        <MoveIntoCaseMenu ordering={ordering} questionId={item.question.id} cases={targetCases} />
                      </BlockControls>
                    ) : (
                      <AuthorChip name={item.question.authorName} />
                    )
                  }
                />
              ) : (
                <CaseBlock
                  key={item.id}
                  item={item}
                  numbers={numbers}
                  paths={paths}
                  controls={
                    ownCase(item) ? (
                      <BlockControls ordering={ordering} examId={examId} block={{ kind: "case", id: item.id }} name={`le ${caseLabel(item).toLowerCase()}`} index={index} count={items.length}>
                        <DropdownMenuItem asChild>
                          <Link href={`${paths.caseBase}${item.id}/questions/new`}>
                            <Plus /> Question dans ce cas
                          </Link>
                        </DropdownMenuItem>
                      </BlockControls>
                    ) : (
                      <AuthorChip name={item.authorName} />
                    )
                  }
                  questionControls={(q, i) =>
                    ownCase(item) && ownQuestion(q) ? (
                      <CaseQuestionControls ordering={ordering} caseItem={item} questionId={q.id} name={`la question ${numbers.get(q.id)}`} index={i} cases={targetCases} />
                    ) : (
                      !ownQuestion(q) && <AuthorChip name={q.authorName} />
                    )
                  }
                />
              ),
            )}
          </ol>
        )}
        {deleted > 0 && (
          <p className="border-t px-4 py-2.5 text-xs text-muted-foreground">
            {deleted > 1
              ? `${deleted} questions supprimées ne sont pas affichées (gardées pour les sessions qui les contiennent).`
              : "1 question supprimée n'est pas affichée (gardée pour les sessions qui la contiennent)."}
          </p>
        )}
      </CardContent>
      <MoveToPositionDialog target={ordering.target} pending={ordering.pending} onClose={ordering.closeTarget} onMove={ordering.moveTargetTo} />
    </Card>
  );
}

export function QuestionRow({ q, number, href, controls }: { q: OutlineQuestion; number: number; href: string; controls?: React.ReactNode }) {
  const meta = TYPE_FILTER_META[q.type];
  return (
    <li className="relative flex flex-col gap-1.5 px-4 py-2.5 hover:bg-muted/40 sm:flex-row sm:items-center sm:gap-3">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <span className="w-6 shrink-0 text-right text-sm text-muted-foreground tabular-nums">{number}</span>
        <Badge variant="outline" className={cn("w-14 shrink-0 justify-center gap-1", meta.text)}>
          {q.type}
        </Badge>
        {/* The whole row opens the editor (the link's box covers it) */}
        <Link href={href} className="min-w-0 flex-1 truncate text-sm outline-none after:absolute after:inset-0 focus-visible:underline" title={q.excerpt}>
          <span className="sr-only">Question {number} : </span>
          {q.excerpt}
        </Link>
      </div>
      <div className="flex flex-wrap items-center gap-2 pl-9 sm:pl-0">
        <span className="max-w-40 truncate text-xs text-muted-foreground">{q.courseName}</span>
        {q.noExplanation && (
          <span className="flex items-center gap-1 text-xs text-amber-700 dark:text-amber-400" title="Sans explication">
            <FileWarning className="size-3.5" aria-hidden="true" />
            <span className="sr-only">Sans explication</span>
          </span>
        )}
        {q.openReports > 0 && (
          <span className="flex items-center gap-1 text-xs text-red-700 dark:text-red-400" title={plural(q.openReports, "signalement")}>
            <Flag className="size-3.5" aria-hidden="true" /> {q.openReports}
            <span className="sr-only">{plural(q.openReports, "signalement")} ouvert{q.openReports > 1 ? "s" : ""}</span>
          </span>
        )}
        <StatusBadge status={q.status === "PUBLISHED" ? "published" : "draft"} />
        {/* Above the row's link box */}
        {controls && <div className="relative z-10 ml-auto flex items-center sm:ml-0">{controls}</div>}
      </div>
    </li>
  );
}

interface CaseBlockProps {
  item: CaseItem;
  numbers: Map<string, number>;
  paths: OutlinePaths;
  controls: React.ReactNode;
  questionControls: (q: OutlineQuestion, index: number) => React.ReactNode;
}

function CaseBlock({ item, numbers, paths, controls, questionControls }: CaseBlockProps) {
  const mixed = isMixedCase(item.questions);
  return (
    <li className="p-2">
      <div className="rounded-xl border border-l-4 border-l-cas-clinique">
        <div className="relative flex flex-wrap items-center gap-2 px-3 py-2 hover:bg-muted/40">
          <Stethoscope className="size-4 shrink-0 text-cas-clinique" aria-hidden="true" />
          <Link href={`${paths.caseBase}${item.id}`} className="shrink-0 text-sm font-semibold outline-none after:absolute after:inset-0 focus-visible:underline">
            {caseLabel(item)}
          </Link>
          <span className="min-w-0 flex-1 truncate text-sm text-muted-foreground" title={item.excerpt}>
            · {item.excerpt}
          </span>
          {item.hasImage && (
            <span title="Avec image">
              <ImageIcon className="size-3.5 text-muted-foreground" aria-hidden="true" />
              <span className="sr-only">Avec image</span>
            </span>
          )}
          {mixed && (
            <span className="flex items-center gap-1 text-xs text-amber-700 dark:text-amber-400" title="Le cas sera servi incomplet (brouillons non publiés)">
              <TriangleAlert className="size-3.5" aria-hidden="true" />
              <span className="max-sm:sr-only">Incomplet</span>
            </span>
          )}
          {controls && <div className="relative z-10 flex items-center">{controls}</div>}
        </div>
        {item.questions.length === 0 ? (
          <p className="border-t px-4 py-2.5 text-xs text-muted-foreground">Aucune question dans ce cas.</p>
        ) : (
          <ol className="divide-y border-t">
            {item.questions.map((q, i) => (
              <QuestionRow key={q.id} q={q} number={numbers.get(q.id)!} href={`${paths.questionBase}${q.id}`} controls={questionControls(q, i)} />
            ))}
          </ol>
        )}
      </div>
    </li>
  );
}

interface BlockControlsProps {
  ordering: Ordering;
  examId: string;
  block: { kind: "question" | "case"; id: string };
  /** "la question 3", "le cas clinique 2". */
  name: string;
  index: number;
  count: number;
  children?: React.ReactNode;
}

/** ↑ / ↓ and ⋮ of a block of the exam. */
function BlockControls({ ordering, examId, block, name, index, count, children }: BlockControlsProps) {
  return (
    <>
      <ReorderButtons
        name={name}
        isFirst={index === 0}
        isLast={index === count - 1}
        disabled={ordering.pending}
        onMove={(dir) => ordering.moveBlock(examId, block, dir === "up" ? index : index + 2)}
      />
      <RowMenu name={name}>
        <DropdownMenuItem
          disabled={ordering.pending || count < 2}
          onSelect={() => ordering.askPosition({ kind: "block", examId, block, name, current: index + 1, count, where: "dans l'examen" })}
        >
          <ListOrdered /> Déplacer en position…
        </DropdownMenuItem>
        {children}
      </RowMenu>
    </>
  );
}

/** "Mettre dans un cas…": the cases of this exam (none: disabled with its reason). */
function MoveIntoCaseMenu({ ordering, questionId, cases, exceptId }: { ordering: Ordering; questionId: string; cases: CaseItem[]; exceptId?: string }) {
  const targets = cases.filter((c) => c.id !== exceptId);
  if (targets.length === 0) {
    return (
      <DropdownMenuItem disabled>
        <FolderInput /> {exceptId ? "Aucun autre cas" : "Mettre dans un cas… (aucun cas)"}
      </DropdownMenuItem>
    );
  }
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger disabled={ordering.pending}>
        <FolderInput /> {exceptId ? "Mettre dans un autre cas…" : "Mettre dans un cas…"}
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent className="max-w-72">
        {targets.map((c) => (
          <DropdownMenuItem key={c.id} onSelect={() => ordering.moveToCase(questionId, c.id, caseLabel(c).toLowerCase())}>
            <span className="truncate">
              {caseLabel(c)} · {c.excerpt}
            </span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  );
}

interface CaseQuestionControlsProps {
  ordering: Ordering;
  caseItem: CaseItem;
  questionId: string;
  name: string;
  index: number;
  cases: CaseItem[];
}

/** ↑ / ↓ inside the case, "Déplacer en position…", "Sortir du cas", another case. */
export function CaseQuestionControls({ ordering, caseItem, questionId, name, index, cases }: CaseQuestionControlsProps) {
  const count = caseItem.questions.length;
  return (
    <>
      <ReorderButtons
        name={name}
        isFirst={index === 0}
        isLast={index === count - 1}
        disabled={ordering.pending}
        onMove={(dir) => ordering.moveInCase(caseItem.id, questionId, dir === "up" ? index : index + 2)}
      />
      <RowMenu name={name}>
        <DropdownMenuItem
          disabled={ordering.pending || count < 2}
          onSelect={() =>
            ordering.askPosition({ kind: "inCase", caseId: caseItem.id, questionId, name, current: index + 1, count, where: `dans le ${caseLabel(caseItem).toLowerCase()}` })
          }
        >
          <ListOrdered /> Déplacer en position…
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem disabled={ordering.pending} onSelect={() => ordering.moveToCase(questionId, null, "")}>
          <ArrowRightFromLine /> Sortir du cas
        </DropdownMenuItem>
        <MoveIntoCaseMenu ordering={ordering} questionId={questionId} cases={cases} exceptId={caseItem.id} />
      </RowMenu>
    </>
  );
}
