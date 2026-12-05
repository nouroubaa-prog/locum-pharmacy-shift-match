CREATE TYPE public.approval_status AS ENUM ('pending', 'approved', 'rejected');
CREATE TYPE public.document_category AS ENUM ('proof_of_address', 'photo_id', 'cv', 'garda_vetting', 'psi_certificate');
CREATE TYPE public.document_status AS ENUM ('pending', 'approved', 'rejected', 'superseded');
CREATE TYPE public.avatar_status AS ENUM ('none', 'pending', 'approved', 'rejected');

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS avatar_path text,
  ADD COLUMN IF NOT EXISTS avatar_status public.avatar_status NOT NULL DEFAULT 'none',
  ADD COLUMN IF NOT EXISTS avatar_rejection_reason text,
  ADD COLUMN IF NOT EXISTS approval_status public.approval_status NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS approved_at timestamptz,
  ADD COLUMN IF NOT EXISTS approved_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS approval_notes text;

CREATE INDEX IF NOT EXISTS profiles_approved_by_idx
  ON public.profiles (approved_by)
  WHERE approved_by IS NOT NULL;

CREATE OR REPLACE FUNCTION public.protect_profile_fields()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_is_admin boolean;
BEGIN
  IF v_uid IS NOT NULL THEN
    v_is_admin := public.has_role(v_uid, 'admin');
    IF NOT v_is_admin THEN
      IF new.account_status IS DISTINCT FROM old.account_status THEN
        RAISE EXCEPTION 'Only admins can change account status';
      END IF;
      IF new.approval_status IS DISTINCT FROM old.approval_status
         OR new.approved_at IS DISTINCT FROM old.approved_at
         OR new.approved_by IS DISTINCT FROM old.approved_by
         OR new.approval_notes IS DISTINCT FROM old.approval_notes THEN
        RAISE EXCEPTION 'Only admins can change account approval';
      END IF;
      IF new.avatar_path IS DISTINCT FROM old.avatar_path THEN
        IF new.avatar_path IS NOT NULL AND left(new.avatar_path, length(v_uid::text) + 1) <> (v_uid::text || '/') THEN
          RAISE EXCEPTION 'Invalid profile photo path';
        END IF;
        new.avatar_status := CASE WHEN new.avatar_path IS NULL THEN 'none'::public.avatar_status ELSE 'pending'::public.avatar_status END;
        new.avatar_rejection_reason := NULL;
      ELSIF new.avatar_status IS DISTINCT FROM old.avatar_status
         OR new.avatar_rejection_reason IS DISTINCT FROM old.avatar_rejection_reason THEN
        RAISE EXCEPTION 'Only admins can review profile photos';
      END IF;
    END IF;
  END IF;
  new.updated_at := now();
  RETURN new;
END $function$;

CREATE TABLE public.document_types (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category public.document_category NOT NULL,
  account_role public.app_role NOT NULL CHECK (account_role IN ('locum', 'employer')),
  label text NOT NULL,
  description text,
  is_mandatory boolean NOT NULL DEFAULT false,
  requires_expiry boolean NOT NULL DEFAULT false,
  retention_days integer NOT NULL DEFAULT 30 CHECK (retention_days BETWEEN 1 AND 3650),
  sort_order smallint NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (category, account_role)
);

GRANT SELECT, INSERT, UPDATE ON public.document_types TO authenticated;
GRANT ALL ON public.document_types TO service_role;

ALTER TABLE public.document_types ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated read document types"
  ON public.document_types FOR SELECT TO authenticated
  USING (true);

CREATE POLICY "Admins insert document types"
  ON public.document_types FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin')));

CREATE POLICY "Admins update document types"
  ON public.document_types FOR UPDATE TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')))
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin')));

CREATE TRIGGER document_types_updated
  BEFORE UPDATE ON public.document_types
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

