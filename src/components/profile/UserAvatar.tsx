import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";

export interface AvatarPerson {
  name: string;
  initials: string;
  avatarUrl: string | null;
  avatarClass: string;
}

const SIZES = {
  xs: { box: "size-7", text: "text-[10px]" },
  sm: { box: "size-9", text: "text-xs" },
  md: { box: "size-16", text: "text-lg" },
  lg: { box: "size-24", text: "text-2xl" },
} as const;

export type AvatarSize = keyof typeof SIZES;

/**
 * A person's picture (comments part 6): uploaded photo, else Google photo, else initials on their
 * color. Lazy-loaded; Google photos need no referrer.
 */
export function UserAvatar({ person, size = "sm", className }: { person: AvatarPerson; size?: AvatarSize; className?: string }) {
  const s = SIZES[size];
  return (
    <Avatar className={cn("shrink-0", s.box, className)}>
      {person.avatarUrl && <AvatarImage src={person.avatarUrl} alt="" loading="lazy" referrerPolicy="no-referrer" className="object-cover" />}
      <AvatarFallback className={cn("font-semibold", s.text, person.avatarClass)}>{person.initials}</AvatarFallback>
    </Avatar>
  );
}
