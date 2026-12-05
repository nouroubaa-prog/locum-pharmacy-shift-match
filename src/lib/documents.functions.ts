import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";

const uuidInput = z.object({ id: z.string().uuid() });
const tokenInput = z.object({ token: z.string().regex(/^[a-f0-9]{32,96}$/i) });

export interface PublicBadgeDto {
  fullName: string;
  psiNumber: string | null;
  identityDocumentsApproved: boolean;
  approvedAt: string | null;
  badgeExpiresAt: string;
  psiIndependentlyVerified: false;
  avatarUrl: string | null;
}

function toBrowserStorageUrl(signedUrl: string): string {
  const serverUrl = process.env["SUPABASE_URL"];
  const browserUrl = process.env["VITE_SUPABASE_URL"] ?? import.meta.env["VITE_SUPABASE_URL"];
  if (serverUrl && browserUrl && serverUrl !== browserUrl && signedUrl.startsWith(serverUrl)) {
    return browserUrl.replace(/\/$/, "") + signedUrl.slice(serverUrl.replace(/\/$/, "").length);
  }
  return signedUrl;
}

/** Issues a 60-second signed link for a private document after RLS & role checks. */
export const getSignedDocumentUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { id: string }) => uuidInput.parse(data))
  .handler(async ({ data, context }) => {
    const { data: doc, error } = await context.supabase
      .from("user_documents")
      .select("id, user_id, storage_path, file_name, mime_type")
      .eq("id", data.id)
      .maybeSingle();
    if (error || !doc) throw new Error("Document not found or access denied");

    const { data: isAdmin } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (doc.user_id !== context.userId && !isAdmin) {
      throw new Error("Forbidden");
    }
    if (isAdmin) {
      await context.supabase.rpc("admin_log_document_view", { _document_id: doc.id });
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: signed, error: signErr } = await supabaseAdmin.storage
      .from("documents")
      .createSignedUrl(doc.storage_path, 60);
    if (signErr || !signed?.signedUrl) {
      throw new Error("Could not create a temporary file link");
    }
    return {
      url: toBrowserStorageUrl(signed.signedUrl),
      expiresInSeconds: 60,
      fileName: doc.file_name,
      mimeType: doc.mime_type,
    };
  });

/** Issues a 120-second signed link for a private profile photo (owner or admin only). */
export const getSignedAvatarUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { id: string }) => uuidInput.parse(data))
  .handler(async ({ data, context }) => {
    const isOwner = data.id === context.userId;
    if (!isOwner) {
      const { data: isAdmin } = await context.supabase.rpc("has_role", {
        _user_id: context.userId,
        _role: "admin",
      });
      if (!isAdmin) throw new Error("Forbidden");
    }

    const { data: profile, error } = await context.supabase
      .from("profiles")
      .select("avatar_path")
      .eq("id", data.id)
      .maybeSingle();
    if (error || !profile?.avatar_path) return { url: null };

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: signed, error: signErr } = await supabaseAdmin.storage
      .from("avatars")
      .createSignedUrl(profile.avatar_path, 120);
    if (signErr || !signed?.signedUrl) return { url: null };
    return { url: toBrowserStorageUrl(signed.signedUrl) };
  });

/** Admin-only deletion of a document record + its private storage file, with audit entry. */
export const deleteDocumentWithFile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { id: string }) => uuidInput.parse(data))
  .handler(async ({ data, context }) => {
    const { data: isAdmin } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (!isAdmin) throw new Error("Forbidden");

    const { data: storagePath, error } = await context.supabase.rpc("admin_delete_document", {
      _document_id: data.id,
    });
    if (error || !storagePath) throw new Error(error?.message || "Could not delete document");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.storage.from("documents").remove([storagePath]);
    return { deleted: true };
  });

/**
 * Public badge lookup for pharmacy arrival scans.
 * Returns only minimal identity/review fields, never private documents or contact details.
 */
export const getPublicBadge = createServerFn({ method: "GET" })
  .inputValidator((data: { token: string }) => tokenInput.parse(data))
  .handler(async ({ data }): Promise<PublicBadgeDto | null> => {
    const url = process.env["SUPABASE_URL"];
    const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
    if (!url || !key) throw new Error("Service configuration unavailable");

    const supabasePublic = createClient<Database>(url, key, {
      auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
      global: {
        fetch: (input, init) => {
          const h = new Headers(init?.headers);
          if (key.startsWith("sb_") && h.get("Authorization") === `Bearer ${key}`) {
            h.delete("Authorization");
          }
          h.set("apikey", key);
          return fetch(input, { ...init, headers: h });
        },
      },
    });

    const { data: rows, error } = await supabasePublic.rpc("public_badge", { _token: data.token });
    if (error || !rows?.length) return null;
    const row = rows[0];
    if (!row) return null;

    let avatarUrl: string | null = null;
    if (row.has_approved_avatar) {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { data: bt } = await supabaseAdmin
        .from("badge_tokens")
        .select("user_id")
        .eq("token", data.token)
        .eq("is_active", true)
        .gt("expires_at", new Date().toISOString())
        .maybeSingle();
      if (bt?.user_id) {
        const { data: prof } = await supabaseAdmin
          .from("profiles")
          .select("avatar_path, avatar_status")
          .eq("id", bt.user_id)
          .maybeSingle();
        if (prof?.avatar_path && prof.avatar_status === "approved") {
          const { data: signed } = await supabaseAdmin.storage
            .from("avatars")
            .createSignedUrl(prof.avatar_path, 120);
          avatarUrl = signed?.signedUrl ? toBrowserStorageUrl(signed.signedUrl) : null;
        }
      }
    }

    return {
      fullName: row.full_name,
      psiNumber: row.psi_number ?? null,
      identityDocumentsApproved: !!row.identity_documents_approved,
      approvedAt: row.approved_at ?? null,
      badgeExpiresAt: row.badge_expires_at,
      psiIndependentlyVerified: false,
      avatarUrl,
    };
  });