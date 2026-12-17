// What the bell receives (comments part 4): never another student's id or email.

import type { NotificationKind } from "@/lib/notifications/rules";
import type { AccountKind } from "@/lib/notifications/subscription";

export interface NotificationView {
  id: string;
  kind: NotificationKind | AccountKind;
  /** "Amine B. et 4 autres ont trouvé ton commentaire utile". */
  text: string;
  /** Latest reply, quoted under the sentence (reply kinds, public replies only). */
  excerpt: string | null;
  /** Latest actor's picture; null for team kinds or a deleted account (an icon is shown). */
  actor: { initials: string; image: string | null; avatarClass: string } | null;
  /** Discussion page for comment kinds; dashboard or subscription page for account kinds. */
  href: string;
  /** "Alger": shown when the student has notifications from several faculties. */
  facultyName: string;
  read: boolean;
  /** ISO, latest action. */
  updatedAt: string;
}

export interface NotificationList {
  items: NotificationView[];
  unread: number;
}
