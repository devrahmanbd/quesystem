export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5";
  };
  public: {
    Tables: {
      analytics_events: {
        Row: {
          country: string | null;
          created_at: string;
          event_type: string;
          id: number;
          path: string | null;
          props: Json;
          referrer: string | null;
          session_id: string;
          tenant_id: string | null;
          user_agent: string | null;
          user_id: string | null;
          utm_campaign: string | null;
          utm_medium: string | null;
          utm_source: string | null;
        };
        Insert: {
          country?: string | null;
          created_at?: string;
          event_type: string;
          id?: number;
          path?: string | null;
          props?: Json;
          referrer?: string | null;
          session_id: string;
          tenant_id?: string | null;
          user_agent?: string | null;
          user_id?: string | null;
          utm_campaign?: string | null;
          utm_medium?: string | null;
          utm_source?: string | null;
        };
        Update: {
          country?: string | null;
          created_at?: string;
          event_type?: string;
          id?: number;
          path?: string | null;
          props?: Json;
          referrer?: string | null;
          session_id?: string;
          tenant_id?: string | null;
          user_agent?: string | null;
          user_id?: string | null;
          utm_campaign?: string | null;
          utm_medium?: string | null;
          utm_source?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "analytics_events_tenant_id_fkey";
            columns: ["tenant_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
      booking_communication_intent_events: {
        Row: {
          action: string;
          company_id: string;
          created_at: string;
          id: string;
          intent_id: string;
          next_status: string;
          previous_status: string | null;
          provenance: string;
          source_booking_operation_version: number;
        };
        Insert: {
          action: string;
          company_id: string;
          created_at?: string;
          id?: string;
          intent_id: string;
          next_status: string;
          previous_status?: string | null;
          provenance: string;
          source_booking_operation_version: number;
        };
        Update: {
          action?: string;
          company_id?: string;
          created_at?: string;
          id?: string;
          intent_id?: string;
          next_status?: string;
          previous_status?: string | null;
          provenance?: string;
          source_booking_operation_version?: number;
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
          booking_id: string;
          booking_operation_version: number;
          company_id: string;
          created_at: string;
          id: string;
          lifecycle_kind: string;
          provenance: string;
          reason_code: string;
          recipient_class: string;
          status: string;
        };
        Insert: {
          booking_id: string;
          booking_operation_version: number;
          company_id: string;
          created_at?: string;
          id?: string;
          lifecycle_kind: string;
          provenance?: string;
          reason_code?: string;
          recipient_class?: string;
          status?: string;
        };
        Update: {
          booking_id?: string;
          booking_operation_version?: number;
          company_id?: string;
          created_at?: string;
          id?: string;
          lifecycle_kind?: string;
          provenance?: string;
          reason_code?: string;
          recipient_class?: string;
          status?: string;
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
      governed_developer_key_events: {
        Row: {
          action: string;
          actor_id: string;
          company_id: string;
          created_at: string;
          developer_key_id: string;
          id: string;
          next_status: string;
          previous_status: string | null;
          provenance: string;
          source_operation_version: number;
        };
        Insert: {
          action: string;
          actor_id: string;
          company_id: string;
          created_at?: string;
          developer_key_id: string;
          id?: string;
          next_status: string;
          previous_status?: string | null;
          provenance: string;
          source_operation_version: number;
        };
        Update: {
          action?: string;
          actor_id?: string;
          company_id?: string;
          created_at?: string;
          developer_key_id?: string;
          id?: string;
          next_status?: string;
          previous_status?: string | null;
          provenance?: string;
          source_operation_version?: number;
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
          company_id: string;
          created_at: string;
          created_by: string;
          environment: string;
          id: string;
          key_digest: string;
          key_prefix: string;
          label: string;
          operation_version: number;
          reason_code: string;
          revoked_at: string | null;
          revoked_by: string | null;
          status: string;
        };
        Insert: {
          company_id: string;
          created_at?: string;
          created_by: string;
          environment?: string;
          id?: string;
          key_digest: string;
          key_prefix?: string;
          label: string;
          operation_version?: number;
          reason_code?: string;
          revoked_at?: string | null;
          revoked_by?: string | null;
          status?: string;
        };
        Update: {
          company_id?: string;
          created_at?: string;
          created_by?: string;
          environment?: string;
          id?: string;
          key_digest?: string;
          key_prefix?: string;
          label?: string;
          operation_version?: number;
          reason_code?: string;
          revoked_at?: string | null;
          revoked_by?: string | null;
          status?: string;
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
      booking_embed_lifecycle_events: {
        Row: {
          action: string;
          actor_id: string;
          company_id: string;
          created_at: string;
          id: string;
          next_status: string;
          next_version: number;
          operation_id: string;
          payload: Json;
          previous_status: string | null;
          previous_version: number;
          publication_id: string;
        };
        Insert: {
          action: string;
          actor_id: string;
          company_id: string;
          created_at?: string;
          id?: string;
          next_status: string;
          next_version: number;
          operation_id: string;
          payload?: Json;
          previous_status?: string | null;
          previous_version: number;
          publication_id: string;
        };
        Update: {
          action?: string;
          actor_id?: string;
          company_id?: string;
          created_at?: string;
          id?: string;
          next_status?: string;
          next_version?: number;
          operation_id?: string;
          payload?: Json;
          previous_status?: string | null;
          previous_version?: number;
          publication_id?: string;
        };
        Relationships: [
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
          created_at: string;
          created_by: string;
          id: string;
          origin: string;
          publication_id: string;
          retired_at: string | null;
          retired_by: string | null;
        };
        Insert: {
          created_at?: string;
          created_by: string;
          id?: string;
          origin: string;
          publication_id: string;
          retired_at?: string | null;
          retired_by?: string | null;
        };
        Update: {
          created_at?: string;
          created_by?: string;
          id?: string;
          origin?: string;
          publication_id?: string;
          retired_at?: string | null;
          retired_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "booking_embed_publication_origins_publication_id_fkey";
            columns: ["publication_id"];
            isOneToOne: false;
            referencedRelation: "booking_embed_publications";
            referencedColumns: ["id"];
          },
        ];
      };
      booking_embed_publications: {
        Row: {
          booking_slug: string;
          company_id: string;
          created_at: string;
          created_by: string;
          id: string;
          operation_version: number;
          revoked_at: string | null;
          revoked_by: string | null;
          revoke_reason: string | null;
          status: string;
        };
        Insert: {
          booking_slug: string;
          company_id: string;
          created_at?: string;
          created_by: string;
          id?: string;
          operation_version?: number;
          revoked_at?: string | null;
          revoked_by?: string | null;
          revoke_reason?: string | null;
          status?: string;
        };
        Update: {
          booking_slug?: string;
          company_id?: string;
          created_at?: string;
          created_by?: string;
          id?: string;
          operation_version?: number;
          revoked_at?: string | null;
          revoked_by?: string | null;
          revoke_reason?: string | null;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "booking_embed_publications_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
      audit_log: {
        Row: {
          action: string;
          actor_id: string | null;
          created_at: string;
          id: string;
          metadata: Json;
          target_id: string | null;
          target_type: string | null;
        };
        Insert: {
          action: string;
          actor_id?: string | null;
          created_at?: string;
          id?: string;
          metadata?: Json;
          target_id?: string | null;
          target_type?: string | null;
        };
        Update: {
          action?: string;
          actor_id?: string | null;
          created_at?: string;
          id?: string;
          metadata?: Json;
          target_id?: string | null;
          target_type?: string | null;
        };
        Relationships: [];
      };
      backup_runs: {
        Row: {
          bytes: number;
          created_at: string;
          destinations: Json;
          error_message: string | null;
          id: string;
          object_key: string | null;
          sha256: string;
          stamp: string;
          status: string;
        };
        Insert: {
          bytes?: number;
          created_at?: string;
          destinations?: Json;
          error_message?: string | null;
          id?: string;
          object_key?: string | null;
          sha256: string;
          stamp: string;
          status: string;
        };
        Update: {
          bytes?: number;
          created_at?: string;
          destinations?: Json;
          error_message?: string | null;
          id?: string;
          object_key?: string | null;
          sha256?: string;
          stamp?: string;
          status?: string;
        };
        Relationships: [];
      };
      bookings: {
        Row: {
          assigned_staff_ids: string[];
          cancel_reason: string | null;
          cancelled_at: string | null;
          company_id: string;
          created_at: string;
          customer_account_id: string | null;
          customer_email: string | null;
          customer_name: string;
          customer_phone: string | null;
          google_calendar_id: string | null;
          google_event_id: string | null;
          id: string;
          location_id: string | null;
          management_token: string;
          meeting_id: string | null;
          meeting_provider: string | null;
          meeting_url: string | null;
          notes: string | null;
          operation_version: number;
          party_size: number;
          question_answers: Json | null;
          recurrence_index: number | null;
          recurrence_parent_id: string | null;
          scheduled_at: string;
          service_id: string | null;
          staff_id: string | null;
          status: Database["public"]["Enums"]["booking_status"];
          updated_at: string;
        };
        Insert: {
          assigned_staff_ids?: string[];
          cancel_reason?: string | null;
          cancelled_at?: string | null;
          company_id: string;
          created_at?: string;
          customer_account_id?: string | null;
          customer_email?: string | null;
          customer_name: string;
          customer_phone?: string | null;
          google_calendar_id?: string | null;
          google_event_id?: string | null;
          id?: string;
          location_id?: string | null;
          management_token?: string;
          meeting_id?: string | null;
          meeting_provider?: string | null;
          meeting_url?: string | null;
          notes?: string | null;
          party_size?: number;
          question_answers?: Json | null;
          recurrence_index?: number | null;
          recurrence_parent_id?: string | null;
          scheduled_at: string;
          operation_version?: number;
          service_id?: string | null;
          staff_id?: string | null;
          status?: Database["public"]["Enums"]["booking_status"];
          updated_at?: string;
        };
        Update: {
          assigned_staff_ids?: string[];
          cancel_reason?: string | null;
          cancelled_at?: string | null;
          company_id?: string;
          created_at?: string;
          customer_account_id?: string | null;
          customer_email?: string | null;
          customer_name?: string;
          customer_phone?: string | null;
          google_calendar_id?: string | null;
          google_event_id?: string | null;
          id?: string;
          location_id?: string | null;
          management_token?: string;
          meeting_id?: string | null;
          meeting_provider?: string | null;
          meeting_url?: string | null;
          notes?: string | null;
          party_size?: number;
          question_answers?: Json | null;
          recurrence_index?: number | null;
          recurrence_parent_id?: string | null;
          scheduled_at?: string;
          operation_version?: number;
          service_id?: string | null;
          staff_id?: string | null;
          status?: Database["public"]["Enums"]["booking_status"];
          updated_at?: string;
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
      booking_lifecycle_events: {
        Row: {
          actor_id: string;
          booking_id: string;
          company_id: string;
          created_at: string;
          id: string;
          next_status: Database["public"]["Enums"]["booking_status"];
          next_version: number;
          operation_id: string;
          previous_status: Database["public"]["Enums"]["booking_status"];
          previous_version: number;
        };
        Insert: {
          actor_id: string;
          booking_id: string;
          company_id: string;
          created_at?: string;
          id?: string;
          next_status: Database["public"]["Enums"]["booking_status"];
          next_version: number;
          operation_id: string;
          previous_status: Database["public"]["Enums"]["booking_status"];
          previous_version: number;
        };
        Update: {
          actor_id?: string;
          booking_id?: string;
          company_id?: string;
          created_at?: string;
          id?: string;
          next_status?: Database["public"]["Enums"]["booking_status"];
          next_version?: number;
          operation_id?: string;
          previous_status?: Database["public"]["Enums"]["booking_status"];
          previous_version?: number;
        };
        Relationships: [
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
      builder_documents: {
        Row: {
          company_id: string | null;
          created_at: string;
          current_version_id: string | null;
          id: string;
          kind: string;
          name: string;
          owner_id: string;
          published_version_id: string | null;
          site_id: string | null;
          slug: string | null;
          status: string;
          thumbnail_url: string | null;
          updated_at: string;
        };
        Insert: {
          company_id?: string | null;
          created_at?: string;
          current_version_id?: string | null;
          id?: string;
          kind: string;
          name: string;
          owner_id: string;
          published_version_id?: string | null;
          site_id?: string | null;
          slug?: string | null;
          status?: string;
          thumbnail_url?: string | null;
          updated_at?: string;
        };
        Update: {
          company_id?: string | null;
          created_at?: string;
          current_version_id?: string | null;
          id?: string;
          kind?: string;
          name?: string;
          owner_id?: string;
          published_version_id?: string | null;
          site_id?: string | null;
          slug?: string | null;
          status?: string;
          thumbnail_url?: string | null;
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
          company_id: string | null;
          created_at: string;
          footer: Json;
          home_document_id: string | null;
          id: string;
          is_published: boolean;
          name: string;
          nav: Json;
          owner_id: string;
          slug: string;
          theme: Json;
          theme_synced_from_company_at: string | null;
          updated_at: string;
        };
        Insert: {
          company_id?: string | null;
          created_at?: string;
          footer?: Json;
          home_document_id?: string | null;
          id?: string;
          is_published?: boolean;
          name: string;
          nav?: Json;
          owner_id: string;
          slug: string;
          theme?: Json;
          theme_synced_from_company_at?: string | null;
          updated_at?: string;
        };
        Update: {
          company_id?: string | null;
          created_at?: string;
          footer?: Json;
          home_document_id?: string | null;
          id?: string;
          is_published?: boolean;
          name?: string;
          nav?: Json;
          owner_id?: string;
          slug?: string;
          theme?: Json;
          theme_synced_from_company_at?: string | null;
          updated_at?: string;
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
        ];
      };
      builder_templates: {
        Row: {
          category: string | null;
          created_at: string;
          id: string;
          is_system: boolean;
          kind: string;
          name: string;
          owner_id: string | null;
          thumbnail_url: string | null;
          tree: Json;
          updated_at: string;
        };
        Insert: {
          category?: string | null;
          created_at?: string;
          id?: string;
          is_system?: boolean;
          kind: string;
          name: string;
          owner_id?: string | null;
          thumbnail_url?: string | null;
          tree: Json;
          updated_at?: string;
        };
        Update: {
          category?: string | null;
          created_at?: string;
          id?: string;
          is_system?: boolean;
          kind?: string;
          name?: string;
          owner_id?: string | null;
          thumbnail_url?: string | null;
          tree?: Json;
          updated_at?: string;
        };
        Relationships: [];
      };
      builder_versions: {
        Row: {
          created_at: string;
          created_by: string | null;
          document_id: string;
          id: string;
          kind: string;
          label: string | null;
          tree: Json;
          version_number: number;
        };
        Insert: {
          created_at?: string;
          created_by?: string | null;
          document_id: string;
          id?: string;
          kind?: string;
          label?: string | null;
          tree?: Json;
          version_number: number;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          document_id?: string;
          id?: string;
          kind?: string;
          label?: string | null;
          tree?: Json;
          version_number?: number;
        };
        Relationships: [
          {
            foreignKeyName: "builder_versions_document_id_fkey";
            columns: ["document_id"];
            isOneToOne: false;
            referencedRelation: "builder_documents";
            referencedColumns: ["id"];
          },
        ];
      };
      checkout_sessions: {
        Row: {
          abandoned_at: string | null;
          amount_cents: number | null;
          booking_id: string | null;
          completed_at: string | null;
          created_at: string;
          customer_email: string | null;
          id: string;
          last_path: string | null;
          service_id: string | null;
          session_id: string;
          step: string;
          tenant_id: string;
          updated_at: string;
        };
        Insert: {
          abandoned_at?: string | null;
          amount_cents?: number | null;
          booking_id?: string | null;
          completed_at?: string | null;
          created_at?: string;
          customer_email?: string | null;
          id?: string;
          last_path?: string | null;
          service_id?: string | null;
          session_id: string;
          step?: string;
          tenant_id: string;
          updated_at?: string;
        };
        Update: {
          abandoned_at?: string | null;
          amount_cents?: number | null;
          booking_id?: string | null;
          completed_at?: string | null;
          created_at?: string;
          customer_email?: string | null;
          id?: string;
          last_path?: string | null;
          service_id?: string | null;
          session_id?: string;
          step?: string;
          tenant_id?: string;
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
      cms_post_versions: {
        Row: {
          change_note: string | null;
          created_at: string;
          created_by: string | null;
          id: string;
          post_id: string;
          snapshot: Json;
          version_number: number;
        };
        Insert: {
          change_note?: string | null;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          post_id: string;
          snapshot: Json;
          version_number: number;
        };
        Update: {
          change_note?: string | null;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          post_id?: string;
          snapshot?: Json;
          version_number?: number;
        };
        Relationships: [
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
          author_id: string | null;
          body_md: string;
          cover_url: string | null;
          created_at: string;
          excerpt: string | null;
          id: string;
          kind: Database["public"]["Enums"]["cms_kind"];
          published: boolean;
          published_at: string | null;
          seo_description: string | null;
          seo_title: string | null;
          slug: string;
          title: string;
          updated_at: string;
        };
        Insert: {
          author_id?: string | null;
          body_md?: string;
          cover_url?: string | null;
          created_at?: string;
          excerpt?: string | null;
          id?: string;
          kind: Database["public"]["Enums"]["cms_kind"];
          published?: boolean;
          published_at?: string | null;
          seo_description?: string | null;
          seo_title?: string | null;
          slug: string;
          title: string;
          updated_at?: string;
        };
        Update: {
          author_id?: string | null;
          body_md?: string;
          cover_url?: string | null;
          created_at?: string;
          excerpt?: string | null;
          id?: string;
          kind?: Database["public"]["Enums"]["cms_kind"];
          published?: boolean;
          published_at?: string | null;
          seo_description?: string | null;
          seo_title?: string | null;
          slug?: string;
          title?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      cms_regen_jobs: {
        Row: {
          completed_at: string | null;
          created_at: string;
          created_by: string | null;
          detail: Json;
          error: string | null;
          id: string;
          post_id: string | null;
          started_at: string | null;
          status: string;
          trigger: string;
        };
        Insert: {
          completed_at?: string | null;
          created_at?: string;
          created_by?: string | null;
          detail?: Json;
          error?: string | null;
          id?: string;
          post_id?: string | null;
          started_at?: string | null;
          status?: string;
          trigger: string;
        };
        Update: {
          completed_at?: string | null;
          created_at?: string;
          created_by?: string | null;
          detail?: Json;
          error?: string | null;
          id?: string;
          post_id?: string | null;
          started_at?: string | null;
          status?: string;
          trigger?: string;
        };
        Relationships: [];
      };
      companies: {
        Row: {
          accent_color: string | null;
          address: string | null;
          created_at: string;
          custom_css: string | null;
          custom_domain: string | null;
          custom_domain_check_attempts: number | null;
          custom_domain_last_checked_at: string | null;
          custom_domain_status: string | null;
          custom_domain_verified_at: string | null;
          custom_domain_verify_token: string | null;
          description: string | null;
          email: string | null;
          font_body: string | null;
          font_heading: string | null;
          hero_image_url: string | null;
          id: string;
          is_published: boolean;
          is_suspended: boolean;
          logo_url: string | null;
          name: string;
          notify_email_enabled: boolean;
          notify_from_email: string | null;
          notify_from_name: string | null;
          notify_sms_enabled: boolean;
          notify_whatsapp_enabled: boolean;
          owner_id: string;
          phone: string | null;
          reminder_hours_before: number;
          resend_api_key: string | null;
          secondary_color: string | null;
          slug: string;
          suspended_at: string | null;
          suspended_reason: string | null;
          tagline: string | null;
          template_key: string;
          timezone: string;
          twilio_account_sid: string | null;
          twilio_auth_token: string | null;
          twilio_from_number: string | null;
          ultramsg_instance_id: string | null;
          ultramsg_token: string | null;
          updated_at: string;
        };
        Insert: {
          accent_color?: string | null;
          address?: string | null;
          created_at?: string;
          custom_css?: string | null;
          custom_domain?: string | null;
          custom_domain_check_attempts?: number | null;
          custom_domain_last_checked_at?: string | null;
          custom_domain_status?: string | null;
          custom_domain_verified_at?: string | null;
          custom_domain_verify_token?: string | null;
          description?: string | null;
          email?: string | null;
          font_body?: string | null;
          font_heading?: string | null;
          hero_image_url?: string | null;
          id?: string;
          is_published?: boolean;
          is_suspended?: boolean;
          logo_url?: string | null;
          name: string;
          notify_email_enabled?: boolean;
          notify_from_email?: string | null;
          notify_from_name?: string | null;
          notify_sms_enabled?: boolean;
          notify_whatsapp_enabled?: boolean;
          owner_id: string;
          phone?: string | null;
          reminder_hours_before?: number;
          resend_api_key?: string | null;
          secondary_color?: string | null;
          slug: string;
          suspended_at?: string | null;
          suspended_reason?: string | null;
          tagline?: string | null;
          template_key?: string;
          timezone?: string;
          twilio_account_sid?: string | null;
          twilio_auth_token?: string | null;
          twilio_from_number?: string | null;
          ultramsg_instance_id?: string | null;
          ultramsg_token?: string | null;
          updated_at?: string;
        };
        Update: {
          accent_color?: string | null;
          address?: string | null;
          created_at?: string;
          custom_css?: string | null;
          custom_domain?: string | null;
          custom_domain_check_attempts?: number | null;
          custom_domain_last_checked_at?: string | null;
          custom_domain_status?: string | null;
          custom_domain_verified_at?: string | null;
          custom_domain_verify_token?: string | null;
          description?: string | null;
          email?: string | null;
          font_body?: string | null;
          font_heading?: string | null;
          hero_image_url?: string | null;
          id?: string;
          is_published?: boolean;
          is_suspended?: boolean;
          logo_url?: string | null;
          name?: string;
          notify_email_enabled?: boolean;
          notify_from_email?: string | null;
          notify_from_name?: string | null;
          notify_sms_enabled?: boolean;
          notify_whatsapp_enabled?: boolean;
          owner_id?: string;
          phone?: string | null;
          reminder_hours_before?: number;
          resend_api_key?: string | null;
          secondary_color?: string | null;
          slug?: string;
          suspended_at?: string | null;
          suspended_reason?: string | null;
          tagline?: string | null;
          template_key?: string;
          timezone?: string;
          twilio_account_sid?: string | null;
          twilio_auth_token?: string | null;
          twilio_from_number?: string | null;
          ultramsg_instance_id?: string | null;
          ultramsg_token?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      company_holidays: {
        Row: {
          company_id: string;
          created_at: string;
          holiday_date: string;
          id: string;
          label: string | null;
          updated_at: string;
        };
        Insert: {
          company_id: string;
          created_at?: string;
          holiday_date: string;
          id?: string;
          label?: string | null;
          updated_at?: string;
        };
        Update: {
          company_id?: string;
          created_at?: string;
          holiday_date?: string;
          id?: string;
          label?: string | null;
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
      company_members: {
        Row: {
          company_id: string;
          created_at: string;
          id: string;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        Insert: {
          company_id: string;
          created_at?: string;
          id?: string;
          role?: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        Update: {
          company_id?: string;
          created_at?: string;
          id?: string;
          role?: Database["public"]["Enums"]["app_role"];
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "company_members_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
      company_secrets: {
        Row: {
          company_id: string;
          created_at: string;
          resend_api_key: string | null;
          stripe_secret_key: string | null;
          stripe_webhook_secret: string | null;
          twilio_account_sid: string | null;
          twilio_auth_token: string | null;
          twilio_from_number: string | null;
          ultramsg_instance_id: string | null;
          ultramsg_token: string | null;
          updated_at: string;
        };
        Insert: {
          company_id: string;
          created_at?: string;
          resend_api_key?: string | null;
          stripe_secret_key?: string | null;
          stripe_webhook_secret?: string | null;
          twilio_account_sid?: string | null;
          twilio_auth_token?: string | null;
          twilio_from_number?: string | null;
          ultramsg_instance_id?: string | null;
          ultramsg_token?: string | null;
          updated_at?: string;
        };
        Update: {
          company_id?: string;
          created_at?: string;
          resend_api_key?: string | null;
          stripe_secret_key?: string | null;
          stripe_webhook_secret?: string | null;
          twilio_account_sid?: string | null;
          twilio_auth_token?: string | null;
          twilio_from_number?: string | null;
          ultramsg_instance_id?: string | null;
          ultramsg_token?: string | null;
          updated_at?: string;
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
      coupons: {
        Row: {
          code: string;
          company_id: string;
          created_at: string;
          discount_type: string;
          discount_value: number;
          expires_at: string | null;
          id: string;
          is_active: boolean;
          max_uses: number | null;
          updated_at: string;
          used_count: number;
        };
        Insert: {
          code: string;
          company_id: string;
          created_at?: string;
          discount_type?: string;
          discount_value: number;
          expires_at?: string | null;
          id?: string;
          is_active?: boolean;
          max_uses?: number | null;
          updated_at?: string;
          used_count?: number;
        };
        Update: {
          code?: string;
          company_id?: string;
          created_at?: string;
          discount_type?: string;
          discount_value?: number;
          expires_at?: string | null;
          id?: string;
          is_active?: boolean;
          max_uses?: number | null;
          updated_at?: string;
          used_count?: number;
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
          company_id: string;
          created_at: string;
          created_by: string | null;
          description: string | null;
          id: string;
          name: string;
          updated_at: string;
        };
        Insert: {
          company_id: string;
          created_at?: string;
          created_by?: string | null;
          description?: string | null;
          id?: string;
          name: string;
          updated_at?: string;
        };
        Update: {
          company_id?: string;
          created_at?: string;
          created_by?: string | null;
          description?: string | null;
          id?: string;
          name?: string;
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
        ];
      };
      customer_accounts: {
        Row: {
          company_id: string;
          created_at: string;
          display_name: string | null;
          email: string;
          id: string;
          phone: string | null;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          company_id: string;
          created_at?: string;
          display_name?: string | null;
          email: string;
          id?: string;
          phone?: string | null;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          company_id?: string;
          created_at?: string;
          display_name?: string | null;
          email?: string;
          id?: string;
          phone?: string | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "customer_accounts_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
      domain_audit_log: {
        Row: {
          action: string;
          actor_id: string | null;
          company_id: string;
          created_at: string;
          details: Json;
          domain: string | null;
          id: string;
          outcome: string | null;
        };
        Insert: {
          action: string;
          actor_id?: string | null;
          company_id: string;
          created_at?: string;
          details?: Json;
          domain?: string | null;
          id?: string;
          outcome?: string | null;
        };
        Update: {
          action?: string;
          actor_id?: string | null;
          company_id?: string;
          created_at?: string;
          details?: Json;
          domain?: string | null;
          id?: string;
          outcome?: string | null;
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
      experiments: {
        Row: {
          created_at: string;
          description: string | null;
          enabled: boolean;
          id: string;
          key: string;
          updated_at: string;
          variants: Json;
        };
        Insert: {
          created_at?: string;
          description?: string | null;
          enabled?: boolean;
          id?: string;
          key: string;
          updated_at?: string;
          variants?: Json;
        };
        Update: {
          created_at?: string;
          description?: string | null;
          enabled?: boolean;
          id?: string;
          key?: string;
          updated_at?: string;
          variants?: Json;
        };
        Relationships: [];
      };
      external_calendar_feeds: {
        Row: {
          busy_blocks: Json;
          caldav_home: string | null;
          company_id: string;
          created_at: string;
          etag: string | null;
          id: string;
          kind: string;
          label: string;
          last_event_count: number;
          last_sync_at: string | null;
          last_sync_error: string | null;
          password: string | null;
          staff_id: string;
          sync_status: string;
          updated_at: string;
          url: string;
          username: string | null;
          writable: boolean;
        };
        Insert: {
          busy_blocks?: Json;
          caldav_home?: string | null;
          company_id: string;
          created_at?: string;
          etag?: string | null;
          id?: string;
          kind?: string;
          label: string;
          last_event_count?: number;
          last_sync_at?: string | null;
          last_sync_error?: string | null;
          password?: string | null;
          staff_id: string;
          sync_status?: string;
          updated_at?: string;
          url: string;
          username?: string | null;
          writable?: boolean;
        };
        Update: {
          busy_blocks?: Json;
          caldav_home?: string | null;
          company_id?: string;
          created_at?: string;
          etag?: string | null;
          id?: string;
          kind?: string;
          label?: string;
          last_event_count?: number;
          last_sync_at?: string | null;
          last_sync_error?: string | null;
          password?: string | null;
          staff_id?: string;
          sync_status?: string;
          updated_at?: string;
          url?: string;
          username?: string | null;
          writable?: boolean;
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
      form_submissions: {
        Row: {
          block_id: string | null;
          company_id: string;
          created_at: string;
          email: string | null;
          fields: Json;
          form_id: string | null;
          form_name: string | null;
          id: string;
          message: string | null;
          name: string | null;
          page_id: string | null;
          phone: string | null;
          replied_at: string | null;
          replied_by: string | null;
          reply: string | null;
          status: string;
          subject: string | null;
          updated_at: string;
          user_agent: string | null;
        };
        Insert: {
          block_id?: string | null;
          company_id: string;
          created_at?: string;
          email?: string | null;
          fields?: Json;
          form_id?: string | null;
          form_name?: string | null;
          id?: string;
          message?: string | null;
          name?: string | null;
          page_id?: string | null;
          phone?: string | null;
          replied_at?: string | null;
          replied_by?: string | null;
          reply?: string | null;
          status?: string;
          subject?: string | null;
          updated_at?: string;
          user_agent?: string | null;
        };
        Update: {
          block_id?: string | null;
          company_id?: string;
          created_at?: string;
          email?: string | null;
          fields?: Json;
          form_id?: string | null;
          form_name?: string | null;
          id?: string;
          message?: string | null;
          name?: string | null;
          page_id?: string | null;
          phone?: string | null;
          replied_at?: string | null;
          replied_by?: string | null;
          reply?: string | null;
          status?: string;
          subject?: string | null;
          updated_at?: string;
          user_agent?: string | null;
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
        ];
      };
      forms: {
        Row: {
          company_id: string;
          created_at: string;
          id: string;
          is_active: boolean;
          name: string;
          schema: Json;
          settings: Json;
          slug: string;
          submission_count: number;
          updated_at: string;
        };
        Insert: {
          company_id: string;
          created_at?: string;
          id?: string;
          is_active?: boolean;
          name: string;
          schema?: Json;
          settings?: Json;
          slug: string;
          submission_count?: number;
          updated_at?: string;
        };
        Update: {
          company_id?: string;
          created_at?: string;
          id?: string;
          is_active?: boolean;
          name?: string;
          schema?: Json;
          settings?: Json;
          slug?: string;
          submission_count?: number;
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
          caption: string | null;
          company_id: string;
          created_at: string;
          id: string;
          image_url: string;
          sort_order: number;
          title: string | null;
        };
        Insert: {
          caption?: string | null;
          company_id: string;
          created_at?: string;
          id?: string;
          image_url: string;
          sort_order?: number;
          title?: string | null;
        };
        Update: {
          caption?: string | null;
          company_id?: string;
          created_at?: string;
          id?: string;
          image_url?: string;
          sort_order?: number;
          title?: string | null;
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
      job_queue: {
        Row: {
          attempts: number;
          completed_at: string | null;
          created_at: string;
          id: string;
          last_error: string | null;
          payload: Json;
          queue: string;
          run_at: string;
          updated_at: string;
        };
        Insert: {
          attempts?: number;
          completed_at?: string | null;
          created_at?: string;
          id?: string;
          last_error?: string | null;
          payload?: Json;
          queue: string;
          run_at?: string;
          updated_at?: string;
        };
        Update: {
          attempts?: number;
          completed_at?: string | null;
          created_at?: string;
          id?: string;
          last_error?: string | null;
          payload?: Json;
          queue?: string;
          run_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      locations: {
        Row: {
          address: string | null;
          company_id: string;
          created_at: string;
          id: string;
          is_active: boolean;
          name: string;
          phone: string | null;
          sort_order: number;
          timezone: string | null;
          updated_at: string;
        };
        Insert: {
          address?: string | null;
          company_id: string;
          created_at?: string;
          id?: string;
          is_active?: boolean;
          name: string;
          phone?: string | null;
          sort_order?: number;
          timezone?: string | null;
          updated_at?: string;
        };
        Update: {
          address?: string | null;
          company_id?: string;
          created_at?: string;
          id?: string;
          is_active?: boolean;
          name?: string;
          phone?: string | null;
          sort_order?: number;
          timezone?: string | null;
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
          consent_marketing: boolean;
          created_at: string;
          email: string;
          id: string;
          ip: string | null;
          metadata: Json;
          name: string | null;
          page: string | null;
          referrer: string | null;
          source: string | null;
          user_agent: string | null;
          utm_campaign: string | null;
          utm_content: string | null;
          utm_medium: string | null;
          utm_source: string | null;
          utm_term: string | null;
        };
        Insert: {
          consent_marketing?: boolean;
          created_at?: string;
          email: string;
          id?: string;
          ip?: string | null;
          metadata?: Json;
          name?: string | null;
          page?: string | null;
          referrer?: string | null;
          source?: string | null;
          user_agent?: string | null;
          utm_campaign?: string | null;
          utm_content?: string | null;
          utm_medium?: string | null;
          utm_source?: string | null;
          utm_term?: string | null;
        };
        Update: {
          consent_marketing?: boolean;
          created_at?: string;
          email?: string;
          id?: string;
          ip?: string | null;
          metadata?: Json;
          name?: string | null;
          page?: string | null;
          referrer?: string | null;
          source?: string | null;
          user_agent?: string | null;
          utm_campaign?: string | null;
          utm_content?: string | null;
          utm_medium?: string | null;
          utm_source?: string | null;
          utm_term?: string | null;
        };
        Relationships: [];
      };
      media_assets: {
        Row: {
          alt: string | null;
          company_id: string;
          created_at: string;
          created_by: string | null;
          height: number | null;
          id: string;
          mime_type: string | null;
          size_bytes: number | null;
          storage_path: string;
          updated_at: string;
          width: number | null;
        };
        Insert: {
          alt?: string | null;
          company_id: string;
          created_at?: string;
          created_by?: string | null;
          height?: number | null;
          id?: string;
          mime_type?: string | null;
          size_bytes?: number | null;
          storage_path: string;
          updated_at?: string;
          width?: number | null;
        };
        Update: {
          alt?: string | null;
          company_id?: string;
          created_at?: string;
          created_by?: string | null;
          height?: number | null;
          id?: string;
          mime_type?: string | null;
          size_bytes?: number | null;
          storage_path?: string;
          updated_at?: string;
          width?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "media_assets_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
      meetings: {
        Row: {
          attendees: Json;
          company_id: string;
          created_at: string;
          created_by: string | null;
          description: string | null;
          duration_minutes: number;
          gcal_calendar_id: string | null;
          gcal_event_id: string | null;
          host_staff_id: string | null;
          id: string;
          join_url: string | null;
          provider: string;
          scheduled_at: string;
          status: string;
          title: string;
          updated_at: string;
        };
        Insert: {
          attendees?: Json;
          company_id: string;
          created_at?: string;
          created_by?: string | null;
          description?: string | null;
          duration_minutes?: number;
          gcal_calendar_id?: string | null;
          gcal_event_id?: string | null;
          host_staff_id?: string | null;
          id?: string;
          join_url?: string | null;
          provider?: string;
          scheduled_at: string;
          status?: string;
          title: string;
          updated_at?: string;
        };
        Update: {
          attendees?: Json;
          company_id?: string;
          created_at?: string;
          created_by?: string | null;
          description?: string | null;
          duration_minutes?: number;
          gcal_calendar_id?: string | null;
          gcal_event_id?: string | null;
          host_staff_id?: string | null;
          id?: string;
          join_url?: string | null;
          provider?: string;
          scheduled_at?: string;
          status?: string;
          title?: string;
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
            foreignKeyName: "meetings_host_staff_id_fkey";
            columns: ["host_staff_id"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
        ];
      };
      navigation: {
        Row: {
          company_id: string;
          created_at: string;
          href: string;
          id: string;
          label: string;
          parent_id: string | null;
          position: number;
          updated_at: string;
        };
        Insert: {
          company_id: string;
          created_at?: string;
          href: string;
          id?: string;
          label: string;
          parent_id?: string | null;
          position?: number;
          updated_at?: string;
        };
        Update: {
          company_id?: string;
          created_at?: string;
          href?: string;
          id?: string;
          label?: string;
          parent_id?: string | null;
          position?: number;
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
          company_id: string;
          confirmed_at: string | null;
          created_at: string;
          email: string;
          id: string;
          metadata: Json | null;
          name: string | null;
          source: string | null;
          status: string;
          tags: string[] | null;
          unsubscribe_token: string;
          unsubscribed_at: string | null;
          updated_at: string;
        };
        Insert: {
          company_id: string;
          confirmed_at?: string | null;
          created_at?: string;
          email: string;
          id?: string;
          metadata?: Json | null;
          name?: string | null;
          source?: string | null;
          status?: string;
          tags?: string[] | null;
          unsubscribe_token?: string;
          unsubscribed_at?: string | null;
          updated_at?: string;
        };
        Update: {
          company_id?: string;
          confirmed_at?: string | null;
          created_at?: string;
          email?: string;
          id?: string;
          metadata?: Json | null;
          name?: string | null;
          source?: string | null;
          status?: string;
          tags?: string[] | null;
          unsubscribe_token?: string;
          unsubscribed_at?: string | null;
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
      notification_log: {
        Row: {
          booking_id: string | null;
          channel: string;
          company_id: string;
          created_at: string;
          error: string | null;
          event_key: string;
          id: string;
          recipient: string;
          status: string;
        };
        Insert: {
          booking_id?: string | null;
          channel: string;
          company_id: string;
          created_at?: string;
          error?: string | null;
          event_key: string;
          id?: string;
          recipient: string;
          status?: string;
        };
        Update: {
          booking_id?: string | null;
          channel?: string;
          company_id?: string;
          created_at?: string;
          error?: string | null;
          event_key?: string;
          id?: string;
          recipient?: string;
          status?: string;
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
          body: string | null;
          channel: string;
          company_id: string;
          created_at: string;
          enabled: boolean;
          event_key: string;
          id: string;
          is_active: boolean;
          subject: string | null;
          updated_at: string;
        };
        Insert: {
          body?: string | null;
          channel: string;
          company_id: string;
          created_at?: string;
          enabled?: boolean;
          event_key: string;
          id?: string;
          is_active?: boolean;
          subject?: string | null;
          updated_at?: string;
        };
        Update: {
          body?: string | null;
          channel?: string;
          company_id?: string;
          created_at?: string;
          enabled?: boolean;
          event_key?: string;
          id?: string;
          is_active?: boolean;
          subject?: string | null;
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
          created_at: string;
          staff_id: string;
          state: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          staff_id: string;
          state: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          staff_id?: string;
          state?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      observability_prune_log: {
        Row: {
          analytics_deleted: number;
          duration_ms: number;
          error: string | null;
          errors_deleted: number;
          id: string;
          notifications_deleted: number;
          ok: boolean;
          ran_at: string;
        };
        Insert: {
          analytics_deleted?: number;
          duration_ms?: number;
          error?: string | null;
          errors_deleted?: number;
          id?: string;
          notifications_deleted?: number;
          ok?: boolean;
          ran_at?: string;
        };
        Update: {
          analytics_deleted?: number;
          duration_ms?: number;
          error?: string | null;
          errors_deleted?: number;
          id?: string;
          notifications_deleted?: number;
          ok?: boolean;
          ran_at?: string;
        };
        Relationships: [];
      };
      outbound_webhooks: {
        Row: {
          company_id: string;
          created_at: string;
          enabled: boolean;
          events: string[];
          headers: Json;
          id: string;
          kind: string;
          name: string;
          secret: string | null;
          updated_at: string;
          url: string;
        };
        Insert: {
          company_id: string;
          created_at?: string;
          enabled?: boolean;
          events?: string[];
          headers?: Json;
          id?: string;
          kind?: string;
          name: string;
          secret?: string | null;
          updated_at?: string;
          url: string;
        };
        Update: {
          company_id?: string;
          created_at?: string;
          enabled?: boolean;
          events?: string[];
          headers?: Json;
          id?: string;
          kind?: string;
          name?: string;
          secret?: string | null;
          updated_at?: string;
          url?: string;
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
      page_versions: {
        Row: {
          blocks: Json;
          created_at: string;
          created_by: string | null;
          id: string;
          note: string | null;
          page_id: string;
          seo: Json;
          version_no: number;
        };
        Insert: {
          blocks?: Json;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          note?: string | null;
          page_id: string;
          seo?: Json;
          version_no: number;
        };
        Update: {
          blocks?: Json;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          note?: string | null;
          page_id?: string;
          seo?: Json;
          version_no?: number;
        };
        Relationships: [
          {
            foreignKeyName: "page_versions_page_id_fkey";
            columns: ["page_id"];
            isOneToOne: false;
            referencedRelation: "pages";
            referencedColumns: ["id"];
          },
        ];
      };
      page_lifecycle_events: {
        Row: {
          actor_id: string;
          command: string;
          company_id: string;
          created_at: string;
          id: string;
          next_status: string;
          next_version: number;
          operation_id: string;
          page_id: string;
          payload_fingerprint: string;
          previous_status: string | null;
          previous_version: number;
          reason: string | null;
          version_id: string | null;
        };
        Insert: {
          actor_id: string;
          command: string;
          company_id: string;
          created_at?: string;
          id?: string;
          next_status: string;
          next_version: number;
          operation_id: string;
          page_id: string;
          payload_fingerprint: string;
          previous_status?: string | null;
          previous_version: number;
          reason?: string | null;
          version_id?: string | null;
        };
        Update: never;
        Relationships: [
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
        ];
      };
      pages: {
        Row: {
          company_id: string;
          created_at: string;
          id: string;
          operation_version: number;
          published_at: string | null;
          published_version_id: string | null;
          scheduled_for: string | null;
          scheduled_version_id: string | null;
          seo: Json;
          slug: string;
          status: string;
          title: string;
          updated_at: string;
        };
        Insert: {
          company_id: string;
          created_at?: string;
          id?: string;
          operation_version?: number;
          published_at?: string | null;
          published_version_id?: string | null;
          scheduled_for?: string | null;
          scheduled_version_id?: string | null;
          seo?: Json;
          slug: string;
          status?: string;
          title: string;
          updated_at?: string;
        };
        Update: {
          company_id?: string;
          created_at?: string;
          id?: string;
          operation_version?: number;
          published_at?: string | null;
          published_version_id?: string | null;
          scheduled_for?: string | null;
          scheduled_version_id?: string | null;
          seo?: Json;
          slug?: string;
          status?: string;
          title?: string;
          updated_at?: string;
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
            foreignKeyName: "pages_published_version_fk";
            columns: ["published_version_id"];
            isOneToOne: false;
            referencedRelation: "page_versions";
            referencedColumns: ["id"];
          },
        ];
      };
      payment_accounts: {
        Row: {
          account_id: string | null;
          charges_enabled: boolean;
          commission_bps: number | null;
          commission_flat_cents: number | null;
          company_id: string;
          created_at: string;
          credentials: Json;
          details_submitted: boolean;
          id: string;
          is_default: boolean;
          mode: string;
          payouts_enabled: boolean;
          provider: string;
          updated_at: string;
        };
        Insert: {
          account_id?: string | null;
          charges_enabled?: boolean;
          commission_bps?: number | null;
          commission_flat_cents?: number | null;
          company_id: string;
          created_at?: string;
          credentials?: Json;
          details_submitted?: boolean;
          id?: string;
          is_default?: boolean;
          mode?: string;
          payouts_enabled?: boolean;
          provider: string;
          updated_at?: string;
        };
        Update: {
          account_id?: string | null;
          charges_enabled?: boolean;
          commission_bps?: number | null;
          commission_flat_cents?: number | null;
          company_id?: string;
          created_at?: string;
          credentials?: Json;
          details_submitted?: boolean;
          id?: string;
          is_default?: boolean;
          mode?: string;
          payouts_enabled?: boolean;
          provider?: string;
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
      payouts: {
        Row: {
          amount_cents: number;
          commission_cents: number;
          company_id: string;
          created_at: string;
          currency: string;
          external_ref: string | null;
          id: string;
          net_cents: number;
          notes: string | null;
          paid_at: string | null;
          provider: string;
          scheduled_for: string | null;
          status: string;
          updated_at: string;
        };
        Insert: {
          amount_cents: number;
          commission_cents?: number;
          company_id: string;
          created_at?: string;
          currency?: string;
          external_ref?: string | null;
          id?: string;
          net_cents: number;
          notes?: string | null;
          paid_at?: string | null;
          provider: string;
          scheduled_for?: string | null;
          status?: string;
          updated_at?: string;
        };
        Update: {
          amount_cents?: number;
          commission_cents?: number;
          company_id?: string;
          created_at?: string;
          currency?: string;
          external_ref?: string | null;
          id?: string;
          net_cents?: number;
          notes?: string | null;
          paid_at?: string | null;
          provider?: string;
          scheduled_for?: string | null;
          status?: string;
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
          category: string;
          created_at: string;
          description: string;
          key: string;
        };
        Insert: {
          category: string;
          created_at?: string;
          description: string;
          key: string;
        };
        Update: {
          category?: string;
          created_at?: string;
          description?: string;
          key?: string;
        };
        Relationships: [];
      };
      plans: {
        Row: {
          allow_custom_domain: boolean;
          allow_priority_support: boolean;
          allow_remove_branding: boolean;
          allow_white_label: boolean;
          billing_interval: string;
          code: string;
          created_at: string;
          currency: string;
          custom_roles_enabled: boolean | null;
          description: string | null;
          domain_addon_price_cents: number;
          features: Json;
          highlight: boolean;
          id: string;
          is_active: boolean;
          max_blog_posts: number | null;
          max_bookings_per_month: number | null;
          max_branches: number | null;
          max_custom_domains: number;
          max_customers: number | null;
          max_forms: number | null;
          max_locations: number | null;
          max_newsletter_subscribers: number | null;
          max_pages: number | null;
          max_services: number | null;
          max_staff: number | null;
          max_storage_mb: number | null;
          max_submissions_per_month: number | null;
          media_storage_mb: number | null;
          name: string;
          price_cents: number;
          sort_order: number;
          stripe_price_id: string | null;
          trial_days: number | null;
          updated_at: string;
        };
        Insert: {
          allow_custom_domain?: boolean;
          allow_priority_support?: boolean;
          allow_remove_branding?: boolean;
          allow_white_label?: boolean;
          billing_interval?: string;
          code: string;
          created_at?: string;
          currency?: string;
          custom_roles_enabled?: boolean | null;
          description?: string | null;
          domain_addon_price_cents?: number;
          features?: Json;
          highlight?: boolean;
          id?: string;
          is_active?: boolean;
          max_blog_posts?: number | null;
          max_bookings_per_month?: number | null;
          max_branches?: number | null;
          max_custom_domains?: number;
          max_customers?: number | null;
          max_forms?: number | null;
          max_locations?: number | null;
          max_newsletter_subscribers?: number | null;
          max_pages?: number | null;
          max_services?: number | null;
          max_staff?: number | null;
          max_storage_mb?: number | null;
          max_submissions_per_month?: number | null;
          media_storage_mb?: number | null;
          name: string;
          price_cents?: number;
          sort_order?: number;
          stripe_price_id?: string | null;
          trial_days?: number | null;
          updated_at?: string;
        };
        Update: {
          allow_custom_domain?: boolean;
          allow_priority_support?: boolean;
          allow_remove_branding?: boolean;
          allow_white_label?: boolean;
          billing_interval?: string;
          code?: string;
          created_at?: string;
          currency?: string;
          custom_roles_enabled?: boolean | null;
          description?: string | null;
          domain_addon_price_cents?: number;
          features?: Json;
          highlight?: boolean;
          id?: string;
          is_active?: boolean;
          max_blog_posts?: number | null;
          max_bookings_per_month?: number | null;
          max_branches?: number | null;
          max_custom_domains?: number;
          max_customers?: number | null;
          max_forms?: number | null;
          max_locations?: number | null;
          max_newsletter_subscribers?: number | null;
          max_pages?: number | null;
          max_services?: number | null;
          max_staff?: number | null;
          max_storage_mb?: number | null;
          max_submissions_per_month?: number | null;
          media_storage_mb?: number | null;
          name?: string;
          price_cents?: number;
          sort_order?: number;
          stripe_price_id?: string | null;
          trial_days?: number | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      platform_errors: {
        Row: {
          company_id: string | null;
          context: Json | null;
          id: string;
          level: string;
          message: string;
          occurred_at: string;
          source: string;
          stack: string | null;
          url: string | null;
          user_id: string | null;
        };
        Insert: {
          company_id?: string | null;
          context?: Json | null;
          id?: string;
          level?: string;
          message: string;
          occurred_at?: string;
          source?: string;
          stack?: string | null;
          url?: string | null;
          user_id?: string | null;
        };
        Update: {
          company_id?: string | null;
          context?: Json | null;
          id?: string;
          level?: string;
          message?: string;
          occurred_at?: string;
          source?: string;
          stack?: string | null;
          url?: string | null;
          user_id?: string | null;
        };
        Relationships: [];
      };
      platform_observability: {
        Row: {
          grafana_dashboard_url: string | null;
          grafana_url: string | null;
          gtm_container_id: string | null;
          id: boolean;
          prometheus_pushgateway_url: string | null;
          prometheus_scrape_token: string | null;
          prometheus_url: string | null;
          sentry_dsn: string | null;
          sentry_environment: string | null;
          sentry_org_slug: string | null;
          sentry_project_slug: string | null;
          sentry_traces_sample_rate: number | null;
          tracking_enabled: boolean;
          updated_at: string;
          updated_by: string | null;
        };
        Insert: {
          grafana_dashboard_url?: string | null;
          grafana_url?: string | null;
          gtm_container_id?: string | null;
          id?: boolean;
          prometheus_pushgateway_url?: string | null;
          prometheus_scrape_token?: string | null;
          prometheus_url?: string | null;
          sentry_dsn?: string | null;
          sentry_environment?: string | null;
          sentry_org_slug?: string | null;
          sentry_project_slug?: string | null;
          sentry_traces_sample_rate?: number | null;
          tracking_enabled?: boolean;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          grafana_dashboard_url?: string | null;
          grafana_url?: string | null;
          gtm_container_id?: string | null;
          id?: boolean;
          prometheus_pushgateway_url?: string | null;
          prometheus_scrape_token?: string | null;
          prometheus_url?: string | null;
          sentry_dsn?: string | null;
          sentry_environment?: string | null;
          sentry_org_slug?: string | null;
          sentry_project_slug?: string | null;
          sentry_traces_sample_rate?: number | null;
          tracking_enabled?: boolean;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [];
      };
      platform_payment_settings: {
        Row: {
          commission_bps: number;
          commission_flat_cents: number;
          enabled: boolean;
          id: string;
          min_fee_cents: number;
          notes: string | null;
          provider: string;
          updated_at: string;
        };
        Insert: {
          commission_bps?: number;
          commission_flat_cents?: number;
          enabled?: boolean;
          id?: string;
          min_fee_cents?: number;
          notes?: string | null;
          provider: string;
          updated_at?: string;
        };
        Update: {
          commission_bps?: number;
          commission_flat_cents?: number;
          enabled?: boolean;
          id?: string;
          min_fee_cents?: number;
          notes?: string | null;
          provider?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      platform_settings: {
        Row: {
          category: string;
          created_at: string;
          description: string | null;
          is_secret: boolean;
          key: string;
          updated_at: string;
          updated_by: string | null;
          value: string | null;
        };
        Insert: {
          category?: string;
          created_at?: string;
          description?: string | null;
          is_secret?: boolean;
          key: string;
          updated_at?: string;
          updated_by?: string | null;
          value?: string | null;
        };
        Update: {
          category?: string;
          created_at?: string;
          description?: string | null;
          is_secret?: boolean;
          key?: string;
          updated_at?: string;
          updated_by?: string | null;
          value?: string | null;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          avatar_url: string | null;
          created_at: string;
          display_name: string | null;
          id: string;
          updated_at: string;
        };
        Insert: {
          avatar_url?: string | null;
          created_at?: string;
          display_name?: string | null;
          id: string;
          updated_at?: string;
        };
        Update: {
          avatar_url?: string | null;
          created_at?: string;
          display_name?: string | null;
          id?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      rate_limits: {
        Row: {
          bucket: string;
          hits: number;
          key: string;
          window_start: string;
        };
        Insert: {
          bucket: string;
          hits?: number;
          key: string;
          window_start: string;
        };
        Update: {
          bucket?: string;
          hits?: number;
          key?: string;
          window_start?: string;
        };
        Relationships: [];
      };
      reviews: {
        Row: {
          body: string | null;
          booking_id: string;
          company_id: string;
          created_at: string;
          customer_id: string;
          id: string;
          is_published: boolean;
          owner_replied_at: string | null;
          owner_reply: string | null;
          rating: number;
          title: string | null;
          updated_at: string;
        };
        Insert: {
          body?: string | null;
          booking_id: string;
          company_id: string;
          created_at?: string;
          customer_id: string;
          id?: string;
          is_published?: boolean;
          owner_replied_at?: string | null;
          owner_reply?: string | null;
          rating: number;
          title?: string | null;
          updated_at?: string;
        };
        Update: {
          body?: string | null;
          booking_id?: string;
          company_id?: string;
          created_at?: string;
          customer_id?: string;
          id?: string;
          is_published?: boolean;
          owner_replied_at?: string | null;
          owner_reply?: string | null;
          rating?: number;
          title?: string | null;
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
        ];
      };
      role_permissions: {
        Row: {
          permission_key: string;
          role: Database["public"]["Enums"]["app_role"];
        };
        Insert: {
          permission_key: string;
          role: Database["public"]["Enums"]["app_role"];
        };
        Update: {
          permission_key?: string;
          role?: Database["public"]["Enums"]["app_role"];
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
      routing_forms: {
        Row: {
          company_id: string;
          created_at: string;
          enabled: boolean;
          id: string;
          name: string;
          questions: Json;
          routes: Json;
          slug: string;
          updated_at: string;
        };
        Insert: {
          company_id: string;
          created_at?: string;
          enabled?: boolean;
          id?: string;
          name: string;
          questions?: Json;
          routes?: Json;
          slug: string;
          updated_at?: string;
        };
        Update: {
          company_id?: string;
          created_at?: string;
          enabled?: boolean;
          id?: string;
          name?: string;
          questions?: Json;
          routes?: Json;
          slug?: string;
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
          answers: Json;
          booking_id: string | null;
          company_id: string;
          created_at: string;
          form_id: string;
          id: string;
          matched_service_id: string | null;
          matched_staff_id: string | null;
        };
        Insert: {
          answers?: Json;
          booking_id?: string | null;
          company_id: string;
          created_at?: string;
          form_id: string;
          id?: string;
          matched_service_id?: string | null;
          matched_staff_id?: string | null;
        };
        Update: {
          answers?: Json;
          booking_id?: string | null;
          company_id?: string;
          created_at?: string;
          form_id?: string;
          id?: string;
          matched_service_id?: string | null;
          matched_staff_id?: string | null;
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
      seo_keywords: {
        Row: {
          company_id: string | null;
          created_at: string;
          entity_id: string | null;
          entity_type: Database["public"]["Enums"]["seo_entity_type"] | null;
          id: string;
          keyword: string;
          last_checked: string | null;
          last_position: number | null;
        };
        Insert: {
          company_id?: string | null;
          created_at?: string;
          entity_id?: string | null;
          entity_type?: Database["public"]["Enums"]["seo_entity_type"] | null;
          id?: string;
          keyword: string;
          last_checked?: string | null;
          last_position?: number | null;
        };
        Update: {
          company_id?: string | null;
          created_at?: string;
          entity_id?: string | null;
          entity_type?: Database["public"]["Enums"]["seo_entity_type"] | null;
          id?: string;
          keyword?: string;
          last_checked?: string | null;
          last_position?: number | null;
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
          analysis: Json;
          breadcrumb_label: string | null;
          canonical: string | null;
          company_id: string | null;
          created_at: string;
          description: string | null;
          entity_id: string;
          entity_type: Database["public"]["Enums"]["seo_entity_type"];
          focus_keyword: string | null;
          id: string;
          og_description: string | null;
          og_image: string | null;
          og_title: string | null;
          redirect_code: number | null;
          redirect_to: string | null;
          robots_follow: boolean;
          robots_index: boolean;
          schema_json: Json | null;
          schema_type: string | null;
          score: number;
          title: string | null;
          twitter_card: string | null;
          updated_at: string;
          updated_by: string | null;
        };
        Insert: {
          analysis?: Json;
          breadcrumb_label?: string | null;
          canonical?: string | null;
          company_id?: string | null;
          created_at?: string;
          description?: string | null;
          entity_id: string;
          entity_type: Database["public"]["Enums"]["seo_entity_type"];
          focus_keyword?: string | null;
          id?: string;
          og_description?: string | null;
          og_image?: string | null;
          og_title?: string | null;
          redirect_code?: number | null;
          redirect_to?: string | null;
          robots_follow?: boolean;
          robots_index?: boolean;
          schema_json?: Json | null;
          schema_type?: string | null;
          score?: number;
          title?: string | null;
          twitter_card?: string | null;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          analysis?: Json;
          breadcrumb_label?: string | null;
          canonical?: string | null;
          company_id?: string | null;
          created_at?: string;
          description?: string | null;
          entity_id?: string;
          entity_type?: Database["public"]["Enums"]["seo_entity_type"];
          focus_keyword?: string | null;
          id?: string;
          og_description?: string | null;
          og_image?: string | null;
          og_title?: string | null;
          redirect_code?: number | null;
          redirect_to?: string | null;
          robots_follow?: boolean;
          robots_index?: boolean;
          schema_json?: Json | null;
          schema_type?: string | null;
          score?: number;
          title?: string | null;
          twitter_card?: string | null;
          updated_at?: string;
          updated_by?: string | null;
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
          company_id: string | null;
          created_at: string;
          from_path: string;
          hits: number;
          id: string;
          status_code: number;
          to_path: string;
          updated_at: string;
        };
        Insert: {
          company_id?: string | null;
          created_at?: string;
          from_path: string;
          hits?: number;
          id?: string;
          status_code?: number;
          to_path: string;
          updated_at?: string;
        };
        Update: {
          company_id?: string | null;
          created_at?: string;
          from_path?: string;
          hits?: number;
          id?: string;
          status_code?: number;
          to_path?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "seo_redirects_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
      seo_settings: {
        Row: {
          allow_ai_bots: boolean;
          auto_internal_links: boolean;
          company_id: string | null;
          created_at: string;
          default_og_image: string | null;
          disallow_paths: string[] | null;
          enable_breadcrumbs: boolean;
          enable_faq_schema: boolean;
          id: string;
          noindex_archives: boolean;
          organization_json: Json | null;
          site_name: string | null;
          title_template: string | null;
          twitter_handle: string | null;
          updated_at: string;
        };
        Insert: {
          allow_ai_bots?: boolean;
          auto_internal_links?: boolean;
          company_id?: string | null;
          created_at?: string;
          default_og_image?: string | null;
          disallow_paths?: string[] | null;
          enable_breadcrumbs?: boolean;
          enable_faq_schema?: boolean;
          id?: string;
          noindex_archives?: boolean;
          organization_json?: Json | null;
          site_name?: string | null;
          title_template?: string | null;
          twitter_handle?: string | null;
          updated_at?: string;
        };
        Update: {
          allow_ai_bots?: boolean;
          auto_internal_links?: boolean;
          company_id?: string | null;
          created_at?: string;
          default_og_image?: string | null;
          disallow_paths?: string[] | null;
          enable_breadcrumbs?: boolean;
          enable_faq_schema?: boolean;
          id?: string;
          noindex_archives?: boolean;
          organization_json?: Json | null;
          site_name?: string | null;
          title_template?: string | null;
          twitter_handle?: string | null;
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
          allow_group: boolean;
          assigned_staff_ids: string[];
          assignment_mode: string;
          booking_questions: Json;
          booking_window_days: number;
          buffer_after_min: number;
          buffer_before_min: number;
          cancellation_window_hours: number;
          capacity: number;
          company_id: string;
          created_at: string;
          daily_booking_cap: number | null;
          description: string | null;
          duration_minutes: number;
          event_end_at: string | null;
          event_start_at: string | null;
          id: string;
          is_active: boolean;
          is_event: boolean;
          is_recurring: boolean;
          location_id: string | null;
          max_party_size: number;
          min_notice_minutes: number;
          name: string;
          price_cents: number;
          recurrence_rule: string | null;
          sort_order: number;
          updated_at: string;
          weekly_booking_cap: number | null;
        };
        Insert: {
          allow_group?: boolean;
          assigned_staff_ids?: string[];
          assignment_mode?: string;
          booking_questions?: Json;
          booking_window_days?: number;
          buffer_after_min?: number;
          buffer_before_min?: number;
          cancellation_window_hours?: number;
          capacity?: number;
          company_id: string;
          created_at?: string;
          daily_booking_cap?: number | null;
          description?: string | null;
          duration_minutes?: number;
          event_end_at?: string | null;
          event_start_at?: string | null;
          id?: string;
          is_active?: boolean;
          is_event?: boolean;
          is_recurring?: boolean;
          location_id?: string | null;
          max_party_size?: number;
          min_notice_minutes?: number;
          name: string;
          price_cents?: number;
          recurrence_rule?: string | null;
          sort_order?: number;
          updated_at?: string;
          weekly_booking_cap?: number | null;
        };
        Update: {
          allow_group?: boolean;
          assigned_staff_ids?: string[];
          assignment_mode?: string;
          booking_questions?: Json;
          booking_window_days?: number;
          buffer_after_min?: number;
          buffer_before_min?: number;
          cancellation_window_hours?: number;
          capacity?: number;
          company_id?: string;
          created_at?: string;
          daily_booking_cap?: number | null;
          description?: string | null;
          duration_minutes?: number;
          event_end_at?: string | null;
          event_start_at?: string | null;
          id?: string;
          is_active?: boolean;
          is_event?: boolean;
          is_recurring?: boolean;
          location_id?: string | null;
          max_party_size?: number;
          min_notice_minutes?: number;
          name?: string;
          price_cents?: number;
          recurrence_rule?: string | null;
          sort_order?: number;
          updated_at?: string;
          weekly_booking_cap?: number | null;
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
      staff_availability: {
        Row: {
          created_at: string;
          end_time: string;
          id: string;
          staff_id: string;
          start_time: string;
          updated_at: string;
          weekday: number;
        };
        Insert: {
          created_at?: string;
          end_time: string;
          id?: string;
          staff_id: string;
          start_time: string;
          updated_at?: string;
          weekday: number;
        };
        Update: {
          created_at?: string;
          end_time?: string;
          id?: string;
          staff_id?: string;
          start_time?: string;
          updated_at?: string;
          weekday?: number;
        };
        Relationships: [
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
          access_token: string;
          calendar_id: string;
          company_id: string;
          created_at: string;
          google_email: string | null;
          id: string;
          last_sync_at: string | null;
          last_sync_error: string | null;
          last_sync_event_count: number;
          provider: string;
          refresh_token: string;
          staff_id: string;
          sync_status: string;
          sync_token: string | null;
          token_expires_at: string | null;
          updated_at: string;
        };
        Insert: {
          access_token: string;
          calendar_id?: string;
          company_id: string;
          created_at?: string;
          google_email?: string | null;
          id?: string;
          last_sync_at?: string | null;
          last_sync_error?: string | null;
          last_sync_event_count?: number;
          provider?: string;
          refresh_token: string;
          staff_id: string;
          sync_status?: string;
          sync_token?: string | null;
          token_expires_at?: string | null;
          updated_at?: string;
        };
        Update: {
          access_token?: string;
          calendar_id?: string;
          company_id?: string;
          created_at?: string;
          google_email?: string | null;
          id?: string;
          last_sync_at?: string | null;
          last_sync_error?: string | null;
          last_sync_event_count?: number;
          provider?: string;
          refresh_token?: string;
          staff_id?: string;
          sync_status?: string;
          sync_token?: string | null;
          token_expires_at?: string | null;
          updated_at?: string;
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
      staff_hour_overrides: {
        Row: {
          company_id: string;
          created_at: string;
          end_time: string | null;
          id: string;
          is_closed: boolean;
          note: string | null;
          override_date: string;
          staff_id: string;
          start_time: string | null;
          updated_at: string;
        };
        Insert: {
          company_id: string;
          created_at?: string;
          end_time?: string | null;
          id?: string;
          is_closed?: boolean;
          note?: string | null;
          override_date: string;
          staff_id: string;
          start_time?: string | null;
          updated_at?: string;
        };
        Update: {
          company_id?: string;
          created_at?: string;
          end_time?: string | null;
          id?: string;
          is_closed?: boolean;
          note?: string | null;
          override_date?: string;
          staff_id?: string;
          start_time?: string | null;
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
          avatar_url: string | null;
          bio: string | null;
          company_id: string;
          created_at: string;
          display_name: string;
          id: string;
          location_id: string | null;
          sort_order: number;
          title: string | null;
          updated_at: string;
          user_id: string | null;
        };
        Insert: {
          avatar_url?: string | null;
          bio?: string | null;
          company_id: string;
          created_at?: string;
          display_name: string;
          id?: string;
          location_id?: string | null;
          sort_order?: number;
          title?: string | null;
          updated_at?: string;
          user_id?: string | null;
        };
        Update: {
          avatar_url?: string | null;
          bio?: string | null;
          company_id?: string;
          created_at?: string;
          display_name?: string;
          id?: string;
          location_id?: string | null;
          sort_order?: number;
          title?: string | null;
          updated_at?: string;
          user_id?: string | null;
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
        ];
      };
      staff_time_off: {
        Row: {
          created_at: string;
          ends_at: string;
          id: string;
          reason: string | null;
          staff_id: string;
          starts_at: string;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          ends_at: string;
          id?: string;
          reason?: string | null;
          staff_id: string;
          starts_at: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          ends_at?: string;
          id?: string;
          reason?: string | null;
          staff_id?: string;
          starts_at?: string;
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
      subscriptions: {
        Row: {
          cancel_at_period_end: boolean;
          company_id: string;
          created_at: string;
          current_period_end: string | null;
          current_period_start: string | null;
          id: string;
          payment_provider: string | null;
          plan_id: string;
          provider_customer_id: string | null;
          provider_subscription_id: string | null;
          status: Database["public"]["Enums"]["subscription_status"];
          trial_ends_at: string | null;
          updated_at: string;
        };
        Insert: {
          cancel_at_period_end?: boolean;
          company_id: string;
          created_at?: string;
          current_period_end?: string | null;
          current_period_start?: string | null;
          id?: string;
          payment_provider?: string | null;
          plan_id: string;
          provider_customer_id?: string | null;
          provider_subscription_id?: string | null;
          status?: Database["public"]["Enums"]["subscription_status"];
          trial_ends_at?: string | null;
          updated_at?: string;
        };
        Update: {
          cancel_at_period_end?: boolean;
          company_id?: string;
          created_at?: string;
          current_period_end?: string | null;
          current_period_start?: string | null;
          id?: string;
          payment_provider?: string | null;
          plan_id?: string;
          provider_customer_id?: string | null;
          provider_subscription_id?: string | null;
          status?: Database["public"]["Enums"]["subscription_status"];
          trial_ends_at?: string | null;
          updated_at?: string;
        };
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
      support_tickets: {
        Row: {
          admin_notes: string | null;
          assigned_to: string | null;
          category: Database["public"]["Enums"]["support_ticket_category"];
          contact_email: string;
          created_at: string;
          id: string;
          message: string;
          priority: number;
          status: Database["public"]["Enums"]["support_ticket_status"];
          subject: string;
          updated_at: string;
          user_id: string | null;
        };
        Insert: {
          admin_notes?: string | null;
          assigned_to?: string | null;
          category?: Database["public"]["Enums"]["support_ticket_category"];
          contact_email: string;
          created_at?: string;
          id?: string;
          message: string;
          priority?: number;
          status?: Database["public"]["Enums"]["support_ticket_status"];
          subject: string;
          updated_at?: string;
          user_id?: string | null;
        };
        Update: {
          admin_notes?: string | null;
          assigned_to?: string | null;
          category?: Database["public"]["Enums"]["support_ticket_category"];
          contact_email?: string;
          created_at?: string;
          id?: string;
          message?: string;
          priority?: number;
          status?: Database["public"]["Enums"]["support_ticket_status"];
          subject?: string;
          updated_at?: string;
          user_id?: string | null;
        };
        Relationships: [];
      };
      system_updates: {
        Row: {
          created_at: string;
          error: string | null;
          finished_at: string | null;
          id: string;
          kind: string;
          log: string;
          previous_tag: string | null;
          progress: Json;
          requested_by: string | null;
          started_at: string | null;
          status: string;
          target_tag: string;
        };
        Insert: {
          created_at?: string;
          error?: string | null;
          finished_at?: string | null;
          id?: string;
          kind?: string;
          log?: string;
          previous_tag?: string | null;
          progress?: Json;
          requested_by?: string | null;
          started_at?: string | null;
          status?: string;
          target_tag: string;
        };
        Update: {
          created_at?: string;
          error?: string | null;
          finished_at?: string | null;
          id?: string;
          kind?: string;
          log?: string;
          previous_tag?: string | null;
          progress?: Json;
          requested_by?: string | null;
          started_at?: string | null;
          status?: string;
          target_tag?: string;
        };
        Relationships: [];
      };
      tenant_domains: {
        Row: {
          cert_last_issued_at: string | null;
          cert_renews_at: string | null;
          cert_status: Database["public"]["Enums"]["tenant_domain_cert_status"];
          check_attempts: number;
          company_id: string;
          created_at: string;
          hostname: string;
          id: string;
          is_primary: boolean;
          last_checked_at: string | null;
          status: Database["public"]["Enums"]["tenant_domain_status"];
          updated_at: string;
          verification_method: Database["public"]["Enums"]["tenant_domain_verify_method"];
          verification_token: string;
        };
        Insert: {
          cert_last_issued_at?: string | null;
          cert_renews_at?: string | null;
          cert_status?: Database["public"]["Enums"]["tenant_domain_cert_status"];
          check_attempts?: number;
          company_id: string;
          created_at?: string;
          hostname: string;
          id?: string;
          is_primary?: boolean;
          last_checked_at?: string | null;
          status?: Database["public"]["Enums"]["tenant_domain_status"];
          updated_at?: string;
          verification_method?: Database["public"]["Enums"]["tenant_domain_verify_method"];
          verification_token: string;
        };
        Update: {
          cert_last_issued_at?: string | null;
          cert_renews_at?: string | null;
          cert_status?: Database["public"]["Enums"]["tenant_domain_cert_status"];
          check_attempts?: number;
          company_id?: string;
          created_at?: string;
          hostname?: string;
          id?: string;
          is_primary?: boolean;
          last_checked_at?: string | null;
          status?: Database["public"]["Enums"]["tenant_domain_status"];
          updated_at?: string;
          verification_method?: Database["public"]["Enums"]["tenant_domain_verify_method"];
          verification_token?: string;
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
          assigned_to: string | null;
          body: string | null;
          company_id: string;
          created_at: string;
          created_by: string;
          customer_email: string | null;
          id: string;
          priority: string;
          status: string;
          subject: string;
          updated_at: string;
        };
        Insert: {
          assigned_to?: string | null;
          body?: string | null;
          company_id: string;
          created_at?: string;
          created_by: string;
          customer_email?: string | null;
          id?: string;
          priority?: string;
          status?: string;
          subject: string;
          updated_at?: string;
        };
        Update: {
          assigned_to?: string | null;
          body?: string | null;
          company_id?: string;
          created_at?: string;
          created_by?: string;
          customer_email?: string | null;
          id?: string;
          priority?: string;
          status?: string;
          subject?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "tenant_tickets_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
      testimonials: {
        Row: {
          author_avatar_url: string | null;
          author_name: string;
          author_role: string | null;
          created_at: string;
          id: string;
          is_published: boolean;
          quote: string;
          rating: number;
          sort_order: number;
          updated_at: string;
        };
        Insert: {
          author_avatar_url?: string | null;
          author_name: string;
          author_role?: string | null;
          created_at?: string;
          id?: string;
          is_published?: boolean;
          quote: string;
          rating?: number;
          sort_order?: number;
          updated_at?: string;
        };
        Update: {
          author_avatar_url?: string | null;
          author_name?: string;
          author_role?: string | null;
          created_at?: string;
          id?: string;
          is_published?: boolean;
          quote?: string;
          rating?: number;
          sort_order?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      user_custom_roles: {
        Row: {
          assigned_at: string;
          custom_role_id: string;
          user_id: string;
        };
        Insert: {
          assigned_at?: string;
          custom_role_id: string;
          user_id: string;
        };
        Update: {
          assigned_at?: string;
          custom_role_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "user_custom_roles_custom_role_id_fkey";
            columns: ["custom_role_id"];
            isOneToOne: false;
            referencedRelation: "custom_roles";
            referencedColumns: ["id"];
          },
        ];
      };
      user_roles: {
        Row: {
          id: string;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        Insert: {
          id?: string;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        Update: {
          id?: string;
          role?: Database["public"]["Enums"]["app_role"];
          user_id?: string;
        };
        Relationships: [];
      };
      waitlist: {
        Row: {
          company_id: string;
          created_at: string;
          customer_email: string;
          customer_name: string;
          customer_phone: string | null;
          id: string;
          notified_at: string | null;
          notify_token: string | null;
          preferred_from: string | null;
          preferred_to: string | null;
          service_id: string;
          staff_id: string | null;
          status: string;
          updated_at: string;
        };
        Insert: {
          company_id: string;
          created_at?: string;
          customer_email: string;
          customer_name: string;
          customer_phone?: string | null;
          id?: string;
          notified_at?: string | null;
          notify_token?: string | null;
          preferred_from?: string | null;
          preferred_to?: string | null;
          service_id: string;
          staff_id?: string | null;
          status?: string;
          updated_at?: string;
        };
        Update: {
          company_id?: string;
          created_at?: string;
          customer_email?: string;
          customer_name?: string;
          customer_phone?: string | null;
          id?: string;
          notified_at?: string | null;
          notify_token?: string | null;
          preferred_from?: string | null;
          preferred_to?: string | null;
          service_id?: string;
          staff_id?: string | null;
          status?: string;
          updated_at?: string;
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
          amount_cents: number;
          booking_id: string | null;
          company_id: string;
          created_at: string;
          currency: string;
          description: string | null;
          external_ref: string | null;
          gross_cents: number | null;
          id: string;
          kind: string;
          net_to_tenant_cents: number | null;
          payout_id: string | null;
          payout_status: string;
          platform_fee_cents: number;
          provider: string | null;
        };
        Insert: {
          amount_cents: number;
          booking_id?: string | null;
          company_id: string;
          created_at?: string;
          currency?: string;
          description?: string | null;
          external_ref?: string | null;
          gross_cents?: number | null;
          id?: string;
          kind: string;
          net_to_tenant_cents?: number | null;
          payout_id?: string | null;
          payout_status?: string;
          platform_fee_cents?: number;
          provider?: string | null;
        };
        Update: {
          amount_cents?: number;
          booking_id?: string | null;
          company_id?: string;
          created_at?: string;
          currency?: string;
          description?: string | null;
          external_ref?: string | null;
          gross_cents?: number | null;
          id?: string;
          kind?: string;
          net_to_tenant_cents?: number | null;
          payout_id?: string | null;
          payout_status?: string;
          platform_fee_cents?: number;
          provider?: string | null;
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
          attempts: number;
          created_at: string;
          delivered_at: string | null;
          error: string | null;
          event: string;
          id: string;
          next_retry_at: string | null;
          payload: Json;
          response_body: string | null;
          status_code: number | null;
          webhook_id: string;
        };
        Insert: {
          attempts?: number;
          created_at?: string;
          delivered_at?: string | null;
          error?: string | null;
          event: string;
          id?: string;
          next_retry_at?: string | null;
          payload: Json;
          response_body?: string | null;
          status_code?: number | null;
          webhook_id: string;
        };
        Update: {
          attempts?: number;
          created_at?: string;
          delivered_at?: string | null;
          error?: string | null;
          event?: string;
          id?: string;
          next_retry_at?: string | null;
          payload?: Json;
          response_body?: string | null;
          status_code?: number | null;
          webhook_id?: string;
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
          booking_id: string | null;
          created_at: string;
          error: string | null;
          id: string;
          scheduled_for: string;
          sent_at: string | null;
          status: string;
          workflow_id: string;
        };
        Insert: {
          booking_id?: string | null;
          created_at?: string;
          error?: string | null;
          id?: string;
          scheduled_for: string;
          sent_at?: string | null;
          status?: string;
          workflow_id: string;
        };
        Update: {
          booking_id?: string | null;
          created_at?: string;
          error?: string | null;
          id?: string;
          scheduled_for?: string;
          sent_at?: string | null;
          status?: string;
          workflow_id?: string;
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
          body: string;
          channel: string;
          company_id: string;
          created_at: string;
          enabled: boolean;
          id: string;
          name: string;
          offset_minutes: number;
          service_id: string | null;
          subject: string | null;
          trigger: string;
          updated_at: string;
        };
        Insert: {
          body: string;
          channel?: string;
          company_id: string;
          created_at?: string;
          enabled?: boolean;
          id?: string;
          name: string;
          offset_minutes?: number;
          service_id?: string | null;
          subject?: string | null;
          trigger: string;
          updated_at?: string;
        };
        Update: {
          body?: string;
          channel?: string;
          company_id?: string;
          created_at?: string;
          enabled?: boolean;
          id?: string;
          name?: string;
          offset_minutes?: number;
          service_id?: string | null;
          subject?: string | null;
          trigger?: string;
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
          attempts?: number;
        };
        Relationships: [
          {
            foreignKeyName: "reminders_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reminders_booking_id_fkey";
            columns: ["booking_id"];
            isOneToOne: false;
            referencedRelation: "bookings";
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
            foreignKeyName: "followup_tasks_assignee_staff_id_fkey";
            columns: ["assignee_staff_id"];
            isOneToOne: false;
            referencedRelation: "staff_members";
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
            foreignKeyName: "voice_call_schedules_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "voice_call_schedules_booking_id_fkey";
            columns: ["booking_id"];
            isOneToOne: false;
            referencedRelation: "bookings";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      published_pages: {
        Row: {
          blocks: Json;
          company_id: string;
          page_id: string;
          page_seo: Json;
          published_at: string | null;
          slug: string;
          title: string;
          version_id: string;
          version_no: number;
          version_seo: Json;
        };
        Relationships: [
          {
            foreignKeyName: "pages_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Functions: {
      availability_slots_authoritative: {
        Args: {
          _company_id: string;
          _local_date: string;
          _party_size?: number;
          _service_id: string;
          _staff_id: string;
        };
        Returns: {
          end_at: string;
          schedule_version: number;
          start_at: string;
        }[];
      };
      issue_governed_developer_key: {
        Args: { _company_id: string; _key_digest: string; _label: string };
        Returns: {
          company_id: string;
          created_at: string;
          environment: string;
          id: string;
          key_prefix: string;
          label: string;
          operation_version: number;
          reason_code: string;
          revoked_at: string | null;
          status: string;
        }[];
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
      list_governed_developer_keys: {
        Args: { _company_id: string };
        Returns: {
          company_id: string;
          created_at: string;
          environment: string;
          id: string;
          key_prefix: string;
          label: string;
          operation_version: number;
          reason_code: string;
          revoked_at: string | null;
          status: string;
        }[];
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
      revoke_governed_developer_key: {
        Args: { _company_id: string; _developer_key_id: string; _expected_version: number };
        Returns: {
          company_id: string;
          created_at: string;
          environment: string;
          id: string;
          key_prefix: string;
          label: string;
          operation_version: number;
          reason_code: string;
          revoked_at: string | null;
          status: string;
        }[];
      };
      can_edit_cms: { Args: { _uid: string }; Returns: boolean };
      change_booking_embed_origin: {
        Args: {
          _command: string;
          _expected_version: number;
          _operation_id: string;
          _origin: string;
          _publication_id: string;
        };
        Returns: {
          booking_slug: string;
          company_id: string;
          operation_version: number;
          primary_origin: string;
          publication_id: string;
          revoked_at: string | null;
          status: string;
        }[];
      };
      create_booking_embed_publication: {
        Args: {
          _booking_slug: string;
          _company_id: string;
          _operation_id: string;
          _origin: string;
        };
        Returns: {
          booking_slug: string;
          company_id: string;
          operation_version: number;
          primary_origin: string;
          publication_id: string;
          revoked_at: string | null;
          status: string;
        }[];
      };
      create_page_draft_for_editor: {
        Args: {
          _blocks: Json;
          _company_id: string;
          _operation_id: string;
          _seo: Json;
          _slug: string;
          _title: string;
        };
        Returns: {
          id: string;
          latest_version_id: string;
          latest_version_no: number;
          operation_version: number;
          published_at: string | null;
          published_version_id: string | null;
          slug: string;
          status: string;
          title: string;
          updated_at: string;
        }[];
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
      count_service_bookings: {
        Args: { _from: string; _service_id: string; _to: string };
        Returns: number;
      };
      get_experiment_metrics: {
        Args: { _days?: number };
        Returns: {
          ab_variant: string;
          event_id: string;
          event_type: string;
          first_seen: string;
          last_seen: string;
          n: number;
          page: string;
          visitors: number;
        }[];
      };
      get_gtm_id: { Args: never; Returns: string };
      get_platform_setting: { Args: { _key: string }; Returns: string };
      has_permission: {
        Args: { _company_id?: string; _permission: string; _user_id: string };
        Returns: boolean;
      };
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"];
          _user_id: string;
        };
        Returns: boolean;
      };
      is_company_member: {
        Args: { _company: string; _user: string };
        Returns: boolean;
      };
      is_booking_slot_available_authoritative: {
        Args: {
          _company_id: string;
          _party_size: number;
          _service_id: string;
          _slot_start: string;
          _staff_ids: string[];
        };
        Returns: boolean;
      };
      mark_abandoned_checkouts: { Args: never; Returns: number };
      promote_scheduled_pages: { Args: never; Returns: number };
      resolve_booking_embed_frame_policy: {
        Args: { _booking_slug: string; _publication_id: string };
        Returns: { frame_ancestors: string }[];
      };
      revoke_booking_embed_publication: {
        Args: {
          _expected_version: number;
          _operation_id: string;
          _publication_id: string;
          _reason: string;
        };
        Returns: {
          booking_slug: string;
          company_id: string;
          operation_version: number;
          primary_origin: string;
          publication_id: string;
          revoked_at: string | null;
          status: string;
        }[];
      };
      prune_observability: {
        Args: {
          _analytics_days?: number;
          _errors_days?: number;
          _notifications_days?: number;
        };
        Returns: {
          deleted_rows: number;
          table_name: string;
        }[];
      };
      slugify: { Args: { input: string }; Returns: string };
      save_page_draft_for_editor: {
        Args: {
          _blocks: Json;
          _expected_version: number;
          _note?: string | null;
          _operation_id: string;
          _page_id: string;
          _seo: Json;
          _title: string;
        };
        Returns: {
          id: string;
          latest_version_id: string;
          latest_version_no: number;
          operation_version: number;
          published_at: string | null;
          published_version_id: string | null;
          slug: string;
          status: string;
          title: string;
          updated_at: string;
        }[];
      };
      tenant_domain_edge_check: {
        Args: { _hostname: string };
        Returns: {
          allowed: boolean;
          company_id: string;
          slug: string;
        }[];
      };
      transition_page_for_governed_publication: {
        Args: {
          _command: string;
          _expected_version: number;
          _operation_id: string;
          _page_id: string;
          _reason?: string | null;
        };
        Returns: {
          id: string;
          latest_version_id: string;
          latest_version_no: number;
          operation_version: number;
          published_at: string | null;
          published_version_id: string | null;
          slug: string;
          status: string;
          title: string;
          updated_at: string;
        }[];
      };
    };
    Enums: {
      app_role: "super_admin" | "owner" | "staff";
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
      subscription_status: "trialing" | "active" | "past_due" | "cancelled" | "paused";
      support_ticket_category: "account_recovery" | "billing" | "technical" | "other";
      support_ticket_status: "open" | "in_progress" | "resolved" | "closed";
      tenant_domain_cert_status: "none" | "pending" | "issued" | "renew_failed";
      tenant_domain_status: "pending" | "verifying" | "verified" | "active" | "failed" | "removed";
      tenant_domain_verify_method: "txt" | "http" | "cname";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      app_role: ["super_admin", "owner", "staff"],
      booking_status: ["pending", "confirmed", "completed", "cancelled", "no_show"],
      cms_kind: ["blog", "doc", "legal"],
      seo_entity_type: [
        "landing",
        "marketing_page",
        "cms_post",
        "tenant_home",
        "tenant_page",
        "service",
        "event",
        "location",
        "blog_post",
      ],
      subscription_status: ["trialing", "active", "past_due", "cancelled", "paused"],
      support_ticket_category: ["account_recovery", "billing", "technical", "other"],
      support_ticket_status: ["open", "in_progress", "resolved", "closed"],
      tenant_domain_cert_status: ["none", "pending", "issued", "renew_failed"],
      tenant_domain_status: ["pending", "verifying", "verified", "active", "failed", "removed"],
      tenant_domain_verify_method: ["txt", "http", "cname"],
    },
  },
} as const;
