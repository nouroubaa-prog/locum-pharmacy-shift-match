import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ShieldAlert, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { docKeys } from "@/lib/documents";

/** Queries the authoritative database approval check for the signed-in user. */
export function useAccountApproval() {
  const { user, role } = useAuth();
  return useQuery({
    queryKey: docKeys.approval(user?.id),
    enabled: !!user && !!role,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("is_account_approved", { _user_id: user!.id });
      if (error) throw error;
      return Boolean(data);
    },
  });
}

export function ApprovalBanner({ actionLabel }: { actionLabel: string }) {
  const { profile, role } = useAuth();
  const approval = useAccountApproval();

  if (!role || approval.isLoading || approval.isError) return null;
  if (approval.data) return null;

  const isRejected = profile?.approval_status === "rejected";
  return (
    <aside
      role="status"
      className="surface mb-6 flex flex-col gap-3 border-l-4 border-l-warning p-4 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-start gap-3">
        <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-warning" aria-hidden />
        <div className="space-y-1 text-sm">
          <p className="font-semibold">
            {isRejected ? "Account approval needs attention" : "Account approval required"}
          </p>
          <p className="text-muted-foreground">
            You need an admin-approved account with up-to-date mandatory documents before you can{" "}
            {actionLabel}.
          </p>
          {isRejected && profile?.approval_notes && (
            <p className="text-destructive">Note from reviewer: {profile.approval_notes}</p>
          )}
        </div>
      </div>
      <Button asChild size="sm" variant="outline" className="shrink-0 self-start sm:self-center">
        <Link to="/documents">Manage documents</Link>
      </Button>
    </aside>
  );
}

export function ApprovedPill() {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-success/15 px-2.5 py-1 text-xs font-medium text-success">
      <ShieldCheck className="h-3.5 w-3.5" aria-hidden /> Identity &amp; documents reviewed by Locum4U
    </span>
  );
}