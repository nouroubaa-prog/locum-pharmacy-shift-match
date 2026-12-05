import type {
  ApprovalStatus,
  AvatarStatus,
  DocumentCategory,
  DocumentStatus,
  UserDocumentRow,
} from "./types";

export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;
export const ALLOWED_DOCUMENT_MIME_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
] as const;
export const ALLOWED_AVATAR_MIME_TYPES = ["image/jpeg", "image/png"] as const;

export type EffectiveDocumentStatus = "missing" | "pending" | "approved" | "rejected" | "expired";

export const DOCUMENT_CATEGORY_LABELS: Record<DocumentCategory, string> = {
  photo_id: "Photo ID",
  proof_of_address: "Proof of address",
  psi_certificate: "PSI certificate",
  garda_vetting: "Garda vetting",
  cv: "CV",
};

export function todayIsoDate(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

/** Computes user-facing status including expired approved documents. */
export function getEffectiveDocumentStatus(
  doc: Pick<UserDocumentRow, "status" | "expires_at"> | null | undefined,
  today: string = todayIsoDate(),
): EffectiveDocumentStatus {
  if (!doc || doc.status === "superseded") return "missing";
  if (doc.status === "approved" && doc.expires_at && doc.expires_at < today) {
    return "expired";
  }
  return doc.status;
}

/** Validates file MIME type and 10 MB ceiling before uploading to private storage. */
export function validateUploadFile(
  file: { type: string; size: number },
  kind: "document" | "avatar",
): { ok: true } | { ok: false; error: string } {
  const allowed: readonly string[] =
    kind === "avatar" ? ALLOWED_AVATAR_MIME_TYPES : ALLOWED_DOCUMENT_MIME_TYPES;
  if (!allowed.includes(file.type)) {
    return {
      ok: false,
      error:
        kind === "avatar"
          ? "Profile photos must be a JPG or PNG image."
          : "Documents must be a PDF, JPG, or PNG file.",
    };
  }
  if (file.size <= 0 || file.size > MAX_DOCUMENT_BYTES) {
    return { ok: false, error: "File must be 10 MB or smaller." };
  }
  return { ok: true };
}

/** Builds a user-scoped storage path matching storage RLS (`<userId>/...`). */
export function buildStoragePath(userId: string, folder: string, fileName: string): string {
  const extMatch = /\.([a-zA-Z0-9]{1,8})$/.exec(fileName.trim());
  const ext = extMatch?.[1]?.toLowerCase() ?? "bin";
  const safeFolder = folder.replace(/[^a-z0-9_-]/gi, "");
  const rand =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  return `${userId}/${safeFolder}/${Date.now()}-${rand}.${ext}`;
}

/** Mirrors the database `is_account_approved` rule for clear UI guidance. */
export function checkAccountApprovalEligibility(params: {
  accountStatus: "active" | "suspended";
  approvalStatus: ApprovalStatus;
  mandatoryCategories: DocumentCategory[];
  currentDocs: Pick<UserDocumentRow, "category" | "status" | "expires_at">[];
  today?: string;
}): { approved: boolean; blockingCategories: DocumentCategory[] } {
  const today = params.today ?? todayIsoDate();
  const byCat = new Map(params.currentDocs.map((d) => [d.category, d]));
  const blockingCategories = params.mandatoryCategories.filter(
    (cat) => getEffectiveDocumentStatus(byCat.get(cat), today) !== "approved",
  );
  const approved =
    params.accountStatus === "active" &&
    params.approvalStatus === "approved" &&
    blockingCategories.length === 0;
  return { approved, blockingCategories };
}

export function documentStatusBadgeMeta(status: EffectiveDocumentStatus): {
  label: string;
  variant: "success" | "warning" | "danger" | "muted";
} {
  switch (status) {
    case "approved":
      return { label: "Approved", variant: "success" };
    case "pending":
      return { label: "Pending review", variant: "warning" };
    case "rejected":
      return { label: "Rejected", variant: "danger" };
    case "expired":
      return { label: "Expired", variant: "danger" };
    default:
      return { label: "Missing", variant: "muted" };
  }
}

export function approvalStatusBadgeMeta(status: ApprovalStatus): {
  label: string;
  variant: "success" | "warning" | "danger";
} {
  switch (status) {
    case "approved":
      return { label: "Approved", variant: "success" };
    case "rejected":
      return { label: "Action needed", variant: "danger" };
    default:
      return { label: "Pending approval", variant: "warning" };
  }
}

export function avatarStatusBadgeMeta(status: AvatarStatus): {
  label: string;
  variant: "success" | "warning" | "danger" | "muted";
} {
  switch (status) {
    case "approved":
      return { label: "Photo approved", variant: "success" };
    case "pending":
      return { label: "Photo pending review", variant: "warning" };
    case "rejected":
      return { label: "Photo rejected", variant: "danger" };
    default:
      return { label: "No photo", variant: "muted" };
  }
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const docKeys = {
  all: ["documents"] as const,
  types: () => ["documents", "types"] as const,
  mine: (userId: string | undefined) => ["documents", "mine", userId] as const,
  approval: (userId: string | undefined) => ["documents", "approval", userId] as const,
  badge: (userId: string | undefined) => ["badge", "mine", userId] as const,
  adminQueue: () => ["documents", "admin", "queue"] as const,
  adminAccounts: () => ["documents", "admin", "accounts"] as const,
  adminAudit: () => ["documents", "admin", "audit"] as const,
};