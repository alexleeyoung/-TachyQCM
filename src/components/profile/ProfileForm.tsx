"use client";

import { ChevronUp } from "lucide-react";
import { useEffect, useId, useState, useTransition } from "react";
import { toast } from "sonner";

import { removeAvatarAction, updateProfileAction, uploadAvatarAction, type ProfileResult } from "@/actions/profile";
import { AvatarUpload } from "@/components/profile/AvatarUpload";
import { UserAvatar } from "@/components/profile/UserAvatar";
import { LeaveGuardDialog } from "@/components/shared/LeaveGuardDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { ANONYMOUS_NAME, displayName as fallbackName, nameInitials } from "@/lib/comments/rules";
import { formatShortDate } from "@/lib/format";
import { shortName } from "@/lib/profile/identity";
import { shownAvatarUrl, type PendingPhoto } from "@/lib/profile/pending-photo";
import { BIO_MAX, checkBio, checkDisplayName, cleanLine, DISPLAY_NAME_MAX, RENAME_DAYS } from "@/lib/profile/rules";
import type { MyProfile } from "@/types/profile";

/** The name others will see with these settings (same rule as the server's publicIdentity). */
function previewName(typed: string, accountName: string | null, full: boolean): string {
  const base = fallbackName(cleanLine(typed) || accountName);
  return !full && base !== ANONYMOUS_NAME ? shortName(base) : base;
}

/** Sends the waiting photo through the existing actions. */
function savePhoto(pending: NonNullable<PendingPhoto>): Promise<ProfileResult<MyProfile>> {
  if (pending.kind !== "upload") return removeAvatarAction({ mode: pending.kind });
  const form = new FormData();
  form.set("photo", pending.file);
  return uploadAvatarAction(form);
}

