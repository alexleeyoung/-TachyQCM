import type { TypeCounts } from "@/lib/question-types";

export type SessionModeLabel = "BY_QCM" | "BY_EXAM";

// Dates are ISO strings so the same shapes go to client components.

export interface ContinueSession {
  id: string;
  name: string;
  mode: SessionModeLabel;
  questionsCount: number;
  answeredCount: number;
  updatedAt: string;
  isLocked: boolean;
  typeCounts: TypeCounts;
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

// ------------------------------------------------------------
// Shell (layout → client provider)
// ------------------------------------------------------------

export interface ShellUser {
  id: string;
  name: string;
  firstName: string;
  email: string;
  image: string | null;
  role: "ADMIN" | "SUB_ADMIN" | "USER";
  emailVerified: boolean;
  /** Items waiting for a staff member (receipts, reports; 0 for students): the view switcher's badge. */
  staffBadge: number;
  /** Comments are open to this user (part 1 flag): the bell and "Mes commentaires" show. */
  commentsEnabled: boolean;
  /** Unread notifications (comments part 4), 0 when comments are off. */
  unreadNotifications: number;
}

/** A year of the current faculty: `id` is the FacultyYear id, slug and name come from the level. */
export interface ShellYear {
  id: string;
  slug: string;
  name: string;
}

export interface ShellSubscription extends ActiveSubscription {
  facultyYearId: string;
  unlocksAllYears: boolean;
}

export interface ShellModule {
  id: string;
  facultyYearId: string;
  name: string;
  courses: { id: string; name: string; questionsCount: number }[];
}

export interface ShellData {
  user: ShellUser;
  years: ShellYear[];
  subscriptions: ShellSubscription[];
  modules: ShellModule[];
}
