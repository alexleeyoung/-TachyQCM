"use client";

import { Ellipsis, Eraser, Flag, ImageOff, UserRoundX } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { moderateProfileAction } from "@/actions/admin/profiles";
import { reportProfileAction } from "@/actions/profile";
import { CommentReasonDialog } from "@/components/comments/CommentReasonDialog";
import { useFaculty } from "@/components/faculty/FacultyProvider";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import {
  PROFILE_MODERATION_DONE,
  PROFILE_MODERATION_LABELS,
  PROFILE_REASON_LABELS,
  PROFILE_REPORT_REASONS,
  type ProfileModeration,
  type ProfileReportReason,
} from "@/lib/profile/moderation";

interface ProfileActionsProps {
  handle: string;
  name: string;
  reportedByMe: boolean;
  /** Staff of this faculty (never on a staff member's profile). */
  canModerate: boolean;
  hasPhoto: boolean;
  hasBio: boolean;
}

const CONFIRM_TEXT: Record<Exclude<ProfileModeration, "keep">, string> = {
  photo: "Sa photo sera retirée partout : ses initiales s'afficheront à la place.",
  name: "Son nom deviendra « Étudiant TachyQCM », sans changement possible pendant 30 jours.",
  bio: "Sa bio sera effacée.",
};

/** ⋮ on someone else's profile: Signaler le profil; staff also Retirer la photo / Réinitialiser le nom / Effacer la bio. */
export function ProfileActions({ handle, name, reportedByMe, canModerate, hasPhoto, hasBio }: ProfileActionsProps) {
  const { slug } = useFaculty();
  const [reporting, setReporting] = useState(false);
  const [reported, setReported] = useState(reportedByMe);
  const [sending, setSending] = useState(false);
  const [confirm, setConfirm] = useState<Exclude<ProfileModeration, "keep"> | null>(null);
  const [pending, startTransition] = useTransition();

  const report = async (reason: ProfileReportReason, message: string | null) => {
    setSending(true);
    const result = await reportProfileAction({ faculty: slug, handle, reason, message });
    setSending(false);
    if (!result.success) {
      toast.error(result.error);
      return false;
    }
    setReported(true);
    toast.success(result.data.already ? "Tu as déjà signalé ce profil." : "Merci, l'équipe va vérifier ce profil.");
    return true;
  };

  const moderate = (action: Exclude<ProfileModeration, "keep">) =>
    startTransition(async () => {
      const result = await moderateProfileAction({ faculty: slug, handle, action });
      setConfirm(null);
      if (result.success) toast.success(PROFILE_MODERATION_DONE[action]);
      else toast.error(result.error);
    });

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" className="shrink-0" aria-label={`Actions sur le profil de ${name}`}>
            <Ellipsis />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem disabled={reported} onSelect={() => setReporting(true)}>
            <Flag /> {reported ? "Profil signalé" : "Signaler le profil"}
          </DropdownMenuItem>
          {canModerate && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem disabled={!hasPhoto} onSelect={() => setConfirm("photo")}>
                <ImageOff /> {PROFILE_MODERATION_LABELS.photo}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setConfirm("name")}>
                <UserRoundX /> {PROFILE_MODERATION_LABELS.name}
              </DropdownMenuItem>
              <DropdownMenuItem disabled={!hasBio} onSelect={() => setConfirm("bio")}>
                <Eraser /> {PROFILE_MODERATION_LABELS.bio}
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <CommentReasonDialog<ProfileReportReason>
        reasons={PROFILE_REPORT_REASONS}
        labels={PROFILE_REASON_LABELS}
        messagePlaceholder="Ce qui ne va pas dans ce profil…"
        open={reporting}
        onOpenChange={setReporting}
        title="Signaler le profil"
        description="Photo, nom ou bio inappropriés : l'équipe vérifiera ce profil."
        confirmLabel="Signaler"
        withMessage
        pending={sending}
        onConfirm={report}
      />

      <AlertDialog open={confirm !== null} onOpenChange={(o) => !o && !pending && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirm ? `${PROFILE_MODERATION_LABELS[confirm]} de ${name} ?` : ""}</AlertDialogTitle>
            <AlertDialogDescription>{confirm ? CONFIRM_TEXT[confirm] : ""} Les signalements ouverts sur ce profil seront clos.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>Annuler</AlertDialogCancel>
            <AlertDialogAction
              className="bg-danger text-danger-foreground hover:bg-danger/90"
              disabled={pending}
              onClick={(e) => {
                e.preventDefault();
                if (confirm) moderate(confirm);
              }}
            >
              {confirm ? PROFILE_MODERATION_LABELS[confirm] : ""}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
