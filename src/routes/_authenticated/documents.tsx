import { useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Eye, FileText, ShieldCheck, Upload } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState, ErrorState, ListSkeleton, PageHeader } from "@/components/states";
import { AvatarUploadCard } from "@/components/documents/avatar-upload-card";
import { useAccountApproval } from "@/components/documents/approval-banner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import {
  approvalStatusBadgeMeta,
  buildStoragePath,
  docKeys,
  documentStatusBadgeMeta,
  formatFileSize,
  getEffectiveDocumentStatus,
  validateUploadFile,
} from "@/lib/documents";
import { getSignedDocumentUrl } from "@/lib/documents.functions";
import { friendlyError } from "@/lib/errors";
import { formatDate } from "@/lib/format";
import type { DocumentTypeRow, UserDocumentRow } from "@/lib/types";

export const Route = createFileRoute("/_authenticated/documents")({
  head: () => ({
    meta: [{ title: "Documents & verification — Locum4U" }, { name: "robots", content: "noindex" }],
  }),
  component: DocumentsPage,
});

function DocumentsPage() {
  const { user, profile, role } = useAuth();
  const approval = useAccountApproval();

  const types = useQuery({
    queryKey: [...docKeys.types(), role],
    enabled: !!user && !!role,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("document_types")
        .select("*")
        .eq("account_role", role!)
        .order("sort_order");
      if (error) throw error;
      return data;
    },
  });

  const docs = useQuery({
    queryKey: docKeys.mine(user?.id),
    enabled: !!user && !!role,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("user_documents")
        .select("*")
        .eq("user_id", user!.id)
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) throw error;
      return data;
    },
  });

  if (!role) {
    return (
      <div className="container-app max-w-3xl py-8">
        <EmptyState
          title="Choose your account type first"
          body="Select Employer or Locum before uploading your documents."
          action={
            <Button asChild>
              <Link to="/onboarding">Finish setup</Link>
            </Button>
          }
        />
      </div>
    );
  }

  const currentByCat = new Map<string, UserDocumentRow>();
  for (const d of docs.data ?? []) {
    if (d.is_current && !currentByCat.has(d.category)) currentByCat.set(d.category, d);
  }

  const statusMeta = approvalStatusBadgeMeta(profile?.approval_status ?? "pending");
  const fullyApproved = approval.data === true;

  return (
    <div className="container-app max-w-3xl py-8">
      <PageHeader
        eyebrow="Verification"
        title="Documents & account approval"
        description={
          role === "locum"
            ? "Upload your required documents so an admin can approve your account before you apply for shifts."
            : "Upload your required documents so an admin can approve your account before you publish shifts."
        }
      />

      <section className="surface mb-6 flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold">Account approval status</h2>
            <Badge variant={fullyApproved ? "success" : statusMeta.variant}>
              {fullyApproved ? "Approved" : statusMeta.label}
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            {fullyApproved
              ? `Approved${profile?.approved_at ? ` on ${formatDate(profile.approved_at)}` : ""}. Keep expiring documents up to date.`
              : "All mandatory documents must be approved and in date before an admin can approve your account."}
          </p>
          {profile?.approval_notes && (
            <p className="text-sm text-muted-foreground">Reviewer note: {profile.approval_notes}</p>
          )}
        </div>
        {fullyApproved && <ShieldCheck className="h-6 w-6 text-success" aria-hidden />}
      </section>

      {role === "locum" && <AvatarUploadCard />}

      {types.isLoading || docs.isLoading ? (
        <ListSkeleton rows={4} />
      ) : types.isError || docs.isError ? (
        <ErrorState
          message="Couldn't load your document checklist."
          onRetry={() => {
            types.refetch();
            docs.refetch();
          }}
        />
      ) : (
        <ul className="space-y-3">
          {(types.data ?? []).map((dt) => (
            <DocumentCategoryCard
              key={dt.id}
              docType={dt}
              currentDoc={currentByCat.get(dt.category) ?? null}
            />
          ))}
        </ul>
      )}

      <p className="mt-6 text-xs text-muted-foreground">
        Privacy &amp; retention: all documents are stored in private encrypted storage accessible
        only to you and authorised Locum4U administrators. Employers and pharmacies can never view
        or download your files. Rejected or replaced files are scheduled for removal after the
        retention window (30 days by default).
      </p>
    </div>
  );
}

