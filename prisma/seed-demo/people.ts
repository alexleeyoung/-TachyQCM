import { addDays, addYears, subDays } from "date-fns";

import type { Prisma, Role } from "../../src/generated/prisma/client";
import { FIRST_NAMES, LAST_NAMES } from "../seed-data/names";
import type { YearSlug } from "../seed-data/types";
import { EMPTY_YEARS, FULL_YEARS, SEED_BATCH_PREFIX, SEED_CHECKOUT_PREFIX, type SeedContext } from "./context";
import { faker, newCode, newId, randomInt } from "./random";

export type NamedKey =
  | "admin" | "subadmin" | "subadmin2" | "demo" | "expiring"
  | "expired" | "residanat" | "free" | "devices" | "google";

interface NamedUser {
  key: NamedKey;
  name: string;
  role: Role;
  situation: string;
}

const NAMED_USERS: NamedUser[] = [
  { key: "admin", name: "Admin TachyQCM", role: "ADMIN", situation: "Panneau d'administration complet" },
  { key: "subadmin", name: "Yasmine Contenu", role: "SUB_ADMIN", situation: "Possède des questions publiées + 5 brouillons" },
  { key: "subadmin2", name: "Karim Contenu", role: "SUB_ADMIN", situation: "Possède d'autres questions (droits d'édition)" },
  { key: "demo", name: "Amine Benali", role: "USER", situation: "Compte démo principal : 3A + 5A actives" },
  { key: "expiring", name: "Sarah Haddad", role: "USER", situation: "3A expire dans 10 jours" },
  { key: "expired", name: "Walid Mansouri", role: "USER", situation: "5A expirée il y a 20 jours (sessions verrouillées)" },
  { key: "residanat", name: "Lina Cherif", role: "USER", situation: "Résidanat active (toutes les années)" },
  { key: "free", name: "Nour Ziani", role: "USER", situation: "Sans abonnement (échantillons gratuits)" },
  { key: "devices", name: "Rayan Kaci", role: "USER", situation: "2 appareils déjà enregistrés (limite atteinte)" },
  { key: "google", name: "Imene Saadi", role: "USER", situation: "Compte Google uniquement (sans mot de passe)" },
];

export interface Student {
  id: string;
  year: YearSlug;
  subscribedDaysAgo: number;
}

export interface Login {
  email: string;
  name: string;
  role: Role;
  situation: string;
}

export interface People {
  ids: Record<NamedKey, string>;
  students: Student[];
  logins: Login[];
  testCodes: { valid3A: string; valid5A: string; expired: string };
  users: Prisma.UserCreateManyInput[];
  accounts: Prisma.AccountCreateManyInput[];
  devices: Prisma.UserDeviceCreateManyInput[];
  codes: Prisma.ApprovalCodeCreateManyInput[];
  payments: Prisma.PaymentCreateManyInput[];
  subscriptions: Prisma.SubscriptionCreateManyInput[];
}

/** Collects subscriptions with the code or payment that matches their source. */
class AccessBuilder {
  codes: Prisma.ApprovalCodeCreateManyInput[] = [];
  payments: Prisma.PaymentCreateManyInput[] = [];
  subscriptions: Prisma.SubscriptionCreateManyInput[] = [];
  private checkoutCount = 0;

  constructor(private ctx: SeedContext, private adminId: string) {}

  nextCheckoutId() {
    this.checkoutCount += 1;
    return `${SEED_CHECKOUT_PREFIX}${String(this.checkoutCount).padStart(3, "0")}`;
  }

  viaCode(userId: string, year: YearSlug, startsAt: Date, expiresAt = addYears(startsAt, 1)) {
    const codeId = newId();
    this.codes.push({
      id: codeId, code: newCode(), batchLabel: `${SEED_BATCH_PREFIX}utilisés`, studyYearId: this.ctx.yearIds[year],
      createdById: this.adminId, usedById: userId, usedAt: startsAt,
      validUntil: addDays(startsAt, 30), createdAt: subDays(startsAt, 10),
    });
    this.subscriptions.push({
      id: newId(), userId, studyYearId: this.ctx.yearIds[year], source: "CODE",
      approvalCodeId: codeId, startsAt, expiresAt, createdAt: startsAt,
    });
  }

  viaPayment(userId: string, year: YearSlug, startsAt: Date) {
    const paymentId = this.payment(userId, year, "PAID", startsAt);
    this.subscriptions.push({
      id: newId(), userId, studyYearId: this.ctx.yearIds[year], source: "PAYMENT",
      paymentId, startsAt, expiresAt: addYears(startsAt, 1), createdAt: startsAt,
    });
  }

  viaGrant(userId: string, year: YearSlug, startsAt: Date) {
    this.subscriptions.push({
      id: newId(), userId, studyYearId: this.ctx.yearIds[year], source: "ADMIN_GRANT",
      grantedById: this.adminId, startsAt, expiresAt: addYears(startsAt, 1), createdAt: startsAt,
    });
  }

  payment(userId: string | null, year: YearSlug, status: "PAID" | "PENDING" | "FAILED", at: Date) {
    const id = newId();
    this.payments.push({
      id, userId, studyYearId: this.ctx.yearIds[year], amountDzd: this.ctx.prices[year],
      checkoutId: this.nextCheckoutId(), status, paidAt: status === "PAID" ? at : null, createdAt: at, updatedAt: at,
    });
    return id;
  }

  /** Unused codes of one batch; returns the generated codes. */
  batch(label: string, year: YearSlug, count: number, validUntil: Date, createdAt: Date) {
    const created: string[] = [];
    for (let i = 0; i < count; i++) {
      const code = newCode();
      created.push(code);
      this.codes.push({
        id: newId(), code, batchLabel: `${SEED_BATCH_PREFIX}${label}`, studyYearId: this.ctx.yearIds[year],
        createdById: this.adminId, validUntil, createdAt,
      });
    }
    return created;
  }
}

