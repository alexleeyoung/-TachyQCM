import type { TypeCounts } from "@/lib/question-types";
import type { VisitableFaculty } from "@/types/faculty";
import type { TrialView } from "@/types/trial";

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
  /** Comments are open to this user (part 1 flag): "Mes commentaires" and the notification settings show. */
  commentsEnabled: boolean;
  /** Unread notifications (comments and payments): the bell, shown to every student (P8). */
  unreadNotifications: number;
  /** Success popups still to show (payment success); 0 for staff. */
  pendingActivations: number;
}

/** A year of the current faculty: `id` is the FacultyYear id, slug and name come from the level. */
export interface ShellYear {
  id: string;
  slug: string;
  name: string;
  /** Opened by a visit (cross-faculty part 2): the faculty giving it ("Alger"), else null. */
  visitFrom: string | null;
}

export interface ShellSubscription extends ActiveSubscription {
  facultyYearId: string;
  unlocksAllYears: boolean;
  /** "visit": a subscription in another faculty opens this year (cross-faculty part 2). */
  via: "direct" | "visit";
  /** Visits only: "3A · Alger", the source faculty and level slugs (renewal link). */
  fromLabel: string | null;
  fromFacultySlug: string | null;
  fromLevelSlug: string | null;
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
  /** Students: every visible faculty they can open and how ("Autres facultés"); empty for staff. */
  visits: VisitableFaculty[];
  /** Free trial (part 2): welcome offers, the running trial or one that just ended; null otherwise and for staff. */
  trial: TrialView | null;
}
