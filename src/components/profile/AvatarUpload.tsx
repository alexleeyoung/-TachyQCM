"use client";

import { Camera, ImageOff, RotateCcw } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { UserAvatar } from "@/components/profile/UserAvatar";
import { ImageViewer } from "@/components/sessions/player/ImageViewer";
import { Button } from "@/components/ui/button";
import { prepareAvatar } from "@/lib/profile/avatar-image";
import { fullSizePhotoUrl, shownAvatarUrl, type PendingPhoto } from "@/lib/profile/pending-photo";
import type { MyProfile } from "@/types/profile";

interface AvatarUploadProps {
  profile: MyProfile;
  pending: PendingPhoto;
  name: string;
  initials: string;
  /** The chosen photo waits for the form's "Enregistrer". */
  onPick: (pending: PendingPhoto) => void;
}

/** Photo: upload (camera or gallery on phones, cropped square and reduced in the browser), Google photo, or initials. */
export function AvatarUpload({ profile, pending, name, initials, onPick }: AvatarUploadProps) {
  const input = useRef<HTMLInputElement>(null);
  const [preparing, setPreparing] = useState(false);
  const [viewing, setViewing] = useState(false);

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setPreparing(true);
    const prepared = await prepareAvatar(file);
    setPreparing(false);
    if (!prepared.ok) return void toast.error(prepared.error);
    onPick({ kind: "upload", file: prepared.file, previewUrl: prepared.previewUrl });
  };

  // Only the picture follows the waiting choice: buttons and text stay those of the saved photo.
  const canUseGoogle = profile.googleImage !== null && (profile.hasUploadedPhoto || !profile.showGooglePhoto);
  const shown = shownAvatarUrl(profile, pending);
  const avatar = <UserAvatar person={{ name, initials, avatarUrl: shown, avatarClass: profile.avatarClass }} size="lg" />;
  return (
    <div className="flex flex-wrap items-center gap-4">
      {shown ? (
        <button
          type="button"
          onClick={() => setViewing(true)}
          className="cursor-pointer rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          aria-label="Voir la photo en grand"
        >
          {avatar}
        </button>
      ) : (
        avatar
      )}
      {viewing && shown && <ImageViewer src={fullSizePhotoUrl(shown)} alt={`Photo de ${name}`} noReferrer onClose={() => setViewing(false)} />}
      <div className="grid gap-2">
        <div className="flex flex-wrap gap-2">
          <input
            ref={input}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            onChange={(e) => {
              void pick(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <Button type="button" variant="outline" size="sm" disabled={!profile.uploadsEnabled || preparing} loading={preparing} onClick={() => input.current?.click()}>
            <Camera /> {profile.hasUploadedPhoto ? "Changer la photo" : "Choisir une photo"}
          </Button>
          {canUseGoogle && (
            <Button type="button" variant="ghost" size="sm" disabled={preparing} onClick={() => onPick({ kind: "google" })}>
              <RotateCcw /> Utiliser ma photo Google
            </Button>
          )}
          {profile.avatarUrl && (
            <Button type="button" variant="ghost" size="sm" className="text-muted-foreground" disabled={preparing} onClick={() => onPick({ kind: "none" })}>
              <ImageOff /> Supprimer la photo
            </Button>
          )}
        </div>
        <p className="text-xs text-muted-foreground text-pretty">
          {profile.uploadsEnabled ? "JPEG, PNG ou WebP. La photo est recadrée en carré." : "L'envoi de photos n'est pas encore disponible."}
        </p>
      </div>
    </div>
  );
}
