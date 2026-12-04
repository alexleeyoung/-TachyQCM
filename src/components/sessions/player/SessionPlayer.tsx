"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { reportQuestionAction, saveNoteAction, setFavoriteAction, setFlagAction } from "@/actions/player";
import { useFacultyPath } from "@/components/faculty/FacultyProvider";
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { PlayerSkeletonCard } from "@/components/sessions/player/PlayerSkeleton";
import { FinishDialog, NoteDialog, QuitDialog, ReportDialog, ShortcutsDialog } from "@/components/sessions/player/PlayerDialogs";
import { PlayerNavInline, PlayerNavMobile, type PrimaryAction } from "@/components/sessions/player/PlayerNav";
import { PlayerTopBar } from "@/components/sessions/player/PlayerTopBar";
import { QuestionCard } from "@/components/sessions/player/QuestionCard";
import { QuestionMap } from "@/components/sessions/player/QuestionMap";
import { ReviewScoreCard } from "@/components/sessions/player/ReviewScoreCard";
import { usePlayer } from "@/components/sessions/player/use-player";
import { usePlayerShortcuts } from "@/components/sessions/player/use-player-shortcuts";
import { useSwipe } from "@/components/sessions/player/use-swipe";
import { useTextSize } from "@/components/sessions/player/use-text-size";
import { useMediaQuery } from "@/hooks/use-media-query";
import { caseInfoByPosition } from "@/lib/sessions/map";
import { canEdit, type PlayerState } from "@/lib/sessions/player-state";
import type { ShortcutAction } from "@/lib/sessions/shortcuts";
import type { PlayerData, PlayerQuestion, ReportReasonCode } from "@/types/player";

type DialogName = "finish" | "quit" | "note" | "report" | "shortcuts" | "map" | null;

/** Label and behavior of the main button for the current question. */
function primaryFor(state: PlayerState, q: PlayerQuestion | undefined, busy: boolean): PrimaryAction {
  const last = state.position === state.map.length;
  const next: PrimaryAction = last
    ? { label: state.completed ? "Fin de la correction" : state.timing === "EXAM" ? "Terminer l'examen" : "Terminer la session", kind: state.completed ? "none" : "finish", disabled: false, busy: false }
    : { label: state.timing === "EXAM" && !state.completed ? "Enregistrer et continuer" : "Question suivante", kind: "next", disabled: false, busy: false };
  if (!q || state.completed || state.timing === "EXAM" || !canEdit(state, q)) return next;
  const ready = q.type === "QROC" ? q.answer.text.trim().length > 0 : q.answer.selected.length > 0;
  return { label: q.type === "QROC" ? "Voir la réponse" : "Valider", kind: "validate", disabled: !ready, busy };
}