INSERT INTO public.document_types (category, account_role, label, description, is_mandatory, requires_expiry, retention_days, sort_order)
VALUES
  ('photo_id', 'locum', 'Photo ID', 'Passport or driving licence for identity review.', true, true, 30, 1),
  ('proof_of_address', 'locum', 'Proof of address', 'Recent utility bill, bank statement or official letter (within 6 months).', true, true, 30, 2),
  ('psi_certificate', 'locum', 'PSI certificate', 'Current Pharmaceutical Society of Ireland registration certificate.', true, true, 30, 3),
  ('garda_vetting', 'locum', 'Garda vetting', 'National Vetting Bureau disclosure where applicable.', true, true, 30, 4),
  ('cv', 'locum', 'CV', 'Up-to-date pharmacy curriculum vitae.', false, false, 30, 5),
  ('photo_id', 'employer', 'Photo ID', 'Passport or driving licence of the account holder.', true, true, 30, 1),
  ('proof_of_address', 'employer', 'Proof of address', 'Recent official letter or utility bill for the pharmacy or business.', true, true, 30, 2),
  ('psi_certificate', 'employer', 'PSI certificate', 'Pharmacy or superintendent pharmacist PSI registration certificate.', false, true, 30, 3),
  ('garda_vetting', 'employer', 'Garda vetting', 'Garda vetting disclosure if required.', false, true, 30, 4),
  ('cv', 'employer', 'CV', 'Optional background or practice profile.', false, false, 30, 5)
ON CONFLICT (category, account_role) DO NOTHING;

CREATE TABLE public.user_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  category public.document_category NOT NULL,
  storage_path text NOT NULL,
  file_name text NOT NULL CHECK (char_length(file_name) BETWEEN 1 AND 255),
  mime_type text NOT NULL CHECK (mime_type IN ('application/pdf', 'image/jpeg', 'image/png')),
  file_size_bytes integer NOT NULL CHECK (file_size_bytes > 0 AND file_size_bytes <= 10485760),
  status public.document_status NOT NULL DEFAULT 'pending',
  rejection_reason text,
  expires_at date,
  review_date date,
  reviewed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  replaced_by_id uuid REFERENCES public.user_documents(id) ON DELETE SET NULL,
  is_current boolean NOT NULL DEFAULT true,
  purge_after timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX user_documents_one_current_per_category
  ON public.user_documents (user_id, category)
  WHERE is_current;

CREATE INDEX user_documents_user_id_idx
  ON public.user_documents (user_id, created_at DESC);

CREATE INDEX user_documents_status_idx
  ON public.user_documents (status)
  WHERE is_current;

CREATE INDEX user_documents_reviewed_by_idx
  ON public.user_documents (reviewed_by)
  WHERE reviewed_by IS NOT NULL;

CREATE INDEX user_documents_replaced_by_idx
  ON public.user_documents (replaced_by_id)
  WHERE replaced_by_id IS NOT NULL;

GRANT SELECT ON public.user_documents TO authenticated;
GRANT ALL ON public.user_documents TO service_role;

ALTER TABLE public.user_documents ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owners and admins read user documents"
  ON public.user_documents FOR SELECT TO authenticated
  USING (
    (SELECT auth.uid()) = user_id
    OR (SELECT public.has_role((SELECT auth.uid()), 'admin'))
  );

CREATE TRIGGER user_documents_updated
  BEFORE UPDATE ON public.user_documents
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.document_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id uuid REFERENCES public.user_documents(id) ON DELETE SET NULL,
  subject_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  action text NOT NULL CHECK (
    action IN (
      'uploaded', 'replaced', 'viewed', 'approved', 'rejected', 'deleted',
      'avatar_uploaded', 'avatar_approved', 'avatar_rejected',
      'account_approved', 'account_rejected', 'badge_issued', 'badge_revoked'
    )
  ),
  category public.document_category,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX document_audit_subject_idx
  ON public.document_audit (subject_user_id, created_at DESC);

CREATE INDEX document_audit_document_idx
  ON public.document_audit (document_id)
  WHERE document_id IS NOT NULL;

CREATE INDEX document_audit_actor_idx
  ON public.document_audit (actor_id)
  WHERE actor_id IS NOT NULL;

GRANT SELECT ON public.document_audit TO authenticated;
GRANT ALL ON public.document_audit TO service_role;

ALTER TABLE public.document_audit ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins read document audit"
  ON public.document_audit FOR SELECT TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')));

CREATE OR REPLACE FUNCTION public.prevent_audit_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
BEGIN
  RAISE EXCEPTION 'Audit records are append-only and cannot be modified or deleted';
END $function$;

CREATE TRIGGER document_audit_no_update_delete
  BEFORE UPDATE OR DELETE ON public.document_audit
  FOR EACH ROW EXECUTE FUNCTION public.prevent_audit_mutation();

