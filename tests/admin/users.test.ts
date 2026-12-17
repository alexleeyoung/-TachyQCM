import { describe, expect, it } from "vitest";

import {
  afterTrialIds,
  deletionProblem,
  deletionSummary,
  initialsOf,
  periodStatus,
  planEnd,
  roleChangeProblem,
  staffRemovalProblem,
  statusFromFlags,
  subscriptionNotes,
  trialChipLabel,
  trialChipTitle,
  trialEndProblem,
  userStatus,
  usersStateFromParams,
  usersSummaryText,
} from "@/lib/admin/users";
import { grantWindow } from "@/lib/subscriptions/renewal";
import { grantSubscriptionSchema, setRoleSchema } from "@/lib/validations/admin/users";

const at = (iso: string) => new Date(iso);
const now = at("2026-12-08T10:00:00Z");

describe("statuses", () => {
  const past = { startsAt: at("2025-01-01T00:00:00Z"), expiresAt: at("2026-01-01T00:00:00Z") };
  const running = { startsAt: at("2026-09-01T00:00:00Z"), expiresAt: at("2027-09-01T00:00:00Z") };
  const later = { startsAt: at("2027-09-01T00:00:00Z"), expiresAt: at("2028-09-01T00:00:00Z") };

  it("reads a period as active, upcoming or expired", () => {
    expect(periodStatus(running, now)).toBe("active");
    expect(periodStatus(later, now)).toBe("upcoming");
    expect(periodStatus(past, now)).toBe("expired");
    // The expiry instant itself is already over
    expect(periodStatus({ startsAt: past.startsAt, expiresAt: now }, now)).toBe("expired");
  });

  it("gives Abonné only with a period running now", () => {
    expect(userStatus([], now)).toBe("never");
    expect(userStatus([past], now)).toBe("expired");
    expect(userStatus([past, later], now)).toBe("expired");
    expect(userStatus([past, running], now)).toBe("subscribed");
  });

  it("reads free trials apart: En essai, Essai terminé, never Abonné", () => {
    const trial = (p: { startsAt: Date; expiresAt: Date }) => ({ ...p, trial: true });
    expect(userStatus([trial(running)], now)).toBe("trial");
    expect(userStatus([trial(past)], now)).toBe("trialEnded");
    // A paid period wins: running → Abonné, over → Expiré
    expect(userStatus([trial(running), running], now)).toBe("subscribed");
    expect(userStatus([trial(past), past], now)).toBe("expired");
    // Bought during the trial, starting at its end: still "En essai" until then
    expect(userStatus([trial(running), later], now)).toBe("trial");
  });

  it("matches the SQL flags", () => {
    const f = { subscribed: false, ever: false, trialRunning: false, trialUsed: false };
    expect(statusFromFlags(f)).toBe("never");
    expect(statusFromFlags({ ...f, trialUsed: true, trialRunning: true })).toBe("trial");
    expect(statusFromFlags({ ...f, trialUsed: true })).toBe("trialEnded");
    expect(statusFromFlags({ ...f, ever: true, trialUsed: true })).toBe("expired");
    expect(statusFromFlags({ ...f, subscribed: true, ever: true, trialRunning: true, trialUsed: true })).toBe("subscribed");
  });

  it("marks a paid period that starts at the end of a trial", () => {
    const end = at("2026-12-11T10:00:00Z");
    const periods = [
      { id: "t", facultyYearId: "fy", trial: true, startsAt: at("2026-12-08T10:00:00Z"), expiresAt: end },
      { id: "paid", facultyYearId: "fy", trial: false, startsAt: end, expiresAt: at("2027-12-11T10:00:00Z") },
      { id: "other", facultyYearId: "fy2", trial: false, startsAt: end, expiresAt: at("2027-12-11T10:00:00Z") },
    ];
    expect([...afterTrialIds(periods)]).toEqual(["paid"]);
  });

  it("ends a trial now only, and labels its chip and tooltip", () => {
    expect(trialEndProblem(true, "now")).toBeNull();
    expect(trialEndProblem(true, at("2026-12-09T23:00:00Z"))).toMatch(/maintenant/);
    expect(trialEndProblem(false, at("2026-12-09T23:00:00Z"))).toBeNull();
    expect(trialChipLabel("3A · Alger")).toBe("3A · Alger · essai");
    expect(trialChipTitle(at("2026-12-10T15:00:00Z"), now)).toBe("Essai gratuit · il reste 2 jours et 5 heures");
    expect(trialChipTitle(now, now)).toBe("Essai terminé");
  });

  it("filters by the new statuses and writes the summary", () => {
    expect(usersStateFromParams({ status: "trial,trialEnded,bogus" }).filters.status).toEqual(["trial", "trialEnded"]);
    expect(usersSummaryText({ users: 4812, subscribers: 1290, trials: 37 })).toBe(
      `${(4812).toLocaleString("fr-FR")} utilisateurs · ${(1290).toLocaleString("fr-FR")} abonnés actifs · 37 en essai`,
    );
    expect(usersSummaryText({ users: 1, subscribers: 0, trials: 0 })).toBe("1 utilisateur · 0 abonné actif");
  });
});

