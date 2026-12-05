import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Camera, Upload } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { accountQueryKey, useAuth } from "@/lib/auth";
import {
  avatarStatusBadgeMeta,
  buildStoragePath,
  docKeys,
  validateUploadFile,
} from "@/lib/documents";
import { getSignedAvatarUrl } from "@/lib/documents.functions";
import { friendlyError } from "@/lib/errors";

/**
 * Separate profile photo uploader so ID documents are never shown on arrival badges.
 * Stored in private `avatars` bucket; admin approval required before badge display.
 */
export function AvatarUploadCard() {
  const { user, profile } = useAuth();
  const qc = useQueryClient();
  const fetchAvatarUrl = useServerFn(getSignedAvatarUrl);
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const preview = useQuery({
    queryKey: ["avatar-preview", user?.id, profile?.avatar_path],
    enabled: !!user && !!profile?.avatar_path,
    staleTime: 60_000,
    queryFn: () => fetchAvatarUrl({ data: { id: user!.id } }),
  });

  if (!user || !profile) return null;
  const meta = avatarStatusBadgeMeta(profile.avatar_status);

  async function onFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !user) return;
    const check = validateUploadFile(file, "avatar");
    if (!check.ok) {
      toast.error(check.error);
      return;
    }
    setUploading(true);
    const path = buildStoragePath(user.id, "avatar", file.name);
    const { error: upErr } = await supabase.storage
      .from("avatars")
      .upload(path, file, { contentType: file.type, upsert: false });
    if (upErr) {
      setUploading(false);
      toast.error(friendlyError(upErr, "Couldn't upload your photo."));
      return;
    }
    const { error: rpcErr } = await supabase.rpc("submit_avatar", { _storage_path: path });
    setUploading(false);
    if (rpcErr) {
      toast.error(friendlyError(rpcErr, "Couldn't save your profile photo."));
      return;
    }
    toast.success("Profile photo uploaded for review");
    await qc.invalidateQueries({ queryKey: accountQueryKey(user.id) });
    await qc.invalidateQueries({ queryKey: docKeys.badge(user.id) });
  }

  return (
    <section className="surface mb-6 flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
      <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full border border-border bg-muted">
        {preview.data?.url ? (
          <img
            src={preview.data.url}
            alt={profile.full_name || "Profile photo"}
            className="h-full w-full object-cover"
          />
        ) : (
          <Camera className="h-7 w-7 text-muted-foreground" aria-hidden />
        )}
      </div>
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-base font-semibold">Arrival badge profile photo</h2>
          <Badge variant={meta.variant}>{meta.label}</Badge>
        </div>
        <p className="text-sm text-muted-foreground">
          Upload a clear head-and-shoulders photo (JPG or PNG, up to 10 MB). Your photo ID document
          is kept private and never shown on your badge.
        </p>
        {profile.avatar_status === "rejected" && profile.avatar_rejection_reason && (
          <p className="text-sm text-destructive">Reason: {profile.avatar_rejection_reason}</p>
        )}
      </div>
      <div className="shrink-0">
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png"
          className="sr-only"
          onChange={onFileChange}
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={uploading}
          onClick={() => inputRef.current?.click()}
        >
          <Upload /> {uploading ? "Uploading…" : profile.avatar_path ? "Replace photo" : "Upload photo"}
        </Button>
      </div>
    </section>
  );
}