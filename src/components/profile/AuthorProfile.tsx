"use client";

import { useState, type ReactNode } from "react";

import { useFaculty } from "@/components/faculty/FacultyProvider";
import { ProfileCardContent } from "@/components/profile/ProfileCardContent";
import { UserAvatar, type AvatarPerson, type AvatarSize } from "@/components/profile/UserAvatar";
import { useProfileCard } from "@/components/profile/use-profile-card";
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { useMediaQuery } from "@/hooks/use-media-query";
import { cn } from "@/lib/utils";

export interface AuthorPerson extends AvatarPerson {
  /** Null: no profile to open (placeholder, deleted account). */
  handle: string | null;
}

interface AuthorProfileProps {
  author: AuthorPerson;
  size?: AvatarSize;
  /** Lays out the picture and the name (they sit in different places of a comment). */
  children: (parts: { avatar: ReactNode; name: ReactNode }) => ReactNode;
  nameClassName?: string;
}

/**
 * A comment author's picture and name (comments part 6 §1–2): both open the profile card, a
 * popover under the picture from 768px, a small bottom sheet below. Without a handle, plain text.
 */
export function AuthorProfile({ author, size = "sm", children, nameClassName }: AuthorProfileProps) {
  if (!author.handle) {
    return <>{children({ avatar: <UserAvatar person={author} size={size} />, name: <span className={cn("truncate font-semibold", nameClassName)}>{author.name}</span> })}</>;
  }
  return <LinkedAuthor author={{ ...author, handle: author.handle }} size={size} nameClassName={nameClassName}>{children}</LinkedAuthor>;
}

function LinkedAuthor({ author, size, children, nameClassName }: AuthorProfileProps & { author: AuthorPerson & { handle: string } }) {
  const { slug } = useFaculty();
  const desktop = useMediaQuery("(min-width: 768px)");
  const [open, setOpen] = useState(false);
  const { load, fetchCard } = useProfileCard(slug, author.handle);

  const show = () => {
    setOpen(true);
    void fetchCard();
  };
  const label = `Voir le profil de ${author.name}`;
  const avatar = (
    <button type="button" onClick={show} aria-haspopup="dialog" aria-expanded={open} aria-label={label} className="shrink-0 rounded-full focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
      <UserAvatar person={author} size={size} />
    </button>
  );
  const name = (
    <button
      type="button"
      onClick={show}
      aria-haspopup="dialog"
      aria-expanded={open}
      className={cn("min-w-0 truncate rounded-sm text-left font-semibold hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none", nameClassName)}
    >
      {author.name}
    </button>
  );
  const content = (
    <ProfileCardContent person={author} facultySlug={slug} handle={author.handle} load={load} onRetry={() => void fetchCard()} onNavigate={() => setOpen(false)} />
  );

  if (desktop) {
    return (
      <Popover open={open} onOpenChange={setOpen}>
        {children({ avatar: <PopoverAnchor asChild>{avatar}</PopoverAnchor>, name })}
        <PopoverContent align="start" className="w-80 p-0" aria-label={`Profil de ${author.name}`}>
          {content}
        </PopoverContent>
      </Popover>
    );
  }
  return (
    <>
      {children({ avatar, name })}
      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent>
          <DrawerHeader className="sr-only">
            <DrawerTitle>Profil de {author.name}</DrawerTitle>
            <DrawerDescription>Aperçu du profil</DrawerDescription>
          </DrawerHeader>
          <div className="pb-[env(safe-area-inset-bottom)]">{content}</div>
        </DrawerContent>
      </Drawer>
    </>
  );
}
