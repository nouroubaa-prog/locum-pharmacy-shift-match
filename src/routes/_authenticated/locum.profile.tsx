import { useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field, zodErrors } from "@/components/field";
import { TownSelect } from "@/components/town-select";
import { PageHeader, PageSpinner } from "@/components/states";
import { supabase } from "@/integrations/supabase/client";
import { accountQueryKey, useAuth } from "@/lib/auth";
import { friendlyError } from "@/lib/errors";
import { locumProfileSchema } from "@/lib/schemas";

export const Route = createFileRoute("/_authenticated/locum/profile")({
  head: () => ({
    meta: [{ title: "Locum profile — Locum4U" }, { name: "robots", content: "noindex" }],
  }),
  component: LocumProfilePage,
});

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

function LocumProfilePage() {
  const { user, profile } = useAuth();
  const nav = useNavigate();
  const qc = useQueryClient();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const lp = useQuery({
    queryKey: ["locum-profile", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("locum_profiles")
        .select("*")
        .eq("user_id", user!.id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const [f, setF] = useState({
    full_name: "",
    phone: "",
    psi_number: "",
    gphc_number: "",
    base_country: "IE" as "IE" | "UK",
    base_town: "",
    radius_km: "30",
    available_days: [1, 2, 3, 4, 5] as number[],
    preferred_rate: "",
    preferred_currency: "EUR" as "EUR" | "GBP",
    years_experience: "0",
    bio: "",
  });

  useEffect(() => {
    setF((prev) => ({
      ...prev,
      full_name: profile?.full_name ?? prev.full_name,
      phone: profile?.phone ?? prev.phone,
      ...(lp.data
        ? {
            psi_number: lp.data.psi_number ?? "",
            gphc_number: lp.data.gphc_number ?? "",
            base_country: lp.data.base_country,
            base_town: lp.data.base_town,
            radius_km: String(lp.data.radius_km),
            available_days: lp.data.available_days,
            preferred_rate: lp.data.preferred_rate != null ? String(lp.data.preferred_rate) : "",
            preferred_currency: lp.data.preferred_currency,
            years_experience: String(lp.data.years_experience),
            bio: lp.data.bio ?? "",
          }
        : {}),
    }));
  }, [profile, lp.data]);

  if (lp.isLoading) return <PageSpinner />;

  function toggleDay(day: number) {
    setF((prev) => ({
      ...prev,
      available_days: prev.available_days.includes(day)
        ? prev.available_days.filter((d) => d !== day)
        : [...prev.available_days, day].sort(),
    }));
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    const parsed = locumProfileSchema.safeParse(f);
    if (!parsed.success) {
      setErrors(zodErrors(parsed.error.issues));
      return;
    }
    setErrors({});
    setBusy(true);
    const v = parsed.data;
    const pRes = await supabase
      .from("profiles")
      .update({ full_name: v.full_name, phone: v.phone, country: v.base_country, onboarded: true })
      .eq("id", user.id);
    if (pRes.error) {
      setBusy(false);
      toast.error(friendlyError(pRes.error, "Couldn't save your profile."));
      return;
    }
    const lpPayload = {
      user_id: user.id,
      psi_number: v.psi_number,
      gphc_number: v.gphc_number,
      base_country: v.base_country,
      base_town: v.base_town,
      radius_km: v.radius_km,
      available_days: v.available_days,
      preferred_rate: v.preferred_rate,
      preferred_currency: v.preferred_currency,
      years_experience: v.years_experience,
      bio: v.bio,
    };
    const lpRes = lp.data
      ? await supabase.from("locum_profiles").update(lpPayload).eq("user_id", user.id)
      : await supabase.from("locum_profiles").insert(lpPayload);
    setBusy(false);
    if (lpRes.error) {
      toast.error(friendlyError(lpRes.error, "Couldn't save your locum details."));
      return;
    }
    toast.success("Locum profile saved");
    await qc.invalidateQueries({ queryKey: accountQueryKey(user.id) });
    await qc.invalidateQueries({ queryKey: ["locum-profile", user.id] });
    nav({ to: "/locum" });
  }

  return (
    <div className="container-app max-w-2xl py-8">
      <PageHeader
        title="Locum profile"
        description="Your name and self-declared PSI number appear on your arrival ID badge. Upload your badge photo and documents on the Documents page."
      />
      <form onSubmit={save} className="space-y-4">
        <Field id="full_name" label="First name and surname" error={errors["full_name"]}>
          <Input
            id="full_name"
            value={f.full_name}
            onChange={(e) => setF({ ...f, full_name: e.target.value })}
          />
        </Field>
        <Field id="phone" label="Phone" optional error={errors["phone"]}>
          <Input
            id="phone"
            type="tel"
            value={f.phone}
            onChange={(e) => setF({ ...f, phone: e.target.value })}
          />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field
            id="psi_number"
            label="PSI registration number (Ireland)"
            hint="Self-declared; not independently verified by Locum4U."
            error={errors["psi_number"]}
          >
            <Input
              id="psi_number"
              inputMode="numeric"
              maxLength={6}
              value={f.psi_number}
              onChange={(e) => setF({ ...f, psi_number: e.target.value })}
            />
          </Field>
          <Field id="gphc_number" label="GPhC number (UK)" optional error={errors["gphc_number"]}>
            <Input
              id="gphc_number"
              inputMode="numeric"
              maxLength={7}
              value={f.gphc_number}
              onChange={(e) => setF({ ...f, gphc_number: e.target.value })}
            />
          </Field>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field id="base_country" label="Base country">
            <select
              id="base_country"
              className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
              value={f.base_country}
              onChange={(e) => {
                const c = e.target.value as "IE" | "UK";
                setF({
                  ...f,
                  base_country: c,
                  base_town: "",
                  preferred_currency: c === "IE" ? "EUR" : "GBP",
                });
              }}
            >
              <option value="IE">Ireland</option>
              <option value="UK">United Kingdom</option>
            </select>
          </Field>
          <Field id="base_town" label="Base town" error={errors["base_town"]}>
            <TownSelect
              id="base_town"
              country={f.base_country}
              value={f.base_town}
              onChange={(base_town) => setF({ ...f, base_town })}
            />
          </Field>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field id="radius_km" label="Travel radius (km)" error={errors["radius_km"]}>
            <Input
              id="radius_km"
              type="number"
              min={1}
              max={500}
              value={f.radius_km}
              onChange={(e) => setF({ ...f, radius_km: e.target.value })}
            />
          </Field>
          <Field id="years_experience" label="Years experience" error={errors["years_experience"]}>
            <Input
              id="years_experience"
              type="number"
              min={0}
              max={60}
              value={f.years_experience}
              onChange={(e) => setF({ ...f, years_experience: e.target.value })}
            />
          </Field>
          <Field
            id="preferred_rate"
            label={`Preferred rate (${f.preferred_currency === "EUR" ? "€" : "£"})`}
            optional
            error={errors["preferred_rate"]}
          >
            <Input
              id="preferred_rate"
              type="number"
              min={0}
              max={500}
              value={f.preferred_rate}
              onChange={(e) => setF({ ...f, preferred_rate: e.target.value })}
            />
          </Field>
        </div>
        <Field id="available_days" label="Usual available days" error={errors["available_days"]}>
          <div className="flex flex-wrap gap-1.5">
            {DAYS.map((d, i) => {
              const active = f.available_days.includes(i);
              return (
                <Button
                  key={d}
                  type="button"
                  size="sm"
                  variant={active ? "default" : "outline"}
                  onClick={() => toggleDay(i)}
                >
                  {d}
                </Button>
              );
            })}
          </div>
        </Field>
        <Field id="bio" label="Short bio" optional error={errors["bio"]}>
          <Textarea
            id="bio"
            rows={3}
            value={f.bio}
            onChange={(e) => setF({ ...f, bio: e.target.value })}
          />
        </Field>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={busy}>
            {busy ? "Saving…" : "Save profile"}
          </Button>
          <Button type="button" variant="outline" asChild>
            <Link to="/documents">Upload documents &amp; badge photo</Link>
          </Button>
        </div>
      </form>
    </div>
  );
}
