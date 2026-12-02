export type SessionModeLabel = "BY_QCM" | "BY_EXAM";

export interface ContinueSession {
  id: string;
  name: string;
  mode: SessionModeLabel;
  questionsCount: number;
  answeredCount: number;
  updatedAt: string;
  isLocked: boolean;
}

export interface DashboardStats {
  answeredCount: number;
  successRate: number | null;
  completedSessions: number;
  streakDays: number;
}

export interface WeakCourse {
  courseId: string;
  courseName: string;
  moduleName: string;
  successRate: number;
}

export interface ActiveSubscription {
  id: string;
  yearName: string;
  expiresAt: string;
  daysLeft: number;
}
