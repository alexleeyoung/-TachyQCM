import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { initialsOf } from "@/lib/admin/users";
import { avatarColor } from "@/lib/avatar";
import { cn } from "@/lib/utils";

/** Google photo, else initials on a color derived from the id (same as the user menu). */
export function UserAvatar({ user, className }: { user: { id: string; name: string | null; email: string; image: string | null }; className?: string }) {
  return (
    <Avatar className={cn("size-8", className)}>
      {user.image && <AvatarImage src={user.image} alt="" referrerPolicy="no-referrer" />}
      <AvatarFallback className={cn("text-xs font-semibold", avatarColor(user.id))}>{initialsOf(user.name, user.email)}</AvatarFallback>
    </Avatar>
  );
}
