// Mock data for the dashboard UI, used until the database is in place.
// Shapes follow the Prisma models in context/medecine-overview.md.

export type Role = "ADMIN" | "SUB_ADMIN" | "USER";
export type QuestionType = "QCM" | "QCS" | "QROC";
export type SessionMode = "BY_QCM" | "BY_EXAM";
export type SessionTiming = "PRACTICE" | "EXAM";
export type ExamPeriod = "P1" | "P2" | "P3" | "P4" | "P5" | "P6" | "RATTRAPAGE" | "SYNTHESE";

export interface MockUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  image: string | null;
}

export interface MockStudyYear {
  id: string;
  name: string;
  slug: string;
  sortOrder: number;
  unlocksAllYears: boolean;
}

export interface MockSubscription {
  id: string;
  studyYearId: string;
  source: "CODE" | "PAYMENT" | "ADMIN_GRANT";
  startsAt: string;
  expiresAt: string;
}

export interface MockCourse {
  id: string;
  name: string;
  questionsCount: number;
}

export interface MockModule {
  id: string;
  studyYearId: string;
  name: string;
  courses: MockCourse[];
}

export interface MockSource {
  id: string;
  name: string;
}

export interface MockExam {
  id: string;
  moduleId: string;
  sourceId: string;
  examYear: number;
  period: ExamPeriod;
  questionsCount: number;
  isFreeSample: boolean;
}

export interface MockStudySession {
  id: string;
  studyYearId: string;
  name: string;
  mode: SessionMode;
  timing: SessionTiming;
  questionsCount: number;
  lastPosition: number;
  correctCount: number;
  completedAt: string | null;
  updatedAt: string;
}

export interface MockCourseStat {
  courseId: string;
  courseName: string;
  moduleName: string;
  answeredCount: number;
  correctCount: number;
}

// Totals are computed per year from courseStats and studySessions.
// The streak has no Prisma field yet, so it is mocked here.
export interface MockDashboardStats {
  streakDays: number;
}

// Set to true to test the dashboard empty states (no sessions, no stats).
export const MOCK_EMPTY_STATE = false;

export const currentUser: MockUser = {
  id: "user_1",
  name: "Amine Kaci",
  email: "amine.kaci@example.com",
  role: "USER",
  image: null,
};

export const studyYears: MockStudyYear[] = [
  { id: "year_1a", name: "1Ã¨re annÃ©e", slug: "1a", sortOrder: 1, unlocksAllYears: false },
  { id: "year_2a", name: "2Ã¨me annÃ©e", slug: "2a", sortOrder: 2, unlocksAllYears: false },
  { id: "year_3a", name: "3Ã¨me annÃ©e", slug: "3a", sortOrder: 3, unlocksAllYears: false },
  { id: "year_4a", name: "4Ã¨me annÃ©e", slug: "4a", sortOrder: 4, unlocksAllYears: false },
  { id: "year_5a", name: "5Ã¨me annÃ©e", slug: "5a", sortOrder: 5, unlocksAllYears: false },
  { id: "year_6a", name: "6Ã¨me annÃ©e", slug: "6a", sortOrder: 6, unlocksAllYears: false },
  { id: "year_res", name: "RÃ©sidanat", slug: "residanat", sortOrder: 7, unlocksAllYears: true },
];

export const subscriptions: MockSubscription[] = [
  {
    id: "sub_1",
    studyYearId: "year_3a",
    source: "CODE",
    startsAt: "2026-09-15T00:00:00.000Z",
    expiresAt: "2027-09-15T00:00:00.000Z",
  },
  {
    id: "sub_2",
    studyYearId: "year_4a",
    source: "PAYMENT",
    // Expires soon on purpose, to show the renewal warning in the sidebar.
    startsAt: "2025-12-20T00:00:00.000Z",
    expiresAt: "2026-12-20T00:00:00.000Z",
  },
  {
    id: "sub_3",
    studyYearId: "year_2a",
    source: "CODE",
    // Expired: its sessions show as locked on the dashboard.
    startsAt: "2025-10-01T00:00:00.000Z",
    expiresAt: "2026-10-01T00:00:00.000Z",
  },
];

export const modules: MockModule[] = [
  {
    id: "mod_cardio",
    studyYearId: "year_3a",
    name: "Cardiologie",
    courses: [
      { id: "course_hta", name: "HTA", questionsCount: 64 },
      { id: "course_ic", name: "Insuffisance cardiaque", questionsCount: 82 },
      { id: "course_sca", name: "Syndrome coronarien aigu", questionsCount: 57 },
    ],
  },
  {
    id: "mod_pneumo",
    studyYearId: "year_3a",
    name: "Pneumologie",
    courses: [
      { id: "course_asthme", name: "Asthme", questionsCount: 48 },
      { id: "course_bpco", name: "BPCO", questionsCount: 39 },
      { id: "course_tb", name: "Tuberculose pulmonaire", questionsCount: 71 },
    ],
  },
  {
    id: "mod_pedia",
    studyYearId: "year_3a",
    name: "PÃ©diatrie",
    courses: [
      { id: "course_bronchiolite", name: "Bronchiolite", questionsCount: 35 },
      { id: "course_diarrhee", name: "DiarrhÃ©e aiguÃ«", questionsCount: 42 },
    ],
  },
  {
    id: "mod_neuro",
    studyYearId: "year_4a",
    name: "Neurologie",
    courses: [
      { id: "course_avc", name: "AVC", questionsCount: 66 },
      { id: "course_epilepsie", name: "Ã‰pilepsie", questionsCount: 44 },
    ],
  },
  {
    id: "mod_gastro",
    studyYearId: "year_4a",
    name: "Gastro-entÃ©rologie",
    courses: [
      { id: "course_cirrhose", name: "Cirrhose", questionsCount: 53 },
      { id: "course_ulcere", name: "UlcÃ¨re gastroduodÃ©nal", questionsCount: 38 },
    ],
  },
];

