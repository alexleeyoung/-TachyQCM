"use server";

import { refresh } from "next/cache";

import { facultyAction } from "@/actions/admin/action";
import { AdminError } from "@/lib/admin/action-result";
import { can } from "@/lib/permissions";
import { banCommenterSchema, commentDetailSchema, keepCommentSchema, pinCommentSchema, removeCommentSchema } from "@/lib/validations/admin/comments";
import type { SessionUser } from "@/server/auth";
import { banCommenter, deleteCommentByStaff, getCommentDetail, hideComment, keepComment, pinComment, unpinComment } from "@/server/comments-moderation";
import { NOT_IN_FACULTY } from "@/server/admin/scope";

// Comments inbox of the URL's faculty (comments part 2), and the staff menu of the player.
// Admins moderate every comment; sub admins those of their own questions (checked by the
// service). Bans are admin only. Decisions only refresh the page: no cached content changes.

const ownerOf = (user: SessionUser) => (can(user.role, "comments.moderate") ? null : user.id);

export const commentDetailAction = facultyAction("comments.moderateOwn", commentDetailSchema, async (input, user, faculty) => {
  const detail = await getCommentDetail(faculty.id, input.commentId, { ownerId: ownerOf(user) });
  if (!detail) throw new AdminError(NOT_IN_FACULTY);
  return detail;
});

export const keepCommentAction = facultyAction("comments.moderateOwn", keepCommentSchema, async (input, user, faculty) => {
  const result = await keepComment(user, faculty.id, input.commentId);
  refresh();
  return result;
});

export const hideCommentAction = facultyAction("comments.moderateOwn", removeCommentSchema, async (input, user, faculty) => {
  const result = await hideComment(user, faculty.id, input.commentId, input.reason);
  refresh();
  return result;
});

export const deleteCommentByStaffAction = facultyAction("comments.moderateOwn", removeCommentSchema, async (input, user, faculty) => {
  const result = await deleteCommentByStaff(user, faculty.id, input.commentId, input.reason);
  refresh();
  return result;
});

/** Épingler / Désépingler from the player (R3); nothing else on the page changes, so no refresh. */
export const pinCommentAction = facultyAction("comments.moderateOwn", pinCommentSchema, async (input, user, faculty) => {
  if (input.pinned) return pinComment(user, faculty.id, input.commentId);
  await unpinComment(user, faculty.id, input.commentId);
  return { commentId: input.commentId, replacedId: null };
});

export const banCommenterAction = facultyAction("comments.moderate", banCommenterSchema, async (input, user, faculty) => {
  const result = await banCommenter(user, faculty.id, input.commentId, input.duration);
  refresh();
  return result;
});
