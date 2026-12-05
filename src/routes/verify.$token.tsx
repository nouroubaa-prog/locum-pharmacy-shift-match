import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ShieldAlert, ShieldCheck, UserRound } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { EmptyState, ErrorState, PageSpinner } from "@/components/states";
import { getPublicBadge } from "@/lib/documents.functions";
import { formatDate } from "@/lib/format";

export const Route = createFileRoute("/verify/$token")({
  head: () => ({
    meta: [
      { title: "Locum arrival verification — Locum4U" },
      {
        name: "description",
        content: "Minimum identity and Locum4U review status for a pharmacist arriving on shift.",
      },
      { property: "og:title", content: "Locum arrival verification — Locum4U" },
      {
        property: "og:description",
        content: "Minimum identity and Locum4U review status for a pharmacist arriving on shift.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: PublicBadgeVerificationPage,
});

function PublicBadgeVerificationPage() {
  const { token } = Route.useParams();
  const validFormat = /^[a-f0-9]{32,96}$/i.test(token);

  const badge = useQuery({
    queryKey: ["public-badge", token],
    enabled: validFormat,
    retry: false,
    queryFn: () => getPublicBadge({ data: { token } }),
  });

  if (!validFormat) {
    return (
      <div className="container-app max-w-lg py-10">
        <EmptyState
          title="Verification link not valid"
          body="This arrival badge link is not recognised. Ask the locum to refresh their QR code."
        />
      </div>
    );
  }

  if (badge.isLoading) return <PageSpinner />;
  if (badge.isError) {
    return (
      <div className="container-app max-w-lg py-10">
        <ErrorState message="Couldn't check this arrival badge." onRetry={() => badge.refetch()} />
      </div>
    );
  }
  if (!badge.data) {
    return (
      <div className="container-app max-w-lg py-10">
        <EmptyState
          title="Arrival badge unavailable"
          body="This verification link has expired, been cancelled, or belongs to an inactive account."
        />
      </div>
    );
  }

  const b = badge.data;

  return (
    <div className="container-app max-w-lg py-8 sm:py-12">
      <article className="surface overflow-hidden">
        <header className="border-b border-border bg-primary/5 px-6 py-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-primary">
            Locum4U Arrival Verification
          </p>
          <h1 className="mt-0.5 text-xl font-bold">Pharmacist identity check</h1>
        </header>

        <div className="space-y-5 p-6">
          <div className="flex items-center gap-4">
            <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-full border border-border bg-muted">
              {b.avatarUrl ? (
                <img
                  src={b.avatarUrl}
                  alt={b.fullName}
                  className="h-full w-full object-cover"
                />
              ) : (
                <UserRound className="h-10 w-10 text-muted-foreground" aria-hidden />
              )}
            </div>
            <div className="min-w-0 space-y-1">
              <h2 className="break-words text-2xl font-bold">{b.fullName || "Locum pharmacist"}</h2>
              <p className="text-sm text-muted-foreground">
                PSI number:{" "}
                <strong className="font-semibold text-foreground">
                  {b.psiNumber || "Not provided"}
                </strong>
              </p>
            </div>
          </div>

          <div className="space-y-3 border-y border-border py-4">
            <div className="flex items-start gap-2.5">
              {b.identityDocumentsApproved ? (
                <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-success" aria-hidden />
              ) : (
                <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-warning" aria-hidden />
              )}
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-semibold">Locum4U identity &amp; document review</p>
                  <Badge variant={b.identityDocumentsApproved ? "success" : "warning"}>
                    {b.identityDocumentsApproved ? "Reviewed & approved" : "Not currently approved"}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground">
                  {b.identityDocumentsApproved && b.approvedAt
                    ? `Mandatory identity and onboarding documents were reviewed by a Locum4U administrator on ${formatDate(b.approvedAt)}.`
                    : "This account does not currently have active Locum4U document approval."}
                </p>
              </div>
            </div>

            <div className="rounded-lg border border-border bg-muted/40 p-3 text-xs">
              <p className="font-semibold text-foreground">
                PSI registration status: Self-declared (not independently verified)
              </p>
              <p className="mt-1 text-muted-foreground">
                Locum4U does not independently verify PSI register standing. The pharmacy employer
                remains responsible for checking PSI registration, professional indemnity
                insurance, and suitability before the shift starts.
              </p>
            </div>
          </div>

          <dl className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <dt className="text-muted-foreground">Badge link valid until</dt>
              <dd className="mt-0.5 font-medium">{formatDate(b.badgeExpiresAt)}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Private documents shown</dt>
              <dd className="mt-0.5 font-medium">None (protected)</dd>
            </div>
          </dl>
        </div>
      </article>
    </div>
  );
}