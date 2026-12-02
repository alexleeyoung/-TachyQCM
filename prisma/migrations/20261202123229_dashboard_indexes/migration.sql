-- CreateIndex
CREATE INDEX "session_questions_session_id_answered_at_idx" ON "session_questions"("session_id", "answered_at");

-- CreateIndex
CREATE INDEX "study_sessions_user_id_completed_at_idx" ON "study_sessions"("user_id", "completed_at");