CREATE TABLE public.badge_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  token text NOT NULL UNIQUE,
  is_active boolean NOT NULL DEFAULT true,
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '90 days'),
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX badge_tokens_user_id_idx
  ON public.badge_tokens (user_id, created_at DESC);

CREATE UNIQUE INDEX badge_tokens_one_active_per_user
  ON public.badge_tokens (user_id)
  WHERE is_active;

GRANT SELECT ON public.badge_tokens TO authenticated;
GRANT ALL ON public.badge_tokens TO service_role;

ALTER TABLE public.badge_tokens ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owners and admins read badge tokens"
  ON public.badge_tokens FOR SELECT TO authenticated
  USING (
    (SELECT auth.uid()) = user_id
    OR (SELECT public.has_role((SELECT auth.uid()), 'admin'))
  );

CREATE OR REPLACE FUNCTION public.has_all_mandatory_documents(_user_id uuid)
RETURNS boolean
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_role public.app_role;
BEGIN
  IF _user_id IS NULL THEN
    RETURN false;
  END IF;

  SELECT role INTO v_role
  FROM public.user_roles
  WHERE user_id = _user_id AND role IN ('locum', 'employer')
  LIMIT 1;

  IF v_role IS NULL THEN
    RETURN false;
  END IF;

  RETURN NOT EXISTS (
    SELECT 1
    FROM public.document_types dt
    WHERE dt.account_role = v_role
      AND dt.is_mandatory = true
      AND NOT EXISTS (
        SELECT 1
        FROM public.user_documents ud
        WHERE ud.user_id = _user_id
          AND ud.category = dt.category
          AND ud.is_current = true
          AND ud.status = 'approved'
          AND (ud.expires_at IS NULL OR ud.expires_at >= current_date)
      )
  );
END $function$;

CREATE OR REPLACE FUNCTION public.is_account_approved(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = _user_id
      AND p.account_status = 'active'
      AND p.approval_status = 'approved'
  )
  AND public.has_all_mandatory_documents(_user_id)
$function$;

CREATE OR REPLACE FUNCTION public.validate_application()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare
  v_uid uuid := auth.uid();
  s public.shifts%rowtype;
  lp public.locum_profiles%rowtype;
begin
  if v_uid is null then
    new.updated_at := now();
    return new;
  end if;

  select * into s from public.shifts where id = new.shift_id;
  if not found then raise exception 'Shift not found'; end if;

  if tg_op = 'INSERT' then
    if new.locum_id <> v_uid or not public.has_role(v_uid, 'locum') then
      raise exception 'Only locum accounts can apply';
    end if;
    if not public.is_active_user(v_uid) then
      raise exception 'Your account is suspended';
    end if;
    if not public.is_account_approved(v_uid) then
      raise exception 'Your account must be approved before you can apply for shifts. Upload your required documents and wait for admin approval.';
    end if;
    if s.status <> 'open' or s.moderation <> 'visible' then
      raise exception 'This shift is not accepting applications';
    end if;
    if s.application_deadline <= now() or s.shift_date < current_date then
      raise exception 'The application deadline has passed';
    end if;
    select * into lp from public.locum_profiles where user_id = v_uid;
    if not found then raise exception 'Complete your locum profile before applying'; end if;
    if s.required_registration = 'PSI' and coalesce(lp.psi_number, '') = '' then
      raise exception 'This shift requires a PSI registration number on your profile';
    end if;
    if s.required_registration = 'GPhC' and coalesce(lp.gphc_number, '') = '' then
      raise exception 'This shift requires a GPhC registration number on your profile';
    end if;
    if lp.years_experience < s.min_experience_years then
      raise exception 'This shift requires at least % years of experience', s.min_experience_years;
    end if;
    new.status := 'pending';
    new.decided_at := null;
    new.created_at := now();
    new.updated_at := now();
    return new;
  end if;

  -- UPDATE
  if new.shift_id <> old.shift_id or new.locum_id <> old.locum_id then
    raise exception 'Application cannot be moved';
  end if;
  if new.status = old.status and new.message is not distinct from old.message then
    new.updated_at := now();
    return new;
  end if;

  if v_uid = old.locum_id then
    if new.message is distinct from old.message then
      raise exception 'Application message cannot be edited after sending';
    end if;
    if new.status <> 'withdrawn' or old.status not in ('pending','shortlisted') then
      raise exception 'You can only withdraw a pending or shortlisted application';
    end if;
  elsif s.employer_id = v_uid then
    if new.message is distinct from old.message then
      raise exception 'Employers cannot edit application messages';
    end if;
    if old.status = 'withdrawn' then
      raise exception 'This application was withdrawn';
    end if;
    if new.status not in ('pending','shortlisted','accepted','declined') then
      raise exception 'Invalid status';
    end if;
    if s.status = 'cancelled' then
      raise exception 'This shift was cancelled';
    end if;
    new.decided_at := case when new.status in ('accepted','declined') then now() else null end;
  else
    raise exception 'Not allowed';
  end if;
  new.updated_at := now();
  return new;
