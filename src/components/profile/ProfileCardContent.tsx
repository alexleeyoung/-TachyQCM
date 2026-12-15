"use client";

import { ExternalLink, MessageSquare, Pencil, Triangle, UserRound } from "lucide-react";
import Link from "next/link";

import { UserAvatar, type AvatarPerson } from "@/components/profile/UserAvatar";
import type { CardLoad } from "@/components/profile/use-profile-card";
import { ReputationTag, TeamBadge } from "@/components/sessions/player/comments/CommentTags";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { PROFILE_SETTINGS_PATH, profilePath } from "@/lib/profile/rules";

interface ProfileCardContentProps {
  /** What the comment already shows, so the top of the card appears at once. */
  person: AvatarPerson;
  facultySlug: string;
  handle: string;
  load: CardLoad;
  onRetry: () => void;
  /** Closes the popover / sheet when following a link. */
  onNavigate: () => void;
  /** Opens the photo full screen (the card closes first). */
  onOpenPhoto?: (url: string) => void;
}

/** The small profile card (comments part 6 §2): picture, name, level, numbers, bio, "Voir le profil". */
export function ProfileCardContent({ person, facultySlug, handle, load, onRetry, onNavigate, onOpenPhoto }: ProfileCardContentProps) {
  const card = load.status === "ready" ? load.card : null;
  const shown = card ?? person;
  const photoUrl = shown.avatarUrl;
  return (
    <div className="grid gap-3 p-4" aria-busy={load.status === "loading"}>
      <div className="flex items-center gap-3">
        {photoUrl && onOpenPhoto ? (
          <button
            type="button"
            onClick={() => onOpenPhoto(photoUrl)}
            aria-label={`Voir la photo de ${shown.name}`}
            className="shrink-0 cursor-pointer rounded-full focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <UserAvatar person={shown} size="md" />
          </button>
        ) : (
          <UserAvatar person={shown} size="md" />
        )}
        <div className="grid min-w-0 gap-1">
          <p className="truncate text-base font-semibold">{card?.name ?? person.name}</p>
          {card ? (
            <p className="text-sm text-muted-foreground">{card.levelLine}</p>
          ) : (
            <Skeleton className="h-4 w-24" aria-hidden="true" />
          )}
        </div>
      </div>

      {load.status === "error" && (
        <div className="grid justify-items-start gap-2 text-sm">
          <p className="text-muted-foreground">{load.error}</p>
          <Button variant="outline" size="sm" onClick={onRetry}>
            Réessayer
          </Button>
        </div>
      )}

      {(load.status === "loading" || load.status === "idle") && (
        <div className="grid gap-2" aria-hidden="true">
          <span className="sr-only">Chargement du profil…</span>
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-9 w-full" />
        </div>
      )}

      {card && (
        <>
          {(card.team || card.reputation) && (
            <div className="flex flex-wrap gap-1.5">
              {card.team && <TeamBadge />}
              {card.reputation && <ReputationTag label={card.reputation} />}
            </div>
          )}
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
            <span className="inline-flex items-center gap-1">
              <Triangle className="size-3.5 fill-current text-primary" aria-hidden="true" />
              <span className="font-semibold tabular-nums">{card.upsReceived}</span> reçus
            </span>
            <span className="inline-flex items-center gap-1">
              <MessageSquare className="size-3.5 text-muted-foreground" aria-hidden="true" />
              <span className="font-semibold tabular-nums">{card.comments}</span> {card.comments > 1 ? "commentaires" : "commentaire"}
            </span>
          </p>
          <p className="text-xs text-muted-foreground">{card.memberSince}</p>
          {card.bioLine && <p className="line-clamp-2 text-sm text-pretty break-words">{card.bioLine}</p>}

          <div className="grid gap-2">
            <Button asChild size="sm" className="w-full">
              <Link href={profilePath(facultySlug, handle)} onClick={onNavigate}>
                <UserRound /> {card.mine ? "Voir mon profil" : "Voir le profil"}
              </Link>
            </Button>
            {card.mine && (
              <Button asChild variant="outline" size="sm" className="w-full">
                <Link href={PROFILE_SETTINGS_PATH} onClick={onNavigate}>
                  <Pencil /> Modifier mon profil
                </Link>
              </Button>
            )}
            {card.adminHref && (
              <Button asChild variant="ghost" size="sm" className="w-full text-muted-foreground">
                <Link href={card.adminHref} onClick={onNavigate}>
                  <ExternalLink /> Ouvrir dans l&apos;admin
                </Link>
              </Button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