export function SessionPlayer({ data }: { data: PlayerData }) {
  const router = useRouter();
  const path = useFacultyPath();
  const player = usePlayer(data);
  const { state, dispatch, busy } = player;
  const { size: textSize, increase, decrease } = useTextSize();
  const [dialog, setDialog] = useState<DialogName>(null);
  const [saving, setSaving] = useState(false);
  const isDesktop = useMediaQuery("(min-width: 1024px)");
  const isTablet = useMediaQuery("(min-width: 768px)");

  const { session } = data;
  const exam = state.timing === "EXAM";
  const q = state.questions[state.position];
  const entry = state.map[state.position - 1];
  const cases = caseInfoByPosition(state.map);
  const answered = state.map.filter((e) => e.answered).length;
  const primary = primaryFor(state, q, busy === "answer");
  const hideResults = exam && !state.completed;

  const close = () => setDialog(null);
  const next = () => player.goTo(state.position + 1);
  const prev = () => player.goTo(state.position - 1);
  const onPrimary = () => {
    if (primary.kind === "validate") return void player.validate();
    if (primary.kind === "finish") return setDialog("finish");
    if (primary.kind === "next") next();
  };

  // ---------- question extras ----------
  const toggleFlag = async () => {
    if (!entry) return;
    const flagged = !entry.flagged;
    dispatch({ type: "flag", position: entry.position, flagged });
    const result = await setFlagAction({ sessionId: session.id, questionId: entry.questionId, flagged });
    if (!result.success) {
      dispatch({ type: "flag", position: entry.position, flagged: !flagged });
      return player.handleFailure(result);
    }
    toast(flagged ? "Question signalée pour révision" : "Signalement retiré");
  };
  const toggleFavorite = async () => {
    if (!q) return;
    const favorite = !q.favorite;
    dispatch({ type: "favorite", position: q.position, favorite });
    const result = await setFavoriteAction({ sessionId: session.id, questionId: q.questionId, favorite });
    if (!result.success) {
      dispatch({ type: "favorite", position: q.position, favorite: !favorite });
      return player.handleFailure(result);
    }
    toast.success(favorite ? "Ajoutée aux favoris" : "Retirée des favoris");
  };
  const saveNote = async (note: string) => {
    if (!q) return;
    setSaving(true);
    const result = await saveNoteAction({ sessionId: session.id, questionId: q.questionId, note });
    setSaving(false);
    if (!result.success) return player.handleFailure(result);
    dispatch({ type: "note", position: q.position, note: note || null });
    toast.success(note ? "Note enregistrée" : "Note supprimée");
    close();
  };
  const sendReport = async (reason: ReportReasonCode, message: string) => {
    if (!q) return;
    setSaving(true);
    const result = await reportQuestionAction({ sessionId: session.id, questionId: q.questionId, reason, message });
    setSaving(false);
    if (!result.success) return player.handleFailure(result);
    toast.success("Merci ! L'équipe va vérifier cette question.");
    close();
  };

  // ---------- answer edits ----------
  const edit = (action: Parameters<typeof dispatch>[0], draft = false) => {
    dispatch(action);
    if (draft) player.scheduleDraft(state.position);
  };

  // ---------- keyboard & swipe ----------
  usePlayerShortcuts((a: ShortcutAction) => {
    if (dialog) return;
    if (a.type === "toggle") edit({ type: "toggle", position: state.position, label: a.label });
    else if (a.type === "eliminate") edit({ type: "eliminate", position: state.position, label: a.label }, true);
    else if (a.type === "confidence" && q && q.answer.selected.length > 0) edit({ type: "confidence", position: state.position, level: a.level }, true);
    else if (a.type === "primary" && !primary.disabled && !primary.busy) onPrimary();
    else if (a.type === "prev") prev();
    else if (a.type === "next") next();
    else if (a.type === "flag") void toggleFlag();
    else if (a.type === "map") setDialog(isDesktop ? null : "map");
    else if (a.type === "help") setDialog("shortcuts");
  });
  const swipe = useSwipe((direction) => (direction === "next" ? next() : prev()));

  const map = (columns: 6 | 8) => (
    <QuestionMap
      entries={state.map}
      current={state.position}
      filter={state.filter}
      hideResults={hideResults}
      avgSeconds={session.avgSecondsPerQuestion}
      columns={columns}
      onFilter={(filter) => dispatch({ type: "filter", filter })}
      onJump={(p) => {
        player.goTo(p);
        if (dialog === "map") close();
      }}
    />
  );
  const navProps = {
    primary,
    canPrev: state.position > 1,
    canSkip: !state.completed && !!q && !q.answer.answered && state.position < state.map.length,
    onPrev: prev,
    onSkip: next,
    onPrimary,
    onMap: () => setDialog("map"),
  };

  return (
    <div className="min-h-svh">
      <PlayerTopBar
        name={session.name}
        position={state.position}
        total={state.map.length}
        answered={answered}
        completed={state.completed}
        timer={exam && session.deadline ? { deadline: session.deadline, serverNow: session.serverNow } : null}
        flagged={entry?.flagged ?? false}
        favorite={q?.favorite ?? false}
        hasQuestion={Boolean(q)}
        textSize={textSize}
        onQuit={() => setDialog("quit")}
        onTimeUp={() => void player.timeUp()}
        onFlag={() => void toggleFlag()}
        onFavorite={() => void toggleFavorite()}
        onNote={() => setDialog("note")}
        onReport={() => setDialog("report")}
        onTextSize={(d) => (d > 0 ? increase() : decrease())}
        onShortcuts={() => setDialog("shortcuts")}
        onMap={() => setDialog("map")}
        onFinish={() => setDialog("finish")}
      />

      <div className="mx-auto grid max-w-6xl gap-6 px-3 pt-4 pb-[calc(6rem+env(safe-area-inset-bottom))] sm:px-4 md:px-6 md:pt-6 md:pb-10 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <main className="grid min-w-0 content-start gap-4" {...swipe}>
          {state.completed && (
            <ReviewScoreCard
              entries={state.map}
              totalTimeSec={session.totalTimeSec}
              yearSlug={session.year.slug}
              onReviewMistakes={() => {
                dispatch({ type: "filter", filter: "WRONG" });
                const firstWrong = state.map.find((e) => e.result === "wrong");
                if (firstWrong) player.goTo(firstWrong.position);
                if (!isDesktop) setDialog("map");
              }}
            />
          )}
          {q ? (
            <QuestionCard
              key={q.position}
              question={q}
              total={state.map.length}
              caseInfo={cases.get(q.position) ?? null}
              editable={canEdit(state, q)}
              exam={exam}
              completed={state.completed}
              dirty={Boolean(state.dirty[q.position])}
              textSize={textSize}
              assessing={busy === "assess"}
              onToggle={(label) => edit({ type: "toggle", position: q.position, label })}
              onEliminate={(label) => edit({ type: "eliminate", position: q.position, label }, true)}
              onConfidence={(level) => edit({ type: "confidence", position: q.position, level }, true)}
              onText={(text) => edit({ type: "text", position: q.position, text })}
              onSelfAssess={(correct) => void player.selfAssess(correct)}
              onNote={() => setDialog("note")}
              onReport={() => setDialog("report")}
            />
          ) : (
            <PlayerSkeletonCard />
          )}
          <PlayerNavInline {...navProps} />
        </main>

        <aside className="hidden lg:block" aria-label="Carte des questions">
          <div className="sticky top-20 grid gap-4 rounded-2xl border bg-card p-4 shadow-card">
            <div>
              <h2 className="font-semibold">Questions</h2>
              <p className="text-xs text-muted-foreground">
                {exam ? "Examen" : "Entraînement"} · {session.year.name} · touche un numéro pour y aller
              </p>
            </div>
            {map(6)}
          </div>
        </aside>
      </div>

      <PlayerNavMobile {...navProps} />

      <div role="status" aria-live="polite" className="sr-only">
        {player.announcement}
      </div>

      {/* Question map: right sheet on tablet, bottom drawer on mobile */}
      {!isDesktop && isTablet && (
        <Sheet open={dialog === "map"} onOpenChange={(open) => setDialog(open ? "map" : null)}>
          <SheetContent side="right" className="w-full sm:max-w-md">
            <SheetHeader>
              <SheetTitle>Questions</SheetTitle>
              <SheetDescription>Touche un numéro pour y aller.</SheetDescription>
            </SheetHeader>
            <div className="px-4 pb-4">{map(8)}</div>
          </SheetContent>
        </Sheet>
      )}
      {!isTablet && (
        <Drawer open={dialog === "map"} onOpenChange={(open) => setDialog(open ? "map" : null)}>
          <DrawerContent>
            <DrawerHeader>
              <DrawerTitle>Questions</DrawerTitle>
              <DrawerDescription>Touche un numéro pour y aller.</DrawerDescription>
            </DrawerHeader>
            <div className="px-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">{map(8)}</div>
          </DrawerContent>
        </Drawer>
      )}

      <FinishDialog
        open={dialog === "finish"}
        exam={exam}
        entries={state.map}
        finishing={busy === "finish"}
        onOpenChange={(open) => setDialog(open ? "finish" : null)}
        onJump={(p) => {
          close();
          player.goTo(p);
        }}
        onConfirm={() => void player.finish()}
      />
      <QuitDialog
        open={dialog === "quit"}
        exam={exam}
        completed={state.completed}
        position={state.position}
        onOpenChange={(open) => setDialog(open ? "quit" : null)}
        onConfirm={async () => {
          await player.saveCurrent();
          router.push(`${path("/dashboard")}?year=${session.year.slug}`);
        }}
      />
      {q && dialog === "note" && <NoteDialog open initial={q.note ?? ""} saving={saving} onOpenChange={(open) => !open && close()} onSave={saveNote} />}
      {q && dialog === "report" && <ReportDialog open sending={saving} onOpenChange={(open) => !open && close()} onSend={sendReport} />}
      <ShortcutsDialog open={dialog === "shortcuts"} onOpenChange={(open) => setDialog(open ? "shortcuts" : null)} />
    </div>
  );
}
