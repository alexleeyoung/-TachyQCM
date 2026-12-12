"use client";

import { Camera, ImageOff, RotateCcw } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { removeAvatarAction, uploadAvatarAction } from "@/actions/profile";
import { UserAvatar } from "@/components/profile/UserAvatar";
import { Button } from "@/components/ui/button";
import { prepareAvatar } from "@/lib/profile/avatar-image";
import type { MyProfile } from "@/types/profile";

interface AvatarUploadProps {
  profile: MyProfile;
  name: string;
  initials: string;
  onChange: (profile: MyProfile) => void;
}

/** Photo: upload (camera or gallery on phones, cropped square and reduced in the browser), Google photo, or initials. */
export function AvatarUpload({ profile, name, initials, onChange }: AvatarUploadProps) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<"upload" | "google" | "none" | null>(null);

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setBusy("upload");
    const prepared = await prepareAvatar(file);
    if (!prepared.ok) {
      setBusy(null);
      return void toast.error(prepared.error);
    }
    URL.revokeObjectURL(prepared.previewUrl);
    const form = new FormData();
    form.set("photo", prepared.file);
    const result = await uploadAvatarAction(form);
    setBusy(null);
    if (!result.success) return void toast.error(result.error);
    onChange(result.data);
    toast.success("Photo mise à jour.");
  };

  const remove = async (mode: "google" | "none") => {
    setBusy(mode);
    const result = await removeAvatarAction({ mode });
    setBusy(null);
    if (!result.success) return void toast.error(result.error);
    onChange(result.data);
    toast.success(mode === "google" ? "Ta photo Google est utilisée." : "Photo supprimée : tes initiales s'affichent.");
  };

  const canUseGoogle = profile.googleImage !== null && (profile.hasUploadedPhoto || !profile.showGooglePhoto);
  return (
    <div className="flex flex-wrap items-center gap-4">
      <UserAvatar person={{ name, initials, avatarUrl: profile.avatarUrl, avatarClass: profile.avatarClass }} size="lg" />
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
          <Button type="button" variant="outline" size="sm" disabled={!profile.uploadsEnabled || busy !== null} loading={busy === "upload"} onClick={() => input.current?.click()}>
            <Camera /> {profile.hasUploadedPhoto ? "Changer la photo" : "Choisir une photo"}
          </Button>
          {canUseGoogle && (
            <Button type="button" variant="ghost" size="sm" disabled={busy !== null} loading={busy === "google"} onClick={() => void remove("google")}>
              <RotateCcw /> Utiliser ma photo Google
            </Button>
          )}
          {profile.avatarUrl && (
            <Button type="button" variant="ghost" size="sm" className="text-muted-foreground" disabled={busy !== null} loading={busy === "none"} onClick={() => void remove("none")}>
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
