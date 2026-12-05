import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Copy, ExternalLink, RefreshCw, ShieldAlert, ShieldCheck, UserRound, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { docKeys } from "@/lib/documents";
import { getSignedAvatarUrl } from "@/lib/documents.functions";
import { friendlyError } from "@/lib/errors";
import { formatDate } from "@/lib/format";
import { useAccountApproval } from "@/components/documents/approval-banner";
import { QrCodeImage } from "./qr-code";

/** Mobile-first arrival ID badge displayed on the locum dashboard. */
export function ArrivalBadgeCard() {
  const { user, profile, role } = useAuth();
  const qc = useQueryClient();
  const fetchAvatarUrl = useServerFn(getSignedAvatarUrl);
  const approval = useAccountApproval();
  const [busy, setBusy] = useState(false);

  const locum = useQuery({
    queryKey: ["locum-profile", user?.id],
    enabled: !!user && role === "locum",
    queryFn: async () => {
      const { data, error } = await supabase
        .from("locum_profiles")
        .select("psi_number, gphc_number")
        .eq("user_id", user!.id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const tokenQuery = useQuery({
    queryKey: docKeys.badge(user?.id),
    enabled: !!user && role === "locum",
    queryFn: async () => {
      const { data, error } = await supabase
        .from("badge_tokens")
        .select("id, token, expires_at, created_at")
        .eq("user_id", user!.id)
        .eq("is_active", true)
        .gt("expires_at", new Date().toISOString())
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const avatar = useQuery({
    queryKey: ["avatar-preview", user?.id, profile?.avatar_path],
    enabled: !!user && !!profile?.avatar_path && profile.avatar_status === "approved",
    staleTime: 60_000,
    queryFn: () => fetchAvatarUrl({ data: { id: user!.id } }),
  });

  if (!user || !profile || role !== "locum") return null;

  const activeToken = tokenQuery.data;
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const verifyPath = activeToken ? `/verify/${activeToken.token}` : null;
  const verifyUrl = verifyPath && origin ? `${origin}${verifyPath}` : verifyPath;

  async function issue(rotate: boolean) {
    setBusy(true);
    const { error } = await supabase.rpc("issue_badge_token", { _rotate: rotate });
    setBusy(false);
    if (error) {
      toast.error(friendlyError(error, "Couldn't create a badge verification link."));
      return;
    }
    toast.success(rotate ? "New QR verification link issued" : "Arrival badge QR link ready");
    qc.invalidateQueries({ queryKey: docKeys.badge(user!.id) });
  }

  async function revoke() {
    if (!activeToken) return;
    setBusy(true);
    const { error } = await supabase.rpc("revoke_badge_token", { _token_id: activeToken.id });
    setBusy(false);
    if (error) {
      toast.error(friendlyError(error, "Couldn't revoke this link."));
      return;
    }
    toast.success("Verification link cancelled");
    qc.invalidateQueries({ queryKey: docKeys.badge(user!.id) });
  }

  async function copyLink() {
    if (!verifyUrl) return;
    try {
      await navigator.clipboard.writeText(verifyUrl);
      toast.success("Verification link copied");
    } catch {
      toast.error("Couldn't copy link");
    }
  }

  const isApproved = approval.data === true;

  return (
    <section aria-labelledby="arrival-badge-heading" className="surface overflow-hidden">
      <div className="border-b border-border bg-primary/5 px-5 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="arrival-badge-heading" className="text-base font-semibold">
            My arrival ID badge
          </h2>
          <Badge variant={isApproved ? "success" : "warning"}>
            {isApproved ? "Locum4U approved" : "Approval pending"}
          </Badge>
        </div>
      </div>

      <div className="grid gap-5 p-5 sm:grid-cols-[1fr_auto] sm:items-center">
        <div className="space-y-4">
          <div className="flex items-center gap-4">
            <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full border border-border bg-muted">
              {avatar.data?.url ? (
                <img
                  src={avatar.data.url}
                  alt={profile.full_name || "Locum photo"}
                  className="h-full w-full object-cover"
                />
              ) : (
                <UserRound className="h-9 w-9 text-muted-foreground" aria-hidden />
              )}
            </div>
            <div className="min-w-0">
              <p className="truncate text-xl font-bold">{profile.full_name || "Name not set"}</p>
              <p className="text-sm text-muted-foreground">
                PSI number:{" "}
                <strong className="font-semibold text-foreground">
                  {locum.data?.psi_number || "Not added yet"}
                </strong>
              </p>
              {!locum.data?.psi_number && (
                <Link to="/locum/profile" className="text-xs font-medium text-primary underline">
                  Add PSI number on your profile
                </Link>
              )}
            </div>
          </div>

          <div className="space-y-2 rounded-lg border border-border bg-background/60 p-3 text-xs">
            <p className="flex items-start gap-2">
              {isApproved ? (
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden />
              ) : (
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden />
              )}
              <span>
                {isApproved
                  ? `Identity and documents reviewed by Locum4U${profile.approved_at ? ` on ${formatDate(profile.approved_at)}` : ""}.`
                  : "Identity and document review is not complete yet."}
              </span>
            </p>
            <p className="text-muted-foreground">
              <strong>PSI registration:</strong> self-declared — not independently verified by
              Locum4U. Pharmacies remain responsible for checking the PSI register and indemnity
              insurance.
            </p>
            {profile.avatar_status !== "approved" && (
              <p className="text-muted-foreground">
                Badge photo status:{" "}
                <Link to="/documents" className="font-medium text-primary underline">
                  {profile.avatar_status === "pending"
                    ? "awaiting admin review"
                    : "upload an approved profile photo"}
                </Link>
                .
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-col items-center gap-2.5 sm:border-l sm:border-border sm:pl-5">
          {activeToken && verifyUrl ? (
            <>
              <QrCodeImage value={verifyUrl} />
              <p className="text-center text-xs text-muted-foreground">
                Valid until {formatDate(activeToken.expires_at)}
              </p>
              <div className="flex flex-wrap justify-center gap-1.5">
                <Button size="sm" variant="outline" onClick={copyLink}>
                  <Copy /> Copy link
                </Button>
                <Button size="sm" variant="outline" asChild>
                  <Link to="/verify/$token" params={{ token: activeToken.token }}>
                    <ExternalLink /> Preview
                  </Link>
                </Button>
              </div>
              <div className="flex flex-wrap justify-center gap-1.5">
                <Button size="sm" variant="ghost" disabled={busy} onClick={() => issue(true)}>
                  <RefreshCw /> Rotate QR
                </Button>
                <Button size="sm" variant="ghost" disabled={busy} onClick={revoke}>
                  <XCircle /> Cancel link
                </Button>
              </div>
            </>
          ) : (
            <div className="flex max-w-[200px] flex-col items-center gap-2 text-center">
              <p className="text-xs text-muted-foreground">
                Generate a unique QR code for pharmacies to scan when you arrive. No private
                documents are ever shown.
              </p>
              <Button size="sm" disabled={busy} onClick={() => issue(false)}>
                {busy ? "Creating…" : "Create QR badge link"}
              </Button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}