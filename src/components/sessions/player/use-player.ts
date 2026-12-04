"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { toast } from "sonner";

import {
  finishSessionAction,
  getQuestionBlockAction,
  saveDraftAction,
  saveExamAnswerAction,
  selfAssessQrocAction,
  submitAnswerAction,
  submitQrocAction,
  updateLastPositionAction,
  type PlayerResult,
} from "@/actions/player";
import { useFacultyPath } from "@/components/faculty/FacultyProvider";
import { useQuestionTimer } from "@/components/sessions/player/use-question-timer";
import { nextMissing } from "@/lib/sessions/map";
import { canEdit, initPlayerState, playerReducer } from "@/lib/sessions/player-state";
import type { PlayerData } from "@/types/player";

const DRAFT_DELAY_MS = 500;
const POSITION_DELAY_MS = 1000;

/** Session-level failures: the page must reload to show the new state. */
const RELOAD_CODES = new Set(["completed", "time-up", "locked"]);

/**
 * The player's state and every server round trip: answers, exam saves,
 * QROC, drafts, block loading, position, finishing.
 */
export function usePlayer(data: PlayerData) {
  const router = useRouter();
  const path = useFacultyPath();
  const sessionId = data.session.id;
  const [state, dispatch] = useReducer(playerReducer, data, initPlayerState);
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  });
  const [busy, setBusy] = useState<"answer" | "assess" | "finish" | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const takeTime = useQuestionTimer(state.position);
  const exam = state.timing === "EXAM";

  /** Toast the error; reload when the session itself changed (finished, time up, locked). */
  const handleFailure = useCallback(
    (result: Extract<PlayerResult<unknown>, { success: false }>) => {
      toast.error(result.error);
      if (RELOAD_CODES.has(result.code)) router.refresh();
    },
    [router],
  );

  // ---------- content blocks ----------
  const loading = useRef(new Set<number>());
  useEffect(() => {
    const missing = nextMissing(state.position, (p) => Boolean(state.questions[p]), state.map.length);
    if (missing === null || loading.current.has(missing)) return;
    loading.current.add(missing);
    getQuestionBlockAction({ sessionId, from: missing }).then((result) => {
      loading.current.delete(missing);
      if (result.success) dispatch({ type: "loaded", questions: result.data });
      else handleFailure(result);
    });
  }, [state.position, state.questions, state.map.length, sessionId, handleFailure]);

  // ---------- position: URL (?q=) and "Reprendre" ----------
  useEffect(() => {
    const url = new URL(window.location.href);
    url.searchParams.set("q", String(state.position));
    window.history.replaceState(window.history.state, "", url);
    if (state.completed) return;
    const save = () => void updateLastPositionAction({ sessionId, position: stateRef.current.position });
    const timer = window.setTimeout(save, POSITION_DELAY_MS);
    const onHide = () => document.visibilityState === "hidden" && save();
    document.addEventListener("visibilitychange", onHide);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onHide);
    };
  }, [state.position, state.completed, sessionId]);

  // ---------- drafts (crossed-out options, confidence) ----------
  const draftTimers = useRef(new Map<number, number>());
  const scheduleDraft = useCallback(
    (position: number) => {
      window.clearTimeout(draftTimers.current.get(position));
      draftTimers.current.set(
        position,
        window.setTimeout(() => {
          const q = stateRef.current.questions[position];
          if (!q || !canEdit(stateRef.current, q)) return;
          void saveDraftAction({ sessionId, questionId: q.questionId, eliminated: q.answer.eliminated, confidence: q.answer.confidence });
        }, DRAFT_DELAY_MS),
      );
    },
    [sessionId],
  );

  // ---------- exam: save the current answer when leaving it ----------
  const saveExam = useCallback(
    async (position: number): Promise<boolean> => {
      const s = stateRef.current;
      const q = s.questions[position];
      if (!q || s.timing !== "EXAM" || s.completed || !s.dirty[position]) return true;
      const base = { sessionId, questionId: q.questionId, timeSpentSec: takeTime() };
      if (q.type === "QROC") {
        if (!q.answer.text.trim()) return true;
        const result = await submitQrocAction({ ...base, text: q.answer.text });
        if (!result.success) {
          handleFailure(result);
          return false;
        }
        dispatch({ type: "saved", position, answered: true });
        return true;
      }
      const result = await saveExamAnswerAction({ ...base, selected: q.answer.selected, eliminated: q.answer.eliminated, confidence: q.answer.confidence });
      if (!result.success) {
        handleFailure(result);
        return false;
      }
      dispatch({ type: "saved", position, answered: result.data.answered });
      return true;
    },
    [sessionId, takeTime, handleFailure],
  );

  const goTo = useCallback(
    (position: number) => {
      const s = stateRef.current;
      if (position < 1 || position > s.map.length || position === s.position) return;
      if (s.timing === "EXAM") void saveExam(s.position);
      dispatch({ type: "goto", position });
    },
    [saveExam],
  );

  // ---------- practice: validate ----------
  const validate = useCallback(async () => {
    const s = stateRef.current;
    const q = s.questions[s.position];
    if (!q || !canEdit(s, q) || s.timing !== "PRACTICE") return;
    setBusy("answer");
    try {
      const base = { sessionId, questionId: q.questionId, timeSpentSec: takeTime() };
      const result =
        q.type === "QROC"
          ? await submitQrocAction({ ...base, text: q.answer.text })
          : await submitAnswerAction({ ...base, selected: q.answer.selected, eliminated: q.answer.eliminated, confidence: q.answer.confidence });
      if (!result.success) return handleFailure(result);
      const { correction, result: mapResult } = result.data;
      if (correction) dispatch({ type: "corrected", position: q.position, correction, result: mapResult });
      setAnnouncement(
        correction?.isCorrect === true
          ? "Réponse correcte"
          : correction?.isCorrect === false
            ? `Réponse incorrecte. Bonnes réponses : ${correction.correctLabels.join(", ")}`
            : "Réponse attendue affichée",
      );
    } finally {
      setBusy(null);
    }
  }, [sessionId, takeTime, handleFailure]);

  const selfAssess = useCallback(
    async (correct: boolean) => {
      const s = stateRef.current;
      const q = s.questions[s.position];
      if (!q) return;
      setBusy("assess");
      const result = await selfAssessQrocAction({ sessionId, questionId: q.questionId, correct });
      setBusy(null);
      if (!result.success) return handleFailure(result);
      dispatch({ type: "corrected", position: q.position, correction: result.data.correction, result: result.data.result });
    },
    [sessionId, handleFailure],
  );

  // ---------- finish ----------
  const finish = useCallback(async () => {
    setBusy("finish");
    await saveExam(stateRef.current.position);
    const result = await finishSessionAction({ sessionId });
    if (!result.success) {
      setBusy(null);
      return handleFailure(result);
    }
    toast.success(exam ? "Examen terminé : voici ta correction." : "Session terminée.");
    router.replace(`${path(`/sessions/${sessionId}`)}?q=1`);
    router.refresh();
  }, [sessionId, exam, router, path, saveExam, handleFailure]);

  const timeUp = useCallback(async () => {
    toast.info("Temps écoulé : l'examen est terminé.");
    await finish();
  }, [finish]);

  /** Exam: save the open question before leaving the page. */
  const saveCurrent = useCallback(() => saveExam(stateRef.current.position), [saveExam]);

  return { state, dispatch, busy, announcement, goTo, validate, selfAssess, finish, timeUp, scheduleDraft, handleFailure, saveCurrent };
}
