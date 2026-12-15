"use client";

import { useState, type ReactNode } from "react";

import { useFaculty } from "@/components/faculty/FacultyProvider";
import { ProfileCardContent } from "@/components/profile/ProfileCardContent";
import { UserAvatar, type AvatarPerson, type AvatarSize } from "@/components/profile/UserAvatar";
import { useProfileCard } from "@/components/profile/use-profile-card";
import { ImageViewer } from "@/components/sessions/player/ImageViewer";
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { useMediaQuery } from "@/hooks/use-media-query";
import { fullSizePhotoUrl } from "@/lib/profile/pending-photo";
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
    const avatar = author.avatarUrl ? <PhotoAvatar person={{ ...author, avatarUrl: author.avatarUrl }} size={size} /> : <UserAvatar person={author} size={size} />;
    return <>{children({ avatar, name: <span className={cn("truncate font-semibold", nameClassName)}>{author.name}</span> })}</>;
  }
  return <LinkedAuthor author={{ ...author, handle: author.handle }} size={size} nameClassName={nameClassName}>{children}</LinkedAuthor>;
}

/** Avatar with a photo: opens it full screen (Google photos asked at a larger size). */
function PhotoAvatar({ person, size }: { person: AvatarPerson & { avatarUrl: string }; size?: AvatarSize }) {
  const [viewing, setViewing] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setViewing(true)}
        aria-label={`Voir la photo de ${person.name}`}
        className="shrink-0 cursor-pointer rounded-full focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        <UserAvatar person={person} size={size} />
      </button>
      {viewing && <ImageViewer src={fullSizePhotoUrl(person.avatarUrl)} alt={`Photo de ${person.name}`} noReferrer onClose={() => setViewing(false)} />}
    </>
  );
}

function LinkedAuthor({ author, size, children, nameClassName }: AuthorProfileProps & { author: AuthorPerson & { handle: string } }) {
  const { slug } = useFaculty();
  const desktop = useMediaQuery("(min-width: 768px)");
  const [open, setOpen] = useState(false);
  const { load, fetchCard } = useProfileCard(slug, author.handle);
  // Photo shown full screen; kept out of the popover / sheet so closing the card doesn't close it.
  const [photo, setPhoto] = useState<string | null>(null);

  const show = () => {
    setOpen(true);
    void fetchCard();
  };
  const openPhoto = (url: string) => {
    setOpen(false);
    setPhoto(url);
  };
  const viewer = photo && <ImageViewer src={fullSizePhotoUrl(photo)} alt={`Photo de ${author.name}`} noReferrer onClose={() => setPhoto(null)} />;
  const label = `Voir le profil de ${author.name}`;
  // A picture opens full screen; initials open the profile card (the name always does).
  const photoUrl = author.avatarUrl;
  const avatar = photoUrl ? (
    <button
      type="button"
      onClick={() => openPhoto(photoUrl)}
      aria-label={`Voir la photo de ${author.name}`}
      className="shrink-0 cursor-pointer rounded-full focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      <UserAvatar person={author} size={size} />
    </button>
  ) : (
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
    <ProfileCardContent person={author} facultySlug={slug} handle={author.handle} load={load} onRetry={() => void fetchCard()} onNavigate={() => setOpen(false)} onOpenPhoto={openPhoto} />
  );

  if (desktop) {
    return (
      <Popover open={open} onOpenChange={setOpen}>
        {children({
          avatar: (
            <PopoverAnchor asChild>
              <span className="inline-flex shrink-0">{avatar}</span>
            </PopoverAnchor>
          ),
          name,
        })}
        <PopoverContent align="start" className="w-80 p-0" aria-label={`Profil de ${author.name}`}>
          {content}
        </PopoverContent>
        {viewer}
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
      {viewer}
    </>
  );
}
