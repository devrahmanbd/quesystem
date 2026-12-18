// Hand-extended 2026-12-19 (control-plane Wave 4): platform_incidents(+notes).
// Wave 2: plan_versions,
// subscription_events, platform_promotions(+redemptions),
// platform_financial_ledger, support_ticket_notes, subscription
// price-snapshot columns and the Wave 2 RPCs. No types-generation
// script exists in the repo; regenerate from the database after
// the migrations are applied under a release approval.
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type AppRole =
  "super_admin" | "owner" | "staff" | "workspace_admin" | "content_editor" | "marketing_manager";
export type BookingStatus = "pending" | "confirmed" | "completed" | "cancelled" | "no_show";
export type SeoEntityType =
  | "landing"
  | "marketing_page"
  | "cms_post"
  | "tenant_home"
  | "tenant_page"
  | "service"
  | "event"
  | "location"
  | "blog_post";

export type Database = {
  __InternalSupabase: { PostgrestVersion: "14.5" };
  public: {
    Tables: {
      abuse_reports: {
        Row: {
          id: string;
          booking_id: string;
          tenant_id: string;
          reported_by_email: string;
          reported_by_role: string;
          reason: string;
          status: string;
          created_at: unknown /* timestamptz */;
        };
        Insert: {
          id?: string;
          booking_id: string;
          tenant_id: string;
          reported_by_email: string;
          reported_by_role?: string;
          reason?: string;
          status?: string;
          created_at?: unknown /* timestamptz */;
        };
        Update: {
          id?: string;
          booking_id?: string;
          tenant_id?: string;
          reported_by_email?: string;
          reported_by_role?: string;
          reason?: string;
          status?: string;
          created_at?: unknown /* timestamptz */;
        };
        Relationships: [];
      };
      analytics_events: {
        Row: {
          id: number;
          session_id: string;
          user_id: string | null;
          tenant_id: string | null;
          event_type: string;
          path: string | null;
          referrer: string | null;
          utm_source: string | null;
          utm_medium: string | null;
          utm_campaign: string | null;
          country: string | null;
          user_agent: string | null;
          props: Json;
          created_at: string;
        };
        Insert: {
          id?: number;
          session_id: string;
          user_id?: string | null;
          tenant_id?: string | null;
          event_type: string;
          path?: string | null;
          referrer?: string | null;
          utm_source?: string | null;
          utm_medium?: string | null;
          utm_campaign?: string | null;
          country?: string | null;
          user_agent?: string | null;
          props?: Json;
          created_at?: string;
        };
        Update: {
          id?: number;
          session_id?: string;
          user_id?: string | null;
          tenant_id?: string | null;
          event_type?: string;
          path?: string | null;
          referrer?: string | null;
          utm_source?: string | null;
          utm_medium?: string | null;
          utm_campaign?: string | null;
          country?: string | null;
          user_agent?: string | null;
          props?: Json;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "analytics_events_tenant_id_fkey";
            columns: ["tenant_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "analytics_events_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      api_key_abuse_log: {
        Row: {
          id: string;
          api_key_id: string;
          company_id: string;
          action: string;
          reason: string;
          expires_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          api_key_id: string;
          company_id: string;
          action: string;
          reason?: string;
          expires_at?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          api_key_id?: string;
          company_id?: string;
          action?: string;
          reason?: string;
          expires_at?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "api_key_abuse_log_api_key_id_fkey";
            columns: ["api_key_id"];
            isOneToOne: false;
            referencedRelation: "api_keys";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "api_key_abuse_log_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
      api_key_usage: {
        Row: {
          id: number;
          api_key_id: string;
          company_id: string;
          endpoint: string;
          method: string;
          status_code: number;
          request_id: string;
          created_at: string;
        };
        Insert: {
          id?: number;
          api_key_id: string;
          company_id: string;
          endpoint: string;
          method: string;
          status_code: number;
          request_id?: string;
          created_at?: string;
        };
        Update: {
          id?: number;
          api_key_id?: string;
          company_id?: string;
          endpoint?: string;
          method?: string;
          status_code?: number;
          request_id?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "api_key_usage_api_key_id_fkey";
            columns: ["api_key_id"];
            isOneToOne: false;
            referencedRelation: "api_keys";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "api_key_usage_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
      api_keys: {
        Row: {
          id: string;
          company_id: string;
          name: string;
          digest: string;
          scopes: string[];
          environment: string;
          status: string;
          created_at: string;
          last_used_at: string | null;
          last_used_endpoint: string | null;
          created_by: string | null;
        };
        Insert: {
          id?: string;
          company_id: string;
          name: string;
          digest: string;
          scopes?: string[];
          environment?: string;
          status?: string;
          created_at?: string;
          last_used_at?: string | null;
          last_used_endpoint?: string | null;
          created_by?: string | null;
        };
        Update: {
          id?: string;
          company_id?: string;
          name?: string;
          digest?: string;
          scopes?: string[];
          environment?: string;
          status?: string;
          created_at?: string;
          last_used_at?: string | null;
          last_used_endpoint?: string | null;
          created_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "api_keys_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "api_keys_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      appointees: {
        Row: {
          id: string;
          booking_id: string;
          name: string;
          phone_number_id: string | null;
          email: string | null;
          relation: string | null;
          confirmed: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          booking_id: string;
          name: string;
          phone_number_id?: string | null;
          email?: string | null;
          relation?: string | null;
          confirmed?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          booking_id?: string;
          name?: string;
          phone_number_id?: string | null;
          email?: string | null;
          relation?: string | null;
          confirmed?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "appointees_booking_id_fkey";
            columns: ["booking_id"];
            isOneToOne: false;
            referencedRelation: "bookings";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "appointees_phone_number_id_fkey";
            columns: ["phone_number_id"];
            isOneToOne: false;
            referencedRelation: "phone_numbers";
            referencedColumns: ["id"];
          },
        ];
      };
      audit_log: {
        Row: {
          id: string;
          actor_id: string | null;
          action: string;
          target_type: string | null;
          target_id: string | null;
          metadata: Json;
          created_at: string;
        };
        Insert: {
          id?: string;
          actor_id?: string | null;
          action: string;
          target_type?: string | null;
          target_id?: string | null;
          metadata?: Json;
          created_at?: string;
        };
        Update: {
          id?: string;
          actor_id?: string | null;
          action?: string;
          target_type?: string | null;
          target_id?: string | null;
          metadata?: Json;
          created_at?: string;
        };
        Relationships: [];
      };
      backup_runs: {
        Row: {
          id: string;
          stamp: string;
          status: string;
          bytes: number;
          sha256: string;
          object_key: string | null;
          destinations: Json;
          error_message: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          stamp: string;
          status: string;
          bytes?: number;
          sha256: string;
          object_key?: string | null;
          destinations?: Json;
          error_message?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          stamp?: string;
          status?: string;
          bytes?: number;
          sha256?: string;
          object_key?: string | null;
          destinations?: Json;
          error_message?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      booking_cancellation_delivery_controls: {
        Row: {
          singleton: boolean;
          delivery_enabled: boolean;
        };
        Insert: {
          singleton?: boolean;
          delivery_enabled?: boolean;
        };
        Update: {
          singleton?: boolean;
          delivery_enabled?: boolean;
        };
        Relationships: [];
      };
      booking_cancellation_work: {
        Row: {
          id: string;
          booking_id: string;
          company_id: string;
          lifecycle_event_id: string;
          operation_id: string;
          requested_by: string;
          cancellation_reason: string;
          status: string;
          skip_reason: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          booking_id: string;
          company_id: string;
          lifecycle_event_id: string;
          operation_id: string;
          requested_by: string;
          cancellation_reason: string;
          status: string;
          skip_reason?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          booking_id?: string;
          company_id?: string;
          lifecycle_event_id?: string;
          operation_id?: string;
          requested_by?: string;
          cancellation_reason?: string;
          status?: string;
          skip_reason?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "booking_cancellation_work_booking_id_fkey";
            columns: ["booking_id"];
            isOneToOne: false;
            referencedRelation: "bookings";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "booking_cancellation_work_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "booking_cancellation_work_lifecycle_event_id_fkey";
            columns: ["lifecycle_event_id"];
            isOneToOne: true;
            referencedRelation: "booking_lifecycle_events";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "booking_cancellation_work_requested_by_fkey";
            columns: ["requested_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      booking_communication_intent_events: {
        Row: {
          id: string;
          intent_id: string;
          company_id: string;
          action: string;
          previous_status: string | null;
          next_status: string;
          source_booking_operation_version: number;
          provenance: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          intent_id: string;
          company_id: string;
          action: string;
          previous_status?: string | null;
          next_status: string;
          source_booking_operation_version: number;
          provenance: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          intent_id?: string;
          company_id?: string;
          action?: string;
          previous_status?: string | null;
          next_status?: string;
          source_booking_operation_version?: number;
          provenance?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "booking_communication_intent_events_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "booking_communication_intent_events_intent_id_fkey";
            columns: ["intent_id"];
            isOneToOne: false;
            referencedRelation: "booking_communication_intents";
            referencedColumns: ["id"];
          },
        ];
      };
      booking_communication_intents: {
        Row: {
          id: string;
          company_id: string;
          booking_id: string;
          lifecycle_kind: string;
          booking_operation_version: number;
          recipient_class: string;
          status: string;
          reason_code: string;
          provenance: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          booking_id: string;
          lifecycle_kind: string;
          booking_operation_version: number;
          recipient_class?: string;
          status?: string;
          reason_code?: string;
          provenance?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          company_id?: string;
          booking_id?: string;
          lifecycle_kind?: string;
          booking_operation_version?: number;
          recipient_class?: string;
          status?: string;
          reason_code?: string;
          provenance?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "booking_communication_intents_booking_id_fkey";
            columns: ["booking_id"];
            isOneToOne: false;
            referencedRelation: "bookings";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "booking_communication_intents_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
      booking_embed_lifecycle_events: {
        Row: {
          id: string;
          publication_id: string;
          company_id: string;
          actor_id: string;
          action: string;
          previous_status: string | null;
          next_status: string;
          previous_version: number;
          next_version: number;
          operation_id: string;
          payload: Json;
          created_at: string;
        };
        Insert: {
          id?: string;
          publication_id: string;
          company_id: string;
          actor_id: string;
          action: string;
          previous_status?: string | null;
          next_status: string;
          previous_version: number;
          next_version: number;
          operation_id: string;
          payload?: Json;
          created_at?: string;
        };
        Update: {
          id?: string;
          publication_id?: string;
          company_id?: string;
          actor_id?: string;
          action?: string;
          previous_status?: string | null;
          next_status?: string;
          previous_version?: number;
          next_version?: number;
          operation_id?: string;
          payload?: Json;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "booking_embed_lifecycle_events_actor_id_fkey";
            columns: ["actor_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "booking_embed_lifecycle_events_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "booking_embed_lifecycle_events_publication_id_fkey";
            columns: ["publication_id"];
            isOneToOne: false;
            referencedRelation: "booking_embed_publications";
            referencedColumns: ["id"];
          },
        ];
      };
      booking_embed_publication_origins: {
        Row: {
          id: string;
          publication_id: string;
          origin: string;
          created_by: string;
          created_at: string;
          retired_at: string | null;
          retired_by: string | null;
        };
        Insert: {
          id?: string;
          publication_id: string;
          origin: string;
          created_by: string;
          created_at?: string;
          retired_at?: string | null;
          retired_by?: string | null;
        };
        Update: {
          id?: string;
          publication_id?: string;
          origin?: string;
          created_by?: string;
          created_at?: string;
          retired_at?: string | null;
          retired_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "booking_embed_publication_origins_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "booking_embed_publication_origins_publication_id_fkey";
            columns: ["publication_id"];
            isOneToOne: false;
            referencedRelation: "booking_embed_publications";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "booking_embed_publication_origins_retired_by_fkey";
            columns: ["retired_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      booking_embed_publications: {
        Row: {
          id: string;
          company_id: string;
          booking_slug: string;
          status: string;
          operation_version: number;
          created_by: string;
          created_at: string;
          revoked_at: string | null;
          revoked_by: string | null;
          revoke_reason: string | null;
        };
        Insert: {
          id?: string;
          company_id: string;
          booking_slug: string;
          status?: string;
          operation_version?: number;
          created_by: string;
          created_at?: string;
          revoked_at?: string | null;
          revoked_by?: string | null;
          revoke_reason?: string | null;
        };
        Update: {
          id?: string;
          company_id?: string;
          booking_slug?: string;
          status?: string;
          operation_version?: number;
          created_by?: string;
          created_at?: string;
          revoked_at?: string | null;
          revoked_by?: string | null;
          revoke_reason?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "booking_embed_publications_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "booking_embed_publications_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "booking_embed_publications_revoked_by_fkey";
            columns: ["revoked_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      booking_lifecycle_events: {
        Row: {
          id: string;
          booking_id: string;
          company_id: string;
          actor_id: string;
          operation_id: string;
          previous_status: Database["public"]["Enums"]["booking_status"];
          next_status: Database["public"]["Enums"]["booking_status"];
          previous_version: number;
          next_version: number;
          created_at: string;
          operation_payload: string | null;
        };
        Insert: {
          id?: string;
          booking_id: string;
          company_id: string;
          actor_id: string;
          operation_id: string;
          previous_status: Database["public"]["Enums"]["booking_status"];
          next_status: Database["public"]["Enums"]["booking_status"];
          previous_version: number;
          next_version: number;
          created_at?: string;
          operation_payload?: string | null;
        };
        Update: {
          id?: string;
          booking_id?: string;
          company_id?: string;
          actor_id?: string;
          operation_id?: string;
          previous_status?: Database["public"]["Enums"]["booking_status"];
          next_status?: Database["public"]["Enums"]["booking_status"];
          previous_version?: number;
          next_version?: number;
          created_at?: string;
          operation_payload?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "booking_lifecycle_events_actor_id_fkey";
            columns: ["actor_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "booking_lifecycle_events_booking_id_fkey";
            columns: ["booking_id"];
            isOneToOne: false;
            referencedRelation: "bookings";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "booking_lifecycle_events_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
      bookings: {
        Row: {
          id: string;
          company_id: string;
          service_id: string | null;
          staff_id: string | null;
          customer_name: string;
          customer_email: string | null;
          customer_phone: string | null;
          notes: string | null;
          scheduled_at: string;
          status: Database["public"]["Enums"]["booking_status"];
          created_at: string;
          updated_at: string;
          party_size: number;
          cancelled_at: string | null;
          cancel_reason: string | null;
          total_cents: number;
          deposit_cents: number;
          discount_cents: number;
          coupon_code: string | null;
          stripe_session_id: string | null;
          stripe_payment_intent: string | null;
          payment_status: string;
          paid_at: string | null;
          google_event_id: string | null;
          google_calendar_id: string | null;
          location_id: string | null;
          recurrence_parent_id: string | null;
          recurrence_index: number | null;
          management_token: string;
          assigned_staff_ids: string[];
          question_answers: Json;
          meeting_provider: string | null;
          meeting_url: string | null;
          meeting_id: string | null;
          customer_account_id: string | null;
          operation_version: number;
          confirm_deadline: string | null;
          idempotency_key: string | null;
        };
        Insert: {
          id?: string;
          company_id: string;
          service_id?: string | null;
          staff_id?: string | null;
          customer_name: string;
          customer_email?: string | null;
          customer_phone?: string | null;
          notes?: string | null;
          scheduled_at: string;
          status?: Database["public"]["Enums"]["booking_status"];
          created_at?: string;
          updated_at?: string;
          party_size?: number;
          cancelled_at?: string | null;
          cancel_reason?: string | null;
          total_cents?: number;
          deposit_cents?: number;
          discount_cents?: number;
          coupon_code?: string | null;
          stripe_session_id?: string | null;
          stripe_payment_intent?: string | null;
          payment_status?: string;
          paid_at?: string | null;
          google_event_id?: string | null;
          google_calendar_id?: string | null;
          location_id?: string | null;
          recurrence_parent_id?: string | null;
          recurrence_index?: number | null;
          management_token?: string;
          assigned_staff_ids?: string[];
          question_answers?: Json;
          meeting_provider?: string | null;
          meeting_url?: string | null;
          meeting_id?: string | null;
          customer_account_id?: string | null;
          operation_version?: number;
          confirm_deadline?: string | null;
          idempotency_key?: string | null;
        };
        Update: {
          id?: string;
          company_id?: string;
          service_id?: string | null;
          staff_id?: string | null;
          customer_name?: string;
          customer_email?: string | null;
          customer_phone?: string | null;
          notes?: string | null;
          scheduled_at?: string;
          status?: Database["public"]["Enums"]["booking_status"];
          created_at?: string;
          updated_at?: string;
          party_size?: number;
          cancelled_at?: string | null;
          cancel_reason?: string | null;
          total_cents?: number;
          deposit_cents?: number;
          discount_cents?: number;
          coupon_code?: string | null;
          stripe_session_id?: string | null;
          stripe_payment_intent?: string | null;
          payment_status?: string;
          paid_at?: string | null;
          google_event_id?: string | null;
          google_calendar_id?: string | null;
          location_id?: string | null;
          recurrence_parent_id?: string | null;
          recurrence_index?: number | null;
          management_token?: string;
          assigned_staff_ids?: string[];
          question_answers?: Json;
          meeting_provider?: string | null;
          meeting_url?: string | null;
          meeting_id?: string | null;
          customer_account_id?: string | null;
          operation_version?: number;
          confirm_deadline?: string | null;
          idempotency_key?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "bookings_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "bookings_customer_account_id_fkey";
            columns: ["customer_account_id"];
            isOneToOne: false;
            referencedRelation: "customer_accounts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "bookings_location_id_fkey";
            columns: ["location_id"];
            isOneToOne: false;
            referencedRelation: "locations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "bookings_recurrence_parent_id_fkey";
            columns: ["recurrence_parent_id"];
            isOneToOne: false;
            referencedRelation: "bookings";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "bookings_service_id_fkey";
            columns: ["service_id"];
            isOneToOne: false;
            referencedRelation: "services";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "bookings_staff_id_fkey";
            columns: ["staff_id"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
        ];
      };
      builder_documents: {
        Row: {
          id: string;
          owner_id: string;
          company_id: string | null;
          site_id: string | null;
          kind: string;
          name: string;
          slug: string | null;
          status: string;
          current_version_id: string | null;
          published_version_id: string | null;
          thumbnail_url: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          owner_id: string;
          company_id?: string | null;
          site_id?: string | null;
          kind: string;
          name: string;
          slug?: string | null;
          status?: string;
          current_version_id?: string | null;
          published_version_id?: string | null;
          thumbnail_url?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          owner_id?: string;
          company_id?: string | null;
          site_id?: string | null;
          kind?: string;
          name?: string;
          slug?: string | null;
          status?: string;
          current_version_id?: string | null;
          published_version_id?: string | null;
          thumbnail_url?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "builder_documents_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "builder_documents_current_version_fk";
            columns: ["current_version_id"];
            isOneToOne: false;
            referencedRelation: "builder_versions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "builder_documents_owner_id_fkey";
            columns: ["owner_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "builder_documents_published_version_fk";
            columns: ["published_version_id"];
            isOneToOne: false;
            referencedRelation: "builder_versions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "builder_documents_site_id_fkey";
            columns: ["site_id"];
            isOneToOne: false;
            referencedRelation: "builder_sites";
            referencedColumns: ["id"];
          },
        ];
      };
      builder_sites: {
        Row: {
          id: string;
          owner_id: string;
          company_id: string | null;
          slug: string;
          name: string;
          theme: Json;
          nav: Json;
          footer: Json;
          home_document_id: string | null;
          is_published: boolean;
          created_at: string;
          updated_at: string;
          theme_synced_from_company_at: string | null;
        };
        Insert: {
          id?: string;
          owner_id: string;
          company_id?: string | null;
          slug: string;
          name: string;
          theme?: Json;
          nav?: Json;
          footer?: Json;
          home_document_id?: string | null;
          is_published?: boolean;
          created_at?: string;
          updated_at?: string;
          theme_synced_from_company_at?: string | null;
        };
        Update: {
          id?: string;
          owner_id?: string;
          company_id?: string | null;
          slug?: string;
          name?: string;
          theme?: Json;
          nav?: Json;
          footer?: Json;
          home_document_id?: string | null;
          is_published?: boolean;
          created_at?: string;
          updated_at?: string;
          theme_synced_from_company_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "builder_sites_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "builder_sites_home_doc_fk";
            columns: ["home_document_id"];
            isOneToOne: false;
            referencedRelation: "builder_documents";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "builder_sites_owner_id_fkey";
            columns: ["owner_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      builder_templates: {
        Row: {
          id: string;
          owner_id: string | null;
          name: string;
          kind: string;
          category: string | null;
          tree: Json;
          thumbnail_url: string | null;
          is_system: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          owner_id?: string | null;
          name: string;
          kind: string;
          category?: string | null;
          tree: Json;
          thumbnail_url?: string | null;
          is_system?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          owner_id?: string | null;
          name?: string;
          kind?: string;
          category?: string | null;
          tree?: Json;
          thumbnail_url?: string | null;
          is_system?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "builder_templates_owner_id_fkey";
            columns: ["owner_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      builder_versions: {
        Row: {
          id: string;
          document_id: string;
          version_number: number;
          tree: Json;
          label: string | null;
          kind: string;
          created_by: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          document_id: string;
          version_number: number;
          tree?: Json;
          label?: string | null;
          kind?: string;
          created_by?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          document_id?: string;
          version_number?: number;
          tree?: Json;
          label?: string | null;
          kind?: string;
          created_by?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "builder_versions_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "builder_versions_document_id_fkey";
            columns: ["document_id"];
            isOneToOne: false;
            referencedRelation: "builder_documents";
            referencedColumns: ["id"];
          },
        ];
      };
      callback_requests: {
        Row: {
          id: string;
          company_id: string;
          session_id: string | null;
          customer_name: string;
          phone_e164: string;
          preferred_window: string | null;
          reason: string | null;
          status: "pending" | "completed" | "cancelled";
          created_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          session_id?: string | null;
          customer_name: string;
          phone_e164: string;
          preferred_window?: string | null;
          reason?: string | null;
          status?: "pending" | "completed" | "cancelled";
          created_at?: string;
        };
        Update: {
          id?: string;
          company_id?: string;
          session_id?: string | null;
          customer_name?: string;
          phone_e164?: string;
          preferred_window?: string | null;
          reason?: string | null;
          status?: "pending" | "completed" | "cancelled";
          created_at?: string;
        };
        Relationships: [];
      };
      carding_velocity_config: {
        Row: {
          id: string;
          company_id: string;
          max_attempts_per_ip_24h: number;
          max_small_value_per_hour: number;
          low_value_threshold_cents: number;
          max_emails_per_ip_24h: number;
          captcha_after_first_attempt: boolean;
          captcha_window_sec: number;
          auto_refund_carding_blocked: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          max_attempts_per_ip_24h?: number;
          max_small_value_per_hour?: number;
          low_value_threshold_cents?: number;
          max_emails_per_ip_24h?: number;
          captcha_after_first_attempt?: boolean;
          captcha_window_sec?: number;
          auto_refund_carding_blocked?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          company_id?: string;
          max_attempts_per_ip_24h?: number;
          max_small_value_per_hour?: number;
          low_value_threshold_cents?: number;
          max_emails_per_ip_24h?: number;
          captcha_after_first_attempt?: boolean;
          captcha_window_sec?: number;
          auto_refund_carding_blocked?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "carding_velocity_config_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: true;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
      categories: {
        Row: {
          id: string;
          company_id: string;
          name: string;
          slug: string;
          description: string | null;
          parent_id: string | null;
          is_default: unknown /* bool */;
          created_by: string | null;
          created_at: unknown /* timestamptz */;
          updated_at: unknown /* timestamptz */;
        };
        Insert: {
          id?: string;
          company_id: string;
          name: string;
          slug: string;
          description?: string | null;
          parent_id?: string | null;
          is_default?: unknown /* bool */;
          created_by?: string | null;
          created_at?: unknown /* timestamptz */;
          updated_at?: unknown /* timestamptz */;
        };
        Update: {
          id?: string;
          company_id?: string;
          name?: string;
          slug?: string;
          description?: string | null;
          parent_id?: string | null;
          is_default?: unknown /* bool */;
          created_by?: string | null;
          created_at?: unknown /* timestamptz */;
          updated_at?: unknown /* timestamptz */;
        };
        Relationships: [];
      };
      checkout_sessions: {
        Row: {
          id: string;
          session_id: string;
          tenant_id: string;
          service_id: string | null;
          step: string;
          last_path: string | null;
          customer_email: string | null;
          amount_cents: number | null;
          abandoned_at: string | null;
          completed_at: string | null;
          booking_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          session_id: string;
          tenant_id: string;
          service_id?: string | null;
          step?: string;
          last_path?: string | null;
          customer_email?: string | null;
          amount_cents?: number | null;
          abandoned_at?: string | null;
          completed_at?: string | null;
          booking_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          session_id?: string;
          tenant_id?: string;
          service_id?: string | null;
          step?: string;
          last_path?: string | null;
          customer_email?: string | null;
          amount_cents?: number | null;
          abandoned_at?: string | null;
          completed_at?: string | null;
          booking_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "checkout_sessions_booking_id_fkey";
            columns: ["booking_id"];
            isOneToOne: false;
            referencedRelation: "bookings";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "checkout_sessions_service_id_fkey";
            columns: ["service_id"];
            isOneToOne: false;
            referencedRelation: "services";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "checkout_sessions_tenant_id_fkey";
            columns: ["tenant_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
      cms_operation_events: {
        Row: {
          id: string;
          operation_id: string;
          command: string;
          post_id: string | null;
          actor_id: string | null;
          result: Json;
          created_at: string;
        };
        Insert: {
          id?: string;
          operation_id: string;
          command: string;
          post_id?: string | null;
          actor_id?: string | null;
          result?: Json;
          created_at?: string;
        };
        Update: {
          id?: string;
          operation_id?: string;
          command?: string;
          post_id?: string | null;
          actor_id?: string | null;
          result?: Json;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "cms_operation_events_actor_id_fkey";
            columns: ["actor_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      cms_post_versions: {
        Row: {
          id: string;
          post_id: string;
          version_number: number;
          snapshot: Json;
          change_note: string | null;
          created_by: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          post_id: string;
          version_number: number;
          snapshot: Json;
          change_note?: string | null;
          created_by?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          post_id?: string;
          version_number?: number;
          snapshot?: Json;
          change_note?: string | null;
          created_by?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "cms_post_versions_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "cms_post_versions_post_id_fkey";
            columns: ["post_id"];
            isOneToOne: false;
            referencedRelation: "cms_posts";
            referencedColumns: ["id"];
          },
        ];
      };
      cms_posts: {
        Row: {
          id: string;
          kind: Database["public"]["Enums"]["cms_kind"];
          slug: string;
          title: string;
          excerpt: string | null;
          body_md: string;
          cover_url: string | null;
          seo_title: string | null;
          seo_description: string | null;
          published: boolean;
          published_at: string | null;
          author_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          kind: Database["public"]["Enums"]["cms_kind"];
          slug: string;
          title: string;
          excerpt?: string | null;
          body_md?: string;
          cover_url?: string | null;
          seo_title?: string | null;
          seo_description?: string | null;
          published?: boolean;
          published_at?: string | null;
          author_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          kind?: Database["public"]["Enums"]["cms_kind"];
          slug?: string;
          title?: string;
          excerpt?: string | null;
          body_md?: string;
          cover_url?: string | null;
          seo_title?: string | null;
          seo_description?: string | null;
          published?: boolean;
          published_at?: string | null;
          author_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "cms_posts_author_id_fkey";
            columns: ["author_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      cms_regen_jobs: {
        Row: {
          id: string;
          trigger: string;
          post_id: string | null;
          status: string;
          error: string | null;
          detail: Json;
          started_at: string | null;
          completed_at: string | null;
          created_by: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          trigger: string;
          post_id?: string | null;
          status?: string;
          error?: string | null;
          detail?: Json;
          started_at?: string | null;
          completed_at?: string | null;
          created_by?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          trigger?: string;
          post_id?: string | null;
          status?: string;
          error?: string | null;
          detail?: Json;
          started_at?: string | null;
          completed_at?: string | null;
          created_by?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "cms_regen_jobs_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      companies: {
        Row: {
          id: string;
          owner_id: string;
          slug: string;
          name: string;
          tagline: string | null;
          description: string | null;
          logo_url: string | null;
          hero_image_url: string | null;
          accent_color: string | null;
          phone: string | null;
          email: string | null;
          address: string | null;
          is_published: boolean;
          created_at: string;
          updated_at: string;
          timezone: string;
          secondary_color: string | null;
          font_heading: string | null;
          font_body: string | null;
          custom_css: string | null;
          custom_domain: string | null;
          template_key: string;
          notify_email_enabled: boolean;
          notify_sms_enabled: boolean;
          notify_whatsapp_enabled: boolean;
          notify_from_email: string | null;
          notify_from_name: string | null;
          reminder_hours_before: number;
          default_currency: string;
          is_suspended: boolean;
          suspended_at: string | null;
          suspended_reason: string | null;
          payments_enabled: boolean;
          kyc_status: string;
          default_payment_provider: string | null;
          quota_locked_at: string | null;
          custom_domain_verify_token: string | null;
          custom_domain_verified_at: string | null;
          custom_domain_status: string;
          custom_domain_last_checked_at: string | null;
          custom_domain_check_attempts: number;
          reminder_sms_enabled: boolean;
          reminder_employee_enabled: boolean;
          reminder_appointee_enabled: boolean;
          telephony_enabled: boolean;
          confirm_deadline_hours: number | null;
          waitlist_hold_minutes: number | null;
        };
        Insert: {
          id?: string;
          owner_id: string;
          slug: string;
          name: string;
          tagline?: string | null;
          description?: string | null;
          logo_url?: string | null;
          hero_image_url?: string | null;
          accent_color?: string | null;
          phone?: string | null;
          email?: string | null;
          address?: string | null;
          is_published?: boolean;
          created_at?: string;
          updated_at?: string;
          timezone?: string;
          secondary_color?: string | null;
          font_heading?: string | null;
          font_body?: string | null;
          custom_css?: string | null;
          custom_domain?: string | null;
          template_key?: string;
          notify_email_enabled?: boolean;
          notify_sms_enabled?: boolean;
          notify_whatsapp_enabled?: boolean;
          notify_from_email?: string | null;
          notify_from_name?: string | null;
          reminder_hours_before?: number;
          default_currency?: string;
          is_suspended?: boolean;
          suspended_at?: string | null;
          suspended_reason?: string | null;
          payments_enabled?: boolean;
          kyc_status?: string;
          default_payment_provider?: string | null;
          quota_locked_at?: string | null;
          custom_domain_verify_token?: string | null;
          custom_domain_verified_at?: string | null;
          custom_domain_status?: string;
          custom_domain_last_checked_at?: string | null;
          custom_domain_check_attempts?: number;
          reminder_sms_enabled?: boolean;
          reminder_employee_enabled?: boolean;
          reminder_appointee_enabled?: boolean;
          telephony_enabled?: boolean;
          confirm_deadline_hours?: number | null;
          waitlist_hold_minutes?: number | null;
        };
        Update: {
          id?: string;
          owner_id?: string;
          slug?: string;
          name?: string;
          tagline?: string | null;
          description?: string | null;
          logo_url?: string | null;
          hero_image_url?: string | null;
          accent_color?: string | null;
          phone?: string | null;
          email?: string | null;
          address?: string | null;
          is_published?: boolean;
          created_at?: string;
          updated_at?: string;
          timezone?: string;
          secondary_color?: string | null;
          font_heading?: string | null;
          font_body?: string | null;
          custom_css?: string | null;
          custom_domain?: string | null;
          template_key?: string;
          notify_email_enabled?: boolean;
          notify_sms_enabled?: boolean;
          notify_whatsapp_enabled?: boolean;
          notify_from_email?: string | null;
          notify_from_name?: string | null;
          reminder_hours_before?: number;
          default_currency?: string;
          is_suspended?: boolean;
          suspended_at?: string | null;
          suspended_reason?: string | null;
          payments_enabled?: boolean;
          kyc_status?: string;
          default_payment_provider?: string | null;
          quota_locked_at?: string | null;
          custom_domain_verify_token?: string | null;
          custom_domain_verified_at?: string | null;
          custom_domain_status?: string;
          custom_domain_last_checked_at?: string | null;
          custom_domain_check_attempts?: number;
          reminder_sms_enabled?: boolean;
          reminder_employee_enabled?: boolean;
          reminder_appointee_enabled?: boolean;
          telephony_enabled?: boolean;
          confirm_deadline_hours?: number | null;
          waitlist_hold_minutes?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "companies_owner_id_fkey";
            columns: ["owner_id"];
            isOneToOne: true;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      company_business_hours: {
        Row: {
          id: string;
          company_id: string;
          weekday: number;
          start_time: string;
          end_time: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          weekday: number;
          start_time: string;
          end_time: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          company_id?: string;
          weekday?: number;
          start_time?: string;
          end_time?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "company_business_hours_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
      company_holidays: {
        Row: {
          id: string;
          company_id: string;
          holiday_date: string;
          label: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          holiday_date: string;
          label?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          company_id?: string;
          holiday_date?: string;
          label?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "company_holidays_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
      company_knowledge_base: {
        Row: {
          id: string;
          company_id: string;
          title: string;
          content: string;
          category: string;
          embedding: Json | null;
          is_published: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          title: string;
          content: string;
          category?: string;
          embedding?: Json | null;
          is_published?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          company_id?: string;
          title?: string;
          content?: string;
          category?: string;
          embedding?: Json | null;
          is_published?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      company_member_role_history: {
        Row: {
          id: string;
          company_id: string;
          user_id: string;
          role: Database["public"]["Enums"]["app_role"];
          action: string;
          previous_role: Database["public"]["Enums"]["app_role"] | null;
          actor_id: string | null;
          reason: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          user_id: string;
          role: Database["public"]["Enums"]["app_role"];
          action: string;
          previous_role?: Database["public"]["Enums"]["app_role"] | null;
          actor_id?: string | null;
          reason?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          company_id?: string;
          user_id?: string;
          role?: Database["public"]["Enums"]["app_role"];
          action?: string;
          previous_role?: Database["public"]["Enums"]["app_role"] | null;
          actor_id?: string | null;
          reason?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "company_member_role_history_actor_id_fkey";
            columns: ["actor_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "company_member_role_history_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "company_member_role_history_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      company_members: {
        Row: {
          id: string;
          company_id: string;
          user_id: string;
          role: Database["public"]["Enums"]["app_role"];
          created_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          user_id: string;
          role?: Database["public"]["Enums"]["app_role"];
          created_at?: string;
        };
        Update: {
          id?: string;
          company_id?: string;
          user_id?: string;
          role?: Database["public"]["Enums"]["app_role"];
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "company_members_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "company_members_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      company_schedule_versions: {
        Row: {
          company_id: string;
          version: number;
          updated_at: string;
        };
        Insert: {
          company_id: string;
          version?: number;
          updated_at?: string;
        };
        Update: {
          company_id?: string;
          version?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "company_schedule_versions_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: true;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
      company_secrets: {
        Row: {
          company_id: string;
          resend_api_key: string | null;
          twilio_account_sid: string | null;
          twilio_auth_token: string | null;
          twilio_from_number: string | null;
          ultramsg_instance_id: string | null;
          ultramsg_token: string | null;
          stripe_secret_key: string | null;
          stripe_webhook_secret: string | null;
          created_at: string;
          updated_at: string;
          encrypted_resend_api_key: string | null;
          encrypted_twilio_auth_token: string | null;
          encrypted_ultramsg_token: string | null;
          encrypted_stripe_secret_key: string | null;
          encrypted_stripe_webhook_secret: string | null;
        };
        Insert: {
          company_id: string;
          resend_api_key?: string | null;
          twilio_account_sid?: string | null;
          twilio_auth_token?: string | null;
          twilio_from_number?: string | null;
          ultramsg_instance_id?: string | null;
          ultramsg_token?: string | null;
          stripe_secret_key?: string | null;
          stripe_webhook_secret?: string | null;
          created_at?: string;
          updated_at?: string;
          encrypted_resend_api_key?: string | null;
          encrypted_twilio_auth_token?: string | null;
          encrypted_ultramsg_token?: string | null;
          encrypted_stripe_secret_key?: string | null;
          encrypted_stripe_webhook_secret?: string | null;
        };
        Update: {
          company_id?: string;
          resend_api_key?: string | null;
          twilio_account_sid?: string | null;
          twilio_auth_token?: string | null;
          twilio_from_number?: string | null;
          ultramsg_instance_id?: string | null;
          ultramsg_token?: string | null;
          stripe_secret_key?: string | null;
          stripe_webhook_secret?: string | null;
          created_at?: string;
          updated_at?: string;
          encrypted_resend_api_key?: string | null;
          encrypted_twilio_auth_token?: string | null;
          encrypted_ultramsg_token?: string | null;
          encrypted_stripe_secret_key?: string | null;
          encrypted_stripe_webhook_secret?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "company_secrets_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: true;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
      content_settings: {
        Row: {
          id: string;
          company_id: string;
          site_title: string | null;
          tagline: string | null;
          logo_media_id: string | null;
          favicon_media_id: string | null;
          timezone: string;
          permalink_structure: string;
          home_page_id: string | null;
          blog_index_id: string | null;
          social: Json;
          updated_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          site_title?: string | null;
          tagline?: string | null;
          logo_media_id?: string | null;
          favicon_media_id?: string | null;
          timezone?: string;
          permalink_structure?: string;
          home_page_id?: string | null;
          blog_index_id?: string | null;
          social?: Json;
          updated_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          company_id?: string;
          site_title?: string | null;
          tagline?: string | null;
          logo_media_id?: string | null;
          favicon_media_id?: string | null;
          timezone?: string;
          permalink_structure?: string;
          home_page_id?: string | null;
          blog_index_id?: string | null;
          social?: Json;
          updated_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "content_settings_blog_index_id_fkey";
            columns: ["blog_index_id"];
            isOneToOne: false;
            referencedRelation: "pages";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "content_settings_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: true;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "content_settings_favicon_media_id_fkey";
            columns: ["favicon_media_id"];
            isOneToOne: false;
            referencedRelation: "media_assets";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "content_settings_home_page_id_fkey";
            columns: ["home_page_id"];
            isOneToOne: false;
            referencedRelation: "pages";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "content_settings_logo_media_id_fkey";
            columns: ["logo_media_id"];
            isOneToOne: false;
            referencedRelation: "media_assets";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "content_settings_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      conversation_messages: {
        Row: {
          id: string;
          session_id: string | null;
          company_id: string | null;
          role: string;
          sender_id: string | null;
          content: string;
          tool_name: string | null;
          tool_call_id: string | null;
          tool_args: Json | null;
          tool_result: Json | null;
          tokens_used: number | null;
          latency_ms: number | null;
          reward_score: number | null;
          is_pseudonymized: boolean;
          created_at: string;
          is_immortalized: boolean;
        };
        Insert: {
          id?: string;
          session_id?: string | null;
          company_id?: string | null;
          role: string;
          sender_id?: string | null;
          content?: string;
          tool_name?: string | null;
          tool_call_id?: string | null;
          tool_args?: Json | null;
          tool_result?: Json | null;
          tokens_used?: number | null;
          latency_ms?: number | null;
          reward_score?: number | null;
          is_pseudonymized?: boolean;
          created_at?: string;
          is_immortalized?: boolean;
        };
        Update: {
          id?: string;
          session_id?: string | null;
          company_id?: string | null;
          role?: string;
          sender_id?: string | null;
          content?: string;
          tool_name?: string | null;
          tool_call_id?: string | null;
          tool_args?: Json | null;
          tool_result?: Json | null;
          tokens_used?: number | null;
          latency_ms?: number | null;
          reward_score?: number | null;
          is_pseudonymized?: boolean;
          created_at?: string;
          is_immortalized?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: "conversation_messages_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "conversation_messages_sender_id_fkey";
            columns: ["sender_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "conversation_messages_session_id_fkey";
            columns: ["session_id"];
            isOneToOne: false;
            referencedRelation: "conversation_sessions";
            referencedColumns: ["id"];
          },
        ];
      };
      conversation_sessions: {
        Row: {
          id: string;
          company_id: string | null;
          visitor_persona_id: string | null;
          customer_id: string | null;
          channel: string;
          status: string;
          priority: string;
          agent_paused: boolean;
          takeover_by: string | null;
          internal_notes: string | null;
          unread_staff_messages: number;
          last_message_at: string;
          turn_count: number;
          sentiment_score: number | null;
          satisfaction_rating: number | null;
          resolution_outcome: string | null;
          created_at: string;
          updated_at: string;
          is_immortalized: boolean;
        };
        Insert: {
          id?: string;
          company_id?: string | null;
          visitor_persona_id?: string | null;
          customer_id?: string | null;
          channel?: string;
          status?: string;
          priority?: string;
          agent_paused?: boolean;
          takeover_by?: string | null;
          internal_notes?: string | null;
          unread_staff_messages?: number;
          last_message_at?: string;
          turn_count?: number;
          sentiment_score?: number | null;
          satisfaction_rating?: number | null;
          resolution_outcome?: string | null;
          created_at?: string;
          updated_at?: string;
          is_immortalized?: boolean;
        };
        Update: {
          id?: string;
          company_id?: string | null;
          visitor_persona_id?: string | null;
          customer_id?: string | null;
          channel?: string;
          status?: string;
          priority?: string;
          agent_paused?: boolean;
          takeover_by?: string | null;
          internal_notes?: string | null;
          unread_staff_messages?: number;
          last_message_at?: string;
          turn_count?: number;
          sentiment_score?: number | null;
          satisfaction_rating?: number | null;
          resolution_outcome?: string | null;
          created_at?: string;
          updated_at?: string;
          is_immortalized?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: "conversation_sessions_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "conversation_sessions_customer_id_fkey";
            columns: ["customer_id"];
            isOneToOne: false;
            referencedRelation: "customer_accounts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "conversation_sessions_takeover_by_fkey";
            columns: ["takeover_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "conversation_sessions_visitor_persona_id_fkey";
            columns: ["visitor_persona_id"];
            isOneToOne: false;
            referencedRelation: "visitor_personas";
            referencedColumns: ["id"];
          },
        ];
      };
      coupons: {
        Row: {
          id: string;
          company_id: string;
          code: string;
          discount_type: string;
          discount_value: number;
          max_uses: number | null;
          used_count: number;
          expires_at: string | null;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          code: string;
          discount_type?: string;
          discount_value: number;
          max_uses?: number | null;
          used_count?: number;
          expires_at?: string | null;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          company_id?: string;
          code?: string;
          discount_type?: string;
          discount_value?: number;
          max_uses?: number | null;
          used_count?: number;
          expires_at?: string | null;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "coupons_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
      custom_role_permissions: {
        Row: {
          custom_role_id: string;
          permission_key: string;
        };
        Insert: {
          custom_role_id: string;
          permission_key: string;
        };
        Update: {
          custom_role_id?: string;
          permission_key?: string;
        };
        Relationships: [
          {
            foreignKeyName: "custom_role_permissions_custom_role_id_fkey";
            columns: ["custom_role_id"];
            isOneToOne: false;
            referencedRelation: "custom_roles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "custom_role_permissions_permission_key_fkey";
            columns: ["permission_key"];
            isOneToOne: false;
            referencedRelation: "permissions";
            referencedColumns: ["key"];
          },
        ];
      };
      custom_roles: {
        Row: {
          id: string;
          company_id: string;
          name: string;
          description: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          name: string;
          description?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          company_id?: string;
          name?: string;
          description?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "custom_roles_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "custom_roles_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      customer_accounts: {
        Row: {
          id: string;
          user_id: string;
          company_id: string;
          email: string;
          display_name: string | null;
          phone: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          company_id: string;
          email: string;
          display_name?: string | null;
          phone?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          company_id?: string;
          email?: string;
          display_name?: string | null;
          phone?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "customer_accounts_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "customer_accounts_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      customer_webhook_deliveries: {
        Row: {
          id: string;
          subscription_id: string;
          company_id: string;
          event: string;
          payload: Json;
          status: string;
          status_code: number | null;
          latency_ms: number | null;
          attempts: number;
          error: string | null;
          next_retry_at: string | null;
          delivered_at: string | null;
          dead_lettered_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          subscription_id: string;
          company_id: string;
          event: string;
          payload?: Json;
          status?: string;
          status_code?: number | null;
          latency_ms?: number | null;
          attempts?: number;
          error?: string | null;
          next_retry_at?: string | null;
          delivered_at?: string | null;
          dead_lettered_at?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          subscription_id?: string;
          company_id?: string;
          event?: string;
          payload?: Json;
          status?: string;
          status_code?: number | null;
          latency_ms?: number | null;
          attempts?: number;
          error?: string | null;
          next_retry_at?: string | null;
          delivered_at?: string | null;
          dead_lettered_at?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "customer_webhook_deliveries_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "customer_webhook_deliveries_subscription_id_fkey";
            columns: ["subscription_id"];
            isOneToOne: false;
            referencedRelation: "customer_webhook_subscriptions";
            referencedColumns: ["id"];
          },
        ];
      };
      customer_webhook_subscriptions: {
        Row: {
          id: string;
          company_id: string;
          url: string;
          secret: string | null;
          kind: string;
          events: string[];
          enabled: boolean;
          consecutive_failures: number;
          auto_disabled: boolean;
          last_delivery_status: string | null;
          last_delivery_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          url: string;
          secret?: string | null;
          kind?: string;
          events?: string[];
          enabled?: boolean;
          consecutive_failures?: number;
          auto_disabled?: boolean;
          last_delivery_status?: string | null;
          last_delivery_at?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          company_id?: string;
          url?: string;
          secret?: string | null;
          kind?: string;
          events?: string[];
          enabled?: boolean;
          consecutive_failures?: number;
          auto_disabled?: boolean;
          last_delivery_status?: string | null;
          last_delivery_at?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "customer_webhook_subscriptions_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
      domain_audit_log: {
        Row: {
          id: string;
          company_id: string;
          actor_id: string | null;
          action: string;
          domain: string | null;
          outcome: string | null;
          details: Json;
          created_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          actor_id?: string | null;
          action: string;
          domain?: string | null;
          outcome?: string | null;
          details?: Json;
          created_at?: string;
        };
        Update: {
          id?: string;
          company_id?: string;
          actor_id?: string | null;
          action?: string;
          domain?: string | null;
          outcome?: string | null;
          details?: Json;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "domain_audit_log_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
      embed_allowlist: {
        Row: {
          id: string;
          company_id: string;
          allowed_origin: string | null;
          booking_slug: string | null;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          allowed_origin?: string | null;
          booking_slug?: string | null;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          company_id?: string;
          allowed_origin?: string | null;
          booking_slug?: string | null;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "embed_allowlist_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
      embed_analytics: {
        Row: {
          id: string;
          company_id: string;
          booking_slug: string;
          embedder_origin: string;
          event_type: string;
          visitor_utm_source: string | null;
          visitor_utm_medium: string | null;
          visitor_utm_campaign: string | null;
          visitor_referrer: string | null;
          visitor_user_agent: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          booking_slug: string;
          embedder_origin: string;
          event_type: string;
          visitor_utm_source?: string | null;
          visitor_utm_medium?: string | null;
          visitor_utm_campaign?: string | null;
          visitor_referrer?: string | null;
          visitor_user_agent?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          company_id?: string;
          booking_slug?: string;
          embedder_origin?: string;
          event_type?: string;
          visitor_utm_source?: string | null;
          visitor_utm_medium?: string | null;
          visitor_utm_campaign?: string | null;
          visitor_referrer?: string | null;
          visitor_user_agent?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "embed_analytics_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
      erasure_requests: {
        Row: {
          id: string;
          tenant_id: string;
          request_type: string;
          subject_email: string | null;
          subject_id: string | null;
          status: string;
          confirm_token: string | null;
          confirm_token_expiry: string | null;
          requested_at: string;
          confirmed_at: string | null;
          completed_at: string | null;
          rows_affected: number;
          tables_touched: string;
          notes: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          tenant_id: string;
          request_type: string;
          subject_email?: string | null;
          subject_id?: string | null;
          status?: string;
          confirm_token?: string | null;
          confirm_token_expiry?: string | null;
          requested_at?: string;
          confirmed_at?: string | null;
          completed_at?: string | null;
          rows_affected?: number;
          tables_touched?: string;
          notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          tenant_id?: string;
          request_type?: string;
          subject_email?: string | null;
          subject_id?: string | null;
          status?: string;
          confirm_token?: string | null;
          confirm_token_expiry?: string | null;
          requested_at?: string;
          confirmed_at?: string | null;
          completed_at?: string | null;
          rows_affected?: number;
          tables_touched?: string;
          notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      experiments: {
        Row: {
          id: string;
          key: string;
          description: string | null;
          enabled: boolean;
          variants: Json;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          key: string;
          description?: string | null;
          enabled?: boolean;
          variants?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          key?: string;
          description?: string | null;
          enabled?: boolean;
          variants?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      external_calendar_feeds: {
        Row: {
          id: string;
          company_id: string;
          connection_ciphertext: string | null;
          staff_id: string;
          label: string;
          kind: string;
          url: string | null;
          username: string | null;
          password: string | null;
          etag: string | null;
          busy_blocks: Json;
          sync_status: string;
          last_sync_at: string | null;
          last_sync_error: string | null;
          last_event_count: number;
          created_at: string;
          updated_at: string;
          writable: boolean;
          caldav_home: string | null;
        };
        Insert: {
          id?: string;
          connection_ciphertext?: string | null;
          company_id: string;
          staff_id: string;
          label: string;
          kind?: string;
          url?: string | null;
          username?: string | null;
          password?: string | null;
          etag?: string | null;
          busy_blocks?: Json;
          sync_status?: string;
          last_sync_at?: string | null;
          last_sync_error?: string | null;
          last_event_count?: number;
          created_at?: string;
          updated_at?: string;
          writable?: boolean;
          caldav_home?: string | null;
        };
        Update: {
          id?: string;
          connection_ciphertext?: string | null;
          company_id?: string;
          staff_id?: string;
          label?: string;
          kind?: string;
          url?: string | null;
          username?: string | null;
          password?: string | null;
          etag?: string | null;
          busy_blocks?: Json;
          sync_status?: string;
          last_sync_at?: string | null;
          last_sync_error?: string | null;
          last_event_count?: number;
          created_at?: string;
          updated_at?: string;
          writable?: boolean;
          caldav_home?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "external_calendar_feeds_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "external_calendar_feeds_staff_id_fkey";
            columns: ["staff_id"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
        ];
      };
      feature_flags: {
        Row: {
          company_id: string;
          created_at: string;
          id: string;
          key: string;
          updated_at: string;
          value: Json;
        };
        Insert: {
          company_id: string;
          created_at?: string;
          id?: string;
          key: string;
          updated_at?: string;
          value?: Json;
        };
        Update: {
          company_id?: string;
          created_at?: string;
          id?: string;
          key?: string;
          updated_at?: string;
          value?: Json;
        };
        Relationships: [
          {
            foreignKeyName: "feature_flags_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
      followup_tasks: {
        Row: {
          id: string;
          company_id: string;
          kind: string;
          ref_booking_id: string | null;
          ref_staff_id: string | null;
          title: string;
          description: string | null;
          assignee_staff_id: string | null;
          priority: number;
          status: string;
          due_at: string | null;
          closed_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          kind: string;
          ref_booking_id?: string | null;
          ref_staff_id?: string | null;
          title: string;
          description?: string | null;
          assignee_staff_id?: string | null;
          priority?: number;
          status?: string;
          due_at?: string | null;
          closed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          company_id?: string;
          kind?: string;
          ref_booking_id?: string | null;
          ref_staff_id?: string | null;
          title?: string;
          description?: string | null;
          assignee_staff_id?: string | null;
          priority?: number;
          status?: string;
          due_at?: string | null;
          closed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "followup_tasks_assignee_staff_id_fkey";
            columns: ["assignee_staff_id"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "followup_tasks_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "followup_tasks_ref_booking_id_fkey";
            columns: ["ref_booking_id"];
            isOneToOne: false;
            referencedRelation: "bookings";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "followup_tasks_ref_staff_id_fkey";
            columns: ["ref_staff_id"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
        ];
      };
      form_submissions: {
        Row: {
          id: string;
          company_id: string;
          page_id: string | null;
          block_id: string | null;
          form_name: string | null;
          name: string | null;
          email: string | null;
          phone: string | null;
          subject: string | null;
          message: string | null;
          fields: Json;
          status: string;
          reply: string | null;
          replied_at: string | null;
          replied_by: string | null;
          user_agent: string | null;
          created_at: string;
          updated_at: string;
          form_id: string | null;
        };
        Insert: {
          id?: string;
          company_id: string;
          page_id?: string | null;
          block_id?: string | null;
          form_name?: string | null;
          name?: string | null;
          email?: string | null;
          phone?: string | null;
          subject?: string | null;
          message?: string | null;
          fields?: Json;
          status?: string;
          reply?: string | null;
          replied_at?: string | null;
          replied_by?: string | null;
          user_agent?: string | null;
          created_at?: string;
          updated_at?: string;
          form_id?: string | null;
        };
        Update: {
          id?: string;
          company_id?: string;
          page_id?: string | null;
          block_id?: string | null;
          form_name?: string | null;
          name?: string | null;
          email?: string | null;
          phone?: string | null;
          subject?: string | null;
          message?: string | null;
          fields?: Json;
          status?: string;
          reply?: string | null;
          replied_at?: string | null;
          replied_by?: string | null;
          user_agent?: string | null;
          created_at?: string;
          updated_at?: string;
          form_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "form_submissions_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "form_submissions_form_id_fkey";
            columns: ["form_id"];
            isOneToOne: false;
            referencedRelation: "forms";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "form_submissions_page_id_fkey";
            columns: ["page_id"];
            isOneToOne: false;
            referencedRelation: "pages";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "form_submissions_replied_by_fkey";
            columns: ["replied_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      forms: {
        Row: {
          id: string;
          company_id: string;
          name: string;
          slug: string;
          schema: Json;
          settings: Json;
          is_active: boolean;
          submission_count: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          name: string;
          slug: string;
          schema?: Json;
          settings?: Json;
          is_active?: boolean;
          submission_count?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          company_id?: string;
          name?: string;
          slug?: string;
          schema?: Json;
          settings?: Json;
          is_active?: boolean;
          submission_count?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "forms_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
      gallery_items: {
        Row: {
          id: string;
          company_id: string;
          title: string | null;
          caption: string | null;
          image_url: string;
          sort_order: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          title?: string | null;
          caption?: string | null;
          image_url: string;
          sort_order?: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          company_id?: string;
          title?: string | null;
          caption?: string | null;
          image_url?: string;
          sort_order?: number;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "gallery_items_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
      governed_developer_key_events: {
        Row: {
          id: string;
          developer_key_id: string;
          company_id: string;
          action: string;
          previous_status: string | null;
          next_status: string;
          source_operation_version: number;
          actor_id: string;
          provenance: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          developer_key_id: string;
          company_id: string;
          action: string;
          previous_status?: string | null;
          next_status: string;
          source_operation_version: number;
          actor_id: string;
          provenance: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          developer_key_id?: string;
          company_id?: string;
          action?: string;
          previous_status?: string | null;
          next_status?: string;
          source_operation_version?: number;
          actor_id?: string;
          provenance?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "governed_developer_key_events_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "governed_developer_key_events_developer_key_id_fkey";
            columns: ["developer_key_id"];
            isOneToOne: false;
            referencedRelation: "governed_developer_keys";
            referencedColumns: ["id"];
          },
        ];
      };
      governed_developer_keys: {
        Row: {
          id: string;
          company_id: string;
          label: string;
          key_prefix: string;
          key_digest: string;
          environment: string;
          status: string;
          reason_code: string;
          operation_version: number;
          created_by: string;
          created_at: string;
          revoked_at: string | null;
          revoked_by: string | null;
        };
        Insert: {
          id?: string;
          company_id: string;
          label: string;
          key_prefix?: string;
          key_digest: string;
          environment?: string;
          status?: string;
          reason_code?: string;
          operation_version?: number;
          created_by: string;
          created_at?: string;
          revoked_at?: string | null;
          revoked_by?: string | null;
        };
        Update: {
          id?: string;
          company_id?: string;
          label?: string;
          key_prefix?: string;
          key_digest?: string;
          environment?: string;
          status?: string;
          reason_code?: string;
          operation_version?: number;
          created_by?: string;
          created_at?: string;
          revoked_at?: string | null;
          revoked_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "governed_developer_keys_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
      inbound_webhook_events: {
        Row: {
          provider: string;
          event_id: string;
          event_type: string;
          payload_sha256: string;
          status: string;
          attempts: number;
          processing_started_at: string;
          processed_at: string | null;
          failed_at: string | null;
          last_error: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          provider: string;
          event_id: string;
          event_type: string;
          payload_sha256: string;
          status?: string;
          attempts?: number;
          processing_started_at?: string;
          processed_at?: string | null;
          failed_at?: string | null;
          last_error?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          provider?: string;
          event_id?: string;
          event_type?: string;
          payload_sha256?: string;
          status?: string;
          attempts?: number;
          processing_started_at?: string;
          processed_at?: string | null;
          failed_at?: string | null;
          last_error?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      integration_health_status: {
        Row: {
          id: string;
          company_id: string;
          integration_id: string;
          provider: string;
          status: string;
          last_check_at: string | null;
          last_success_at: string | null;
          last_failure_at: string | null;
          consecutive_failures: number | null;
          consecutive_successes: number | null;
          circuit_state: string | null;
          circuit_opened_at: string | null;
          degradation_message: string | null;
          recommended_action: string | null;
          created_at: string | null;
          updated_at: string | null;
        };
        Insert: {
          id?: string;
          company_id: string;
          integration_id: string;
          provider: string;
          status?: string;
          last_check_at?: string | null;
          last_success_at?: string | null;
          last_failure_at?: string | null;
          consecutive_failures?: number | null;
          consecutive_successes?: number | null;
          circuit_state?: string | null;
          circuit_opened_at?: string | null;
          degradation_message?: string | null;
          recommended_action?: string | null;
          created_at?: string | null;
          updated_at?: string | null;
        };
        Update: {
          id?: string;
          company_id?: string;
          integration_id?: string;
          provider?: string;
          status?: string;
          last_check_at?: string | null;
          last_success_at?: string | null;
          last_failure_at?: string | null;
          consecutive_failures?: number | null;
          consecutive_successes?: number | null;
          circuit_state?: string | null;
          circuit_opened_at?: string | null;
          degradation_message?: string | null;
          recommended_action?: string | null;
          created_at?: string | null;
          updated_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "integration_health_status_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
      invite_tokens: {
        Row: {
          id: string;
          company_id: string;
          token_hash: string;
          email: string;
          role: string;
          single_use: boolean;
          consumed: boolean;
          consumed_at: string | null;
          revoked: boolean;
          revoked_at: string | null;
          issued_by: string;
          expires_at: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          token_hash: string;
          email: string;
          role?: string;
          single_use?: boolean;
          consumed?: boolean;
          consumed_at?: string | null;
          revoked?: boolean;
          revoked_at?: string | null;
          issued_by: string;
          expires_at: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          company_id?: string;
          token_hash?: string;
          email?: string;
          role?: string;
          single_use?: boolean;
          consumed?: boolean;
          consumed_at?: string | null;
          revoked?: boolean;
          revoked_at?: string | null;
          issued_by?: string;
          expires_at?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "invite_tokens_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
      job_queue: {
        Row: {
          id: string;
          queue: string;
          payload: Json;
          run_at: string;
          attempts: number;
          last_error: string | null;
          completed_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          queue: string;
          payload?: Json;
          run_at?: string;
          attempts?: number;
          last_error?: string | null;
          completed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          queue?: string;
          payload?: Json;
          run_at?: string;
          attempts?: number;
          last_error?: string | null;
          completed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      location_business_hours: {
        Row: {
          id: string;
          company_id: string;
          location_id: string;
          weekday: number;
          is_closed: boolean;
          start_time: string | null;
          end_time: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          location_id: string;
          weekday: number;
          is_closed?: boolean;
          start_time?: string | null;
          end_time?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          company_id?: string;
          location_id?: string;
          weekday?: number;
          is_closed?: boolean;
          start_time?: string | null;
          end_time?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "location_business_hours_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "location_business_hours_company_id_location_id_fkey";
            columns: ["company_id", "location_id"];
            isOneToOne: false;
            referencedRelation: "locations";
            referencedColumns: ["company_id", "id"];
          },
        ];
      };
      locations: {
        Row: {
          id: string;
          company_id: string;
          name: string;
          address: string | null;
          phone: string | null;
          timezone: string | null;
          is_active: boolean;
          sort_order: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          name: string;
          address?: string | null;
          phone?: string | null;
          timezone?: string | null;
          is_active?: boolean;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          company_id?: string;
          name?: string;
          address?: string | null;
          phone?: string | null;
          timezone?: string | null;
          is_active?: boolean;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "locations_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
      marketing_leads: {
        Row: {
          id: string;
          email: string;
          name: string | null;
          source: string | null;
          page: string | null;
          utm_source: string | null;
          utm_medium: string | null;
          utm_campaign: string | null;
          utm_term: string | null;
          utm_content: string | null;
          referrer: string | null;
          user_agent: string | null;
          ip: string | null;
          consent_marketing: boolean;
          metadata: Json;
          created_at: string;
        };
        Insert: {
          id?: string;
          email: string;
          name?: string | null;
          source?: string | null;
          page?: string | null;
          utm_source?: string | null;
          utm_medium?: string | null;
          utm_campaign?: string | null;
          utm_term?: string | null;
          utm_content?: string | null;
          referrer?: string | null;
          user_agent?: string | null;
          ip?: string | null;
          consent_marketing?: boolean;
          metadata?: Json;
          created_at?: string;
        };
        Update: {
          id?: string;
          email?: string;
          name?: string | null;
          source?: string | null;
          page?: string | null;
          utm_source?: string | null;
          utm_medium?: string | null;
          utm_campaign?: string | null;
          utm_term?: string | null;
          utm_content?: string | null;
          referrer?: string | null;
          user_agent?: string | null;
          ip?: string | null;
          consent_marketing?: boolean;
          metadata?: Json;
          created_at?: string;
        };
        Relationships: [];
      };
      media_assets: {
        Row: {
          id: string;
          company_id: string;
          storage_path: string;
          mime_type: string | null;
          size_bytes: number | null;
          width: number | null;
          height: number | null;
          alt: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
          folder_id: string | null;
          focal_point: Json | null;
          caption: string | null;
          updated_by: string | null;
        };
        Insert: {
          id?: string;
          company_id: string;
          storage_path: string;
          mime_type?: string | null;
          size_bytes?: number | null;
          width?: number | null;
          height?: number | null;
          alt?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
          folder_id?: string | null;
          focal_point?: Json | null;
          caption?: string | null;
          updated_by?: string | null;
        };
        Update: {
          id?: string;
          company_id?: string;
          storage_path?: string;
          mime_type?: string | null;
          size_bytes?: number | null;
          width?: number | null;
          height?: number | null;
          alt?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
          folder_id?: string | null;
          focal_point?: Json | null;
          caption?: string | null;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "media_assets_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "media_assets_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "media_assets_folder_id_fkey";
            columns: ["folder_id"];
            isOneToOne: false;
            referencedRelation: "media_folders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "media_assets_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      media_folders: {
        Row: {
          id: string;
          company_id: string;
          name: string;
          parent_id: string | null;
          created_by: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          name: string;
          parent_id?: string | null;
          created_by?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          company_id?: string;
          name?: string;
          parent_id?: string | null;
          created_by?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "media_folders_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "media_folders_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "media_folders_parent_id_fkey";
            columns: ["parent_id"];
            isOneToOne: false;
            referencedRelation: "media_folders";
            referencedColumns: ["id"];
          },
        ];
      };
      meetings: {
        Row: {
          id: string;
          company_id: string;
          host_staff_id: string | null;
          created_by: string | null;
          title: string;
          description: string | null;
          scheduled_at: string;
          duration_minutes: number;
          provider: string;
          join_url: string | null;
          gcal_event_id: string | null;
          gcal_calendar_id: string | null;
          attendees: Json;
          status: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          host_staff_id?: string | null;
          created_by?: string | null;
          title: string;
          description?: string | null;
          scheduled_at: string;
          duration_minutes?: number;
          provider?: string;
          join_url?: string | null;
          gcal_event_id?: string | null;
          gcal_calendar_id?: string | null;
          attendees?: Json;
          status?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          company_id?: string;
          host_staff_id?: string | null;
          created_by?: string | null;
          title?: string;
          description?: string | null;
          scheduled_at?: string;
          duration_minutes?: number;
          provider?: string;
          join_url?: string | null;
          gcal_event_id?: string | null;
          gcal_calendar_id?: string | null;
          attendees?: Json;
          status?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "meetings_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "meetings_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "meetings_host_staff_id_fkey";
            columns: ["host_staff_id"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
        ];
      };
      nav_menu_items: {
        Row: {
          id: string;
          menu_id: string;
          label: string;
          target_type: string;
          target_id: string | null;
          href: string | null;
          parent_id: string | null;
          position: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          menu_id: string;
          label: string;
          target_type?: string;
          target_id?: string | null;
          href?: string | null;
          parent_id?: string | null;
          position?: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          menu_id?: string;
          label?: string;
          target_type?: string;
          target_id?: string | null;
          href?: string | null;
          parent_id?: string | null;
          position?: number;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "nav_menu_items_menu_id_fkey";
            columns: ["menu_id"];
            isOneToOne: false;
            referencedRelation: "nav_menus";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "nav_menu_items_parent_id_fkey";
            columns: ["parent_id"];
            isOneToOne: false;
            referencedRelation: "nav_menu_items";
            referencedColumns: ["id"];
          },
        ];
      };
      nav_menus: {
        Row: {
          id: string;
          company_id: string;
          name: string;
          slug: string;
          created_by: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          name: string;
          slug: string;
          created_by?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          company_id?: string;
          name?: string;
          slug?: string;
          created_by?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "nav_menus_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "nav_menus_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      navigation: {
        Row: {
          id: string;
          company_id: string;
          label: string;
          href: string;
          position: number;
          parent_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          label: string;
          href: string;
          position?: number;
          parent_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          company_id?: string;
          label?: string;
          href?: string;
          position?: number;
          parent_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "navigation_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "navigation_parent_id_fkey";
            columns: ["parent_id"];
            isOneToOne: false;
            referencedRelation: "navigation";
            referencedColumns: ["id"];
          },
        ];
      };
      newsletter_subscribers: {
        Row: {
          id: string;
          company_id: string;
          email: string;
          name: string | null;
          source: string | null;
          tags: string[] | null;
          status: string;
          confirmed_at: string | null;
          unsubscribed_at: string | null;
          unsubscribe_token: string;
          metadata: Json | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          email: string;
          name?: string | null;
          source?: string | null;
          tags?: string[] | null;
          status?: string;
          confirmed_at?: string | null;
          unsubscribed_at?: string | null;
          unsubscribe_token?: string;
          metadata?: Json | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          company_id?: string;
          email?: string;
          name?: string | null;
          source?: string | null;
          tags?: string[] | null;
          status?: string;
          confirmed_at?: string | null;
          unsubscribed_at?: string | null;
          unsubscribe_token?: string;
          metadata?: Json | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "newsletter_subscribers_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
      not_found_log: {
        Row: {
          id: string;
          company_id: string;
          path: string;
          hits: number;
          first_seen: string;
          last_seen: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          path: string;
          hits?: number;
          first_seen?: string;
          last_seen?: string;
        };
        Update: {
          id?: string;
          company_id?: string;
          path?: string;
          hits?: number;
          first_seen?: string;
          last_seen?: string;
        };
        Relationships: [
          {
            foreignKeyName: "not_found_log_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
      notification_log: {
        Row: {
          id: string;
          company_id: string;
          booking_id: string | null;
          event_key: string;
          channel: string;
          recipient: string;
          status: string;
          error: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          booking_id?: string | null;
          event_key: string;
          channel: string;
          recipient: string;
          status?: string;
          error?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          company_id?: string;
          booking_id?: string | null;
          event_key?: string;
          channel?: string;
          recipient?: string;
          status?: string;
          error?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "notification_log_booking_id_fkey";
            columns: ["booking_id"];
            isOneToOne: false;
            referencedRelation: "bookings";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "notification_log_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
      notification_templates: {
        Row: {
          id: string;
          company_id: string;
          event_key: string;
          channel: string;
          subject: string | null;
          body: string;
          enabled: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          event_key: string;
          channel: string;
          subject?: string | null;
          body: string;
          enabled?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          company_id?: string;
          event_key?: string;
          channel?: string;
          subject?: string | null;
          body?: string;
          enabled?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "notification_templates_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
      notifications: {
        Row: {
          body: string | null;
          booking_id: string | null;
          channel: string;
          company_id: string;
          created_at: string;
          error: string | null;
          event_key: string;
          id: string;
          recipient: string;
          sent_at: string | null;
          status: string;
          subject: string | null;
          updated_at: string;
        };
        Insert: {
          body?: string | null;
          booking_id?: string | null;
          channel: string;
          company_id: string;
          created_at?: string;
          error?: string | null;
          event_key: string;
          id?: string;
          recipient: string;
          sent_at?: string | null;
          status?: string;
          subject?: string | null;
          updated_at?: string;
        };
        Update: {
          body?: string | null;
          booking_id?: string | null;
          channel?: string;
          company_id?: string;
          created_at?: string;
          error?: string | null;
          event_key?: string;
          id?: string;
          recipient?: string;
          sent_at?: string | null;
          status?: string;
          subject?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "notifications_booking_id_fkey";
            columns: ["booking_id"];
            isOneToOne: false;
            referencedRelation: "bookings";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "notifications_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
      oauth_state: {
        Row: {
          state: string;
          user_id: string;
          staff_id: string;
          created_at: string;
        };
        Insert: {
          state: string;
          user_id: string;
          staff_id: string;
          created_at?: string;
        };
        Update: {
          state?: string;
          user_id?: string;
          staff_id?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      oauth_tokens: {
        Row: {
          id: string;
          partner_app_id: string;
          access_token_hash: string;
          refresh_token_hash: string | null;
          scopes: string[];
          expires_at: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          partner_app_id: string;
          access_token_hash: string;
          refresh_token_hash?: string | null;
          scopes?: string[];
          expires_at: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          partner_app_id?: string;
          access_token_hash?: string;
          refresh_token_hash?: string | null;
          scopes?: string[];
          expires_at?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "oauth_tokens_partner_app_id_fkey";
            columns: ["partner_app_id"];
            isOneToOne: false;
            referencedRelation: "partner_apps";
            referencedColumns: ["id"];
          },
        ];
      };
      observability_prune_log: {
        Row: {
          id: string;
          ran_at: string;
          analytics_deleted: number;
          errors_deleted: number;
          notifications_deleted: number;
          duration_ms: number;
          ok: boolean;
          error: string | null;
        };
        Insert: {
          id?: string;
          ran_at?: string;
          analytics_deleted?: number;
          errors_deleted?: number;
          notifications_deleted?: number;
          duration_ms?: number;
          ok?: boolean;
          error?: string | null;
        };
        Update: {
          id?: string;
          ran_at?: string;
          analytics_deleted?: number;
          errors_deleted?: number;
          notifications_deleted?: number;
          duration_ms?: number;
          ok?: boolean;
          error?: string | null;
        };
        Relationships: [];
      };
      outbound_webhooks: {
        Row: {
          id: string;
          company_id: string;
          name: string;
          url: string;
          events: string[];
          secret: string | null;
          headers: Json;
          enabled: boolean;
          kind: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          name: string;
          url: string;
          events?: string[];
          secret?: string | null;
          headers?: Json;
          enabled?: boolean;
          kind?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          company_id?: string;
          name?: string;
          url?: string;
          events?: string[];
          secret?: string | null;
          headers?: Json;
          enabled?: boolean;
          kind?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "outbound_webhooks_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
      page_lifecycle_events: {
        Row: {
          id: string;
          page_id: string;
          company_id: string;
          actor_id: string;
          operation_id: string;
          command: string;
          payload_fingerprint: string;
          version_id: string | null;
          previous_status: string | null;
          next_status: string;
          previous_version: number;
          next_version: number;
          reason: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          page_id: string;
          company_id: string;
          actor_id: string;
          operation_id: string;
          command: string;
          payload_fingerprint: string;
          version_id?: string | null;
          previous_status?: string | null;
          next_status: string;
          previous_version: number;
          next_version: number;
          reason?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          page_id?: string;
          company_id?: string;
          actor_id?: string;
          operation_id?: string;
          command?: string;
          payload_fingerprint?: string;
          version_id?: string | null;
          previous_status?: string | null;
          next_status?: string;
          previous_version?: number;
          next_version?: number;
          reason?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "page_lifecycle_events_actor_id_fkey";
            columns: ["actor_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "page_lifecycle_events_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "page_lifecycle_events_page_id_fkey";
            columns: ["page_id"];
            isOneToOne: false;
            referencedRelation: "pages";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "page_lifecycle_events_version_id_fkey";
            columns: ["version_id"];
            isOneToOne: false;
            referencedRelation: "page_versions";
            referencedColumns: ["id"];
          },
        ];
      };
      page_versions: {
        Row: {
          id: string;
          page_id: string;
          version_no: number;
          blocks: Json;
          seo: Json;
          created_by: string | null;
          created_at: string;
          note: string | null;
          is_autosave: boolean;
          block_text: string | null;
          search_vector: string | null;
        };
        Insert: {
          id?: string;
          page_id: string;
          version_no: number;
          blocks?: Json;
          seo?: Json;
          created_by?: string | null;
          created_at?: string;
          note?: string | null;
          is_autosave?: boolean;
          block_text?: string | null;
          search_vector?: string | null;
        };
        Update: {
          id?: string;
          page_id?: string;
          version_no?: number;
          blocks?: Json;
          seo?: Json;
          created_by?: string | null;
          created_at?: string;
          note?: string | null;
          is_autosave?: boolean;
          block_text?: string | null;
          search_vector?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "page_versions_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "page_versions_page_id_fkey";
            columns: ["page_id"];
            isOneToOne: false;
            referencedRelation: "pages";
            referencedColumns: ["id"];
          },
        ];
      };
      pages: {
        Row: {
          id: string;
          company_id: string;
          slug: string;
          title: string;
          status: string;
          published_version_id: string | null;
          seo: Json;
          created_at: string;
          updated_at: string;
          scheduled_for: string | null;
          scheduled_version_id: string | null;
          published_at: string | null;
          operation_version: number;
          parent_id: string | null;
          menu_order: number;
          template: string;
          trashed_at: string | null;
          slug_history: string[];
          created_by: string | null;
          updated_by: string | null;
          search_vector: string | null;
        };
        Insert: {
          id?: string;
          company_id: string;
          slug: string;
          title: string;
          status?: string;
          published_version_id?: string | null;
          seo?: Json;
          created_at?: string;
          updated_at?: string;
          scheduled_for?: string | null;
          scheduled_version_id?: string | null;
          published_at?: string | null;
          operation_version?: number;
          parent_id?: string | null;
          menu_order?: number;
          template?: string;
          trashed_at?: string | null;
          slug_history?: string[];
          created_by?: string | null;
          updated_by?: string | null;
          search_vector?: string | null;
        };
        Update: {
          id?: string;
          company_id?: string;
          slug?: string;
          title?: string;
          status?: string;
          published_version_id?: string | null;
          seo?: Json;
          created_at?: string;
          updated_at?: string;
          scheduled_for?: string | null;
          scheduled_version_id?: string | null;
          published_at?: string | null;
          operation_version?: number;
          parent_id?: string | null;
          menu_order?: number;
          template?: string;
          trashed_at?: string | null;
          slug_history?: string[];
          created_by?: string | null;
          updated_by?: string | null;
          search_vector?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "pages_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "pages_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "pages_parent_id_fkey";
            columns: ["parent_id"];
            isOneToOne: false;
            referencedRelation: "pages";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "pages_published_version_fk";
            columns: ["published_version_id"];
            isOneToOne: false;
            referencedRelation: "page_versions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "pages_scheduled_version_id_fkey";
            columns: ["scheduled_version_id"];
            isOneToOne: false;
            referencedRelation: "page_versions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "pages_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      partner_abuse_queue: {
        Row: {
          id: string;
          partner_app_id: string;
          trigger: string;
          severity: string;
          details: Json;
          status: string;
          resolution_note: string | null;
          reviewed_by: string | null;
          created_at: string;
          resolved_at: string | null;
        };
        Insert: {
          id?: string;
          partner_app_id: string;
          trigger: string;
          severity?: string;
          details?: Json;
          status?: string;
          resolution_note?: string | null;
          reviewed_by?: string | null;
          created_at?: string;
          resolved_at?: string | null;
        };
        Update: {
          id?: string;
          partner_app_id?: string;
          trigger?: string;
          severity?: string;
          details?: Json;
          status?: string;
          resolution_note?: string | null;
          reviewed_by?: string | null;
          created_at?: string;
          resolved_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "partner_abuse_queue_partner_app_id_fkey";
            columns: ["partner_app_id"];
            isOneToOne: false;
            referencedRelation: "partner_apps";
            referencedColumns: ["id"];
          },
        ];
      };
      partner_apps: {
        Row: {
          id: string;
          partner_id: string;
          name: string;
          client_id: string;
          client_secret_hash: string;
          scopes: string[];
          redirect_uris: string[];
          webhook_url: string | null;
          webhook_secret_hash: string | null;
          status: string;
          daily_quota: number;
          daily_requests_used: number;
          quota_reset_at: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          partner_id: string;
          name: string;
          client_id: string;
          client_secret_hash: string;
          scopes?: string[];
          redirect_uris?: string[];
          webhook_url?: string | null;
          webhook_secret_hash?: string | null;
          status?: string;
          daily_quota?: number;
          daily_requests_used?: number;
          quota_reset_at?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          partner_id?: string;
          name?: string;
          client_id?: string;
          client_secret_hash?: string;
          scopes?: string[];
          redirect_uris?: string[];
          webhook_url?: string | null;
          webhook_secret_hash?: string | null;
          status?: string;
          daily_quota?: number;
          daily_requests_used?: number;
          quota_reset_at?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "partner_apps_partner_id_fkey";
            columns: ["partner_id"];
            isOneToOne: false;
            referencedRelation: "partners";
            referencedColumns: ["id"];
          },
        ];
      };
      partners: {
        Row: {
          id: string;
          name: string;
          slug: string;
          description: string;
          website: string;
          contact_email: string;
          status: string;
          tier: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          slug: string;
          description?: string;
          website?: string;
          contact_email: string;
          status?: string;
          tier?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          slug?: string;
          description?: string;
          website?: string;
          contact_email?: string;
          status?: string;
          tier?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      payment_accounts: {
        Row: {
          id: string;
          company_id: string;
          provider: string;
          mode: string;
          account_id: string | null;
          credentials: Json;
          commission_bps: number | null;
          commission_flat_cents: number | null;
          charges_enabled: boolean;
          payouts_enabled: boolean;
          details_submitted: boolean;
          is_default: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          provider: string;
          mode?: string;
          account_id?: string | null;
          credentials?: Json;
          commission_bps?: number | null;
          commission_flat_cents?: number | null;
          charges_enabled?: boolean;
          payouts_enabled?: boolean;
          details_submitted?: boolean;
          is_default?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          company_id?: string;
          provider?: string;
          mode?: string;
          account_id?: string | null;
          credentials?: Json;
          commission_bps?: number | null;
          commission_flat_cents?: number | null;
          charges_enabled?: boolean;
          payouts_enabled?: boolean;
          details_submitted?: boolean;
          is_default?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "payment_accounts_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
      payment_attempts: {
        Row: {
          id: string;
          company_id: string;
          booking_id: string | null;
          payment_intent_id: string | null;
          charge_id: string | null;
          customer_email: string | null;
          customer_ip: string | null;
          card_last4: string | null;
          card_brand: string | null;
          card_fingerprint: string | null;
          outcome: string;
          decline_code: string | null;
          amount_cents: number;
          currency: string;
          is_low_value: boolean;
          session_id: string | null;
          user_agent: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          booking_id?: string | null;
          payment_intent_id?: string | null;
          charge_id?: string | null;
          customer_email?: string | null;
          customer_ip?: string | null;
          card_last4?: string | null;
          card_brand?: string | null;
          card_fingerprint?: string | null;
          outcome?: string;
          decline_code?: string | null;
          amount_cents?: number;
          currency?: string;
          is_low_value?: boolean;
          session_id?: string | null;
          user_agent?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          company_id?: string;
          booking_id?: string | null;
          payment_intent_id?: string | null;
          charge_id?: string | null;
          customer_email?: string | null;
          customer_ip?: string | null;
          card_last4?: string | null;
          card_brand?: string | null;
          card_fingerprint?: string | null;
          outcome?: string;
          decline_code?: string | null;
          amount_cents?: number;
          currency?: string;
          is_low_value?: boolean;
          session_id?: string | null;
          user_agent?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "payment_attempts_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
      payment_disputes: {
        Row: {
          id: string;
          company_id: string;
          booking_id: string | null;
          stripe_dispute_id: string | null;
          stripe_charge_id: string | null;
          payment_intent_id: string | null;
          reason: string | null;
          status: string;
          amount_cents: number;
          currency: string;
          customer_email: string | null;
          evidence_due_by: string | null;
          created_at: string;
          resolved_at: string | null;
          resolution: string | null;
        };
        Insert: {
          id?: string;
          company_id: string;
          booking_id?: string | null;
          stripe_dispute_id?: string | null;
          stripe_charge_id?: string | null;
          payment_intent_id?: string | null;
          reason?: string | null;
          status?: string;
          amount_cents?: number;
          currency?: string;
          customer_email?: string | null;
          evidence_due_by?: string | null;
          created_at?: string;
          resolved_at?: string | null;
          resolution?: string | null;
        };
        Update: {
          id?: string;
          company_id?: string;
          booking_id?: string | null;
          stripe_dispute_id?: string | null;
          stripe_charge_id?: string | null;
          payment_intent_id?: string | null;
          reason?: string | null;
          status?: string;
          amount_cents?: number;
          currency?: string;
          customer_email?: string | null;
          evidence_due_by?: string | null;
          created_at?: string;
          resolved_at?: string | null;
          resolution?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "payment_disputes_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
      payouts: {
        Row: {
          id: string;
          company_id: string;
          provider: string;
          amount_cents: number;
          commission_cents: number;
          net_cents: number;
          currency: string;
          status: string;
          external_ref: string | null;
          scheduled_for: string | null;
          paid_at: string | null;
          notes: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          provider: string;
          amount_cents: number;
          commission_cents?: number;
          net_cents: number;
          currency?: string;
          status?: string;
          external_ref?: string | null;
          scheduled_for?: string | null;
          paid_at?: string | null;
          notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          company_id?: string;
          provider?: string;
          amount_cents?: number;
          commission_cents?: number;
          net_cents?: number;
          currency?: string;
          status?: string;
          external_ref?: string | null;
          scheduled_for?: string | null;
          paid_at?: string | null;
          notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "payouts_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
      permissions: {
        Row: {
          key: string;
          category: string;
          description: string;
          created_at: string;
        };
        Insert: {
          key: string;
          category: string;
          description: string;
          created_at?: string;
        };
        Update: {
          key?: string;
          category?: string;
          description?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      phone_numbers: {
        Row: {
          id: string;
          company_id: string;
          owner_type: string;
          owner_id: string;
          e164: string;
          verified: boolean;
          consent_sms: boolean;
          consent_voice: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          owner_type: string;
          owner_id: string;
          e164: string;
          verified?: boolean;
          consent_sms?: boolean;
          consent_voice?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          company_id?: string;
          owner_type?: string;
          owner_id?: string;
          e164?: string;
          verified?: boolean;
          consent_sms?: boolean;
          consent_voice?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "phone_numbers_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
      plan_versions: {
        Row: {
          id: string;
          plan_id: string;
          version: number;
          price_cents: number;
          currency: string;
          billing_interval: string | null;
          trial_days: number | null;
          features: Json;
          quotas: Json;
          effective_from: string;
          effective_to: string | null;
          created_by: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          plan_id: string;
          version: number;
          price_cents: number;
          currency: string;
          billing_interval?: string | null;
          trial_days?: number | null;
          features?: Json;
          quotas?: Json;
          effective_from?: string;
          effective_to?: string | null;
          created_by?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          plan_id?: string;
          version?: number;
          price_cents?: number;
          currency?: string;
          billing_interval?: string | null;
          trial_days?: number | null;
          features?: Json;
          quotas?: Json;
          effective_from?: string;
          effective_to?: string | null;
          created_by?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      plans: {
        Row: {
          id: string;
          code: string;
          name: string;
          price_cents: number;
          currency: string;
          features: Json;
          max_bookings_per_month: number | null;
          max_staff: number | null;
          is_active: boolean;
          sort_order: number;
          created_at: string;
          updated_at: string;
          description: string | null;
          highlight: boolean;
          max_forms: number | null;
          max_submissions_per_month: number | null;
          max_pages: number | null;
          max_locations: number | null;
          builder_pages_max: number | null;
          builder_sites_max: number | null;
          builder_widgets_premium: boolean | null;
          builder_export_enabled: boolean | null;
          builder_custom_css: boolean | null;
          custom_roles_enabled: boolean | null;
          max_customers: number | null;
          max_branches: number | null;
          max_blog_posts: number | null;
          max_newsletter_subscribers: number | null;
          media_storage_mb: number | null;
          allow_remove_branding: boolean;
          allow_custom_domain: boolean;
          allow_white_label: boolean;
          allow_priority_support: boolean;
          billing_interval: string;
          trial_days: number | null;
          stripe_price_id: string | null;
          max_custom_domains: number;
          domain_addon_price_cents: number;
        };
        Insert: {
          id?: string;
          code: string;
          name: string;
          price_cents?: number;
          currency?: string;
          features?: Json;
          max_bookings_per_month?: number | null;
          max_staff?: number | null;
          is_active?: boolean;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
          description?: string | null;
          highlight?: boolean;
          max_forms?: number | null;
          max_submissions_per_month?: number | null;
          max_pages?: number | null;
          max_locations?: number | null;
          builder_pages_max?: number | null;
          builder_sites_max?: number | null;
          builder_widgets_premium?: boolean | null;
          builder_export_enabled?: boolean | null;
          builder_custom_css?: boolean | null;
          custom_roles_enabled?: boolean | null;
          max_customers?: number | null;
          max_branches?: number | null;
          max_blog_posts?: number | null;
          max_newsletter_subscribers?: number | null;
          media_storage_mb?: number | null;
          allow_remove_branding?: boolean;
          allow_custom_domain?: boolean;
          allow_white_label?: boolean;
          allow_priority_support?: boolean;
          billing_interval?: string;
          trial_days?: number | null;
          stripe_price_id?: string | null;
          max_custom_domains?: number;
          domain_addon_price_cents?: number;
        };
        Update: {
          id?: string;
          code?: string;
          name?: string;
          price_cents?: number;
          currency?: string;
          features?: Json;
          max_bookings_per_month?: number | null;
          max_staff?: number | null;
          is_active?: boolean;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
          description?: string | null;
          highlight?: boolean;
          max_forms?: number | null;
          max_submissions_per_month?: number | null;
          max_pages?: number | null;
          max_locations?: number | null;
          builder_pages_max?: number | null;
          builder_sites_max?: number | null;
          builder_widgets_premium?: boolean | null;
          builder_export_enabled?: boolean | null;
          builder_custom_css?: boolean | null;
          custom_roles_enabled?: boolean | null;
          max_customers?: number | null;
          max_branches?: number | null;
          max_blog_posts?: number | null;
          max_newsletter_subscribers?: number | null;
          media_storage_mb?: number | null;
          allow_remove_branding?: boolean;
          allow_custom_domain?: boolean;
          allow_white_label?: boolean;
          allow_priority_support?: boolean;
          billing_interval?: string;
          trial_days?: number | null;
          stripe_price_id?: string | null;
          max_custom_domains?: number;
          domain_addon_price_cents?: number;
        };
        Relationships: [];
      };
      platform_errors: {
        Row: {
          id: string;
          occurred_at: string;
          level: string;
          source: string;
          message: string;
          stack: string | null;
          url: string | null;
          user_id: string | null;
          company_id: string | null;
          context: Json | null;
        };
        Insert: {
          id?: string;
          occurred_at?: string;
          level?: string;
          source?: string;
          message: string;
          stack?: string | null;
          url?: string | null;
          user_id?: string | null;
          company_id?: string | null;
          context?: Json | null;
        };
        Update: {
          id?: string;
          occurred_at?: string;
          level?: string;
          source?: string;
          message?: string;
          stack?: string | null;
          url?: string | null;
          user_id?: string | null;
          company_id?: string | null;
          context?: Json | null;
        };
        Relationships: [];
      };
      platform_financial_ledger: {
        Row: {
          id: string;
          entry_type: string;
          amount_cents: number;
          currency: string;
          company_id: string | null;
          subscription_id: string | null;
          promotion_redemption_id: string | null;
          payout_id: string | null;
          reference_type: string | null;
          reference_id: string | null;
          external_ref: string | null;
          idempotency_key: string | null;
          reconciliation_state: string;
          reconciled_at: string | null;
          reconciled_by: string | null;
          reverses_entry_id: string | null;
          actor_id: string | null;
          metadata: Json;
          created_at: string;
        };
        Insert: {
          id?: string;
          entry_type: string;
          amount_cents: number;
          currency: string;
          company_id?: string | null;
          subscription_id?: string | null;
          promotion_redemption_id?: string | null;
          payout_id?: string | null;
          reference_type?: string | null;
          reference_id?: string | null;
          external_ref?: string | null;
          idempotency_key?: string | null;
          reconciliation_state?: string;
          reconciled_at?: string | null;
          reconciled_by?: string | null;
          reverses_entry_id?: string | null;
          actor_id?: string | null;
          metadata?: Json;
          created_at?: string;
        };
        Update: {
          id?: string;
          entry_type?: string;
          amount_cents?: number;
          currency?: string;
          company_id?: string | null;
          subscription_id?: string | null;
          promotion_redemption_id?: string | null;
          payout_id?: string | null;
          reference_type?: string | null;
          reference_id?: string | null;
          external_ref?: string | null;
          idempotency_key?: string | null;
          reconciliation_state?: string;
          reconciled_at?: string | null;
          reconciled_by?: string | null;
          reverses_entry_id?: string | null;
          actor_id?: string | null;
          metadata?: Json;
          created_at?: string;
        };
        Relationships: [];
      };
      platform_observability: {
        Row: {
          id: boolean;
          sentry_dsn: string | null;
          sentry_org_slug: string | null;
          sentry_project_slug: string | null;
          sentry_environment: string | null;
          sentry_traces_sample_rate: number | null;
          grafana_url: string | null;
          grafana_dashboard_url: string | null;
          prometheus_url: string | null;
          prometheus_pushgateway_url: string | null;
          prometheus_scrape_token: string | null;
          tracking_enabled: boolean;
          updated_at: string;
          updated_by: string | null;
          gtm_container_id: string | null;
        };
        Insert: {
          id?: boolean;
          sentry_dsn?: string | null;
          sentry_org_slug?: string | null;
          sentry_project_slug?: string | null;
          sentry_environment?: string | null;
          sentry_traces_sample_rate?: number | null;
          grafana_url?: string | null;
          grafana_dashboard_url?: string | null;
          prometheus_url?: string | null;
          prometheus_pushgateway_url?: string | null;
          prometheus_scrape_token?: string | null;
          tracking_enabled?: boolean;
          updated_at?: string;
          updated_by?: string | null;
          gtm_container_id?: string | null;
        };
        Update: {
          id?: boolean;
          sentry_dsn?: string | null;
          sentry_org_slug?: string | null;
          sentry_project_slug?: string | null;
          sentry_environment?: string | null;
          sentry_traces_sample_rate?: number | null;
          grafana_url?: string | null;
          grafana_dashboard_url?: string | null;
          prometheus_url?: string | null;
          prometheus_pushgateway_url?: string | null;
          prometheus_scrape_token?: string | null;
          tracking_enabled?: boolean;
          updated_at?: string;
          updated_by?: string | null;
          gtm_container_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "platform_observability_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      platform_payment_settings: {
        Row: {
          id: string;
          provider: string;
          commission_bps: number;
          commission_flat_cents: number;
          min_fee_cents: number;
          enabled: boolean;
          notes: string | null;
          updated_at: string;
        };
        Insert: {
          id?: string;
          provider: string;
          commission_bps?: number;
          commission_flat_cents?: number;
          min_fee_cents?: number;
          enabled?: boolean;
          notes?: string | null;
          updated_at?: string;
        };
        Update: {
          id?: string;
          provider?: string;
          commission_bps?: number;
          commission_flat_cents?: number;
          min_fee_cents?: number;
          enabled?: boolean;
          notes?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      platform_promotion_redemptions: {
        Row: {
          id: string;
          promotion_id: string;
          company_id: string;
          subscription_id: string | null;
          redeemed_by: string | null;
          idempotency_key: string;
          status: string;
          discount_cents_applied: number | null;
          trial_days_applied: number | null;
          metadata: Json;
          created_at: string;
        };
        Insert: {
          id?: string;
          promotion_id: string;
          company_id: string;
          subscription_id?: string | null;
          redeemed_by?: string | null;
          idempotency_key: string;
          status?: string;
          discount_cents_applied?: number | null;
          trial_days_applied?: number | null;
          metadata?: Json;
          created_at?: string;
        };
        Update: {
          id?: string;
          promotion_id?: string;
          company_id?: string;
          subscription_id?: string | null;
          redeemed_by?: string | null;
          idempotency_key?: string;
          status?: string;
          discount_cents_applied?: number | null;
          trial_days_applied?: number | null;
          metadata?: Json;
          created_at?: string;
        };
        Relationships: [];
      };
      platform_promotions: {
        Row: {
          id: string;
          code: string;
          name: string;
          description: string | null;
          kind: string;
          discount_percent: number | null;
          discount_cents: number | null;
          trial_days: number | null;
          currency: string | null;
          applies_to_plan_id: string | null;
          max_redemptions: number | null;
          redemption_count: number;
          per_company_limit: number;
          starts_at: string | null;
          ends_at: string | null;
          is_active: boolean;
          created_by: string | null;
          metadata: Json;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          code: string;
          name: string;
          description?: string | null;
          kind: string;
          discount_percent?: number | null;
          discount_cents?: number | null;
          trial_days?: number | null;
          currency?: string | null;
          applies_to_plan_id?: string | null;
          max_redemptions?: number | null;
          redemption_count?: number;
          per_company_limit?: number;
          starts_at?: string | null;
          ends_at?: string | null;
          is_active?: boolean;
          created_by?: string | null;
          metadata?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          code?: string;
          name?: string;
          description?: string | null;
          kind?: string;
          discount_percent?: number | null;
          discount_cents?: number | null;
          trial_days?: number | null;
          currency?: string | null;
          applies_to_plan_id?: string | null;
          max_redemptions?: number | null;
          redemption_count?: number;
          per_company_limit?: number;
          starts_at?: string | null;
          ends_at?: string | null;
          is_active?: boolean;
          created_by?: string | null;
          metadata?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      platform_settings: {
        Row: {
          key: string;
          value: string | null;
          is_secret: boolean;
          category: string;
          description: string | null;
          updated_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          key: string;
          value?: string | null;
          is_secret?: boolean;
          category?: string;
          description?: string | null;
          updated_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          key?: string;
          value?: string | null;
          is_secret?: boolean;
          category?: string;
          description?: string | null;
          updated_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "platform_settings_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      post_categories: {
        Row: {
          post_id: string;
          category_id: string;
        };
        Insert: {
          post_id: string;
          category_id: string;
        };
        Update: {
          post_id?: string;
          category_id?: string;
        };
        Relationships: [];
      };
      post_operation_events: {
        Row: {
          id: string;
          operation_id: string;
          post_id: string | null;
          company_id: string | null;
          command: string;
          actor_id: string | null;
          result: Json;
          created_at: string;
        };
        Insert: {
          id?: string;
          operation_id: string;
          post_id?: string | null;
          company_id?: string | null;
          command: string;
          actor_id?: string | null;
          result?: Json;
          created_at?: string;
        };
        Update: {
          id?: string;
          operation_id?: string;
          post_id?: string | null;
          company_id?: string | null;
          command?: string;
          actor_id?: string | null;
          result?: Json;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "post_operation_events_actor_id_fkey";
            columns: ["actor_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      post_revisions: {
        Row: {
          id: string;
          post_id: string;
          version_no: unknown /* int4 */;
          snapshot: Json;
          reason: string | null;
          is_autosave: unknown /* bool */;
          created_by: string | null;
          created_at: unknown /* timestamptz */;
        };
        Insert: {
          id?: string;
          post_id: string;
          version_no: unknown /* int4 */;
          snapshot: Json;
          reason?: string | null;
          is_autosave?: unknown /* bool */;
          created_by?: string | null;
          created_at?: unknown /* timestamptz */;
        };
        Update: {
          id?: string;
          post_id?: string;
          version_no?: unknown /* int4 */;
          snapshot?: Json;
          reason?: string | null;
          is_autosave?: unknown /* bool */;
          created_by?: string | null;
          created_at?: unknown /* timestamptz */;
        };
        Relationships: [];
      };
      post_tags: {
        Row: {
          post_id: string;
          tag_id: string;
        };
        Insert: {
          post_id: string;
          tag_id: string;
        };
        Update: {
          post_id?: string;
          tag_id?: string;
        };
        Relationships: [];
      };
      posts: {
        Row: {
          id: string;
          company_id: string;
          slug: string;
          title: string;
          excerpt: string | null;
          content_json: Json;
          featured_media_id: string | null;
          status: string;
          trashed_at: string | null;
          published_at: string | null;
          scheduled_for: string | null;
          seo: Json;
          comment_status: string;
          operation_version: number;
          author_id: string | null;
          created_by: string | null;
          updated_by: string | null;
          created_at: string;
          updated_at: string;
          content_text: string | null;
          search_vector: string | null;
        };
        Insert: {
          id?: string;
          company_id: string;
          slug: string;
          title: string;
          excerpt?: string | null;
          content_json?: Json;
          featured_media_id?: string | null;
          status?: string;
          trashed_at?: string | null;
          published_at?: string | null;
          scheduled_for?: string | null;
          seo?: Json;
          comment_status?: string;
          operation_version?: number;
          author_id?: string | null;
          created_by?: string | null;
          updated_by?: string | null;
          created_at?: string;
          updated_at?: string;
          content_text?: string | null;
          search_vector?: string | null;
        };
        Update: {
          id?: string;
          company_id?: string;
          slug?: string;
          title?: string;
          excerpt?: string | null;
          content_json?: Json;
          featured_media_id?: string | null;
          status?: string;
          trashed_at?: string | null;
          published_at?: string | null;
          scheduled_for?: string | null;
          seo?: Json;
          comment_status?: string;
          operation_version?: number;
          author_id?: string | null;
          created_by?: string | null;
          updated_by?: string | null;
          created_at?: string;
          updated_at?: string;
          content_text?: string | null;
          search_vector?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "posts_author_id_fkey";
            columns: ["author_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "posts_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "posts_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "posts_featured_media_id_fkey";
            columns: ["featured_media_id"];
            isOneToOne: false;
            referencedRelation: "media_assets";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "posts_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          id: string;
          display_name: string | null;
          avatar_url: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          display_name?: string | null;
          avatar_url?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          display_name?: string | null;
          avatar_url?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "profiles_id_fkey";
            columns: ["id"];
            isOneToOne: true;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      rate_limits: {
        Row: {
          bucket: string;
          key: string;
          window_start: string;
          hits: number;
        };
        Insert: {
          bucket: string;
          key: string;
          window_start: string;
          hits?: number;
        };
        Update: {
          bucket?: string;
          key?: string;
          window_start?: string;
          hits?: number;
        };
        Relationships: [];
      };
      reminders: {
        Row: {
          id: string;
          company_id: string;
          booking_id: string;
          recipient_role: string;
          recipient_phone_e164: string | null;
          recipient_email: string | null;
          recipient_staff_id: string | null;
          channel: string;
          wave_key: string;
          scheduled_at: string;
          sent_at: string | null;
          status: string;
          error: string | null;
          provider: string;
          idempotency_key: string;
          payload: Json;
          provider_message_id: string | null;
          attempts: number;
        };
        Insert: {
          id?: string;
          company_id: string;
          booking_id: string;
          recipient_role: string;
          recipient_phone_e164?: string | null;
          recipient_email?: string | null;
          recipient_staff_id?: string | null;
          channel: string;
          wave_key: string;
          scheduled_at: string;
          sent_at?: string | null;
          status?: string;
          error?: string | null;
          provider?: string;
          idempotency_key: string;
          payload?: Json;
          provider_message_id?: string | null;
          attempts?: number;
        };
        Update: {
          id?: string;
          company_id?: string;
          booking_id?: string;
          recipient_role?: string;
          recipient_phone_e164?: string | null;
          recipient_email?: string | null;
          recipient_staff_id?: string | null;
          channel?: string;
          wave_key?: string;
          scheduled_at?: string;
          sent_at?: string | null;
          status?: string;
          error?: string | null;
          provider?: string;
          idempotency_key?: string;
          payload?: Json;
          provider_message_id?: string | null;
          attempts?: number;
        };
        Relationships: [
          {
            foreignKeyName: "reminders_booking_id_fkey";
            columns: ["booking_id"];
            isOneToOne: false;
            referencedRelation: "bookings";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reminders_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reminders_recipient_staff_id_fkey";
            columns: ["recipient_staff_id"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
        ];
      };
      reviews: {
        Row: {
          id: string;
          booking_id: string;
          company_id: string;
          customer_id: string;
          rating: number;
          title: string | null;
          body: string | null;
          is_published: boolean;
          owner_reply: string | null;
          owner_replied_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          booking_id: string;
          company_id: string;
          customer_id: string;
          rating: number;
          title?: string | null;
          body?: string | null;
          is_published?: boolean;
          owner_reply?: string | null;
          owner_replied_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          booking_id?: string;
          company_id?: string;
          customer_id?: string;
          rating?: number;
          title?: string | null;
          body?: string | null;
          is_published?: boolean;
          owner_reply?: string | null;
          owner_replied_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "reviews_booking_id_fkey";
            columns: ["booking_id"];
            isOneToOne: true;
            referencedRelation: "bookings";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reviews_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reviews_customer_id_fkey";
            columns: ["customer_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      role_permissions: {
        Row: {
          role: Database["public"]["Enums"]["app_role"];
          permission_key: string;
        };
        Insert: {
          role: Database["public"]["Enums"]["app_role"];
          permission_key: string;
        };
        Update: {
          role?: Database["public"]["Enums"]["app_role"];
          permission_key?: string;
        };
        Relationships: [
          {
            foreignKeyName: "role_permissions_permission_key_fkey";
            columns: ["permission_key"];
            isOneToOne: false;
            referencedRelation: "permissions";
            referencedColumns: ["key"];
          },
        ];
      };
      released_slots: {
        Row: {
          id: string;
          company_id: string;
          booking_id: string;
          service_id: string;
          staff_id: string;
          scheduled_at: string;
          released_at: string;
          status: string;
          offered_waitlist_entry_id: string | null;
          offered_at: string | null;
          resolution: string | null;
          cancel_reason: string | null;
          updated_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          booking_id: string;
          service_id: string;
          staff_id: string;
          scheduled_at: string;
          released_at?: string;
          status?: string;
          offered_waitlist_entry_id?: string | null;
          offered_at?: string | null;
          resolution?: string | null;
          cancel_reason?: string | null;
          updated_at?: string;
        };
        Update: {
          id?: string;
          company_id?: string;
          booking_id?: string;
          service_id?: string;
          staff_id?: string;
          scheduled_at?: string;
          released_at?: string;
          status?: string;
          offered_waitlist_entry_id?: string | null;
          offered_at?: string | null;
          resolution?: string | null;
          cancel_reason?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "released_slots_booking_id_fkey";
            columns: ["booking_id"];
            isOneToOne: true;
            referencedRelation: "bookings";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "released_slots_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "released_slots_offered_waitlist_entry_id_fkey";
            columns: ["offered_waitlist_entry_id"];
            isOneToOne: false;
            referencedRelation: "waitlist";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "released_slots_service_id_fkey";
            columns: ["service_id"];
            isOneToOne: false;
            referencedRelation: "services";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "released_slots_staff_id_fkey";
            columns: ["staff_id"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
        ];
      };
      routing_forms: {
        Row: {
          id: string;
          company_id: string;
          slug: string;
          name: string;
          questions: Json;
          routes: Json;
          enabled: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          slug: string;
          name: string;
          questions?: Json;
          routes?: Json;
          enabled?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          company_id?: string;
          slug?: string;
          name?: string;
          questions?: Json;
          routes?: Json;
          enabled?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "routing_forms_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
      routing_submissions: {
        Row: {
          id: string;
          form_id: string;
          company_id: string;
          answers: Json;
          matched_service_id: string | null;
          matched_staff_id: string | null;
          booking_id: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          form_id: string;
          company_id: string;
          answers?: Json;
          matched_service_id?: string | null;
          matched_staff_id?: string | null;
          booking_id?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          form_id?: string;
          company_id?: string;
          answers?: Json;
          matched_service_id?: string | null;
          matched_staff_id?: string | null;
          booking_id?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "routing_submissions_booking_id_fkey";
            columns: ["booking_id"];
            isOneToOne: false;
            referencedRelation: "bookings";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "routing_submissions_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "routing_submissions_form_id_fkey";
            columns: ["form_id"];
            isOneToOne: false;
            referencedRelation: "routing_forms";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "routing_submissions_matched_service_id_fkey";
            columns: ["matched_service_id"];
            isOneToOne: false;
            referencedRelation: "services";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "routing_submissions_matched_staff_id_fkey";
            columns: ["matched_staff_id"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
        ];
      };
      security_events: {
        Row: {
          id: string;
          tenant_id: string;
          event: string;
          actor: Json | null;
          severity: number;
          payload: Json | null;
          ip: string | null;
          user_agent: string | null;
          correlation: string | null;
          created_at: string;
          chain_hash: string | null;
        };
        Insert: {
          id?: string;
          tenant_id: string;
          event: string;
          actor?: Json | null;
          severity?: number;
          payload?: Json | null;
          ip?: string | null;
          user_agent?: string | null;
          correlation?: string | null;
          created_at?: string;
          chain_hash?: string | null;
        };
        Update: {
          id?: string;
          tenant_id?: string;
          event?: string;
          actor?: Json | null;
          severity?: number;
          payload?: Json | null;
          ip?: string | null;
          user_agent?: string | null;
          correlation?: string | null;
          created_at?: string;
          chain_hash?: string | null;
        };
        Relationships: [];
      };
      seo_keywords: {
        Row: {
          id: string;
          company_id: string | null;
          entity_type: Database["public"]["Enums"]["seo_entity_type"] | null;
          entity_id: string | null;
          keyword: string;
          last_position: number | null;
          last_checked: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          company_id?: string | null;
          entity_type?: Database["public"]["Enums"]["seo_entity_type"] | null;
          entity_id?: string | null;
          keyword: string;
          last_position?: number | null;
          last_checked?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          company_id?: string | null;
          entity_type?: Database["public"]["Enums"]["seo_entity_type"] | null;
          entity_id?: string | null;
          keyword?: string;
          last_position?: number | null;
          last_checked?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "seo_keywords_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
      seo_meta: {
        Row: {
          id: string;
          entity_type: Database["public"]["Enums"]["seo_entity_type"];
          entity_id: string;
          company_id: string | null;
          focus_keyword: string | null;
          title: string | null;
          description: string | null;
          canonical: string | null;
          og_title: string | null;
          og_description: string | null;
          og_image: string | null;
          twitter_card: string | null;
          robots_index: boolean;
          robots_follow: boolean;
          schema_type: string | null;
          schema_json: Json | null;
          breadcrumb_label: string | null;
          redirect_to: string | null;
          redirect_code: number | null;
          score: number;
          analysis: Json;
          updated_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          entity_type: Database["public"]["Enums"]["seo_entity_type"];
          entity_id: string;
          company_id?: string | null;
          focus_keyword?: string | null;
          title?: string | null;
          description?: string | null;
          canonical?: string | null;
          og_title?: string | null;
          og_description?: string | null;
          og_image?: string | null;
          twitter_card?: string | null;
          robots_index?: boolean;
          robots_follow?: boolean;
          schema_type?: string | null;
          schema_json?: Json | null;
          breadcrumb_label?: string | null;
          redirect_to?: string | null;
          redirect_code?: number | null;
          score?: number;
          analysis?: Json;
          updated_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          entity_type?: Database["public"]["Enums"]["seo_entity_type"];
          entity_id?: string;
          company_id?: string | null;
          focus_keyword?: string | null;
          title?: string | null;
          description?: string | null;
          canonical?: string | null;
          og_title?: string | null;
          og_description?: string | null;
          og_image?: string | null;
          twitter_card?: string | null;
          robots_index?: boolean;
          robots_follow?: boolean;
          schema_type?: string | null;
          schema_json?: Json | null;
          breadcrumb_label?: string | null;
          redirect_to?: string | null;
          redirect_code?: number | null;
          score?: number;
          analysis?: Json;
          updated_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "seo_meta_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
      seo_redirects: {
        Row: {
          id: string;
          company_id: string | null;
          from_path: string;
          to_path: string;
          status_code: number;
          hits: number;
          created_at: string;
          updated_at: string;
          active: boolean;
          created_by: string | null;
        };
        Insert: {
          id?: string;
          company_id?: string | null;
          from_path: string;
          to_path: string;
          status_code?: number;
          hits?: number;
          created_at?: string;
          updated_at?: string;
          active?: boolean;
          created_by?: string | null;
        };
        Update: {
          id?: string;
          company_id?: string | null;
          from_path?: string;
          to_path?: string;
          status_code?: number;
          hits?: number;
          created_at?: string;
          updated_at?: string;
          active?: boolean;
          created_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "seo_redirects_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "seo_redirects_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      seo_settings: {
        Row: {
          id: string;
          company_id: string | null;
          site_name: string | null;
          title_template: string | null;
          default_og_image: string | null;
          twitter_handle: string | null;
          organization_json: Json | null;
          enable_breadcrumbs: boolean;
          enable_faq_schema: boolean;
          noindex_archives: boolean;
          auto_internal_links: boolean;
          allow_ai_bots: boolean;
          disallow_paths: string[] | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          company_id?: string | null;
          site_name?: string | null;
          title_template?: string | null;
          default_og_image?: string | null;
          twitter_handle?: string | null;
          organization_json?: Json | null;
          enable_breadcrumbs?: boolean;
          enable_faq_schema?: boolean;
          noindex_archives?: boolean;
          auto_internal_links?: boolean;
          allow_ai_bots?: boolean;
          disallow_paths?: string[] | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          company_id?: string | null;
          site_name?: string | null;
          title_template?: string | null;
          default_og_image?: string | null;
          twitter_handle?: string | null;
          organization_json?: Json | null;
          enable_breadcrumbs?: boolean;
          enable_faq_schema?: boolean;
          noindex_archives?: boolean;
          auto_internal_links?: boolean;
          allow_ai_bots?: boolean;
          disallow_paths?: string[] | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "seo_settings_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: true;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
      services: {
        Row: {
          id: string;
          company_id: string;
          name: string;
          description: string | null;
          duration_minutes: number;
          price_cents: number;
          is_active: boolean;
          sort_order: number;
          created_at: string;
          updated_at: string;
          buffer_before_min: number;
          buffer_after_min: number;
          capacity: number;
          is_recurring: boolean;
          recurrence_rule: string | null;
          cancellation_window_hours: number;
          payment_mode: string;
          deposit_amount_cents: number;
          deposit_percent: number;
          currency: string;
          location_id: string | null;
          is_event: boolean;
          event_start_at: string | null;
          event_end_at: string | null;
          max_party_size: number;
          allow_group: boolean;
          min_notice_minutes: number;
          booking_window_days: number;
          assignment_mode: string;
          assigned_staff_ids: string[];
          daily_booking_cap: number | null;
          weekly_booking_cap: number | null;
          booking_questions: Json;
          cancellation_cutoff_hours: number;
          cancellation_fee_cents: number;
          reschedule_cutoff_hours: number;
          allow_self_reschedule: boolean;
          allow_self_cancel: boolean;
        };
        Insert: {
          id?: string;
          company_id: string;
          name: string;
          description?: string | null;
          duration_minutes?: number;
          price_cents?: number;
          is_active?: boolean;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
          buffer_before_min?: number;
          buffer_after_min?: number;
          capacity?: number;
          is_recurring?: boolean;
          recurrence_rule?: string | null;
          cancellation_window_hours?: number;
          payment_mode?: string;
          deposit_amount_cents?: number;
          deposit_percent?: number;
          currency?: string;
          location_id?: string | null;
          is_event?: boolean;
          event_start_at?: string | null;
          event_end_at?: string | null;
          max_party_size?: number;
          allow_group?: boolean;
          min_notice_minutes?: number;
          booking_window_days?: number;
          assignment_mode?: string;
          assigned_staff_ids?: string[];
          daily_booking_cap?: number | null;
          weekly_booking_cap?: number | null;
          booking_questions?: Json;
          cancellation_cutoff_hours?: number;
          cancellation_fee_cents?: number;
          reschedule_cutoff_hours?: number;
          allow_self_reschedule?: boolean;
          allow_self_cancel?: boolean;
        };
        Update: {
          id?: string;
          company_id?: string;
          name?: string;
          description?: string | null;
          duration_minutes?: number;
          price_cents?: number;
          is_active?: boolean;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
          buffer_before_min?: number;
          buffer_after_min?: number;
          capacity?: number;
          is_recurring?: boolean;
          recurrence_rule?: string | null;
          cancellation_window_hours?: number;
          payment_mode?: string;
          deposit_amount_cents?: number;
          deposit_percent?: number;
          currency?: string;
          location_id?: string | null;
          is_event?: boolean;
          event_start_at?: string | null;
          event_end_at?: string | null;
          max_party_size?: number;
          allow_group?: boolean;
          min_notice_minutes?: number;
          booking_window_days?: number;
          assignment_mode?: string;
          assigned_staff_ids?: string[];
          daily_booking_cap?: number | null;
          weekly_booking_cap?: number | null;
          booking_questions?: Json;
          cancellation_cutoff_hours?: number;
          cancellation_fee_cents?: number;
          reschedule_cutoff_hours?: number;
          allow_self_reschedule?: boolean;
          allow_self_cancel?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: "services_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "services_location_id_fkey";
            columns: ["location_id"];
            isOneToOne: false;
            referencedRelation: "locations";
            referencedColumns: ["id"];
          },
        ];
      };
      sso_configs: {
        Row: {
          id: string;
          company_id: string;
          protocol: string;
          saml_entity_id: string | null;
          saml_sso_url: string | null;
          saml_certificate: string | null;
          saml_name_id_format: string | null;
          oidc_issuer: string | null;
          oidc_client_id: string | null;
          oidc_client_secret: string | null;
          oidc_scopes: string | null;
          domain_allowlist: string[] | null;
          attribute_mapping: Json | null;
          jit_provisioning: boolean;
          active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          protocol: string;
          saml_entity_id?: string | null;
          saml_sso_url?: string | null;
          saml_certificate?: string | null;
          saml_name_id_format?: string | null;
          oidc_issuer?: string | null;
          oidc_client_id?: string | null;
          oidc_client_secret?: string | null;
          oidc_scopes?: string | null;
          domain_allowlist?: string[] | null;
          attribute_mapping?: Json | null;
          jit_provisioning?: boolean;
          active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          company_id?: string;
          protocol?: string;
          saml_entity_id?: string | null;
          saml_sso_url?: string | null;
          saml_certificate?: string | null;
          saml_name_id_format?: string | null;
          oidc_issuer?: string | null;
          oidc_client_id?: string | null;
          oidc_client_secret?: string | null;
          oidc_scopes?: string | null;
          domain_allowlist?: string[] | null;
          attribute_mapping?: Json | null;
          jit_provisioning?: boolean;
          active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "sso_configs_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
      staff_availability: {
        Row: {
          id: string;
          staff_id: string;
          location_id: string | null;
          weekday: number;
          start_time: string;
          end_time: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          staff_id: string;
          location_id?: string | null;
          weekday: number;
          start_time: string;
          end_time: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          staff_id?: string;
          location_id?: string | null;
          weekday?: number;
          start_time?: string;
          end_time?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "staff_availability_location_id_fkey";
            columns: ["location_id"];
            isOneToOne: false;
            referencedRelation: "locations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "staff_availability_staff_id_fkey";
            columns: ["staff_id"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
        ];
      };
      staff_calendar_connections: {
        Row: {
          id: string;
          staff_id: string;
          company_id: string;
          provider: string;
          google_email: string | null;
          calendar_id: string;
          access_token: string;
          refresh_token: string;
          token_expires_at: string | null;
          sync_token: string | null;
          last_sync_at: string | null;
          created_at: string;
          updated_at: string;
          sync_status: string;
          last_sync_error: string | null;
          last_sync_event_count: number;
        };
        Insert: {
          id?: string;
          staff_id: string;
          company_id: string;
          provider?: string;
          google_email?: string | null;
          calendar_id?: string;
          access_token: string;
          refresh_token: string;
          token_expires_at?: string | null;
          sync_token?: string | null;
          last_sync_at?: string | null;
          created_at?: string;
          updated_at?: string;
          sync_status?: string;
          last_sync_error?: string | null;
          last_sync_event_count?: number;
        };
        Update: {
          id?: string;
          staff_id?: string;
          company_id?: string;
          provider?: string;
          google_email?: string | null;
          calendar_id?: string;
          access_token?: string;
          refresh_token?: string;
          token_expires_at?: string | null;
          sync_token?: string | null;
          last_sync_at?: string | null;
          created_at?: string;
          updated_at?: string;
          sync_status?: string;
          last_sync_error?: string | null;
          last_sync_event_count?: number;
        };
        Relationships: [
          {
            foreignKeyName: "staff_calendar_connections_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "staff_calendar_connections_staff_id_fkey";
            columns: ["staff_id"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
        ];
      };
      staff_calendar_busy_blocks: {
        Row: {
          id: string;
          company_id: string;
          staff_id: string;
          provider: string;
          source_event_id: string;
          starts_at: string;
          ends_at: string;
          title: string | null;
          synced_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          staff_id: string;
          provider: string;
          source_event_id: string;
          starts_at: string;
          ends_at: string;
          title?: string | null;
          synced_at?: string;
        };
        Update: {
          id?: string;
          company_id?: string;
          staff_id?: string;
          provider?: string;
          source_event_id?: string;
          starts_at?: string;
          ends_at?: string;
          title?: string | null;
          synced_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "staff_calendar_busy_blocks_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "staff_calendar_busy_blocks_staff_id_fkey";
            columns: ["staff_id"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
        ];
      };
      staff_hour_overrides: {
        Row: {
          id: string;
          staff_id: string;
          company_id: string;
          override_date: string;
          is_closed: boolean;
          start_time: string | null;
          end_time: string | null;
          note: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          staff_id: string;
          company_id: string;
          override_date: string;
          is_closed?: boolean;
          start_time?: string | null;
          end_time?: string | null;
          note?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          staff_id?: string;
          company_id?: string;
          override_date?: string;
          is_closed?: boolean;
          start_time?: string | null;
          end_time?: string | null;
          note?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "staff_hour_overrides_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "staff_hour_overrides_staff_id_fkey";
            columns: ["staff_id"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
        ];
      };
      staff_members: {
        Row: {
          id: string;
          company_id: string;
          user_id: string | null;
          display_name: string;
          title: string | null;
          bio: string | null;
          avatar_url: string | null;
          sort_order: number;
          created_at: string;
          updated_at: string;
          location_id: string | null;
          is_active: boolean;
        };
        Insert: {
          id?: string;
          company_id: string;
          user_id?: string | null;
          display_name: string;
          title?: string | null;
          bio?: string | null;
          avatar_url?: string | null;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
          location_id?: string | null;
          is_active?: boolean;
        };
        Update: {
          id?: string;
          company_id?: string;
          user_id?: string | null;
          display_name?: string;
          title?: string | null;
          bio?: string | null;
          avatar_url?: string | null;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
          location_id?: string | null;
          is_active?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: "staff_members_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "staff_members_location_id_fkey";
            columns: ["location_id"];
            isOneToOne: false;
            referencedRelation: "locations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "staff_members_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      staff_time_off: {
        Row: {
          id: string;
          staff_id: string;
          starts_at: string;
          ends_at: string;
          reason: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          staff_id: string;
          starts_at: string;
          ends_at: string;
          reason?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          staff_id?: string;
          starts_at?: string;
          ends_at?: string;
          reason?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "staff_time_off_staff_id_fkey";
            columns: ["staff_id"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
        ];
      };
      step_up_confirmations: {
        Row: {
          id: string;
          user_id: string;
          confirmed_at: string;
          expires_at: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          confirmed_at?: string;
          expires_at: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          confirmed_at?: string;
          expires_at?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      subscription_events: {
        Row: {
          id: string;
          company_id: string;
          subscription_id: string | null;
          actor_id: string | null;
          event: string;
          from_plan_id: string | null;
          to_plan_id: string | null;
          from_status: string | null;
          to_status: string | null;
          reason: string | null;
          metadata: Json;
          created_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          subscription_id?: string | null;
          actor_id?: string | null;
          event: string;
          from_plan_id?: string | null;
          to_plan_id?: string | null;
          from_status?: string | null;
          to_status?: string | null;
          reason?: string | null;
          metadata?: Json;
          created_at?: string;
        };
        Update: {
          id?: string;
          company_id?: string;
          subscription_id?: string | null;
          actor_id?: string | null;
          event?: string;
          from_plan_id?: string | null;
          to_plan_id?: string | null;
          from_status?: string | null;
          to_status?: string | null;
          reason?: string | null;
          metadata?: Json;
          created_at?: string;
        };
        Relationships: [];
      };
      subscriptions: {
        Row: {
          id: string;
          company_id: string;
          plan_id: string;
          status: string;
          current_period_start: string | null;
          current_period_end: string | null;
          stripe_subscription_id: string | null;
          stripe_customer_id: string | null;
          cancel_at_period_end: boolean;
          created_at: string;
          updated_at: string;
          trial_ends_at: string | null;
          plan_version_id: string | null;
          price_cents_snapshot: number | null;
          currency_snapshot: string | null;
          billing_interval_snapshot: string | null;
        };
        Insert: {
          id?: string;
          company_id: string;
          plan_id: string;
          status?: string;
          current_period_start?: string | null;
          current_period_end?: string | null;
          stripe_subscription_id?: string | null;
          stripe_customer_id?: string | null;
          cancel_at_period_end?: boolean;
          created_at?: string;
          updated_at?: string;
          trial_ends_at?: string | null;
          plan_version_id?: string | null;
          price_cents_snapshot?: number | null;
          currency_snapshot?: string | null;
          billing_interval_snapshot?: string | null;
        };
        Update: {
          id?: string;
          company_id?: string;
          plan_id?: string;
          status?: string;
          current_period_start?: string | null;
          current_period_end?: string | null;
          stripe_subscription_id?: string | null;
          stripe_customer_id?: string | null;
          cancel_at_period_end?: boolean;
          created_at?: string;
          updated_at?: string;
          trial_ends_at?: string | null;
        };
        plan_version_id?: string | null;
        price_cents_snapshot?: number | null;
        currency_snapshot?: string | null;
        billing_interval_snapshot?: string | null;
        Relationships: [
          {
            foreignKeyName: "subscriptions_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: true;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "subscriptions_plan_id_fkey";
            columns: ["plan_id"];
            isOneToOne: false;
            referencedRelation: "plans";
            referencedColumns: ["id"];
          },
        ];
      };
      platform_incidents: {
        Row: {
          id: string;
          title: string;
          severity: string;
          status: string;
          source: string;
          source_ref: string | null;
          company_id: string | null;
          opened_by: string | null;
          resolved_by: string | null;
          resolved_at: string | null;
          resolution: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          title: string;
          severity?: string;
          status?: string;
          source?: string;
          source_ref?: string | null;
          company_id?: string | null;
          opened_by?: string | null;
          resolved_by?: string | null;
          resolved_at?: string | null;
          resolution?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          title?: string;
          severity?: string;
          status?: string;
          source?: string;
          source_ref?: string | null;
          company_id?: string | null;
          opened_by?: string | null;
          resolved_by?: string | null;
          resolved_at?: string | null;
          resolution?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      platform_incident_notes: {
        Row: {
          id: string;
          incident_id: string;
          author_id: string | null;
          body: string;
          status_from: string | null;
          status_to: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          incident_id: string;
          author_id?: string | null;
          body: string;
          status_from?: string | null;
          status_to?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          incident_id?: string;
          author_id?: string | null;
          body?: string;
          status_from?: string | null;
          status_to?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      support_ticket_notes: {
        Row: {
          id: string;
          ticket_id: string;
          author_id: string | null;
          body: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          ticket_id: string;
          author_id?: string | null;
          body: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          ticket_id?: string;
          author_id?: string | null;
          body?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      support_tickets: {
        Row: {
          id: string;
          user_id: string | null;
          contact_email: string;
          subject: string;
          message: string;
          category: Database["public"]["Enums"]["support_ticket_category"];
          status: Database["public"]["Enums"]["support_ticket_status"];
          priority: number;
          assigned_to: string | null;
          admin_notes: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string | null;
          contact_email: string;
          subject: string;
          message: string;
          category?: Database["public"]["Enums"]["support_ticket_category"];
          status?: Database["public"]["Enums"]["support_ticket_status"];
          priority?: number;
          assigned_to?: string | null;
          admin_notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string | null;
          contact_email?: string;
          subject?: string;
          message?: string;
          category?: Database["public"]["Enums"]["support_ticket_category"];
          status?: Database["public"]["Enums"]["support_ticket_status"];
          priority?: number;
          assigned_to?: string | null;
          admin_notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "support_tickets_assigned_to_fkey";
            columns: ["assigned_to"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "support_tickets_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      system_updates: {
        Row: {
          id: string;
          target_tag: string;
          status: string;
          requested_by: string | null;
          created_at: string;
          started_at: string | null;
          finished_at: string | null;
          error: string | null;
          previous_tag: string | null;
          log: string;
          progress: Json;
          kind: string;
        };
        Insert: {
          id?: string;
          target_tag: string;
          status?: string;
          requested_by?: string | null;
          created_at?: string;
          started_at?: string | null;
          finished_at?: string | null;
          error?: string | null;
          previous_tag?: string | null;
          log?: string;
          progress?: Json;
          kind?: string;
        };
        Update: {
          id?: string;
          target_tag?: string;
          status?: string;
          requested_by?: string | null;
          created_at?: string;
          started_at?: string | null;
          finished_at?: string | null;
          error?: string | null;
          previous_tag?: string | null;
          log?: string;
          progress?: Json;
          kind?: string;
        };
        Relationships: [
          {
            foreignKeyName: "system_updates_requested_by_fkey";
            columns: ["requested_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      tags: {
        Row: {
          id: string;
          company_id: string;
          name: string;
          slug: string;
          created_by: string | null;
          created_at: unknown /* timestamptz */;
          updated_at: unknown /* timestamptz */;
        };
        Insert: {
          id?: string;
          company_id: string;
          name: string;
          slug: string;
          created_by?: string | null;
          created_at?: unknown /* timestamptz */;
          updated_at?: unknown /* timestamptz */;
        };
        Update: {
          id?: string;
          company_id?: string;
          name?: string;
          slug?: string;
          created_by?: string | null;
          created_at?: unknown /* timestamptz */;
          updated_at?: unknown /* timestamptz */;
        };
        Relationships: [];
      };
      tenant_blocklists: {
        Row: {
          id: string;
          tenant_id: string;
          scope: string;
          entry_type: string;
          entry_value: string;
          reason: string;
          created_by: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          tenant_id: string;
          scope: string;
          entry_type: string;
          entry_value: string;
          reason?: string;
          created_by: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          tenant_id?: string;
          scope?: string;
          entry_type?: string;
          entry_value?: string;
          reason?: string;
          created_by?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      tenant_domains: {
        Row: {
          id: string;
          company_id: string;
          hostname: string;
          is_primary: boolean;
          verification_method: Database["public"]["Enums"]["tenant_domain_verify_method"];
          verification_token: string;
          status: Database["public"]["Enums"]["tenant_domain_status"];
          last_checked_at: string | null;
          check_attempts: number;
          cert_status: Database["public"]["Enums"]["tenant_domain_cert_status"];
          cert_last_issued_at: string | null;
          cert_renews_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          hostname: string;
          is_primary?: boolean;
          verification_method?: Database["public"]["Enums"]["tenant_domain_verify_method"];
          verification_token: string;
          status?: Database["public"]["Enums"]["tenant_domain_status"];
          last_checked_at?: string | null;
          check_attempts?: number;
          cert_status?: Database["public"]["Enums"]["tenant_domain_cert_status"];
          cert_last_issued_at?: string | null;
          cert_renews_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          company_id?: string;
          hostname?: string;
          is_primary?: boolean;
          verification_method?: Database["public"]["Enums"]["tenant_domain_verify_method"];
          verification_token?: string;
          status?: Database["public"]["Enums"]["tenant_domain_status"];
          last_checked_at?: string | null;
          check_attempts?: number;
          cert_status?: Database["public"]["Enums"]["tenant_domain_cert_status"];
          cert_last_issued_at?: string | null;
          cert_renews_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "tenant_domains_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
      tenant_tickets: {
        Row: {
          id: string;
          company_id: string;
          created_by: string;
          assigned_to: string | null;
          subject: string;
          body: string | null;
          status: string;
          priority: string;
          customer_email: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          created_by: string;
          assigned_to?: string | null;
          subject: string;
          body?: string | null;
          status?: string;
          priority?: string;
          customer_email?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          company_id?: string;
          created_by?: string;
          assigned_to?: string | null;
          subject?: string;
          body?: string | null;
          status?: string;
          priority?: string;
          customer_email?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "tenant_tickets_assigned_to_fkey";
            columns: ["assigned_to"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tenant_tickets_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tenant_tickets_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      testimonials: {
        Row: {
          id: string;
          quote: string;
          author_name: string;
          author_role: string | null;
          author_avatar_url: string | null;
          rating: number;
          is_published: boolean;
          sort_order: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          quote: string;
          author_name: string;
          author_role?: string | null;
          author_avatar_url?: string | null;
          rating?: number;
          is_published?: boolean;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          quote?: string;
          author_name?: string;
          author_role?: string | null;
          author_avatar_url?: string | null;
          rating?: number;
          is_published?: boolean;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      user_custom_roles: {
        Row: {
          user_id: string;
          custom_role_id: string;
          assigned_at: string;
        };
        Insert: {
          user_id: string;
          custom_role_id: string;
          assigned_at?: string;
        };
        Update: {
          user_id?: string;
          custom_role_id?: string;
          assigned_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "user_custom_roles_custom_role_id_fkey";
            columns: ["custom_role_id"];
            isOneToOne: false;
            referencedRelation: "custom_roles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "user_custom_roles_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      user_roles: {
        Row: {
          id: string;
          user_id: string;
          role: Database["public"]["Enums"]["app_role"];
        };
        Insert: {
          id?: string;
          user_id: string;
          role: Database["public"]["Enums"]["app_role"];
        };
        Update: {
          id?: string;
          user_id?: string;
          role?: Database["public"]["Enums"]["app_role"];
        };
        Relationships: [
          {
            foreignKeyName: "user_roles_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      user_sessions: {
        Row: {
          id: string;
          user_id: string;
          company_id: string | null;
          ip: string | null;
          user_agent: string | null;
          created_at: string;
          last_active_at: string | null;
          expires_at: string;
          revoked: boolean;
          revoked_at: string | null;
        };
        Insert: {
          id?: string;
          user_id: string;
          company_id?: string | null;
          ip?: string | null;
          user_agent?: string | null;
          created_at?: string;
          last_active_at?: string | null;
          expires_at?: string;
          revoked?: boolean;
          revoked_at?: string | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          company_id?: string | null;
          ip?: string | null;
          user_agent?: string | null;
          created_at?: string;
          last_active_at?: string | null;
          expires_at?: string;
          revoked?: boolean;
          revoked_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "user_sessions_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
      visitor_personas: {
        Row: {
          id: string;
          company_id: string | null;
          fingerprint_hash: string;
          ip_address: string | null;
          cf_connecting_ip: string | null;
          country: string | null;
          city: string | null;
          user_agent: string | null;
          browser: string | null;
          os: string | null;
          device_class: string | null;
          screen_res: string | null;
          language: string | null;
          referrer: string | null;
          utm_source: string | null;
          utm_medium: string | null;
          utm_campaign: string | null;
          journey_pages: string[] | null;
          lead_score: number | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          company_id?: string | null;
          fingerprint_hash: string;
          ip_address?: string | null;
          cf_connecting_ip?: string | null;
          country?: string | null;
          city?: string | null;
          user_agent?: string | null;
          browser?: string | null;
          os?: string | null;
          device_class?: string | null;
          screen_res?: string | null;
          language?: string | null;
          referrer?: string | null;
          utm_source?: string | null;
          utm_medium?: string | null;
          utm_campaign?: string | null;
          journey_pages?: string[] | null;
          lead_score?: number | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          company_id?: string | null;
          fingerprint_hash?: string;
          ip_address?: string | null;
          cf_connecting_ip?: string | null;
          country?: string | null;
          city?: string | null;
          user_agent?: string | null;
          browser?: string | null;
          os?: string | null;
          device_class?: string | null;
          screen_res?: string | null;
          language?: string | null;
          referrer?: string | null;
          utm_source?: string | null;
          utm_medium?: string | null;
          utm_campaign?: string | null;
          journey_pages?: string[] | null;
          lead_score?: number | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "visitor_personas_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
      voice_call_schedules: {
        Row: {
          id: string;
          company_id: string;
          booking_id: string;
          call_role: string;
          e164: string;
          status: string;
          provider: string;
          attempts: number;
          max_attempts: number;
          next_attempt_at: string | null;
          last_error: string | null;
          booking_reference: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          booking_id: string;
          call_role: string;
          e164: string;
          status?: string;
          provider?: string;
          attempts?: number;
          max_attempts?: number;
          next_attempt_at?: string | null;
          last_error?: string | null;
          booking_reference?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          company_id?: string;
          booking_id?: string;
          call_role?: string;
          e164?: string;
          status?: string;
          provider?: string;
          attempts?: number;
          max_attempts?: number;
          next_attempt_at?: string | null;
          last_error?: string | null;
          booking_reference?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "voice_call_schedules_booking_id_fkey";
            columns: ["booking_id"];
            isOneToOne: false;
            referencedRelation: "bookings";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "voice_call_schedules_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
      waitlist: {
        Row: {
          id: string;
          company_id: string;
          service_id: string;
          staff_id: string | null;
          customer_name: string;
          customer_email: string;
          customer_phone: string | null;
          preferred_from: string | null;
          preferred_to: string | null;
          party_size: number;
          status: string;
          notified_at: string | null;
          notify_token: string | null;
          created_at: string;
          updated_at: string;
          offer_expires_at: string | null;
          offered_booking_id: string | null;
        };
        Insert: {
          id?: string;
          company_id: string;
          service_id: string;
          staff_id?: string | null;
          customer_name: string;
          customer_email: string;
          customer_phone?: string | null;
          preferred_from?: string | null;
          preferred_to?: string | null;
          party_size?: number;
          status?: string;
          notified_at?: string | null;
          notify_token?: string | null;
          created_at?: string;
          updated_at?: string;
          offer_expires_at?: string | null;
          offered_booking_id?: string | null;
        };
        Update: {
          id?: string;
          company_id?: string;
          service_id?: string;
          staff_id?: string | null;
          customer_name?: string;
          customer_email?: string;
          customer_phone?: string | null;
          preferred_from?: string | null;
          preferred_to?: string | null;
          party_size?: number;
          status?: string;
          notified_at?: string | null;
          notify_token?: string | null;
          created_at?: string;
          updated_at?: string;
          offer_expires_at?: string | null;
          offered_booking_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "waitlist_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "waitlist_service_id_fkey";
            columns: ["service_id"];
            isOneToOne: false;
            referencedRelation: "services";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "waitlist_staff_id_fkey";
            columns: ["staff_id"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
        ];
      };
      wallet_ledger: {
        Row: {
          id: string;
          company_id: string;
          booking_id: string | null;
          kind: string;
          amount_cents: number;
          currency: string;
          description: string | null;
          external_ref: string | null;
          created_at: string;
          provider: string | null;
          gross_cents: number | null;
          platform_fee_cents: number;
          net_to_tenant_cents: number | null;
          payout_id: string | null;
          payout_status: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          booking_id?: string | null;
          kind: string;
          amount_cents: number;
          currency?: string;
          description?: string | null;
          external_ref?: string | null;
          created_at?: string;
          provider?: string | null;
          gross_cents?: number | null;
          platform_fee_cents?: number;
          net_to_tenant_cents?: number | null;
          payout_id?: string | null;
          payout_status?: string;
        };
        Update: {
          id?: string;
          company_id?: string;
          booking_id?: string | null;
          kind?: string;
          amount_cents?: number;
          currency?: string;
          description?: string | null;
          external_ref?: string | null;
          created_at?: string;
          provider?: string | null;
          gross_cents?: number | null;
          platform_fee_cents?: number;
          net_to_tenant_cents?: number | null;
          payout_id?: string | null;
          payout_status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "wallet_ledger_booking_id_fkey";
            columns: ["booking_id"];
            isOneToOne: false;
            referencedRelation: "bookings";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "wallet_ledger_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "wallet_ledger_payout_id_fkey";
            columns: ["payout_id"];
            isOneToOne: false;
            referencedRelation: "payouts";
            referencedColumns: ["id"];
          },
        ];
      };
      webhook_deliveries: {
        Row: {
          id: string;
          webhook_id: string;
          event: string;
          payload: Json;
          status_code: number | null;
          response_body: string | null;
          attempts: number;
          next_retry_at: string | null;
          delivered_at: string | null;
          error: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          webhook_id: string;
          event: string;
          payload: Json;
          status_code?: number | null;
          response_body?: string | null;
          attempts?: number;
          next_retry_at?: string | null;
          delivered_at?: string | null;
          error?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          webhook_id?: string;
          event?: string;
          payload?: Json;
          status_code?: number | null;
          response_body?: string | null;
          attempts?: number;
          next_retry_at?: string | null;
          delivered_at?: string | null;
          error?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "webhook_deliveries_webhook_id_fkey";
            columns: ["webhook_id"];
            isOneToOne: false;
            referencedRelation: "outbound_webhooks";
            referencedColumns: ["id"];
          },
        ];
      };
      workflow_runs: {
        Row: {
          id: string;
          workflow_id: string;
          booking_id: string | null;
          scheduled_for: string;
          sent_at: string | null;
          status: string;
          error: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          workflow_id: string;
          booking_id?: string | null;
          scheduled_for: string;
          sent_at?: string | null;
          status?: string;
          error?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          workflow_id?: string;
          booking_id?: string | null;
          scheduled_for?: string;
          sent_at?: string | null;
          status?: string;
          error?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "workflow_runs_booking_id_fkey";
            columns: ["booking_id"];
            isOneToOne: false;
            referencedRelation: "bookings";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "workflow_runs_workflow_id_fkey";
            columns: ["workflow_id"];
            isOneToOne: false;
            referencedRelation: "workflows";
            referencedColumns: ["id"];
          },
        ];
      };
      workflows: {
        Row: {
          id: string;
          company_id: string;
          name: string;
          enabled: boolean;
          trigger: string;
          offset_minutes: number;
          channel: string;
          subject: string | null;
          body: string;
          service_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          name: string;
          enabled?: boolean;
          trigger: string;
          offset_minutes?: number;
          channel?: string;
          subject?: string | null;
          body: string;
          service_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          company_id?: string;
          name?: string;
          enabled?: boolean;
          trigger?: string;
          offset_minutes?: number;
          channel?: string;
          subject?: string | null;
          body?: string;
          service_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "workflows_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "workflows_service_id_fkey";
            columns: ["service_id"];
            isOneToOne: false;
            referencedRelation: "services";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      db_query_hotspots: {
        Row: {
          query_hash: string | null;
          query_preview: string | null;
          calls: number | null;
          total_ms: number | null;
          mean_ms: number | null;
          max_ms: number | null;
          per_call_ms: number | null;
          row_count: number | null;
          cache_hits: number | null;
          disk_reads: number | null;
        };
        Relationships: [];
      };
      pg_stat_statements: {
        Row: {
          userid: unknown /* oid */ | null;
          dbid: unknown /* oid */ | null;
          toplevel: unknown /* bool */ | null;
          queryid: unknown /* int8 */ | null;
          query: string | null;
          plans: unknown /* int8 */ | null;
          total_plan_time: unknown /* float8 */ | null;
          min_plan_time: unknown /* float8 */ | null;
          max_plan_time: unknown /* float8 */ | null;
          mean_plan_time: unknown /* float8 */ | null;
          stddev_plan_time: unknown /* float8 */ | null;
          calls: unknown /* int8 */ | null;
          total_exec_time: unknown /* float8 */ | null;
          min_exec_time: unknown /* float8 */ | null;
          max_exec_time: unknown /* float8 */ | null;
          mean_exec_time: unknown /* float8 */ | null;
          stddev_exec_time: unknown /* float8 */ | null;
          rows: unknown /* int8 */ | null;
          shared_blks_hit: unknown /* int8 */ | null;
          shared_blks_read: unknown /* int8 */ | null;
          shared_blks_dirtied: unknown /* int8 */ | null;
          shared_blks_written: unknown /* int8 */ | null;
          local_blks_hit: unknown /* int8 */ | null;
          local_blks_read: unknown /* int8 */ | null;
          local_blks_dirtied: unknown /* int8 */ | null;
          local_blks_written: unknown /* int8 */ | null;
          temp_blks_read: unknown /* int8 */ | null;
          temp_blks_written: unknown /* int8 */ | null;
          shared_blk_read_time: unknown /* float8 */ | null;
          shared_blk_write_time: unknown /* float8 */ | null;
          local_blk_read_time: unknown /* float8 */ | null;
          local_blk_write_time: unknown /* float8 */ | null;
          temp_blk_read_time: unknown /* float8 */ | null;
          temp_blk_write_time: unknown /* float8 */ | null;
          wal_records: unknown /* int8 */ | null;
          wal_fpi: unknown /* int8 */ | null;
          wal_bytes: number | null;
          wal_buffers_full: unknown /* int8 */ | null;
          jit_functions: unknown /* int8 */ | null;
          jit_generation_time: unknown /* float8 */ | null;
          jit_inlining_count: unknown /* int8 */ | null;
          jit_inlining_time: unknown /* float8 */ | null;
          jit_optimization_count: unknown /* int8 */ | null;
          jit_optimization_time: unknown /* float8 */ | null;
          jit_emission_count: unknown /* int8 */ | null;
          jit_emission_time: unknown /* float8 */ | null;
          jit_deform_count: unknown /* int8 */ | null;
          jit_deform_time: unknown /* float8 */ | null;
          parallel_workers_to_launch: unknown /* int8 */ | null;
          parallel_workers_launched: unknown /* int8 */ | null;
          stats_since: unknown /* timestamptz */ | null;
          minmax_stats_since: unknown /* timestamptz */ | null;
        };
        Relationships: [];
      };
      pg_stat_statements_info: {
        Row: {
          dealloc: unknown /* int8 */ | null;
          stats_reset: unknown /* timestamptz */ | null;
        };
        Relationships: [];
      };
      published_pages: {
        Row: {
          page_id: string | null;
          company_id: string | null;
          slug: string | null;
          title: string | null;
          page_seo: Json | null;
          published_at: string | null;
          version_id: string | null;
          version_no: number | null;
          blocks: Json | null;
          version_seo: Json | null;
        };
        Relationships: [];
      };
      published_posts: {
        Row: {
          post_id: string | null;
          company_id: string | null;
          slug: string | null;
          title: string | null;
          excerpt: string | null;
          content_json: Json | null;
          post_seo: Json | null;
          published_at: unknown /* timestamptz */ | null;
          company_slug: string | null;
        };
        Relationships: [];
      };
    };
    Functions: {
      admin_set_subscription_status: {
        Args: {
          _subscription_id: string;
          _status: string;
          _reason?: string | null;
          _cancel_at_period_end?: boolean | null;
          _trial_ends_at?: string | null;
          _current_period_end?: string | null;
        };
        Returns: Json;
      };
      admin_set_tenant_plan: {
        Args: {
          _company_id: string;
          _plan_id: string;
          _reason?: string | null;
        };
        Returns: Json;
      };
      admin_set_tenant_suspension: {
        Args: {
          _company_id: string;
          _suspended: boolean;
          _reason?: string | null;
        };
        Returns: Json;
      };
      array_to_halfvec: {
        Args: {
          double: Json[];
          arg2: number;
          arg3: boolean;
        };
        Returns: Json;
      };
      array_to_sparsevec: {
        Args: {
          arg1: number[];
          arg2: number;
          arg3: boolean;
        };
        Returns: Json;
      };
      array_to_vector: {
        Args: {
          arg1: number[];
          arg2: number;
          arg3: boolean;
        };
        Returns: Json;
      };
      assert_booking_cancellation_work_integrity: {
        Args: Record<string, never>;
        Returns: Json;
      };
      assert_booking_communication_intent_event_integrity: {
        Args: Record<string, never>;
        Returns: Json;
      };
      assert_booking_communication_intent_integrity: {
        Args: Record<string, never>;
        Returns: Json;
      };
      assert_booking_embed_event_integrity: {
        Args: Record<string, never>;
        Returns: Json;
      };
      assert_governed_developer_key_event_integrity: {
        Args: Record<string, never>;
        Returns: Json;
      };
      assert_governed_developer_key_integrity: {
        Args: Record<string, never>;
        Returns: Json;
      };
      assert_governed_developer_key_manager: {
        Args: {
          _company_id: string;
        };
        Returns: undefined;
      };
      assert_governed_page_blocks: {
        Args: {
          _blocks: Json;
        };
        Returns: undefined;
      };
      admit_booking_for_operator: {
        Args: {
          _company_id: string;
          _service_id: string;
          _staff_id: string | null;
          _scheduled_at: string;
          _customer_name: string;
          _customer_email: string | null;
          _customer_phone: string | null;
          _notes: string | null;
          _party_size: number;
          _question_answers: Json;
          _operation_id: string;
          _location_id?: string | null;
          _blocklist_override?: boolean;
          _blocklist_override_reason?: string | null;
          _expected_staff_ids?: string[] | null;
        };
        Returns: Json;
      };
      availability_slots_authoritative: {
        Args: {
          _company_id: string;
          _service_id: string;
          _staff_id: string | null;
          _local_date: string;
          _party_size?: number;
          _location_id?: string | null;
        };
        Returns: { start_at: string; end_at: string; schedule_version: number }[];
      };
      binary_quantize: {
        Args: {
          arg1: Json;
        };
        Returns: Json;
      };
      block_legacy_communication_secret_mutation: {
        Args: Record<string, never>;
        Returns: Json;
      };
      booking_blocks_for_day: {
        Args: {
          _company_id: string;
          _staff_id: string;
          _day: string;
        };
        Returns: Record<string, unknown>[];
      };
      booking_by_management_token: {
        Args: {
          _token: string;
        };
        Returns: Json;
      };
      booking_overlap_party: {
        Args: {
          _company_id: string;
          _service_id: string;
          _staff_id: string;
          _slot_start: string;
          _slot_end: string;
          _buffer_before_minutes: number;
          _buffer_after_minutes: number;
          _is_event: boolean;
          _exclude_booking_id: string;
        };
        Returns: number;
      };
      booking_parent_matches: {
        Args: {
          _parent_id: string;
          _company_id: string;
          _service_id: string;
          _customer_email: string;
        };
        Returns: boolean;
      };
      booking_round_robin_staff: {
        Args: {
          _company_id: string;
          _team: string[];
        };
        Returns: string;
      };
      booking_team_has_clash: {
        Args: {
          _company_id: string;
          _team: string[];
          _slot_start: string;
          _slot_end: string;
          _exclude_booking_id: string;
        };
        Returns: boolean;
      };
      bump_company_schedule_version: {
        Args: {
          _company_id: string;
        };
        Returns: undefined;
      };
      bump_company_schedule_version_from_company_row: {
        Args: Record<string, never>;
        Returns: Json;
      };
      bump_company_schedule_version_from_staff_row: {
        Args: Record<string, never>;
        Returns: Json;
      };
      can_edit_cms: {
        Args: {
          _user_id: string;
        };
        Returns: boolean;
      };
      can_view_booking_queue: {
        Args: {
          _company_id: string;
        };
        Returns: boolean;
      };
      cancel_booking_by_customer: {
        Args: {
          _booking_id: string;
          _customer_email: string;
          _reason: string;
        };
        Returns: Json;
      };
      cancel_booking_by_management_token: {
        Args: {
          _token: string;
          _reason: string;
        };
        Returns: Json;
      };
      cancel_booking_for_authorized_operator: {
        Args: {
          _booking_id: string;
          _expected_version: number;
          _operation_id: string;
          _reason: string;
        };
        Returns: Record<string, unknown>[];
      };
      confirm_booking_by_management_token: {
        Args: {
          _token: string;
        };
        Returns: Json;
      };
      capture_governed_booking_communication_intent: {
        Args: Record<string, never>;
        Returns: Json;
      };
      change_booking_embed_origin: {
        Args: {
          _publication_id: string;
          _expected_version: number;
          _operation_id: string;
          _command: string;
          _origin: string;
        };
        Returns: Record<string, unknown>[];
      };
      check_embed_allowed: {
        Args: {
          _company_slug: string;
          _embedder_origin: string;
          _booking_slug: string;
        };
        Returns: boolean;
      };
      check_rate_limit: {
        Args: {
          _bucket: string;
          _key: string;
          _limit: number;
          _window_seconds: number;
        };
        Returns: boolean;
      };
      citext: {
        Args: {
          arg1: Json;
        };
        Returns: string;
      };
      citext_cmp: {
        Args: {
          arg1: string;
          arg2: string;
        };
        Returns: number;
      };
      citext_eq: {
        Args: {
          arg1: string;
          arg2: string;
        };
        Returns: boolean;
      };
      citext_ge: {
        Args: {
          arg1: string;
          arg2: string;
        };
        Returns: boolean;
      };
      citext_gt: {
        Args: {
          arg1: string;
          arg2: string;
        };
        Returns: boolean;
      };
      citext_hash: {
        Args: {
          arg1: string;
        };
        Returns: number;
      };
      citext_hash_extended: {
        Args: {
          arg1: string;
          arg2: number;
        };
        Returns: number;
      };
      citext_larger: {
        Args: {
          arg1: string;
          arg2: string;
        };
        Returns: string;
      };
      citext_le: {
        Args: {
          arg1: string;
          arg2: string;
        };
        Returns: boolean;
      };
      citext_lt: {
        Args: {
          arg1: string;
          arg2: string;
        };
        Returns: boolean;
      };
      citext_ne: {
        Args: {
          arg1: string;
          arg2: string;
        };
        Returns: boolean;
      };
      citext_pattern_cmp: {
        Args: {
          arg1: string;
          arg2: string;
        };
        Returns: number;
      };
      citext_pattern_ge: {
        Args: {
          arg1: string;
          arg2: string;
        };
        Returns: boolean;
      };
      citext_pattern_gt: {
        Args: {
          arg1: string;
          arg2: string;
        };
        Returns: boolean;
      };
      citext_pattern_le: {
        Args: {
          arg1: string;
          arg2: string;
        };
        Returns: boolean;
      };
      citext_pattern_lt: {
        Args: {
          arg1: string;
          arg2: string;
        };
        Returns: boolean;
      };
      citext_smaller: {
        Args: {
          arg1: string;
          arg2: string;
        };
        Returns: string;
      };
      citextin: {
        Args: {
          arg1: Json;
        };
        Returns: string;
      };
      citextout: {
        Args: {
          arg1: string;
        };
        Returns: Json;
      };
      citextrecv: {
        Args: {
          arg1: Json;
        };
        Returns: string;
      };
      citextsend: {
        Args: {
          arg1: string;
        };
        Returns: string;
      };
      claim_inbound_webhook_event: {
        Args: {
          _provider: string;
          _event_id: string;
          _event_type: string;
          _payload_sha256: string;
        };
        Returns: boolean;
      };
      cleanup_rate_limits: {
        Args: {
          _retention: string;
        };
        Returns: number;
      };
      cms_post_audit_trigger: {
        Args: Record<string, never>;
        Returns: Json;
      };
      complete_inbound_webhook_event: {
        Args: {
          _provider: string;
          _event_id: string;
        };
        Returns: undefined;
      };
      cosine_distance: {
        Args: {
          arg1: Json;
          arg2: Json;
        };
        Returns: number;
      };
      count_service_bookings: {
        Args: {
          _service_id: string;
          _from: string;
          _to: string;
        };
        Returns: number;
      };
      create_booking_embed_publication: {
        Args: {
          _company_id: string;
          _booking_slug: string;
          _origin: string;
          _operation_id: string;
        };
        Returns: Record<string, unknown>[];
      };
      create_page_draft_for_editor: {
        Args: {
          _company_id: string;
          _slug: string;
          _title: string;
          _blocks: Json;
          _seo: Json;
          _operation_id: string;
        };
        Returns: Record<string, unknown>[];
      };
      get_manager_booking_options: {
        Args: { _company_id: string };
        Returns: Json;
      };
      create_public_booking_serialized: {
        Args: {
          _company_id: string;
          _service_id: string;
          _staff_id: string | null;
          _assigned_staff_ids: string[] | null;
          _scheduled_at: string;
          _customer_name: string;
          _customer_email: string | null;
          _customer_phone: string | null;
          _notes: string | null;
          _party_size: number;
          _question_answers: Json;
          _customer_account_id: string | null;
          _idempotency_key?: string | null;
          _confirm_deadline?: string | null;
          _location_id?: string | null;
        };
        Returns: Json;
      };
      create_public_booking_series: {
        Args: {
          _company_id: string;
          _service_id: string;
          _staff_id: string | null;
          _assigned_staff_ids: string[] | null;
          _scheduled_at: string;
          _customer_name: string;
          _customer_email: string | null;
          _customer_phone: string | null;
          _notes: string | null;
          _party_size: number;
          _question_answers: Json;
          _customer_account_id: string | null;
          _idempotency_key?: string | null;
          _confirm_deadline?: string | null;
          _repeat_count?: number;
          _repeat_interval_days?: number;
          _location_id?: string | null;
        };
        Returns: Json;
      };
      enforce_analytics_events_cap: {
        Args: Record<string, never>;
        Returns: Json;
      };
      enforce_cms_operation_event_integrity: {
        Args: Record<string, never>;
        Returns: Json;
      };
      enforce_company_member_role_history_integrity: {
        Args: Record<string, never>;
        Returns: Json;
      };
      enforce_page_lifecycle_event_integrity: {
        Args: Record<string, never>;
        Returns: Json;
      };
      enforce_page_versions_integrity: {
        Args: Record<string, never>;
        Returns: Json;
      };
      enforce_post_operation_event_integrity: {
        Args: Record<string, never>;
        Returns: Json;
      };
      fail_inbound_webhook_event: {
        Args: {
          _provider: string;
          _event_id: string;
          _error: string;
        };
        Returns: undefined;
      };
      find_booking_by_idempotency_key: {
        Args: {
          _company_id: string;
          _idempotency_key: string;
        };
        Returns: Json;
      };
      get_db_hotspots: {
        Args: {
          _limit: number;
        };
        Returns: Record<string, unknown>[];
      };
      get_experiment_metrics: {
        Args: {
          _days: number;
        };
        Returns: Record<string, unknown>[];
      };
      get_governed_dr_health: {
        Args: Record<PropertyKey, never>;
        Returns: {
          backup_evidence_state: string;
          backup_rpo_compliant: boolean;
          drill_evidence_state: string;
          last_backup_age_seconds: number | null;
          last_drill_duration_seconds: number | null;
          last_drill_rto_compliant: boolean | null;
          last_verified_drill_at: string | null;
          observed_at: string;
          overall_state: string;
          rpo_target_seconds: number;
          rto_target_seconds: number;
          tier: string;
          wal_compliant: boolean;
          wal_evidence_state: string;
          wal_gap_seconds: number | null;
          wal_last_archived_age_seconds: number | null;
        }[];
      };
      get_gtm_id: {
        Args: Record<string, never>;
        Returns: string;
      };
      get_platform_setting: {
        Args: {
          _key: string;
        };
        Returns: string;
      };
      guard_super_admin_assignment: {
        Args: Record<string, never>;
        Returns: Json;
      };
      guard_super_admin_update: {
        Args: Record<string, never>;
        Returns: Json;
      };
      halfvec: {
        Args: {
          arg1: Json;
          arg2: number;
          arg3: boolean;
        };
        Returns: Json;
      };
      halfvec_accum: {
        Args: {
          double: Json[];
          arg2: Json;
        };
        Returns: number[];
      };
      halfvec_add: {
        Args: {
          arg1: Json;
          arg2: Json;
        };
        Returns: Json;
      };
      halfvec_avg: {
        Args: {
          double: Json[];
        };
        Returns: Json;
      };
      halfvec_cmp: {
        Args: {
          arg1: Json;
          arg2: Json;
        };
        Returns: number;
      };
      halfvec_combine: {
        Args: {
          double: Json[];
        };
        Returns: number[];
      };
      halfvec_concat: {
        Args: {
          arg1: Json;
          arg2: Json;
        };
        Returns: Json;
      };
      halfvec_eq: {
        Args: {
          arg1: Json;
          arg2: Json;
        };
        Returns: boolean;
      };
      halfvec_ge: {
        Args: {
          arg1: Json;
          arg2: Json;
        };
        Returns: boolean;
      };
      halfvec_gt: {
        Args: {
          arg1: Json;
          arg2: Json;
        };
        Returns: boolean;
      };
      halfvec_in: {
        Args: {
          arg1: Json;
          arg2: number;
          arg3: number;
        };
        Returns: Json;
      };
      halfvec_l2_squared_distance: {
        Args: {
          arg1: Json;
          arg2: Json;
        };
        Returns: number;
      };
      halfvec_le: {
        Args: {
          arg1: Json;
          arg2: Json;
        };
        Returns: boolean;
      };
      halfvec_lt: {
        Args: {
          arg1: Json;
          arg2: Json;
        };
        Returns: boolean;
      };
      halfvec_mul: {
        Args: {
          arg1: Json;
          arg2: Json;
        };
        Returns: Json;
      };
      halfvec_ne: {
        Args: {
          arg1: Json;
          arg2: Json;
        };
        Returns: boolean;
      };
      halfvec_negative_inner_product: {
        Args: {
          arg1: Json;
          arg2: Json;
        };
        Returns: number;
      };
      halfvec_out: {
        Args: {
          arg1: Json;
        };
        Returns: Json;
      };
      halfvec_recv: {
        Args: {
          arg1: Json;
          arg2: number;
          arg3: number;
        };
        Returns: Json;
      };
      halfvec_send: {
        Args: {
          arg1: Json;
        };
        Returns: string;
      };
      halfvec_spherical_distance: {
        Args: {
          arg1: Json;
          arg2: Json;
        };
        Returns: number;
      };
      halfvec_sub: {
        Args: {
          arg1: Json;
          arg2: Json;
        };
        Returns: Json;
      };
      halfvec_to_float4: {
        Args: {
          arg1: Json;
          arg2: number;
          arg3: boolean;
        };
        Returns: number[];
      };
      halfvec_to_sparsevec: {
        Args: {
          arg1: Json;
          arg2: number;
          arg3: boolean;
        };
        Returns: Json;
      };
      halfvec_to_vector: {
        Args: {
          arg1: Json;
          arg2: number;
          arg3: boolean;
        };
        Returns: Json;
      };
      halfvec_typmod_in: {
        Args: {
          arg1: Json[];
        };
        Returns: number;
      };
      hamming_distance: {
        Args: {
          arg1: Json;
          arg2: Json;
        };
        Returns: number;
      };
      handle_new_user: {
        Args: Record<string, never>;
        Returns: Json;
      };
      has_permission: {
        Args: {
          _user_id: string;
          _permission: string;
          _company_id: string;
        };
        Returns: boolean;
      };
      has_role: {
        Args: {
          _user_id: string;
          _role: Database["public"]["Enums"]["app_role"];
        };
        Returns: boolean;
      };
      hnsw_bit_support: {
        Args: {
          arg1: Json;
        };
        Returns: Json;
      };
      hnsw_halfvec_support: {
        Args: {
          arg1: Json;
        };
        Returns: Json;
      };
      hnsw_sparsevec_support: {
        Args: {
          arg1: Json;
        };
        Returns: Json;
      };
      hnswhandler: {
        Args: {
          arg1: Json;
        };
        Returns: Json;
      };
      inner_product: {
        Args: {
          arg1: Json;
          arg2: Json;
        };
        Returns: number;
      };
      is_booking_slot_available_authoritative: {
        Args: {
          _company_id: string;
          _service_id: string;
          _staff_ids: string[];
          _slot_start: string;
          _party_size: number;
          _exclude_booking_id?: string;
        };
        Returns: boolean;
      };
      is_company_member: {
        Args: {
          _company: string;
          _user: string;
        };
        Returns: boolean;
      };
      issue_governed_developer_key: {
        Args: {
          _company_id: string;
          _label: string;
          _key_digest: string;
        };
        Returns: Record<string, unknown>[];
      };
      ivfflat_bit_support: {
        Args: {
          arg1: Json;
        };
        Returns: Json;
      };
      ivfflat_halfvec_support: {
        Args: {
          arg1: Json;
        };
        Returns: Json;
      };
      ivfflathandler: {
        Args: {
          arg1: Json;
        };
        Returns: Json;
      };
      jaccard_distance: {
        Args: {
          arg1: Json;
          arg2: Json;
        };
        Returns: number;
      };
      jsonb_text: {
        Args: {
          node: Json;
        };
        Returns: string;
      };
      l1_distance: {
        Args: {
          arg1: Json;
          arg2: Json;
        };
        Returns: number;
      };
      l2_distance: {
        Args: {
          arg1: Json;
          arg2: Json;
        };
        Returns: number;
      };
      l2_norm: {
        Args: {
          arg1: Json;
        };
        Returns: number;
      };
      l2_normalize: {
        Args: {
          arg1: Json;
        };
        Returns: Json;
      };
      list_governed_developer_keys: {
        Args: {
          _company_id: string;
        };
        Returns: Record<string, unknown>[];
      };
      list_governed_dr_drills: {
        Args: { _limit?: number };
        Returns: {
          completed_at: string | null;
          drill_type: string;
          duration_seconds: number | null;
          id: string;
          rto_compliant: boolean | null;
          rto_target_seconds: number | null;
          status: string;
          tier: string;
        }[];
      };
      mark_abandoned_checkouts: {
        Args: Record<string, never>;
        Returns: number;
      };
      normalize_booking_embed_origin: {
        Args: {
          _origin: string;
        };
        Returns: string;
      };
      normalize_booking_lifecycle_operation_version: {
        Args: Record<string, never>;
        Returns: Json;
      };
      page_versions_fill_block_text: {
        Args: Record<string, never>;
        Returns: Json;
      };
      posts_fill_content_text: {
        Args: Record<string, never>;
        Returns: Json;
      };
      promote_scheduled_pages: {
        Args: Record<string, never>;
        Returns: number;
      };
      prune_observability: {
        Args: {
          _analytics_days: number;
          _errors_days: number;
          _notifications_days: number;
        };
        Returns: Record<string, unknown>[];
      };
      publish_governed_page_builder_atomic: {
        Args: {
          _page_id: string;
          _expected_version: number;
          _operation_id: string;
          _title: string;
          _blocks: Json;
          _seo: Json;
          _note: string;
        };
        Returns: Record<string, unknown>[];
      };
      purge_stale_autosaves: {
        Args: Record<string, never>;
        Returns: number;
      };
      purge_trashed_pages: {
        Args: Record<string, never>;
        Returns: number;
      };
      record_company_member_role_history: {
        Args: Record<string, never>;
        Returns: Json;
      };
      record_embed_event: {
        Args: {
          _company_slug: string;
          _booking_slug: string;
          _embedder_origin: string;
          _event_type: string;
          _utm_source: string;
          _utm_medium: string;
          _utm_campaign: string;
          _referrer: string;
          _user_agent: string;
        };
        Returns: undefined;
      };
      record_governed_booking_communication_intent: {
        Args: {
          _booking_id: string;
          _company_id: string;
          _lifecycle_kind: string;
          _booking_operation_version: number;
        };
        Returns: undefined;
      };
      record_not_found: {
        Args: {
          _company_id: string;
          _path: string;
        };
        Returns: undefined;
      };
      record_platform_ledger_entry: {
        Args: {
          _entry_type: string;
          _amount_cents: number;
          _currency: string;
          _company_id?: string | null;
          _subscription_id?: string | null;
          _promotion_redemption_id?: string | null;
          _payout_id?: string | null;
          _reference_type?: string | null;
          _reference_id?: string | null;
          _external_ref?: string | null;
          _idempotency_key?: string | null;
          _reverses_entry_id?: string | null;
          _metadata?: Json | null;
        };
        Returns: Json;
      };
      redeem_platform_promotion: {
        Args: {
          _code: string;
          _company_id: string;
          _idempotency_key: string;
        };
        Returns: Json;
      };
      regexp_match: {
        Args: {
          arg1: string;
          arg2: string;
          arg3: string;
        };
        Returns: string[];
      };
      regexp_matches: {
        Args: {
          arg1: string;
          arg2: string;
          arg3: string;
        };
        Returns: string[][];
      };
      regexp_replace: {
        Args: {
          arg1: string;
          arg2: string;
          arg3: string;
        };
        Returns: string;
      };
      regexp_split_to_array: {
        Args: {
          arg1: string;
          arg2: string;
        };
        Returns: string[];
      };
      regexp_split_to_table: {
        Args: {
          arg1: string;
          arg2: string;
        };
        Returns: string[];
      };
      replace: {
        Args: {
          arg1: string;
          arg2: string;
          arg3: string;
        };
        Returns: string;
      };
      release_unconfirmed_booking: {
        Args: {
          _booking_id: string;
          _reason: string;
        };
        Returns: Json;
      };
      reschedule_booking_by_management_token: {
        Args: {
          _token: string;
          _scheduled_at: string;
        };
        Returns: Json;
      };
      reset_db_hotspots: {
        Args: Record<string, never>;
        Returns: undefined;
      };
      resolve_booking_embed_frame_policy: {
        Args: {
          _booking_slug: string;
          _publication_id: string;
        };
        Returns: Record<string, unknown>[];
      };
      revoke_booking_embed_publication: {
        Args: {
          _publication_id: string;
          _expected_version: number;
          _operation_id: string;
          _reason: string;
        };
        Returns: Record<string, unknown>[];
      };
      revoke_governed_developer_key: {
        Args: {
          _company_id: string;
          _developer_key_id: string;
          _expected_version: number;
        };
        Returns: Record<string, unknown>[];
      };
      save_page_draft_for_editor: {
        Args: {
          _page_id: string;
          _expected_version: number;
          _operation_id: string;
          _title: string;
          _blocks: Json;
          _seo: Json;
          _note: string;
          _slug: string;
        };
        Returns: Record<string, unknown>[];
      };
      set_updated_at: {
        Args: Record<string, never>;
        Returns: Json;
      };
      slugify: {
        Args: {
          input: string;
        };
        Returns: string;
      };
      sparsevec: {
        Args: {
          arg1: Json;
          arg2: number;
          arg3: boolean;
        };
        Returns: Json;
      };
      sparsevec_cmp: {
        Args: {
          arg1: Json;
          arg2: Json;
        };
        Returns: number;
      };
      sparsevec_eq: {
        Args: {
          arg1: Json;
          arg2: Json;
        };
        Returns: boolean;
      };
      sparsevec_ge: {
        Args: {
          arg1: Json;
          arg2: Json;
        };
        Returns: boolean;
      };
      sparsevec_gt: {
        Args: {
          arg1: Json;
          arg2: Json;
        };
        Returns: boolean;
      };
      sparsevec_in: {
        Args: {
          arg1: Json;
          arg2: number;
          arg3: number;
        };
        Returns: Json;
      };
      sparsevec_l2_squared_distance: {
        Args: {
          arg1: Json;
          arg2: Json;
        };
        Returns: number;
      };
      sparsevec_le: {
        Args: {
          arg1: Json;
          arg2: Json;
        };
        Returns: boolean;
      };
      sparsevec_lt: {
        Args: {
          arg1: Json;
          arg2: Json;
        };
        Returns: boolean;
      };
      sparsevec_ne: {
        Args: {
          arg1: Json;
          arg2: Json;
        };
        Returns: boolean;
      };
      sparsevec_negative_inner_product: {
        Args: {
          arg1: Json;
          arg2: Json;
        };
        Returns: number;
      };
      sparsevec_out: {
        Args: {
          arg1: Json;
        };
        Returns: Json;
      };
      sparsevec_recv: {
        Args: {
          arg1: Json;
          arg2: number;
          arg3: number;
        };
        Returns: Json;
      };
      sparsevec_send: {
        Args: {
          arg1: Json;
        };
        Returns: string;
      };
      sparsevec_to_halfvec: {
        Args: {
          arg1: Json;
          arg2: number;
          arg3: boolean;
        };
        Returns: Json;
      };
      sparsevec_to_vector: {
        Args: {
          arg1: Json;
          arg2: number;
          arg3: boolean;
        };
        Returns: Json;
      };
      sparsevec_typmod_in: {
        Args: {
          arg1: Json[];
        };
        Returns: number;
      };
      split_part: {
        Args: {
          arg1: string;
          arg2: string;
          arg3: number;
        };
        Returns: string;
      };
      strpos: {
        Args: {
          arg1: string;
          arg2: string;
        };
        Returns: number;
      };
      staff_calendar_busy_overlap: {
        Args: {
          _company_id: string;
          _staff_ids: string[];
          _window_start: string;
          _window_end: string;
        };
        Returns: boolean;
      };
      subvector: {
        Args: {
          arg1: Json;
          arg2: number;
          arg3: number;
        };
        Returns: Json;
      };
      system_updates_audit: {
        Args: Record<string, never>;
        Returns: Json;
      };
      tenant_domain_edge_check: {
        Args: {
          _hostname: string;
        };
        Returns: Record<string, unknown>[];
      };
      tenant_domains_force_pending_insert: {
        Args: Record<string, never>;
        Returns: Json;
      };
      tenant_domains_guard_privileged_columns: {
        Args: Record<string, never>;
        Returns: Json;
      };
      texticlike: {
        Args: {
          arg1: string;
          arg2: string;
        };
        Returns: boolean;
      };
      texticnlike: {
        Args: {
          arg1: string;
          arg2: string;
        };
        Returns: boolean;
      };
      texticregexeq: {
        Args: {
          arg1: string;
          arg2: string;
        };
        Returns: boolean;
      };
      texticregexne: {
        Args: {
          arg1: string;
          arg2: string;
        };
        Returns: boolean;
      };
      touch_updated_at: {
        Args: Record<string, never>;
        Returns: Json;
      };
      transition_booking_for_operator: {
        Args: {
          _booking_id: string;
          _expected_version: number;
          _next_status: Database["public"]["Enums"]["booking_status"];
          _operation_id: string;
        };
        Returns: Record<string, unknown>[];
      };
      transition_page_for_governed_publication: {
        Args: {
          _page_id: string;
          _expected_version: number;
          _operation_id: string;
          _command: string;
          _reason: string;
        };
        Returns: Record<string, unknown>[];
      };
      translate: {
        Args: {
          arg1: string;
          arg2: string;
          arg3: string;
        };
        Returns: string;
      };
      vector: {
        Args: {
          arg1: Json;
          arg2: number;
          arg3: boolean;
        };
        Returns: Json;
      };
      vector_accum: {
        Args: {
          double: Json[];
          arg2: Json;
        };
        Returns: number[];
      };
      vector_add: {
        Args: {
          arg1: Json;
          arg2: Json;
        };
        Returns: Json;
      };
      vector_avg: {
        Args: {
          double: Json[];
        };
        Returns: Json;
      };
      vector_cmp: {
        Args: {
          arg1: Json;
          arg2: Json;
        };
        Returns: number;
      };
      vector_combine: {
        Args: {
          double: Json[];
        };
        Returns: number[];
      };
      vector_concat: {
        Args: {
          arg1: Json;
          arg2: Json;
        };
        Returns: Json;
      };
      vector_dims: {
        Args: {
          arg1: Json;
        };
        Returns: number;
      };
      vector_eq: {
        Args: {
          arg1: Json;
          arg2: Json;
        };
        Returns: boolean;
      };
      vector_ge: {
        Args: {
          arg1: Json;
          arg2: Json;
        };
        Returns: boolean;
      };
      vector_gt: {
        Args: {
          arg1: Json;
          arg2: Json;
        };
        Returns: boolean;
      };
      vector_in: {
        Args: {
          arg1: Json;
          arg2: number;
          arg3: number;
        };
        Returns: Json;
      };
      vector_l2_squared_distance: {
        Args: {
          arg1: Json;
          arg2: Json;
        };
        Returns: number;
      };
      vector_le: {
        Args: {
          arg1: Json;
          arg2: Json;
        };
        Returns: boolean;
      };
      vector_lt: {
        Args: {
          arg1: Json;
          arg2: Json;
        };
        Returns: boolean;
      };
      vector_mul: {
        Args: {
          arg1: Json;
          arg2: Json;
        };
        Returns: Json;
      };
      vector_ne: {
        Args: {
          arg1: Json;
          arg2: Json;
        };
        Returns: boolean;
      };
      vector_negative_inner_product: {
        Args: {
          arg1: Json;
          arg2: Json;
        };
        Returns: number;
      };
      vector_norm: {
        Args: {
          arg1: Json;
        };
        Returns: number;
      };
      vector_out: {
        Args: {
          arg1: Json;
        };
        Returns: Json;
      };
      vector_recv: {
        Args: {
          arg1: Json;
          arg2: number;
          arg3: number;
        };
        Returns: Json;
      };
      vector_send: {
        Args: {
          arg1: Json;
        };
        Returns: string;
      };
      vector_spherical_distance: {
        Args: {
          arg1: Json;
          arg2: Json;
        };
        Returns: number;
      };
      vector_sub: {
        Args: {
          arg1: Json;
          arg2: Json;
        };
        Returns: Json;
      };
      vector_to_float4: {
        Args: {
          arg1: Json;
          arg2: number;
          arg3: boolean;
        };
        Returns: number[];
      };
      vector_to_halfvec: {
        Args: {
          arg1: Json;
          arg2: number;
          arg3: boolean;
        };
        Returns: Json;
      };
      vector_to_sparsevec: {
        Args: {
          arg1: Json;
          arg2: number;
          arg3: boolean;
        };
        Returns: Json;
      };
      vector_typmod_in: {
        Args: {
          arg1: Json[];
        };
        Returns: number;
      };
    };
    Enums: {
      app_role:
        | "super_admin"
        | "owner"
        | "staff"
        | "workspace_admin"
        | "content_editor"
        | "marketing_manager";
      booking_status: "pending" | "confirmed" | "completed" | "cancelled" | "no_show";
      cms_kind: "blog" | "doc" | "legal";
      seo_entity_type:
        | "landing"
        | "marketing_page"
        | "cms_post"
        | "tenant_home"
        | "tenant_page"
        | "service"
        | "event"
        | "location"
        | "blog_post";
      support_ticket_category: "account_recovery" | "billing" | "technical" | "other";
      support_ticket_status: "open" | "in_progress" | "resolved" | "closed";
      tenant_domain_cert_status: "none" | "pending" | "issued" | "renew_failed";
      tenant_domain_status: "pending" | "verifying" | "verified" | "active" | "failed" | "removed";
      tenant_domain_verify_method: "txt" | "http" | "cname";
    };
  };
};

export type Tables = Database["public"]["Tables"];
export type Views = Database["public"]["Views"];