end $function$;

CREATE OR REPLACE FUNCTION public.validate_shift()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
declare
  v_uid uuid := auth.uid();
  v_is_admin boolean;
  v_mod public.moderation_status;
  v_end timestamptz;
begin
  -- Service role / migrations: no user context.
  if v_uid is null then
    new.updated_at := now();
    return new;
  end if;

  v_is_admin := public.has_role(v_uid, 'admin');

  -- Admin moderating someone else's shift: only the moderation flag may change.
  if tg_op = 'UPDATE' and v_is_admin and old.employer_id <> v_uid then
    v_mod := new.moderation;
    new := old;
    new.moderation := v_mod;
    new.updated_at := now();
    return new;
  end if;

  if not public.has_role(v_uid, 'employer') then
    raise exception 'Only employer accounts can create or modify shifts';
  end if;
  if new.employer_id <> v_uid then
    raise exception 'You can only manage your own shifts';
  end if;
  if not exists (select 1 from public.pharmacies where id = new.pharmacy_id and owner_id = v_uid) then
    raise exception 'Pharmacy not found on your account';
  end if;

  if tg_op = 'INSERT' then
    new.moderation := 'visible';
    if new.status <> 'draft' then
      raise exception 'Save the shift as a draft first, then publish it';
    end if;
  else
    -- Employers cannot change moderation or ownership.
    new.moderation := old.moderation;
    new.employer_id := old.employer_id;
    if old.status in ('filled','cancelled') and new.status = old.status then
      raise exception 'Filled or cancelled shifts cannot be edited';
    end if;
    if old.status in ('filled','cancelled') and new.status <> old.status then
      raise exception 'This shift is closed';
    end if;
    if old.status = 'open' and new.status = 'draft' then
      raise exception 'Published shifts cannot return to draft; cancel instead';
    end if;
    if old.status = 'draft' and new.status = 'filled' then
      raise exception 'Publish the shift before marking it filled';
    end if;
    if new.status = 'open' and old.status <> 'open' then
      if not public.is_account_approved(v_uid) then
        raise exception 'Your employer account must be approved before you can publish shifts. Upload your required documents and wait for admin approval.';
      end if;
      if not exists (select 1 from public.shift_contacts where shift_id = new.id) then
        raise exception 'Add contact details before publishing this shift';
      end if;
    end if;
  end if;

  -- Publishing rules
  if new.status = 'open' and (tg_op = 'INSERT' or old.status <> 'open' or
      new.shift_date is distinct from old.shift_date or new.application_deadline is distinct from old.application_deadline or
      new.end_time is distinct from old.end_time) then
    v_end := (new.shift_date + new.end_time) at time zone 'Europe/Dublin';
    if new.shift_date < current_date then
      raise exception 'Shift date must be today or later';
    end if;
    if new.application_deadline <= now() then
      raise exception 'Application deadline must be in the future';
    end if;
    if new.application_deadline > v_end then
      raise exception 'Application deadline must be before the shift ends';
    end if;
  end if;

  if new.status = 'open' and (tg_op = 'INSERT' or old.status <> 'open') then
    new.published_at := now();
  end if;
  if new.status = 'filled' and (tg_op = 'INSERT' or old.status <> 'filled') then
    new.filled_at := now();
  end if;
  if new.status = 'cancelled' and (tg_op = 'INSERT' or old.status <> 'cancelled') then
    new.cancelled_at := now();
  end if;

  new.updated_at := now();
  return new;
end $function$;

