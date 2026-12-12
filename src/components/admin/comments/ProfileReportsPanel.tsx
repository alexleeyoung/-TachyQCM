"use client";

import { Check, Eraser, ExternalLink, ImageOff, UserRoundCheck, UserRoundX } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { moderateProfileAction } from "@/actions/admin/profiles";
import { useFaculty } from "@/components/faculty/FacultyProvider";
import { UserAvatar } from "@/components/profile/UserAvatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatRelative } from "@/lib/format";
import {
  PROFILE_MODERATION_DONE,
  PROFILE_MODERATION_LABELS,
  PROFILE_REASON_LABELS,
  PROFILE_REPORT_REASONS,
  profileReasonLabel,
  type ProfileModeration,
} from "@/lib/profile/moderation";
import { profilePath } from "@/lib/profile/rules";
import type { ReportedProfile } from "@/types/profile";

const ICONS: Record<ProfileModeration, typeof Check> = { photo: ImageOff, name: UserRoundX, bio: Eraser, keep: UserRoundCheck };

function ProfileReportCard({ p, now, busy, onDecide }: { p: ReportedProfile; now: number; busy: ProfileModeration | null; onDecide: (action: ProfileModeration) => void }) {
  const { slug } = useFaculty();
  const actions: ProfileModeration[] = [...(p.hasPhoto ? (["photo"] as const) : []), "name", ...(p.bio ? (["bio"] as const) : []), "keep"];
  return (
    <li className="grid gap-3 rounded-2xl border bg-card p-4 shadow-card">
      <div className="flex items-start gap-3">
        <UserAvatar person={p} size="md" />
        <div className="grid min-w-0 flex-1 gap-1">
          <p className="truncate font-semibold">{p.name}</p>
          {p.bio && <p className="text-sm break-words text-muted-foreground">{p.bio}</p>}
          <div className="flex flex-wrap gap-1.5">
            {PROFILE_REPORT_REASONS.filter((r) => p.reasons[r]).map((r) => (
              <Badge key={r} variant="outline" className="h-5 px-1.5 text-[11px]">
                {PROFILE_REASON_LABELS[r]} · {p.reasons[r]}
              </Badge>
            ))}
          </div>
        </div>
        <Button asChild variant="ghost" size="sm" className="shrink-0 text-muted-foreground">
          <Link href={profilePath(slug, p.handle)} target="_blank">
            <ExternalLink /> <span className="max-sm:sr-only">Voir le profil</span>
          </Link>
        </Button>
      </div>

      <ul className="grid gap-2 border-t pt-3 text-sm">
        {p.reports.map((r) => (
          <li key={r.id} className="grid gap-0.5">
            <p className="text-xs text-muted-foreground">
              <span className="font-medium text-foreground">{profileReasonLabel(r.reason)}</span> · {r.reporterName} · <time dateTime={r.createdAt}>{formatRelative(r.createdAt, now)}</time>
            </p>
            {r.message && <p className="break-words">« {r.message} »</p>}
          </li>
        ))}
      </ul>

      <div className="flex flex-wrap gap-2">
        {actions.map((a) => {
          const Icon = ICONS[a];
          return (
            <Button key={a} variant={a === "keep" ? "outline" : "secondary"} size="sm" disabled={busy !== null} loading={busy === a} onClick={() => onDecide(a)}>
              <Icon /> {PROFILE_MODERATION_LABELS[a]}
            </Button>
          );
        })}
      </div>
    </li>
  );
}

/** "Profils" tab of the comments inbox (comments part 6 §5): reported profiles, most reports first. */
export function ProfileReportsPanel({ profiles, now }: { profiles: ReportedProfile[]; now: number }) {
  const { slug } = useFaculty();
  const [items, setItems] = useState(profiles);
  const [busy, setBusy] = useState<{ handle: string; action: ProfileModeration } | null>(null);
  const [, startTransition] = useTransition();

  const decide = (handle: string, action: ProfileModeration) => {
    setBusy({ handle, action });
    startTransition(async () => {
      const result = await moderateProfileAction({ faculty: slug, handle, action });
      setBusy(null);
      if (!result.success) return void toast.error(result.error);
      setItems((list) => list.filter((p) => p.handle !== handle));
      toast.success(`${PROFILE_MODERATION_DONE[action]} · ${result.data.closed} signalement${result.data.closed > 1 ? "s" : ""} clos`);
    });
  };

  if (items.length === 0) {
    return (
      <div className="grid justify-items-center gap-2 rounded-2xl border border-dashed px-6 py-10 text-center">
        <Check className="size-7 text-muted-foreground" aria-hidden="true" />
        <p className="text-sm text-muted-foreground">Aucun profil signalé dans cette faculté.</p>
      </div>
    );
  }
  return (
    <ul className="grid gap-3" aria-label="Profils signalés">
      {items.map((p) => (
        <ProfileReportCard key={p.handle} p={p} now={now} busy={busy?.handle === p.handle ? busy.action : null} onDecide={(a) => decide(p.handle, a)} />
      ))}
    </ul>
  );
}