describe("role guards", () => {
  const base = { actorId: "admin-1", adminCount: 2, facultyCount: 1 };

  it("refuses changing one's own role", () => {
    expect(roleChangeProblem({ ...base, target: { id: "admin-1", role: "ADMIN" }, role: "USER" })).toMatch(/propre rôle/);
  });

  it("refuses demoting the last admin", () => {
    expect(roleChangeProblem({ ...base, adminCount: 1, target: { id: "admin-2", role: "ADMIN" }, role: "SUB_ADMIN" })).toMatch(/dernier admin/);
    expect(roleChangeProblem({ ...base, target: { id: "admin-2", role: "ADMIN" }, role: "SUB_ADMIN" })).toBeNull();
  });

  it("needs a faculty for a sub admin and a real change", () => {
    expect(roleChangeProblem({ ...base, facultyCount: 0, target: { id: "u", role: "USER" }, role: "SUB_ADMIN" })).toMatch(/au moins une faculté/);
    expect(roleChangeProblem({ ...base, target: { id: "u", role: "USER" }, role: "USER" })).toMatch(/déjà/);
    expect(roleChangeProblem({ ...base, facultyCount: 0, target: { id: "u", role: "SUB_ADMIN" }, role: "USER" })).toBeNull();
  });

  it("refuses self-delete and the last admin's delete", () => {
    expect(deletionProblem({ actorId: "a", target: { id: "a", role: "ADMIN" }, adminCount: 3 })).toMatch(/propre compte/);
    expect(deletionProblem({ actorId: "a", target: { id: "b", role: "ADMIN" }, adminCount: 1 })).toMatch(/dernier admin/);
    expect(deletionProblem({ actorId: "a", target: { id: "b", role: "USER" }, adminCount: 1 })).toBeNull();
  });

  it("keeps at least one faculty for a sub admin", () => {
    expect(staffRemovalProblem("SUB_ADMIN", 1)).not.toBeNull();
    expect(staffRemovalProblem("SUB_ADMIN", 2)).toBeNull();
  });

  it("validates the role form: sub admin needs faculties", () => {
    const input = { userId: "u", role: "SUB_ADMIN", expectedRole: "USER" };
    expect(setRoleSchema.safeParse({ ...input, facultyIds: [] }).success).toBe(false);
    expect(setRoleSchema.safeParse({ ...input, facultyIds: ["f1"] }).success).toBe(true);
    // Admin promotion is not in the UI
    expect(setRoleSchema.safeParse({ ...input, role: "ADMIN", facultyIds: [] }).success).toBe(false);
  });
});

describe("grants", () => {
  const expiry = at("2027-09-12T00:00:00Z");

  it("extends a running year from its expiry, by a year or a month", () => {
    expect(grantWindow(expiry, now, { kind: "year" })).toEqual({ startsAt: expiry, expiresAt: at("2028-09-12T00:00:00Z") });
    expect(grantWindow(expiry, now, { kind: "month" })).toEqual({ startsAt: expiry, expiresAt: at("2027-10-12T00:00:00Z") });
    expect(grantWindow(null, now, { kind: "month" })).toEqual({ startsAt: now, expiresAt: at("2027-01-08T10:00:00Z") });
  });

  it("refuses a custom end before the start", () => {
    expect(grantWindow(expiry, now, { kind: "until", end: at("2027-06-01T00:00:00Z") })).toBeNull();
    expect(grantWindow(null, now, { kind: "until", end: at("2027-01-31T23:00:00Z") })?.expiresAt).toEqual(at("2027-01-31T23:00:00Z"));
  });

  it("needs a reason and a day for a custom end", () => {
    const input = { userId: "u", facultyYearId: "fy", reason: "Compensation bug du 03/12" };
    expect(grantSubscriptionSchema.safeParse({ ...input, duration: "until" }).success).toBe(false);
    expect(grantSubscriptionSchema.safeParse({ ...input, duration: "until", until: "2027-02-30" }).success).toBe(false);
    expect(grantSubscriptionSchema.safeParse({ ...input, duration: "year", reason: " " }).success).toBe(false);
    expect(grantSubscriptionSchema.safeParse({ ...input, duration: "month" }).success).toBe(true);
  });
});

