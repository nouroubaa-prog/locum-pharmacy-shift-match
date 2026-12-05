export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      applications: {
        Row: {
          created_at: string
          decided_at: string | null
          id: string
          locum_id: string
          message: string | null
          shift_id: string
          status: Database["public"]["Enums"]["application_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          decided_at?: string | null
          id?: string
          locum_id: string
          message?: string | null
          shift_id: string
          status?: Database["public"]["Enums"]["application_status"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          decided_at?: string | null
          id?: string
          locum_id?: string
          message?: string | null
          shift_id?: string
          status?: Database["public"]["Enums"]["application_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "applications_locum_id_fkey"
            columns: ["locum_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "applications_shift_id_fkey"
            columns: ["shift_id"]
            isOneToOne: false
            referencedRelation: "shifts"
            referencedColumns: ["id"]
          },
        ]
      }
      badge_tokens: {
        Row: {
          created_at: string
          expires_at: string
          id: string
          is_active: boolean
          revoked_at: string | null
          token: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at?: string
          id?: string
          is_active?: boolean
          revoked_at?: string | null
          token: string
          user_id: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          id?: string
          is_active?: boolean
          revoked_at?: string | null
          token?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "badge_tokens_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      conversations: {
        Row: {
          application_id: string
          created_at: string
          employer_id: string
          employer_last_read_at: string | null
          id: string
          last_message_at: string | null
          locum_id: string
          locum_last_read_at: string | null
          shift_id: string
        }
        ComputedFields: never
        Insert: {
          application_id: string
          created_at?: string
          employer_id: string
          employer_last_read_at?: string | null
          id?: string
          last_message_at?: string | null
          locum_id: string
          locum_last_read_at?: string | null
          shift_id: string
        }
        Update: {
          application_id?: string
          created_at?: string
          employer_id?: string
          employer_last_read_at?: string | null
          id?: string
          last_message_at?: string | null
          locum_id?: string
          locum_last_read_at?: string | null
          shift_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversations_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: true
            referencedRelation: "applications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_shift_id_fkey"
            columns: ["shift_id"]
            isOneToOne: false
            referencedRelation: "shifts"
            referencedColumns: ["id"]
          },
        ]
      }
      document_audit: {
        Row: {
          action: string
          actor_id: string | null
          category: Database["public"]["Enums"]["document_category"] | null
          created_at: string
          details: NonNullable<Json>
          document_id: string | null
          id: string
          subject_user_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          category?: Database["public"]["Enums"]["document_category"] | null
          created_at?: string
          details?: NonNullable<Json>
          document_id?: string | null
          id?: string
          subject_user_id: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          category?: Database["public"]["Enums"]["document_category"] | null
          created_at?: string
          details?: NonNullable<Json>
          document_id?: string | null
          id?: string
          subject_user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "document_audit_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "document_audit_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "user_documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "document_audit_subject_user_id_fkey"
            columns: ["subject_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      document_types: {
        Row: {
          account_role: Database["public"]["Enums"]["app_role"]
          category: Database["public"]["Enums"]["document_category"]
          description: string | null
          id: string
          is_mandatory: boolean
          label: string
          requires_expiry: boolean
          retention_days: number
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_role: Database["public"]["Enums"]["app_role"]
          category: Database["public"]["Enums"]["document_category"]
          description?: string | null
          id?: string
          is_mandatory?: boolean
          label: string
          requires_expiry?: boolean
          retention_days?: number
          sort_order?: number
          updated_at?: string
        }
        Update: {
          account_role?: Database["public"]["Enums"]["app_role"]
          category?: Database["public"]["Enums"]["document_category"]
          description?: string | null
          id?: string
          is_mandatory?: boolean
          label?: string
          requires_expiry?: boolean
          retention_days?: number
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      locum_profiles: {
        Row: {
          available_days: number[]
          available_from: string | null
          available_until: string | null
          base_country: Database["public"]["Enums"]["country_code"]
          base_lat: number | null
          base_lng: number | null
          base_town: string
          bio: string | null
          created_at: string
          gphc_number: string | null
          preferred_currency: Database["public"]["Enums"]["currency_code"]
          preferred_rate: number | null
          psi_number: string | null
          radius_km: number
          updated_at: string
          user_id: string
          years_experience: number
        }
        ComputedFields: never
        Insert: {
          available_days?: number[]
          available_from?: string | null
          available_until?: string | null
          base_country?: Database["public"]["Enums"]["country_code"]
          base_lat?: number | null
          base_lng?: number | null
          base_town?: string
          bio?: string | null
          created_at?: string
          gphc_number?: string | null
          preferred_currency?: Database["public"]["Enums"]["currency_code"]
          preferred_rate?: number | null
          psi_number?: string | null
          radius_km?: number
          updated_at?: string
          user_id: string
          years_experience?: number
        }
        Update: {
          available_days?: number[]
          available_from?: string | null
          available_until?: string | null
          base_country?: Database["public"]["Enums"]["country_code"]
          base_lat?: number | null
          base_lng?: number | null
          base_town?: string
          bio?: string | null
          created_at?: string
          gphc_number?: string | null
          preferred_currency?: Database["public"]["Enums"]["currency_code"]
          preferred_rate?: number | null
          psi_number?: string | null
          radius_km?: number
          updated_at?: string
          user_id?: string
          years_experience?: number
        }
        Relationships: [
          {
            foreignKeyName: "locum_profiles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          body: string
          conversation_id: string
          created_at: string
          id: string
          sender_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          conversation_id: string
          created_at?: string
          id?: string
          sender_id: string
        }
        Update: {
          body?: string
          conversation_id?: string
          created_at?: string
          id?: string
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string | null
          created_at: string
          id: string
          kind: string
          link: string | null
          read_at: string | null
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          created_at?: string
          id?: string
          kind: string
          link?: string | null
          read_at?: string | null
          title: string
          user_id: string
        }
        Update: {
          body?: string | null
          created_at?: string
          id?: string
          kind?: string
          link?: string | null
          read_at?: string | null
          title?: string
          user_id?: string
        }
        Relationships: []
      }
      pharmacies: {
        Row: {
          address_line: string
          contact_email: string | null
          contact_phone: string | null
          country: Database["public"]["Enums"]["country_code"]
          county: string | null
          created_at: string
          id: string
          is_demo: boolean
          lat: number | null
          lng: number | null
          name: string
          owner_id: string
          postcode: string | null
          town: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address_line: string
          contact_email?: string | null
          contact_phone?: string | null
          country?: Database["public"]["Enums"]["country_code"]
          county?: string | null
          created_at?: string
          id?: string
          is_demo?: boolean
          lat?: number | null
          lng?: number | null
          name: string
          owner_id: string
          postcode?: string | null
          town: string
          updated_at?: string
        }
        Update: {
          address_line?: string
          contact_email?: string | null
          contact_phone?: string | null
          country?: Database["public"]["Enums"]["country_code"]
          county?: string | null
          created_at?: string
          id?: string
          is_demo?: boolean
          lat?: number | null
          lng?: number | null
          name?: string
          owner_id?: string
          postcode?: string | null
          town?: string
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          account_status: Database["public"]["Enums"]["account_status"]
          approval_notes: string | null
          approval_status: Database["public"]["Enums"]["approval_status"]
          approved_at: string | null
          approved_by: string | null
          avatar_path: string | null
          avatar_rejection_reason: string | null
          avatar_status: Database["public"]["Enums"]["avatar_status"]
          contact_email: string | null
          country: Database["public"]["Enums"]["country_code"]
          created_at: string
          full_name: string
          id: string
          onboarded: boolean
          phone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_status?: Database["public"]["Enums"]["account_status"]
          approval_notes?: string | null
          approval_status?: Database["public"]["Enums"]["approval_status"]
          approved_at?: string | null
          approved_by?: string | null
          avatar_path?: string | null
          avatar_rejection_reason?: string | null
          avatar_status?: Database["public"]["Enums"]["avatar_status"]
          contact_email?: string | null
          country?: Database["public"]["Enums"]["country_code"]
          created_at?: string
          full_name?: string
          id: string
          onboarded?: boolean
          phone?: string | null
          updated_at?: string
        }
        Update: {
          account_status?: Database["public"]["Enums"]["account_status"]
          approval_notes?: string | null
          approval_status?: Database["public"]["Enums"]["approval_status"]
          approved_at?: string | null
          approved_by?: string | null
          avatar_path?: string | null
          avatar_rejection_reason?: string | null
          avatar_status?: Database["public"]["Enums"]["avatar_status"]
          contact_email?: string | null
          country?: Database["public"]["Enums"]["country_code"]
          created_at?: string
          full_name?: string
          id?: string
          onboarded?: boolean
          phone?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      reports: {
        Row: {
          admin_notes: string | null
          conversation_id: string | null
          created_at: string
          details: string | null
          id: string
          message_id: string | null
          reason: Database["public"]["Enums"]["report_reason"]
          reported_user_id: string | null
          reporter_id: string
          resolved_at: string | null
          resolved_by: string | null
          shift_id: string | null
          status: Database["public"]["Enums"]["report_status"]
        }
        ComputedFields: never
        Insert: {
          admin_notes?: string | null
          conversation_id?: string | null
          created_at?: string
          details?: string | null
          id?: string
          message_id?: string | null
          reason: Database["public"]["Enums"]["report_reason"]
          reported_user_id?: string | null
          reporter_id: string
          resolved_at?: string | null
          resolved_by?: string | null
          shift_id?: string | null
          status?: Database["public"]["Enums"]["report_status"]
        }
        Update: {
          admin_notes?: string | null
          conversation_id?: string | null
          created_at?: string
          details?: string | null
          id?: string
          message_id?: string | null
          reason?: Database["public"]["Enums"]["report_reason"]
          reported_user_id?: string | null
          reporter_id?: string
          resolved_at?: string | null
          resolved_by?: string | null
          shift_id?: string | null
          status?: Database["public"]["Enums"]["report_status"]
        }
        Relationships: [
          {
            foreignKeyName: "reports_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_reporter_id_fkey"
            columns: ["reporter_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_shift_id_fkey"
            columns: ["shift_id"]
            isOneToOne: false
            referencedRelation: "shifts"
            referencedColumns: ["id"]
          },
        ]
      }
      shift_contacts: {
        Row: {
          contact_email: string
          contact_name: string | null
          contact_phone: string | null
          shift_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          contact_email: string
          contact_name?: string | null
          contact_phone?: string | null
          shift_id: string
          updated_at?: string
        }
        Update: {
          contact_email?: string
          contact_name?: string | null
          contact_phone?: string | null
          shift_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "shift_contacts_shift_id_fkey"
            columns: ["shift_id"]
            isOneToOne: true
            referencedRelation: "shifts"
            referencedColumns: ["id"]
          },
        ]
      }
      shifts: {
        Row: {
          address_line: string
          application_deadline: string
          cancelled_at: string | null
          country: Database["public"]["Enums"]["country_code"]
          county: string | null
          created_at: string
          currency: Database["public"]["Enums"]["currency_code"]
          employer_id: string
          end_time: string
          filled_at: string | null
          hourly_rate: number
          id: string
          is_demo: boolean
          lat: number | null
          lng: number | null
          min_experience_years: number
          moderation: Database["public"]["Enums"]["moderation_status"]
          notes: string | null
          pharmacy_id: string
          pharmacy_name: string
          postcode: string | null
          published_at: string | null
          required_registration: Database["public"]["Enums"]["registration_body"]
          requirements: string | null
          role_title: string
          shift_date: string
          start_time: string
          status: Database["public"]["Enums"]["shift_status"]
          town: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address_line: string
          application_deadline: string
          cancelled_at?: string | null
          country?: Database["public"]["Enums"]["country_code"]
          county?: string | null
          created_at?: string
          currency?: Database["public"]["Enums"]["currency_code"]
          employer_id: string
          end_time: string
          filled_at?: string | null
          hourly_rate: number
          id?: string
          is_demo?: boolean
          lat?: number | null
          lng?: number | null
          min_experience_years?: number
          moderation?: Database["public"]["Enums"]["moderation_status"]
          notes?: string | null
          pharmacy_id: string
          pharmacy_name: string
          postcode?: string | null
          published_at?: string | null
          required_registration?: Database["public"]["Enums"]["registration_body"]
          requirements?: string | null
          role_title?: string
          shift_date: string
          start_time: string
          status?: Database["public"]["Enums"]["shift_status"]
          town: string
          updated_at?: string
        }
        Update: {
          address_line?: string
          application_deadline?: string
          cancelled_at?: string | null
          country?: Database["public"]["Enums"]["country_code"]
          county?: string | null
          created_at?: string
          currency?: Database["public"]["Enums"]["currency_code"]
          employer_id?: string
          end_time?: string
          filled_at?: string | null
          hourly_rate?: number
          id?: string
          is_demo?: boolean
          lat?: number | null
          lng?: number | null
          min_experience_years?: number
          moderation?: Database["public"]["Enums"]["moderation_status"]
          notes?: string | null
          pharmacy_id?: string
          pharmacy_name?: string
          postcode?: string | null
          published_at?: string | null
          required_registration?: Database["public"]["Enums"]["registration_body"]
          requirements?: string | null
          role_title?: string
          shift_date?: string
          start_time?: string
          status?: Database["public"]["Enums"]["shift_status"]
          town?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "shifts_pharmacy_id_fkey"
            columns: ["pharmacy_id"]
            isOneToOne: false
            referencedRelation: "pharmacies"
            referencedColumns: ["id"]
          },
        ]
      }
      user_documents: {
        Row: {
          category: Database["public"]["Enums"]["document_category"]
          created_at: string
          expires_at: string | null
          file_name: string
          file_size_bytes: number
          id: string
          is_current: boolean
          mime_type: string
          purge_after: string | null
          rejection_reason: string | null
          replaced_by_id: string | null
          review_date: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: Database["public"]["Enums"]["document_status"]
          storage_path: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          category: Database["public"]["Enums"]["document_category"]
          created_at?: string
          expires_at?: string | null
          file_name: string
          file_size_bytes: number
          id?: string
          is_current?: boolean
          mime_type: string
          purge_after?: string | null
          rejection_reason?: string | null
          replaced_by_id?: string | null
          review_date?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["document_status"]
          storage_path: string
          updated_at?: string
          user_id: string
        }
        Update: {
          category?: Database["public"]["Enums"]["document_category"]
          created_at?: string
          expires_at?: string | null
          file_name?: string
          file_size_bytes?: number
          id?: string
          is_current?: boolean
          mime_type?: string
          purge_after?: string | null
          rejection_reason?: string | null
          replaced_by_id?: string | null
          review_date?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["document_status"]
          storage_path?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_documents_replaced_by_id_fkey"
            columns: ["replaced_by_id"]
            isOneToOne: false
            referencedRelation: "user_documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_documents_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_documents_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      admin_delete_document: { Args: { _document_id: string }; Returns: string }
      admin_log_document_view: {
        Args: { _document_id: string }
        Returns: undefined
      }
      admin_review_avatar: {
        Args: {
          _decision: string
          _rejection_reason?: string
          _user_id: string
        }
        Returns: undefined
      }
      admin_review_document: {
        Args: {
          _decision: string
          _document_id: string
          _expires_at?: string
          _rejection_reason?: string
          _review_date?: string
        }
        Returns: undefined
      }
      admin_set_account_approval: {
        Args: {
          _notes?: string
          _status: Database["public"]["Enums"]["approval_status"]
          _user_id: string
        }
        Returns: undefined
      }
      admin_set_shift_moderation: {
        Args: {
          _moderation: Database["public"]["Enums"]["moderation_status"]
          _shift_id: string
        }
        Returns: undefined
      }
      admin_set_user_status: {
        Args: {
          _status: Database["public"]["Enums"]["account_status"]
          _user_id: string
        }
        Returns: undefined
      }
      admin_update_document_type: {
        Args: {
          _id: string
          _is_mandatory: boolean
          _requires_expiry: boolean
          _retention_days?: number
        }
        Returns: undefined
      }
      choose_account_role: {
        Args: { _role: Database["public"]["Enums"]["app_role"] }
        Returns: undefined
      }
      has_active_application: {
        Args: { _shift_id: string; _user_id: string }
        Returns: boolean
      }
      has_all_mandatory_documents: {
        Args: { _user_id: string }
        Returns: boolean
      }
      has_applied: {
        Args: { _shift_id: string; _user_id: string }
        Returns: boolean
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_account_approved: { Args: { _user_id: string }; Returns: boolean }
      is_active_user: { Args: { _user_id: string }; Returns: boolean }
      is_applicant_of_employer: {
        Args: { _employer_id: string; _locum_id: string }
        Returns: boolean
      }
      is_conversation_participant: {
        Args: { _conversation_id: string; _user_id: string }
        Returns: boolean
      }
      is_reported_conversation: {
        Args: { _conversation_id: string }
        Returns: boolean
      }
      issue_badge_token: {
        Args: { _rotate?: boolean }
        Returns: {
          created_at: string
          expires_at: string
          id: string
          token: string
        }[]
      }
      mark_conversation_read: {
        Args: { _conversation_id: string }
        Returns: undefined
      }
      mark_shift_filled: {
        Args: { _application_id?: string; _shift_id: string }
        Returns: undefined
      }
      my_conversations: {
        Args: { _conversation_id?: string }
        Returns: {
          application_id: string
          application_status: Database["public"]["Enums"]["application_status"]
          conversation_id: string
          end_time: string
          i_am_employer: boolean
          last_message_at: string
          last_message_body: string
          last_message_mine: boolean
          other_last_read_at: string
          other_name: string
          other_user_id: string
          pharmacy_name: string
          role_title: string
          shift_date: string
          shift_id: string
          start_time: string
          town: string
          unread_count: number
        }[]
      }
      my_unread_message_count: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      owns_shift: {
        Args: { _shift_id: string; _user_id: string }
        Returns: boolean
      }
      public_badge: {
        Args: { _token: string }
        Returns: {
          approved_at: string
          badge_expires_at: string
          full_name: string
          has_approved_avatar: boolean
          identity_documents_approved: boolean
          psi_independently_verified: boolean
          psi_number: string
        }[]
      }
      revoke_badge_token: { Args: { _token_id?: string }; Returns: undefined }
      start_conversation: { Args: { _application_id: string }; Returns: string }
      submit_avatar: { Args: { _storage_path: string }; Returns: undefined }
      submit_user_document: {
        Args: {
          _category: Database["public"]["Enums"]["document_category"]
          _expires_at?: string
          _file_name: string
          _file_size_bytes: number
          _mime_type: string
          _storage_path: string
        }
        Returns: string
      }
    }
    Enums: {
      account_status: "active" | "suspended"
      app_role: "admin" | "employer" | "locum"
      application_status:
        | "pending"
        | "shortlisted"
        | "accepted"
        | "declined"
        | "withdrawn"
      approval_status: "pending" | "approved" | "rejected"
      avatar_status: "none" | "pending" | "approved" | "rejected"
      country_code: "IE" | "UK"
      currency_code: "EUR" | "GBP"
      document_category:
        | "proof_of_address"
        | "photo_id"
        | "cv"
        | "garda_vetting"
        | "psi_certificate"
      document_status: "pending" | "approved" | "rejected" | "superseded"
      moderation_status: "visible" | "hidden"
      registration_body: "PSI" | "GPhC"
      report_reason:
        | "inaccurate"
        | "suspicious"
        | "inappropriate"
        | "duplicate"
        | "other"
      report_status: "open" | "reviewing" | "resolved" | "dismissed"
      shift_status: "draft" | "open" | "filled" | "cancelled"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      account_status: ["active", "suspended"],
      app_role: ["admin", "employer", "locum"],
      application_status: [
        "pending",
        "shortlisted",
        "accepted",
        "declined",
        "withdrawn",
      ],
      approval_status: ["pending", "approved", "rejected"],
      avatar_status: ["none", "pending", "approved", "rejected"],
      country_code: ["IE", "UK"],
      currency_code: ["EUR", "GBP"],
      document_category: [
        "proof_of_address",
        "photo_id",
        "cv",
        "garda_vetting",
        "psi_certificate",
      ],
      document_status: ["pending", "approved", "rejected", "superseded"],
      moderation_status: ["visible", "hidden"],
      registration_body: ["PSI", "GPhC"],
      report_reason: [
        "inaccurate",
        "suspicious",
        "inappropriate",
        "duplicate",
        "other",
      ],
      report_status: ["open", "reviewing", "resolved", "dismissed"],
      shift_status: ["draft", "open", "filled", "cancelled"],
    },
  },
} as const