function buildUsers(ctx: SeedContext) {
  const ids = {} as Record<NamedKey, string>;
  const users: Prisma.UserCreateManyInput[] = [];
  const logins: Login[] = [];
  const createdAt = subDays(ctx.now, 420);

  for (const u of NAMED_USERS) {
    ids[u.key] = newId();
    const email = `${u.key}@tachyqcm.test`;
    const passwordHash = u.key === "google" ? null : ctx.passwordHash;
    users.push({ id: ids[u.key], name: u.name, email, emailVerified: ctx.now, passwordHash, role: u.role, createdAt, updatedAt: createdAt });
    logins.push({ email, name: u.name, role: u.role, situation: u.situation });
  }
  return { ids, users, logins };
}

function buildStudents(ctx: SeedContext, users: Prisma.UserCreateManyInput[], access: AccessBuilder) {
  const students: Student[] = [];

  for (let i = 1; i <= 30; i++) {
    const id = newId();
    // 24 students on the years with content, 6 on the empty years (no sessions there)
    const year = i <= 24 ? FULL_YEARS[(i - 1) % FULL_YEARS.length] : EMPTY_YEARS[(i - 25) % EMPTY_YEARS.length];
    const subscribedDaysAgo = randomInt(20, 300);
    const startsAt = subDays(ctx.now, subscribedDaysAgo);
    const name = `${faker.helpers.arrayElement(FIRST_NAMES)} ${faker.helpers.arrayElement(LAST_NAMES)}`;
    const createdAt = subDays(startsAt, 1);

    users.push({
      id, name, email: `student${String(i).padStart(2, "0")}@tachyqcm.test`, emailVerified: ctx.now,
      passwordHash: ctx.passwordHash, role: "USER", createdAt, updatedAt: createdAt,
    });
    if (i % 2 === 0) access.viaPayment(id, year, startsAt);
    else access.viaCode(id, year, startsAt);
    students.push({ id, year, subscribedDaysAgo });
  }
  return students;
}

function buildNamedAccess(ctx: SeedContext, ids: Record<NamedKey, string>, access: AccessBuilder) {
  const ago = (days: number) => subDays(ctx.now, days);

  access.viaCode(ids.demo, "3a", ago(60));
  access.viaPayment(ids.demo, "5a", ago(10));
  access.viaCode(ids.expiring, "3a", ago(355), addDays(ctx.now, 10));
  access.viaCode(ids.expired, "5a", ago(385), ago(20));
  access.viaCode(ids.expired, "3a", ago(400), ago(35));
  access.viaPayment(ids.residanat, "residanat", ago(30));
  access.viaGrant(ids.devices, "1a", ago(5));

  access.payment(ids.free, "3a", "PENDING", ago(3));
  access.payment(ids.free, "3a", "FAILED", ago(5));
  access.payment(null, "4a", "PAID", ago(200)); // deleted account, kept for accounting
}

function buildCodeBatches(ctx: SeedContext, access: AccessBuilder) {
  const valid3A = access.batch("Rentrée 2026 – 3A", "3a", 10, addDays(ctx.now, 90), subDays(ctx.now, 15));
  const valid5A = access.batch("Rentrée 2026 – 5A", "5a", 10, addDays(ctx.now, 90), subDays(ctx.now, 15));
  const expired = access.batch("Test expiré", "3a", 3, subDays(ctx.now, 1), subDays(ctx.now, 120));

  // Used by an account that was deleted since: usedById is null, usedAt stays set
  access.codes.push({
    id: newId(), code: newCode(), batchLabel: `${SEED_BATCH_PREFIX}utilisés`, studyYearId: ctx.yearIds["3a"],
    usedAt: subDays(ctx.now, 100), validUntil: subDays(ctx.now, 70), createdAt: subDays(ctx.now, 130),
  });
  return { valid3A: valid3A[0], valid5A: valid5A[0], expired: expired[0] };
}

function buildDevicesAndAccounts(ctx: SeedContext, ids: Record<NamedKey, string>) {
  const device = (userId: string, deviceName: string, platform: "ANDROID" | "WEB", daysAgo: number) => ({
    id: newId(), userId, deviceId: faker.string.uuid(), deviceName, platform,
    lastSeenAt: subDays(ctx.now, daysAgo), createdAt: subDays(ctx.now, daysAgo + 30),
  });
  const devices: Prisma.UserDeviceCreateManyInput[] = [
    device(ids.devices, "Samsung A54 – Chrome", "ANDROID", 1),
    device(ids.devices, "PC – Firefox", "WEB", 2),
    device(ids.demo, "PC – Chrome", "WEB", 0),
  ];
  const accounts: Prisma.AccountCreateManyInput[] = [
    { id: newId(), userId: ids.google, type: "oidc", provider: "google", providerAccountId: "seed-google-000001" },
  ];
  return { devices, accounts };
}

export function buildPeople(ctx: SeedContext): People {
  const { ids, users, logins } = buildUsers(ctx);
  const access = new AccessBuilder(ctx, ids.admin);

  buildNamedAccess(ctx, ids, access);
  const students = buildStudents(ctx, users, access);
  const testCodes = buildCodeBatches(ctx, access);
  const { devices, accounts } = buildDevicesAndAccounts(ctx, ids);

  return {
    ids, students, logins, testCodes, users, accounts, devices,
    codes: access.codes, payments: access.payments, subscriptions: access.subscriptions,
  };
}
