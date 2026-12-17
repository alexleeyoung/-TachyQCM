"use client";

import Link from "next/link";
import { CircleCheck, CircleDashed, EllipsisVertical, KeyRound, MailCheck, Sparkles, Trash2, UserCog } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { resendVerificationAction, sendResetLinkAction } from "@/actions/admin/users";
import { CopyButton } from "@/components/admin/kit/CopyButton";
import { RelativeTime } from "@/components/admin/kit/RelativeTime";
import { DeleteUserDialog } from "@/components/admin/users/DeleteUserDialog";
import { RoleDialog } from "@/components/admin/users/RoleDialog";
import { UserAvatar } from "@/components/admin/users/UserAvatar";
import { RoleBadge } from "@/components/admin/users/UserTable";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { facultyPath } from "@/lib/faculty/paths";
import { formatShortDate } from "@/lib/format";
import type { UserDetail } from "@/types/admin-users";

interface UserHeaderProps {
  user: UserDetail;
  now: number;
}

/** Who, role, email status, dates, last faculty; the ⋮ menu holds the account actions. */
export function UserHeader({ user, now }: UserHeaderProps) {
  const [dialog, setDialog] = useState<"role" | "delete" | null>(null);
  const [pending, startTransition] = useTransition();

  const roleBlock = user.isSelf
    ? "Tu ne peux pas changer ton propre rôle."
    : user.isLastAdmin
      ? "C'est le dernier admin."
      : null;
  const deleteBlock = user.isSelf ? "Tu ne peux pas supprimer ton propre compte." : user.isLastAdmin ? "C'est le dernier admin." : null;

  function sendReset() {
    startTransition(async () => {
      const result = await sendResetLinkAction({ userId: user.id });
      if (!result.success) toast.error(result.error);
      else
        toast.success(
          user.hasPassword
            ? `Lien de réinitialisation envoyé à ${result.data.email}.`
            : `Compte Google sans mot de passe : ${result.data.email} a reçu un email qui l'explique.`,
        );
    });
  }

  function resendVerification() {
    startTransition(async () => {
      const result = await resendVerificationAction({ userId: user.id });
      if (!result.success) toast.error(result.error);
      else toast.success(`Email de vérification renvoyé à ${user.email}.`);
    });
  }

  return (
    <header className="grid gap-3 rounded-2xl border bg-card p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <UserAvatar user={user} className="size-12 text-base" />
        <div className="grid min-w-0 flex-1 gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="truncate text-xl font-bold tracking-tight">{user.name ?? user.email}</h1>
            <RoleBadge role={user.role} />
            {user.emailVerifiedAt ? (
              <span className="inline-flex items-center gap-1 text-xs text-success">
                <CircleCheck className="size-3.5" aria-hidden="true" /> Email vérifié
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-xs text-warning">
                <CircleDashed className="size-3.5" aria-hidden="true" /> Email non vérifié
              </span>
            )}
          </div>
          <div className="flex min-w-0 items-center gap-1 text-sm text-muted-foreground">
            <span className="truncate">{user.email}</span>
            <CopyButton value={user.email} label="l'email" />
          </div>
          {/* Support: why this student can't start another trial (one per account) */}
          {user.trialUsedAt && (
            <p className="inline-flex items-center gap-1 text-xs text-muted-foreground">
              <Sparkles className="size-3.5" aria-hidden="true" /> Essai gratuit utilisé le {formatShortDate(user.trialUsedAt)}
            </p>
          )}
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" aria-label="Actions sur le compte" disabled={pending}>
              <EllipsisVertical />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-72">
            <DropdownMenuItem onSelect={sendReset}>
              <KeyRound /> Envoyer un lien de réinitialisation
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={resendVerification} disabled={user.emailVerifiedAt !== null}>
              <MailCheck /> Renvoyer l&apos;email de vérification
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => setDialog("role")} disabled={roleBlock !== null}>
              <UserCog />
              <span className="grid">
                Changer le rôle
                {roleBlock && <span className="text-xs text-muted-foreground">{roleBlock}</span>}
              </span>
            </DropdownMenuItem>
            <DropdownMenuItem variant="destructive" onSelect={() => setDialog("delete")} disabled={deleteBlock !== null}>
              <Trash2 />
              <span className="grid">
                Supprimer le compte
                {deleteBlock && <span className="text-xs text-muted-foreground">{deleteBlock}</span>}
              </span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <p className="text-sm text-muted-foreground">
        Inscrit le {formatShortDate(user.createdAt)}
        {user.activity.lastActivityAt && (
          <>
            {" "}
            · dernière activité <RelativeTime iso={user.activity.lastActivityAt} now={now} />
          </>
        )}
        {user.lastFaculty && (
          <>
            {" "}
            · dernière faculté{" "}
            <Link href={facultyPath(user.lastFaculty.slug)} className="font-medium text-foreground underline-offset-4 hover:underline">
              {user.lastFaculty.name}
            </Link>
          </>
        )}
      </p>

      {dialog === "role" && <RoleDialog user={user} faculties={user.allFaculties} onClose={() => setDialog(null)} />}
      <DeleteUserDialog open={dialog === "delete"} onOpenChange={(open) => setDialog(open ? "delete" : null)} user={user} counts={user.counts} />
    </header>
  );
}