CREATE OR REPLACE FUNCTION public.submit_user_document(
  _category public.document_category,
  _storage_path text,
  _file_name text,
  _mime_type text,
  _file_size_bytes integer,
  _expires_at date DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_prev public.user_documents%rowtype;
  v_new_id uuid;
  v_retention integer := 30;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sign in first';
  END IF;
  IF NOT public.is_active_user(v_uid) THEN
    RAISE EXCEPTION 'Your account is suspended';
  END IF;
  IF NOT (public.has_role(v_uid, 'locum') OR public.has_role(v_uid, 'employer')) THEN
    RAISE EXCEPTION 'Choose an employer or locum account first';
  END IF;
  IF _storage_path IS NULL OR left(_storage_path, length(v_uid::text) + 1) <> (v_uid::text || '/') THEN
    RAISE EXCEPTION 'Invalid document path';
  END IF;
  IF _mime_type NOT IN ('application/pdf', 'image/jpeg', 'image/png') THEN
    RAISE EXCEPTION 'Only PDF, JPG, or PNG files are allowed';
  END IF;
  IF _file_size_bytes IS NULL OR _file_size_bytes <= 0 OR _file_size_bytes > 10485760 THEN
    RAISE EXCEPTION 'Files must be 10 MB or smaller';
  END IF;

  SELECT retention_days INTO v_retention
  FROM public.document_types dt
  JOIN public.user_roles ur ON ur.role = dt.account_role
  WHERE ur.user_id = v_uid AND dt.category = _category
  LIMIT 1;
  v_retention := COALESCE(v_retention, 30);

  SELECT * INTO v_prev
  FROM public.user_documents
  WHERE user_id = v_uid AND category = _category AND is_current = true;

  IF FOUND THEN
    UPDATE public.user_documents
    SET is_current = false,
        status = CASE WHEN status IN ('pending', 'rejected') THEN 'superseded'::public.document_status ELSE status END,
        purge_after = CASE WHEN status IN ('pending', 'rejected') THEN now() + make_interval(days => v_retention) ELSE purge_after END
    WHERE id = v_prev.id;
  END IF;

  INSERT INTO public.user_documents (
    user_id, category, storage_path, file_name, mime_type, file_size_bytes, status, expires_at, is_current
  )
  VALUES (
    v_uid, _category, _storage_path, left(btrim(_file_name), 255), _mime_type, _file_size_bytes, 'pending', _expires_at, true
  )
  RETURNING id INTO v_new_id;

  IF v_prev.id IS NOT NULL THEN
    UPDATE public.user_documents SET replaced_by_id = v_new_id WHERE id = v_prev.id;
  END IF;

  INSERT INTO public.document_audit (document_id, subject_user_id, actor_id, action, category, details)
  VALUES (
    v_new_id,
    v_uid,
    v_uid,
    CASE WHEN v_prev.id IS NOT NULL THEN 'replaced' ELSE 'uploaded' END,
    _category,
    jsonb_build_object('file_name', left(btrim(_file_name), 255), 'mime_type', _mime_type, 'previous_document_id', v_prev.id)
  );

  RETURN v_new_id;
END $function$;

CREATE OR REPLACE FUNCTION public.submit_avatar(_storage_path text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sign in first';
  END IF;
  IF NOT public.is_active_user(v_uid) THEN
    RAISE EXCEPTION 'Your account is suspended';
  END IF;
  IF _storage_path IS NULL OR left(_storage_path, length(v_uid::text) + 1) <> (v_uid::text || '/') THEN
    RAISE EXCEPTION 'Invalid profile photo path';
  END IF;

  UPDATE public.profiles
  SET avatar_path = _storage_path,
      avatar_status = 'pending',
      avatar_rejection_reason = NULL
  WHERE id = v_uid;

  INSERT INTO public.document_audit (subject_user_id, actor_id, action, details)
  VALUES (v_uid, v_uid, 'avatar_uploaded', jsonb_build_object('avatar_path', _storage_path));
END $function$;

CREATE OR REPLACE FUNCTION public.admin_review_document(
  _document_id uuid,
  _decision text,
  _rejection_reason text DEFAULT NULL,
  _expires_at date DEFAULT NULL,
  _review_date date DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_doc public.user_documents%rowtype;
  v_retention integer := 30;
  v_reason text := nullif(btrim(coalesce(_rejection_reason, '')), '');
BEGIN
  IF NOT public.has_role(v_uid, 'admin') THEN
    RAISE EXCEPTION 'Admins only';
  END IF;
  IF _decision NOT IN ('approved', 'rejected') THEN
    RAISE EXCEPTION 'Decision must be approved or rejected';
  END IF;
  IF _decision = 'rejected' AND v_reason IS NULL THEN
    RAISE EXCEPTION 'Enter a rejection reason';
  END IF;

  SELECT * INTO v_doc FROM public.user_documents WHERE id = _document_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Document not found';
  END IF;

  SELECT retention_days INTO v_retention
  FROM public.document_types dt
  JOIN public.user_roles ur ON ur.role = dt.account_role
  WHERE ur.user_id = v_doc.user_id AND dt.category = v_doc.category
  LIMIT 1;
  v_retention := COALESCE(v_retention, 30);

  UPDATE public.user_documents
  SET status = _decision::public.document_status,
      rejection_reason = CASE WHEN _decision = 'rejected' THEN left(v_reason, 500) ELSE NULL END,
      expires_at = COALESCE(_expires_at, expires_at),
      review_date = COALESCE(_review_date, review_date),
      reviewed_by = v_uid,
      reviewed_at = now(),
      purge_after = CASE WHEN _decision = 'rejected' THEN now() + make_interval(days => v_retention) ELSE NULL END
  WHERE id = _document_id;

  IF _decision = 'approved' THEN
    UPDATE public.user_documents
    SET status = 'superseded',
        purge_after = COALESCE(purge_after, now() + make_interval(days => v_retention))
    WHERE replaced_by_id = _document_id AND status <> 'superseded';
  END IF;

  INSERT INTO public.document_audit (document_id, subject_user_id, actor_id, action, category, details)
  VALUES (
    _document_id,
    v_doc.user_id,
    v_uid,
    _decision,
    v_doc.category,
    jsonb_build_object(
      'rejection_reason', CASE WHEN _decision = 'rejected' THEN left(v_reason, 500) ELSE NULL END,
      'expires_at', COALESCE(_expires_at, v_doc.expires_at),
      'review_date', COALESCE(_review_date, v_doc.review_date)
    )
  );

  INSERT INTO public.notifications (user_id, kind, title, body, link)
  VALUES (
    v_doc.user_id,
    'document_' || _decision,
    CASE WHEN _decision = 'approved' THEN 'Document approved' ELSE 'Document needs attention' END,
    CASE WHEN _decision = 'approved'
      THEN 'Your ' || replace(v_doc.category::text, '_', ' ') || ' document was approved.'
      ELSE 'Your ' || replace(v_doc.category::text, '_', ' ') || ' document was rejected: ' || left(v_reason, 200)
    END,
    '/documents'
  );
END $function$;

CREATE OR REPLACE FUNCTION public.admin_review_avatar(
  _user_id uuid,
  _decision text,
  _rejection_reason text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_reason text := nullif(btrim(coalesce(_rejection_reason, '')), '');
BEGIN
  IF NOT public.has_role(v_uid, 'admin') THEN
    RAISE EXCEPTION 'Admins only';
  END IF;
  IF _decision NOT IN ('approved', 'rejected') THEN
    RAISE EXCEPTION 'Decision must be approved or rejected';
  END IF;
  IF _decision = 'rejected' AND v_reason IS NULL THEN
    RAISE EXCEPTION 'Enter a rejection reason';
  END IF;

  UPDATE public.profiles
  SET avatar_status = _decision::public.avatar_status,
      avatar_rejection_reason = CASE WHEN _decision = 'rejected' THEN left(v_reason, 300) ELSE NULL END
  WHERE id = _user_id AND avatar_path IS NOT NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'No profile photo uploaded for this user';
  END IF;

  INSERT INTO public.document_audit (subject_user_id, actor_id, action, details)
  VALUES (
    _user_id,
    v_uid,
    CASE WHEN _decision = 'approved' THEN 'avatar_approved' ELSE 'avatar_rejected' END,
    jsonb_build_object('rejection_reason', CASE WHEN _decision = 'rejected' THEN left(v_reason, 300) ELSE NULL END)
  );

  INSERT INTO public.notifications (user_id, kind, title, body, link)
  VALUES (
    _user_id,
    'avatar_' || _decision,
    CASE WHEN _decision = 'approved' THEN 'Profile photo approved' ELSE 'Profile photo rejected' END,
    CASE WHEN _decision = 'approved'
      THEN 'Your profile photo is approved and can appear on your arrival badge.'
      ELSE 'Your profile photo was rejected: ' || left(v_reason, 200)
    END,
    '/documents'
  );
END $function$;

CREATE OR REPLACE FUNCTION public.admin_set_account_approval(
  _user_id uuid,
  _status public.approval_status,
  _notes text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_notes text := nullif(btrim(coalesce(_notes, '')), '');
BEGIN
  IF NOT public.has_role(v_uid, 'admin') THEN
    RAISE EXCEPTION 'Admins only';
  END IF;
  IF _status = 'approved' AND NOT public.has_all_mandatory_documents(_user_id) THEN
    RAISE EXCEPTION 'All mandatory documents must be approved and in date before approving this account';
  END IF;

  UPDATE public.profiles
  SET approval_status = _status,
      approved_at = CASE WHEN _status = 'approved' THEN now() ELSE NULL END,
      approved_by = v_uid,
      approval_notes = CASE WHEN v_notes IS NOT NULL THEN left(v_notes, 500) ELSE approval_notes END
  WHERE id = _user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Account not found';
  END IF;

  IF _status IN ('approved', 'rejected') THEN
    INSERT INTO public.document_audit (subject_user_id, actor_id, action, details)
    VALUES (
      _user_id,
      v_uid,
      CASE WHEN _status = 'approved' THEN 'account_approved' ELSE 'account_rejected' END,
      jsonb_build_object('notes', left(coalesce(v_notes, ''), 500))
    );

    INSERT INTO public.notifications (user_id, kind, title, body, link)
    VALUES (
      _user_id,
      'account_' || _status::text,
      CASE WHEN _status = 'approved' THEN 'Account approved' ELSE 'Account approval update' END,
      CASE WHEN _status = 'approved'
        THEN 'Your Locum4U account has been approved. You can now use all features.'
        ELSE 'Your account could not be approved yet.' || CASE WHEN v_notes IS NOT NULL THEN ' ' || left(v_notes, 200) ELSE '' END
      END,
      '/documents'
    );
  END IF;
END $function$;

CREATE OR REPLACE FUNCTION public.admin_log_document_view(_document_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_doc public.user_documents%rowtype;
BEGIN
  IF NOT public.has_role(v_uid, 'admin') THEN
    RAISE EXCEPTION 'Admins only';
  END IF;
  SELECT * INTO v_doc FROM public.user_documents WHERE id = _document_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Document not found';
  END IF;

  INSERT INTO public.document_audit (document_id, subject_user_id, actor_id, action, category, details)
  VALUES (_document_id, v_doc.user_id, v_uid, 'viewed', v_doc.category, jsonb_build_object('file_name', v_doc.file_name));
END $function$;

CREATE OR REPLACE FUNCTION public.admin_delete_document(_document_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_doc public.user_documents%rowtype;
BEGIN
  IF NOT public.has_role(v_uid, 'admin') THEN
    RAISE EXCEPTION 'Admins only';
  END IF;
  SELECT * INTO v_doc FROM public.user_documents WHERE id = _document_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Document not found';
  END IF;

  INSERT INTO public.document_audit (document_id, subject_user_id, actor_id, action, category, details)
  VALUES (
    _document_id,
    v_doc.user_id,
    v_uid,
    'deleted',
    v_doc.category,
    jsonb_build_object('file_name', v_doc.file_name, 'storage_path', v_doc.storage_path)
  );

  DELETE FROM public.user_documents WHERE id = _document_id;
  RETURN v_doc.storage_path;
END $function$;

CREATE OR REPLACE FUNCTION public.admin_update_document_type(
  _id uuid,
  _is_mandatory boolean,
  _requires_expiry boolean,
  _retention_days integer DEFAULT 30
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Admins only';
  END IF;
  UPDATE public.document_types
  SET is_mandatory = _is_mandatory,
      requires_expiry = _requires_expiry,
      retention_days = GREATEST(1, LEAST(3650, COALESCE(_retention_days, 30)))
  WHERE id = _id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Document category not found';
  END IF;
END $function$;

CREATE OR REPLACE FUNCTION public.issue_badge_token(_rotate boolean DEFAULT false)
RETURNS TABLE (id uuid, token text, expires_at timestamptz, created_at timestamptz)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_existing public.badge_tokens%rowtype;
  v_new public.badge_tokens%rowtype;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sign in first';
  END IF;
  IF NOT public.has_role(v_uid, 'locum') THEN
    RAISE EXCEPTION 'Only locum accounts have an arrival badge';
  END IF;
  IF NOT public.is_active_user(v_uid) THEN
    RAISE EXCEPTION 'Your account is suspended';
  END IF;

  SELECT * INTO v_existing
  FROM public.badge_tokens bt
  WHERE bt.user_id = v_uid AND bt.is_active = true AND bt.expires_at > now()
  LIMIT 1;

  IF FOUND AND NOT _rotate THEN
    RETURN QUERY SELECT v_existing.id, v_existing.token, v_existing.expires_at, v_existing.created_at;
    RETURN;
  END IF;

  UPDATE public.badge_tokens
  SET is_active = false, revoked_at = now()
  WHERE user_id = v_uid AND is_active = true;

  INSERT INTO public.badge_tokens (user_id, token, is_active, expires_at)
  VALUES (v_uid, encode(extensions.gen_random_bytes(24), 'hex'), true, now() + interval '90 days')
  RETURNING * INTO v_new;

  INSERT INTO public.document_audit (subject_user_id, actor_id, action, details)
  VALUES (v_uid, v_uid, 'badge_issued', jsonb_build_object('rotated', _rotate, 'expires_at', v_new.expires_at));

  RETURN QUERY SELECT v_new.id, v_new.token, v_new.expires_at, v_new.created_at;
END $function$;

CREATE OR REPLACE FUNCTION public.revoke_badge_token(_token_id uuid DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_target_user uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sign in first';
  END IF;

  IF _token_id IS NOT NULL AND public.has_role(v_uid, 'admin') THEN
    UPDATE public.badge_tokens
    SET is_active = false, revoked_at = now()
    WHERE id = _token_id AND is_active = true
    RETURNING user_id INTO v_target_user;
  ELSE
    UPDATE public.badge_tokens
    SET is_active = false, revoked_at = now()
    WHERE user_id = v_uid AND is_active = true
      AND (_token_id IS NULL OR id = _token_id)
    RETURNING user_id INTO v_target_user;
  END IF;

  IF v_target_user IS NOT NULL THEN
    INSERT INTO public.document_audit (subject_user_id, actor_id, action, details)
    VALUES (v_target_user, v_uid, 'badge_revoked', jsonb_build_object('token_id', _token_id));
  END IF;
END $function$;

CREATE OR REPLACE FUNCTION public.public_badge(_token text)
RETURNS TABLE (
  full_name text,
  psi_number text,
  identity_documents_approved boolean,
  approved_at timestamptz,
  badge_expires_at timestamptz,
  psi_independently_verified boolean,
  has_approved_avatar boolean
)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT
    p.full_name,
    lp.psi_number,
    public.is_account_approved(p.id) AS identity_documents_approved,
    CASE WHEN public.is_account_approved(p.id) THEN p.approved_at ELSE NULL END AS approved_at,
    bt.expires_at AS badge_expires_at,
    false AS psi_independently_verified,
    (p.avatar_path IS NOT NULL AND p.avatar_status = 'approved') AS has_approved_avatar
  FROM public.badge_tokens bt
  JOIN public.profiles p ON p.id = bt.user_id
  LEFT JOIN public.locum_profiles lp ON lp.user_id = p.id
  WHERE bt.token = _token
    AND bt.is_active = true
    AND bt.expires_at > now()
    AND p.account_status = 'active'
    AND public.has_role(p.id, 'locum')
  LIMIT 1
$function$;

GRANT EXECUTE ON FUNCTION public.public_badge(text) TO anon, authenticated, service_role;

CREATE POLICY "Owners and admins read private documents"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'documents'
    AND (
      (storage.foldername(name))[1] = (SELECT auth.uid())::text
      OR (SELECT public.has_role((SELECT auth.uid()), 'admin'))
    )
  );

CREATE POLICY "Active users upload own private documents"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'documents'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
    AND public.is_active_user((SELECT auth.uid()))
  );

CREATE POLICY "Admins delete private documents"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'documents'
    AND (SELECT public.has_role((SELECT auth.uid()), 'admin'))
  );

CREATE POLICY "Owners and admins read private avatars"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'avatars'
    AND (
      (storage.foldername(name))[1] = (SELECT auth.uid())::text
      OR (SELECT public.has_role((SELECT auth.uid()), 'admin'))
    )
  );

CREATE POLICY "Active users upload own private avatars"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
    AND public.is_active_user((SELECT auth.uid()))
  );

CREATE POLICY "Owners and admins delete private avatars"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'avatars'
    AND (
      (storage.foldername(name))[1] = (SELECT auth.uid())::text
      OR (SELECT public.has_role((SELECT auth.uid()), 'admin'))
    )
  );