function DocumentCategoryCard({
  docType,
  currentDoc,
}: {
  docType: DocumentTypeRow;
  currentDoc: UserDocumentRow | null;
}) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const fetchSignedUrl = useServerFn(getSignedDocumentUrl);
  const inputRef = useRef<HTMLInputElement>(null);
  const [expiresAt, setExpiresAt] = useState(currentDoc?.expires_at ?? "");
  const [uploading, setUploading] = useState(false);
  const [opening, setOpening] = useState(false);

  const effective = getEffectiveDocumentStatus(currentDoc);
  const meta = documentStatusBadgeMeta(effective);

  async function onFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !user) return;
    const check = validateUploadFile(file, "document");
    if (!check.ok) {
      toast.error(check.error);
      return;
    }
    setUploading(true);
    const path = buildStoragePath(user.id, docType.category, file.name);
    const { error: upErr } = await supabase.storage
      .from("documents")
      .upload(path, file, { contentType: file.type, upsert: false });
    if (upErr) {
      setUploading(false);
      toast.error(friendlyError(upErr, "Couldn't upload file."));
      return;
    }
    const { error: rpcErr } = await supabase.rpc("submit_user_document", {
      _category: docType.category,
      _storage_path: path,
      _file_name: file.name,
      _mime_type: file.type,
      _file_size_bytes: file.size,
      _expires_at: expiresAt ? expiresAt : undefined,
    });
    setUploading(false);
    if (rpcErr) {
      toast.error(friendlyError(rpcErr, "Couldn't submit this document."));
      return;
    }
    toast.success(currentDoc ? "Replacement uploaded for review" : "Document uploaded for review");
    qc.invalidateQueries({ queryKey: docKeys.all });
  }

  async function viewOwnFile() {
    if (!currentDoc) return;
    setOpening(true);
    try {
      const res = await fetchSignedUrl({ data: { id: currentDoc.id } });
      window.open(res.url, "_blank", "noopener,noreferrer");
    } catch (err) {
      toast.error(friendlyError(err, "Couldn't open your file."));
    } finally {
      setOpening(false);
    }
  }

  return (
    <li className="surface space-y-3 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-semibold">{docType.label}</h3>
            <Badge variant={docType.is_mandatory ? "soft" : "muted"}>
              {docType.is_mandatory ? "Mandatory" : "Optional"}
            </Badge>
            <Badge variant={meta.variant}>{meta.label}</Badge>
          </div>
          {docType.description && (
            <p className="text-sm text-muted-foreground">{docType.description}</p>
          )}
        </div>
      </div>

      {currentDoc && (
        <div className="rounded-lg border border-border bg-background/60 p-3 text-xs text-muted-foreground">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 font-medium text-foreground">
              <FileText className="h-3.5 w-3.5" aria-hidden />
              {currentDoc.file_name} ({formatFileSize(currentDoc.file_size_bytes)})
            </span>
            <Button size="sm" variant="ghost" disabled={opening} onClick={viewOwnFile}>
              <Eye /> {opening ? "Opening…" : "View file"}
            </Button>
          </div>
          <p className="mt-1">
            Uploaded {formatDate(currentDoc.created_at)}
            {currentDoc.expires_at ? ` · Expires ${formatDate(currentDoc.expires_at)}` : ""}
            {currentDoc.review_date ? ` · Next review ${formatDate(currentDoc.review_date)}` : ""}
          </p>
          {currentDoc.status === "rejected" && currentDoc.rejection_reason && (
            <p className="mt-1.5 font-medium text-destructive">
              Rejection reason: {currentDoc.rejection_reason}
            </p>
          )}
          {effective === "expired" && (
            <p className="mt-1.5 font-medium text-destructive">
              This document has expired. Upload a current replacement to keep your account approved.
            </p>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-end gap-3">
        {docType.requires_expiry && (
          <div className="space-y-1">
            <label htmlFor={`exp-${docType.id}`} className="block text-xs text-muted-foreground">
              Expiry / renewal date (optional)
            </label>
            <Input
              id={`exp-${docType.id}`}
              type="date"
              className="h-9 w-44"
              value={expiresAt}
              onChange={(e) => setExpiresAt(e.target.value)}
            />
          </div>
        )}
        <input
          ref={inputRef}
          type="file"
          accept="application/pdf,image/jpeg,image/png"
          className="sr-only"
          onChange={onFileSelected}
        />
        <Button
          type="button"
          size="sm"
          variant={currentDoc ? "outline" : "default"}
          disabled={uploading}
          onClick={() => inputRef.current?.click()}
        >
          <Upload /> {uploading ? "Uploading…" : currentDoc ? "Upload replacement" : "Upload file"}
        </Button>
        <span className="text-xs text-muted-foreground">PDF, JPG or PNG · max 10 MB</span>
      </div>
    </li>
  );
}