export const sources: MockSource[] = [
  { id: "src_alger", name: "Externat Alger" },
  { id: "src_oran", name: "Externat Oran" },
  { id: "src_constantine", name: "Externat Constantine" },
];

export const exams: MockExam[] = [
  { id: "exam_1", moduleId: "mod_cardio", sourceId: "src_alger", examYear: 2024, period: "P2", questionsCount: 80, isFreeSample: false },
  { id: "exam_2", moduleId: "mod_cardio", sourceId: "src_oran", examYear: 2023, period: "P1", questionsCount: 60, isFreeSample: true },
  { id: "exam_3", moduleId: "mod_pneumo", sourceId: "src_alger", examYear: 2025, period: "RATTRAPAGE", questionsCount: 50, isFreeSample: false },
  { id: "exam_4", moduleId: "mod_pedia", sourceId: "src_constantine", examYear: 2024, period: "P1", questionsCount: 45, isFreeSample: false },
  { id: "exam_5", moduleId: "mod_neuro", sourceId: "src_alger", examYear: 2025, period: "P3", questionsCount: 60, isFreeSample: false },
];

export const studySessions: MockStudySession[] = [
  {
    id: "session_1",
    studyYearId: "year_3a",
    name: "Cardio â€“ rÃ©vision P2",
    mode: "BY_QCM",
    timing: "PRACTICE",
    questionsCount: 80,
    lastPosition: 34,
    correctCount: 25,
    completedAt: null,
    updatedAt: "2026-11-30T20:15:00.000Z",
  },
  {
    id: "session_2",
    studyYearId: "year_3a",
    name: "PÃ©diatrie 2024 P1",
    mode: "BY_EXAM",
    timing: "EXAM",
    questionsCount: 45,
    lastPosition: 12,
    correctCount: 8,
    completedAt: null,
    updatedAt: "2026-11-29T18:40:00.000Z",
  },
  {
    id: "session_3",
    studyYearId: "year_3a",
    name: "Pneumo â€“ Asthme & BPCO",
    mode: "BY_QCM",
    timing: "PRACTICE",
    questionsCount: 40,
    lastPosition: 40,
    correctCount: 29,
    completedAt: "2026-11-27T21:05:00.000Z",
    updatedAt: "2026-11-27T21:05:00.000Z",
  },
  {
    id: "session_4",
    studyYearId: "year_4a",
    name: "Neuro Alger 2025 P3",
    mode: "BY_EXAM",
    timing: "PRACTICE",
    questionsCount: 60,
    lastPosition: 22,
    correctCount: 15,
    completedAt: null,
    updatedAt: "2026-11-26T10:00:00.000Z",
  },
  {
    id: "session_5",
    studyYearId: "year_2a",
    name: "Anatomie â€“ membres",
    mode: "BY_QCM",
    timing: "PRACTICE",
    questionsCount: 60,
    lastPosition: 22,
    correctCount: 15,
    completedAt: null,
    updatedAt: "2026-09-20T10:00:00.000Z",
  },
];

export const courseStats: MockCourseStat[] = [
  { courseId: "course_bronchiolite", courseName: "Bronchiolite", moduleName: "PÃ©diatrie", answeredCount: 34, correctCount: 14 },
  { courseId: "course_hta", courseName: "HTA", moduleName: "Cardiologie", answeredCount: 50, correctCount: 24 },
  { courseId: "course_asthme", courseName: "Asthme", moduleName: "Pneumologie", answeredCount: 25, correctCount: 13 },
  { courseId: "course_ic", courseName: "Insuffisance cardiaque", moduleName: "Cardiologie", answeredCount: 40, correctCount: 29 },
  { courseId: "course_bpco", courseName: "BPCO", moduleName: "Pneumologie", answeredCount: 15, correctCount: 12 },
  { courseId: "course_avc", courseName: "AVC", moduleName: "Neurologie", answeredCount: 22, correctCount: 15 },
  // Fewer than 10 answers: excluded from "weakest courses".
  { courseId: "course_diarrhee", courseName: "DiarrhÃ©e aiguÃ«", moduleName: "PÃ©diatrie", answeredCount: 6, correctCount: 1 },
  { courseId: "course_epilepsie", courseName: "Ã‰pilepsie", moduleName: "Neurologie", answeredCount: 8, correctCount: 2 },
  { courseId: "course_cirrhose", courseName: "Cirrhose", moduleName: "Gastro-entÃ©rologie", answeredCount: 30, correctCount: 12 },
  { courseId: "course_ulcere", courseName: "UlcÃ¨re gastroduodÃ©nal", moduleName: "Gastro-entÃ©rologie", answeredCount: 18, correctCount: 11 },
];

export const dashboardStats: MockDashboardStats = {
  streakDays: 12,
};