describe("ending a period", () => {
  const running = { startsAt: at("2026-09-01T00:00:00Z"), expiresAt: at("2027-09-01T00:00:00Z") };
  const upcoming = { startsAt: at("2027-09-01T00:00:00Z"), expiresAt: at("2028-09-01T00:00:00Z") };

  it("ends a running period now or shortens it", () => {
    expect(planEnd(running, now, now)).toEqual({ ok: true, startsAt: running.startsAt, expiresAt: now });
    const day = at("2027-01-31T23:00:00Z");
    expect(planEnd(running, day, now)).toEqual({ ok: true, startsAt: running.startsAt, expiresAt: day });
  });

  it("never lengthens, never ends in the past, never touches a finished period", () => {
    expect(planEnd(running, at("2027-10-01T00:00:00Z"), now)).toMatchObject({ ok: false, error: expect.stringMatching(/offre une période/) });
    expect(planEnd(running, at("2026-12-01T00:00:00Z"), now)).toMatchObject({ ok: false });
    expect(planEnd({ startsAt: at("2025-01-01T00:00:00Z"), expiresAt: at("2026-01-01T00:00:00Z") }, now, now)).toMatchObject({
      ok: false,
      error: "Cette période est déjà terminée.",
    });
  });

  it("turns a period that hasn't started, ended now, into a 1-second period", () => {
    expect(planEnd(upcoming, now, now)).toEqual({ ok: true, startsAt: at("2026-12-08T09:59:59Z"), expiresAt: now });
    // A shorter end that still falls before its start is refused
    expect(planEnd(upcoming, at("2027-06-01T00:00:00Z"), now)).toMatchObject({ ok: false });
    expect(planEnd(upcoming, at("2028-01-01T00:00:00Z"), now)).toMatchObject({ ok: true });
  });
});

describe("audit notes", () => {
  it("reads grant reasons, transfer origins and admin ends", () => {
    const notes = subscriptionNotes([
      { entityId: "s1", action: "CREATE", actorId: "a", createdAt: at("2026-12-01T00:00:00Z"), after: { reason: "Bug du 03/12" } },
      { entityId: "s0", action: "UPDATE", actorId: "a", createdAt: at("2026-12-02T00:00:00Z"), after: { transferredTo: { subscriptionId: "s2" } } },
      { entityId: "s1", action: "UPDATE", actorId: "a", createdAt: at("2026-12-03T00:00:00Z"), after: { ended: true, reason: "Remboursé" } },
      { entityId: "s3", action: "UPDATE", actorId: null, createdAt: at("2026-12-03T00:00:00Z"), after: null },
    ]);
    expect(notes.grantReason.get("s1")).toBe("Bug du 03/12");
    expect(notes.transferredFrom.get("s2")).toBe("s0");
    expect(notes.ended.get("s1")).toMatchObject({ reason: "Remboursé", actorId: "a" });
    expect(notes.ended.has("s3")).toBe(false);
  });
});

describe("list and labels", () => {
  it("reads the URL: unknown values dropped, dates checked", () => {
    const state = usersStateFromParams({ role: "USER,HACKER", status: "never", activity: "inactive", from: "2026-13-01", to: "2026-12-01", sort: "name" });
    expect(state.filters.role).toEqual(["USER"]);
    expect(state.filters.status).toEqual(["never"]);
    expect(state.filters.activity).toEqual(["inactive"]);
    expect(state.from).toBeNull();
    expect(state.to).toBe("2026-12-01");
    expect(state.sort).toBe("name");
  });

  it("makes initials and the deletion lists", () => {
    expect(initialsOf("Amine Benali", "a@x.dz")).toBe("AB");
    expect(initialsOf(null, "karim@x.dz")).toBe("K");
    const summary = deletionSummary({ sessions: 14, answers: 1240, favorites: 1, notes: 0, subscriptions: 2, reports: 0, payments: 0, receipts: 1, codes: 1, questions: 0 });
    // fr-FR groups thousands with a narrow no-break space
    expect(summary.deleted[0]).toMatch(/^14 sessions \(1\s240 réponses\)$/);
    expect(summary.kept[0]).toMatch(/^1 paiement ou reçu/);
  });
});
