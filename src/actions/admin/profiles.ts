"use server";

import { refresh } from "next/cache";

import { facultyAction } from "@/actions/admin/action";
import { moderateProfileSchema } from "@/lib/validations/profile";
import { moderateProfile } from "@/server/profiles";

// Profile moderation (comments part 6 §5), from the profile page or the comments inbox's
// "Profils" tab. Admins and the faculty's sub admins (facultyAction checks the assignment).

export const moderateProfileAction = facultyAction("comments.moderateOwn", moderateProfileSchema, async (input, user, faculty) => {
  const result = await moderateProfile(user, faculty.id, input.handle, input.action);
  refresh();
  return result;
});
