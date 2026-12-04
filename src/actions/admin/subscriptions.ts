"use server";

import { refresh } from "next/cache";

import { adminAction } from "@/actions/admin/action";
import {
  transferPreviewSchema,
  transferSearchSchema,
  transferSubscriptionSchema,
} from "@/lib/validations/admin/subscriptions";
import { findTransferStudent, previewTransfer, transferSubscription } from "@/server/admin/subscriptions";

// Faculty transfer (I5): admins only (`subscriptions.transfer`)

export const findTransferStudentAction = adminAction("subscriptions.transfer", transferSearchSchema, (input) =>
  findTransferStudent(input.email),
);

export const previewTransferAction = adminAction("subscriptions.transfer", transferPreviewSchema, (input) =>
  previewTransfer(input.subscriptionId, input.targetFacultyId),
);

export const transferSubscriptionAction = adminAction("subscriptions.transfer", transferSubscriptionSchema, async (input, user) => {
  const result = await transferSubscription(user.id, input.subscriptionId, input.targetFacultyId, {
    expiresAt: input.expectedExpiresAt,
  });
  refresh();
  return result;
});
