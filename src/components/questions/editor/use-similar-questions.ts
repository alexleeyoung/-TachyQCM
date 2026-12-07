"use client";

import { useEffect, useRef, useState } from "react";

import { similarQuestionsAction } from "@/actions/admin/questions";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import type { SimilarQuestion } from "@/types/admin-questions";

/** Same rule as the service: shorter statements are not compared. */
const MIN_LENGTH = 30;
const DEBOUNCE_MS = 600;

/** Similar statements of the module while typing (600 ms after the last key, latest request wins). */
export function useSimilarQuestions(faculty: string, examId: string, statement: string, exceptId?: string): SimilarQuestion[] {
  const debounced = useDebouncedValue(statement.trim(), DEBOUNCE_MS);
  const [result, setResult] = useState<{ text: string; similar: SimilarQuestion[] }>({ text: "", similar: [] });
  const latest = useRef(0);

  useEffect(() => {
    if (debounced.length < MIN_LENGTH) return;
    const request = ++latest.current;
    similarQuestionsAction({ faculty, examId, statement: debounced, exceptId })
      .then((res) => {
        if (request === latest.current && res.success) setResult({ text: debounced, similar: res.data });
      })
      .catch(() => {
        // A warning only: a failed search never bothers the person typing
      });
  }, [faculty, examId, debounced, exceptId]);

  // Results belong to the text they were computed for (an emptied statement hides them at once)
  return result.text === debounced && debounced.length >= MIN_LENGTH ? result.similar : [];
}
