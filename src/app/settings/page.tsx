import { redirect } from "next/navigation";

import { PROFILE_SETTINGS_PATH } from "@/lib/profile/rules";

/** /settings → the first account page. */
export default function SettingsIndexPage() {
  redirect(PROFILE_SETTINGS_PATH);
}
