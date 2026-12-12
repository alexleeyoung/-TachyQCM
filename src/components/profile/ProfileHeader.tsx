import { Pencil } from "lucide-react";
import Link from "next/link";

import { ProfileActions } from "@/components/profile/ProfileActions";
import { UserAvatar } from "@/components/profile/UserAvatar";
import { ReputationTag, TeamBadge } from "@/components/sessions/player/comments/CommentTags";
import { Button } from "@/components/ui/button";
import { PROFILE_SETTINGS_PATH } from "@/lib/profile/rules";
import type { ProfilePage } from "@/types/profile";

/** Top of a profile page: big picture, name, level, member since, tags, bio, edit or ⋮. */
export function ProfileHeader({ profile }: { profile: ProfilePage }) {
  return (
    <header className="flex items-start gap-4">
      <UserAvatar person={profile} size="lg" />
      <div className="grid min-w-0 flex-1 gap-1.5">
        <div className="flex items-start gap-2">
          <h1 className="min-w-0 flex-1 text-2xl font-semibold tracking-tight break-words">{profile.name}</h1>
          {profile.mine ? (
            <Button asChild variant="outline" size="sm" className="shrink-0">
              <Link href={PROFILE_SETTINGS_PATH}>
                <Pencil /> <span className="max-sm:sr-only">Modifier</span>
              </Link>
            </Button>
          ) : (
            <ProfileActions
              handle={profile.handle}
              name={profile.name}
              reportedByMe={profile.reportedByMe}
              canModerate={profile.canModerate}
              hasPhoto={profile.avatarUrl !== null}
              hasBio={profile.bio !== null}
            />
          )}
        </div>
        <p className="text-sm text-muted-foreground">
          {profile.levelLine} · {profile.memberSince}
        </p>
        {(profile.team || profile.reputation) && (
          <div className="flex flex-wrap gap-1.5">
            {profile.team && <TeamBadge />}
            {profile.reputation && <ReputationTag label={profile.reputation} />}
          </div>
        )}
        {profile.bio && <p className="text-[15px] text-pretty break-words">{profile.bio}</p>}
      </div>
    </header>
  );
}