/** /settings/profile: photo, display name (once every 30 days), bio, full-name switch, live preview. */
export function ProfileForm({ initial }: { initial: MyProfile }) {
  const [profile, setProfile] = useState(initial);
  const [name, setName] = useState(initial.displayName ?? initial.accountName ?? "");
  const [bio, setBio] = useState(initial.bio ?? "");
  const [full, setFull] = useState(initial.showFullName);
  const [photo, setPhoto] = useState<PendingPhoto>(null);
  const [pending, startTransition] = useTransition();

  // Frees the browser copy of a chosen photo once it is replaced, saved or the page is left.
  useEffect(() => {
    if (photo?.kind !== "upload") return;
    return () => URL.revokeObjectURL(photo.previewUrl);
  }, [photo]);
  const ids = { name: useId(), bio: useId(), full: useId(), nameHelp: useId(), bioHelp: useId() };

  const savedName = profile.displayName ?? profile.accountName ?? "";
  const nameChanged = cleanLine(name) !== cleanLine(savedName);
  const locked = profile.renameAt !== null;
  const nameCheck = nameChanged && cleanLine(name) !== "" ? checkDisplayName(name) : null;
  const nameError = nameCheck && !nameCheck.ok ? nameCheck.error : null;
  const bioCheck = checkBio(bio);
  const bioError = bioCheck.ok ? null : bioCheck.error;
  const textDirty = nameChanged || cleanLine(bio) !== cleanLine(profile.bio ?? "") || full !== profile.showFullName;
  const dirty = textDirty || photo !== null;

  const shown = previewName(name, profile.accountName, full);
  const initials = shown === ANONYMOUS_NAME ? nameInitials(null) : nameInitials(shown);
  const avatarUrl = shownAvatarUrl(profile, photo);

  // Photo first: when it fails, nothing else is saved and the choice stays to retry.
  const persist = async (): Promise<boolean> => {
    if (nameError || bioError) {
      toast.error(nameError ?? bioError);
      return false;
    }
    if (photo) {
      const saved = await savePhoto(photo);
      if (!saved.success) {
        toast.error(saved.error);
        return false;
      }
      setProfile(saved.data);
      setPhoto(null);
    }
    if (textDirty) {
      const result = await updateProfileAction({ displayName: name, bio, showFullName: full });
      if (!result.success) {
        toast.error(result.error);
        return false;
      }
      setProfile(result.data);
      setName(result.data.displayName ?? result.data.accountName ?? "");
      setBio(result.data.bio ?? "");
    }
    toast.success("Profil enregistré.");
    return true;
  };
  const save = () => new Promise<boolean>((resolve) => startTransition(async () => resolve(await persist())));

  return (
    <form
      className="grid gap-6"
      onSubmit={(e) => {
        e.preventDefault();
        if (!nameError && !bioError && dirty) void save();
      }}
    >
      <section className="grid gap-5 rounded-2xl border bg-card p-4 shadow-card sm:p-5">
        <AvatarUpload profile={profile} pending={photo} name={shown} initials={initials} onPick={setPhoto} />

        <div className="grid gap-2">
          <Label htmlFor={ids.name}>Nom affiché</Label>
          <Input
            id={ids.name}
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={DISPLAY_NAME_MAX + 10}
            disabled={locked}
            aria-invalid={nameError !== null}
            aria-describedby={ids.nameHelp}
            autoComplete="nickname"
          />
          <p id={ids.nameHelp} className={nameError ? "text-xs text-wrong" : "text-xs text-muted-foreground"}>
            {locked
              ? `Tu pourras changer ton nom le ${formatShortDate(profile.renameAt!)}.`
              : (nameError ?? `2 à ${DISPLAY_NAME_MAX} caractères. Modifiable une fois tous les ${RENAME_DAYS} jours. Vide = le nom de ton compte.`)}
          </p>
        </div>

        <div className="flex items-start justify-between gap-4">
          <div className="grid gap-1">
            <Label htmlFor={ids.full}>Afficher mon nom complet</Label>
            <p className="text-xs text-muted-foreground">Désactivé, ton nom s&apos;affiche « {previewName(name, profile.accountName, false)} ».</p>
          </div>
          <Switch id={ids.full} checked={full} onCheckedChange={setFull} />
        </div>

        <div className="grid gap-2">
          <Label htmlFor={ids.bio}>Bio (facultatif)</Label>
          <Textarea id={ids.bio} value={bio} onChange={(e) => setBio(e.target.value)} rows={2} maxLength={BIO_MAX + 40} aria-invalid={bioError !== null} aria-describedby={ids.bioHelp} placeholder="Ex. : 4A à Alger · cardiologie et urgences" />
          <p id={ids.bioHelp} className={bioError ? "text-xs text-wrong" : "text-right text-xs text-muted-foreground tabular-nums"}>
            {bioError ?? `${cleanLine(bio).length} / ${BIO_MAX}`}
          </p>
        </div>
      </section>

      <section aria-labelledby="preview-title" className="grid gap-2">
        <h2 id="preview-title" className="text-sm font-medium text-muted-foreground">
          Aperçu d&apos;un commentaire
        </h2>
        <div className="flex gap-3 rounded-2xl border bg-card p-4 shadow-card">
          <UserAvatar person={{ name: shown, initials, avatarUrl, avatarClass: profile.avatarClass }} />
          <div className="grid min-w-0 gap-1">
            <p className="text-sm">
              <span className="font-semibold">{shown}</span> <span className="text-xs text-muted-foreground">· à l&apos;instant</span>
            </p>
            <p className="text-[15px] leading-relaxed">Merci pour l&apos;explication, c&apos;est beaucoup plus clair !</p>
            <span className="flex items-center gap-1 text-sm text-muted-foreground">
              <ChevronUp className="size-4" aria-hidden="true" /> 3
            </span>
          </div>
        </div>
      </section>

      <Button type="submit" className="justify-self-end" disabled={!dirty || nameError !== null || bioError !== null} loading={pending}>
        Enregistrer
      </Button>
      <LeaveGuardDialog dirty={dirty} save={save} />
    </form>
  );
}
