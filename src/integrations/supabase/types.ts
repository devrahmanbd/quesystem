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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      analytics_events: {
        Row: {
          country: string | null
          created_at: string
          event_type: string
          id: number
          path: string | null
          props: Json
          referrer: string | null
          session_id: string
          tenant_id: string | null
          user_agent: string | null
          user_id: string | null
          utm_campaign: string | null
          utm_medium: string | null
          utm_source: string | null
        }
        Insert: {
          country?: string | null
          created_at?: string
          event_type: string
          id?: number
          path?: string | null
          props?: Json
          referrer?: string | null
          session_id: string
          tenant_id?: string | null
          user_agent?: string | null
          user_id?: string | null
          utm_campaign?: string | null
          utm_medium?: string | null
          utm_source?: string | null
        }
        Update: {
          country?: string | null
          created_at?: string
          event_type?: string
          id?: number
          path?: string | null
          props?: Json
          referrer?: string | null
          session_id?: string
          tenant_id?: string | null
          user_agent?: string | null
          user_id?: string | null
          utm_campaign?: string | null
          utm_medium?: string | null
          utm_source?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "analytics_events_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_log: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          id: string
          metadata: Json
          target_id: string | null
          target_type: string | null
        }
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          id?: string
          metadata?: Json
          target_id?: string | null
          target_type?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          id?: string
          metadata?: Json
          target_id?: string | null
          target_type?: string | null
        }
        Relationships: []
      }
      bookings: {
        Row: {
          cancel_reason: string | null
          cancelled_at: string | null
          company_id: string
          created_at: string
          customer_email: string | null
          customer_name: string
          customer_phone: string | null
          google_calendar_id: string | null
          google_event_id: string | null
          id: string
          location_id: string | null
          notes: string | null
          party_size: number
          scheduled_at: string
          service_id: string | null
          staff_id: string | null
          status: Database["public"]["Enums"]["booking_status"]
          updated_at: string
        }
        Insert: {
          cancel_reason?: string | null
          cancelled_at?: string | null
          company_id: string
          created_at?: string
          customer_email?: string | null
          customer_name: string
          customer_phone?: string | null
          google_calendar_id?: string | null
          google_event_id?: string | null
          id?: string
          location_id?: string | null
          notes?: string | null
          party_size?: number
          scheduled_at: string
          service_id?: string | null
          staff_id?: string | null
          status?: Database["public"]["Enums"]["booking_status"]
          updated_at?: string
        }
        Update: {
          cancel_reason?: string | null
          cancelled_at?: string | null
          company_id?: string
          created_at?: string
          customer_email?: string | null
          customer_name?: string
          customer_phone?: string | null
          google_calendar_id?: string | null
          google_event_id?: string | null
          id?: string
          location_id?: string | null
          notes?: string | null
          party_size?: number
          scheduled_at?: string
          service_id?: string | null
          staff_id?: string | null
          status?: Database["public"]["Enums"]["booking_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bookings_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "staff_members"
            referencedColumns: ["id"]
          },
        ]
      }
      checkout_sessions: {
        Row: {
          abandoned_at: string | null
          amount_cents: number | null
          booking_id: string | null
          completed_at: string | null
          created_at: string
          customer_email: string | null
          id: string
          last_path: string | null
          service_id: string | null
          session_id: string
          step: string
          tenant_id: string
          updated_at: string
        }
        Insert: {
          abandoned_at?: string | null
          amount_cents?: number | null
          booking_id?: string | null
          completed_at?: string | null
          created_at?: string
          customer_email?: string | null
          id?: string
          last_path?: string | null
          service_id?: string | null
          session_id: string
          step?: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          abandoned_at?: string | null
          amount_cents?: number | null
          booking_id?: string | null
          completed_at?: string | null
          created_at?: string
          customer_email?: string | null
          id?: string
          last_path?: string | null
          service_id?: string | null
          session_id?: string
          step?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "checkout_sessions_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "checkout_sessions_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "checkout_sessions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      cms_post_versions: {
        Row: {
          change_note: string | null
          created_at: string
          created_by: string | null
          id: string
          post_id: string
          snapshot: Json
          version_number: number
        }
        Insert: {
          change_note?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          post_id: string
          snapshot: Json
          version_number: number
        }
        Update: {
          change_note?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          post_id?: string
          snapshot?: Json
          version_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "cms_post_versions_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "cms_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      cms_posts: {
        Row: {
          author_id: string | null
          body_md: string
          cover_url: string | null
          created_at: string
          excerpt: string | null
          id: string
          kind: Database["public"]["Enums"]["cms_kind"]
          published: boolean
          published_at: string | null
          seo_description: string | null
          seo_title: string | null
          slug: string
          title: string
          updated_at: string
        }
        Insert: {
          author_id?: string | null
          body_md?: string
          cover_url?: string | null
          created_at?: string
          excerpt?: string | null
          id?: string
          kind: Database["public"]["Enums"]["cms_kind"]
          published?: boolean
          published_at?: string | null
          seo_description?: string | null
          seo_title?: string | null
          slug: string
          title: string
          updated_at?: string
        }
        Update: {
          author_id?: string | null
          body_md?: string
          cover_url?: string | null
          created_at?: string
          excerpt?: string | null
          id?: string
          kind?: Database["public"]["Enums"]["cms_kind"]
          published?: boolean
          published_at?: string | null
          seo_description?: string | null
          seo_title?: string | null
          slug?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      cms_regen_jobs: {
        Row: {
          completed_at: string | null
          created_at: string
          created_by: string | null
          detail: Json
          error: string | null
          id: string
          post_id: string | null
          started_at: string | null
          status: string
          trigger: string
        }
        Insert: {
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          detail?: Json
          error?: string | null
          id?: string
          post_id?: string | null
          started_at?: string | null
          status?: string
          trigger: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          detail?: Json
          error?: string | null
          id?: string
          post_id?: string | null
          started_at?: string | null
          status?: string
          trigger?: string
        }
        Relationships: []
      }
      companies: {
        Row: {
          accent_color: string | null
          address: string | null
          created_at: string
          custom_css: string | null
          custom_domain: string | null
          description: string | null
          email: string | null
          font_body: string | null
          font_heading: string | null
          hero_image_url: string | null
          id: string
          is_published: boolean
          is_suspended: boolean
          logo_url: string | null
          name: string
          notify_email_enabled: boolean
          notify_from_email: string | null
          notify_from_name: string | null
          notify_sms_enabled: boolean
          notify_whatsapp_enabled: boolean
          owner_id: string
          phone: string | null
          reminder_hours_before: number
          resend_api_key: string | null
          secondary_color: string | null
          slug: string
          suspended_at: string | null
          suspended_reason: string | null
          tagline: string | null
          template_key: string
          timezone: string
          twilio_account_sid: string | null
          twilio_auth_token: string | null
          twilio_from_number: string | null
          ultramsg_instance_id: string | null
          ultramsg_token: string | null
          updated_at: string
        }
        Insert: {
          accent_color?: string | null
          address?: string | null
          created_at?: string
          custom_css?: string | null
          custom_domain?: string | null
          description?: string | null
          email?: string | null
          font_body?: string | null
          font_heading?: string | null
          hero_image_url?: string | null
          id?: string
          is_published?: boolean
          is_suspended?: boolean
          logo_url?: string | null
          name: string
          notify_email_enabled?: boolean
          notify_from_email?: string | null
          notify_from_name?: string | null
          notify_sms_enabled?: boolean
          notify_whatsapp_enabled?: boolean
          owner_id: string
          phone?: string | null
          reminder_hours_before?: number
          resend_api_key?: string | null
          secondary_color?: string | null
          slug: string
          suspended_at?: string | null
          suspended_reason?: string | null
          tagline?: string | null
          template_key?: string
          timezone?: string
          twilio_account_sid?: string | null
          twilio_auth_token?: string | null
          twilio_from_number?: string | null
          ultramsg_instance_id?: string | null
          ultramsg_token?: string | null
          updated_at?: string
        }
        Update: {
          accent_color?: string | null
          address?: string | null
          created_at?: string
          custom_css?: string | null
          custom_domain?: string | null
          description?: string | null
          email?: string | null
          font_body?: string | null
          font_heading?: string | null
          hero_image_url?: string | null
          id?: string
          is_published?: boolean
          is_suspended?: boolean
          logo_url?: string | null
          name?: string
          notify_email_enabled?: boolean
          notify_from_email?: string | null
          notify_from_name?: string | null
          notify_sms_enabled?: boolean
          notify_whatsapp_enabled?: boolean
          owner_id?: string
          phone?: string | null
          reminder_hours_before?: number
          resend_api_key?: string | null
          secondary_color?: string | null
          slug?: string
          suspended_at?: string | null
          suspended_reason?: string | null
          tagline?: string | null
          template_key?: string
          timezone?: string
          twilio_account_sid?: string | null
          twilio_auth_token?: string | null
          twilio_from_number?: string | null
          ultramsg_instance_id?: string | null
          ultramsg_token?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      company_holidays: {
        Row: {
          company_id: string
          created_at: string
          holiday_date: string
          id: string
          label: string | null
          updated_at: string
        }
        Insert: {
          company_id: string
          created_at?: string
          holiday_date: string
          id?: string
          label?: string | null
          updated_at?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          holiday_date?: string
          id?: string
          label?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_holidays_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      company_members: {
        Row: {
          company_id: string
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          company_id: string
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          company_id?: string
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_members_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      coupons: {
        Row: {
          code: string
          company_id: string
          created_at: string
          discount_type: string
          discount_value: number
          expires_at: string | null
          id: string
          is_active: boolean
          max_uses: number | null
          updated_at: string
          used_count: number
        }
        Insert: {
          code: string
          company_id: string
          created_at?: string
          discount_type?: string
          discount_value: number
          expires_at?: string | null
          id?: string
          is_active?: boolean
          max_uses?: number | null
          updated_at?: string
          used_count?: number
        }
        Update: {
          code?: string
          company_id?: string
          created_at?: string
          discount_type?: string
          discount_value?: number
          expires_at?: string | null
          id?: string
          is_active?: boolean
          max_uses?: number | null
          updated_at?: string
          used_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "coupons_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      feature_flags: {
        Row: {
          company_id: string
          created_at: string
          id: string
          key: string
          updated_at: string
          value: Json
        }
        Insert: {
          company_id: string
          created_at?: string
          id?: string
          key: string
          updated_at?: string
          value?: Json
        }
        Update: {
          company_id?: string
          created_at?: string
          id?: string
          key?: string
          updated_at?: string
          value?: Json
        }
        Relationships: [
          {
            foreignKeyName: "feature_flags_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      form_submissions: {
        Row: {
          block_id: string | null
          company_id: string
          created_at: string
          email: string | null
          fields: Json
          form_id: string | null
          form_name: string | null
          id: string
          message: string | null
          name: string | null
          page_id: string | null
          phone: string | null
          replied_at: string | null
          replied_by: string | null
          reply: string | null
          status: string
          subject: string | null
          updated_at: string
          user_agent: string | null
        }
        Insert: {
          block_id?: string | null
          company_id: string
          created_at?: string
          email?: string | null
          fields?: Json
          form_id?: string | null
          form_name?: string | null
          id?: string
          message?: string | null
          name?: string | null
          page_id?: string | null
          phone?: string | null
          replied_at?: string | null
          replied_by?: string | null
          reply?: string | null
          status?: string
          subject?: string | null
          updated_at?: string
          user_agent?: string | null
        }
        Update: {
          block_id?: string | null
          company_id?: string
          created_at?: string
          email?: string | null
          fields?: Json
          form_id?: string | null
          form_name?: string | null
          id?: string
          message?: string | null
          name?: string | null
          page_id?: string | null
          phone?: string | null
          replied_at?: string | null
          replied_by?: string | null
          reply?: string | null
          status?: string
          subject?: string | null
          updated_at?: string
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "form_submissions_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "form_submissions_form_id_fkey"
            columns: ["form_id"]
            isOneToOne: false
            referencedRelation: "forms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "form_submissions_page_id_fkey"
            columns: ["page_id"]
            isOneToOne: false
            referencedRelation: "pages"
            referencedColumns: ["id"]
          },
        ]
      }
      forms: {
        Row: {
          company_id: string
          created_at: string
          id: string
          is_active: boolean
          name: string
          schema: Json
          settings: Json
          slug: string
          submission_count: number
          updated_at: string
        }
        Insert: {
          company_id: string
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          schema?: Json
          settings?: Json
          slug: string
          submission_count?: number
          updated_at?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          schema?: Json
          settings?: Json
          slug?: string
          submission_count?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "forms_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      gallery_items: {
        Row: {
          caption: string | null
          company_id: string
          created_at: string
          id: string
          image_url: string
          sort_order: number
          title: string | null
        }
        Insert: {
          caption?: string | null
          company_id: string
          created_at?: string
          id?: string
          image_url: string
          sort_order?: number
          title?: string | null
        }
        Update: {
          caption?: string | null
          company_id?: string
          created_at?: string
          id?: string
          image_url?: string
          sort_order?: number
          title?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "gallery_items_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      locations: {
        Row: {
          address: string | null
          company_id: string
          created_at: string
          id: string
          is_active: boolean
          name: string
          phone: string | null
          sort_order: number
          timezone: string | null
          updated_at: string
        }
        Insert: {
          address?: string | null
          company_id: string
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          phone?: string | null
          sort_order?: number
          timezone?: string | null
          updated_at?: string
        }
        Update: {
          address?: string | null
          company_id?: string
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          phone?: string | null
          sort_order?: number
          timezone?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "locations_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      media_assets: {
        Row: {
          alt: string | null
          company_id: string
          created_at: string
          created_by: string | null
          height: number | null
          id: string
          mime_type: string | null
          size_bytes: number | null
          storage_path: string
          updated_at: string
          width: number | null
        }
        Insert: {
          alt?: string | null
          company_id: string
          created_at?: string
          created_by?: string | null
          height?: number | null
          id?: string
          mime_type?: string | null
          size_bytes?: number | null
          storage_path: string
          updated_at?: string
          width?: number | null
        }
        Update: {
          alt?: string | null
          company_id?: string
          created_at?: string
          created_by?: string | null
          height?: number | null
          id?: string
          mime_type?: string | null
          size_bytes?: number | null
          storage_path?: string
          updated_at?: string
          width?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "media_assets_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      navigation: {
        Row: {
          company_id: string
          created_at: string
          href: string
          id: string
          label: string
          parent_id: string | null
          position: number
          updated_at: string
        }
        Insert: {
          company_id: string
          created_at?: string
          href: string
          id?: string
          label: string
          parent_id?: string | null
          position?: number
          updated_at?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          href?: string
          id?: string
          label?: string
          parent_id?: string | null
          position?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "navigation_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "navigation_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "navigation"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_log: {
        Row: {
          booking_id: string | null
          channel: string
          company_id: string
          created_at: string
          error: string | null
          event_key: string
          id: string
          recipient: string
          status: string
        }
        Insert: {
          booking_id?: string | null
          channel: string
          company_id: string
          created_at?: string
          error?: string | null
          event_key: string
          id?: string
          recipient: string
          status?: string
        }
        Update: {
          booking_id?: string | null
          channel?: string
          company_id?: string
          created_at?: string
          error?: string | null
          event_key?: string
          id?: string
          recipient?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "notification_log_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notification_log_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_templates: {
        Row: {
          body: string | null
          channel: string
          company_id: string
          created_at: string
          event_key: string
          id: string
          is_active: boolean
          subject: string | null
          updated_at: string
        }
        Insert: {
          body?: string | null
          channel: string
          company_id: string
          created_at?: string
          event_key: string
          id?: string
          is_active?: boolean
          subject?: string | null
          updated_at?: string
        }
        Update: {
          body?: string | null
          channel?: string
          company_id?: string
          created_at?: string
          event_key?: string
          id?: string
          is_active?: boolean
          subject?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "notification_templates_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string | null
          booking_id: string | null
          channel: string
          company_id: string
          created_at: string
          error: string | null
          event_key: string
          id: string
          recipient: string
          sent_at: string | null
          status: string
          subject: string | null
          updated_at: string
        }
        Insert: {
          body?: string | null
          booking_id?: string | null
          channel: string
          company_id: string
          created_at?: string
          error?: string | null
          event_key: string
          id?: string
          recipient: string
          sent_at?: string | null
          status?: string
          subject?: string | null
          updated_at?: string
        }
        Update: {
          body?: string | null
          booking_id?: string | null
          channel?: string
          company_id?: string
          created_at?: string
          error?: string | null
          event_key?: string
          id?: string
          recipient?: string
          sent_at?: string | null
          status?: string
          subject?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      oauth_state: {
        Row: {
          created_at: string
          staff_id: string
          state: string
          user_id: string
        }
        Insert: {
          created_at?: string
          staff_id: string
          state: string
          user_id: string
        }
        Update: {
          created_at?: string
          staff_id?: string
          state?: string
          user_id?: string
        }
        Relationships: []
      }
      page_versions: {
        Row: {
          blocks: Json
          created_at: string
          created_by: string | null
          id: string
          page_id: string
          seo: Json
          version_no: number
        }
        Insert: {
          blocks?: Json
          created_at?: string
          created_by?: string | null
          id?: string
          page_id: string
          seo?: Json
          version_no: number
        }
        Update: {
          blocks?: Json
          created_at?: string
          created_by?: string | null
          id?: string
          page_id?: string
          seo?: Json
          version_no?: number
        }
        Relationships: [
          {
            foreignKeyName: "page_versions_page_id_fkey"
            columns: ["page_id"]
            isOneToOne: false
            referencedRelation: "pages"
            referencedColumns: ["id"]
          },
        ]
      }
      pages: {
        Row: {
          company_id: string
          created_at: string
          id: string
          published_version_id: string | null
          seo: Json
          slug: string
          status: string
          title: string
          updated_at: string
        }
        Insert: {
          company_id: string
          created_at?: string
          id?: string
          published_version_id?: string | null
          seo?: Json
          slug: string
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          id?: string
          published_version_id?: string | null
          seo?: Json
          slug?: string
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pages_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pages_published_version_fk"
            columns: ["published_version_id"]
            isOneToOne: false
            referencedRelation: "page_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      plans: {
        Row: {
          allow_custom_domain: boolean
          allow_priority_support: boolean
          allow_remove_branding: boolean
          allow_white_label: boolean
          billing_interval: string
          code: string
          created_at: string
          currency: string
          description: string | null
          features: Json
          highlight: boolean
          id: string
          is_active: boolean
          max_bookings_per_month: number
          max_pages: number
          max_services: number
          max_staff: number
          max_storage_mb: number
          name: string
          price_cents: number
          sort_order: number
          trial_days: number
          updated_at: string
        }
        Insert: {
          allow_custom_domain?: boolean
          allow_priority_support?: boolean
          allow_remove_branding?: boolean
          allow_white_label?: boolean
          billing_interval?: string
          code: string
          created_at?: string
          currency?: string
          description?: string | null
          features?: Json
          highlight?: boolean
          id?: string
          is_active?: boolean
          max_bookings_per_month?: number
          max_pages?: number
          max_services?: number
          max_staff?: number
          max_storage_mb?: number
          name: string
          price_cents?: number
          sort_order?: number
          trial_days?: number
          updated_at?: string
        }
        Update: {
          allow_custom_domain?: boolean
          allow_priority_support?: boolean
          allow_remove_branding?: boolean
          allow_white_label?: boolean
          billing_interval?: string
          code?: string
          created_at?: string
          currency?: string
          description?: string | null
          features?: Json
          highlight?: boolean
          id?: string
          is_active?: boolean
          max_bookings_per_month?: number
          max_pages?: number
          max_services?: number
          max_staff?: number
          max_storage_mb?: number
          name?: string
          price_cents?: number
          sort_order?: number
          trial_days?: number
          updated_at?: string
        }
        Relationships: []
      }
      platform_errors: {
        Row: {
          company_id: string | null
          context: Json | null
          id: string
          level: string
          message: string
          occurred_at: string
          source: string
          stack: string | null
          url: string | null
          user_id: string | null
        }
        Insert: {
          company_id?: string | null
          context?: Json | null
          id?: string
          level?: string
          message: string
          occurred_at?: string
          source?: string
          stack?: string | null
          url?: string | null
          user_id?: string | null
        }
        Update: {
          company_id?: string | null
          context?: Json | null
          id?: string
          level?: string
          message?: string
          occurred_at?: string
          source?: string
          stack?: string | null
          url?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      platform_observability: {
        Row: {
          grafana_dashboard_url: string | null
          grafana_url: string | null
          gtm_container_id: string | null
          id: boolean
          prometheus_pushgateway_url: string | null
          prometheus_scrape_token: string | null
          prometheus_url: string | null
          sentry_dsn: string | null
          sentry_environment: string | null
          sentry_org_slug: string | null
          sentry_project_slug: string | null
          sentry_traces_sample_rate: number | null
          tracking_enabled: boolean
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          grafana_dashboard_url?: string | null
          grafana_url?: string | null
          gtm_container_id?: string | null
          id?: boolean
          prometheus_pushgateway_url?: string | null
          prometheus_scrape_token?: string | null
          prometheus_url?: string | null
          sentry_dsn?: string | null
          sentry_environment?: string | null
          sentry_org_slug?: string | null
          sentry_project_slug?: string | null
          sentry_traces_sample_rate?: number | null
          tracking_enabled?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          grafana_dashboard_url?: string | null
          grafana_url?: string | null
          gtm_container_id?: string | null
          id?: boolean
          prometheus_pushgateway_url?: string | null
          prometheus_scrape_token?: string | null
          prometheus_url?: string | null
          sentry_dsn?: string | null
          sentry_environment?: string | null
          sentry_org_slug?: string | null
          sentry_project_slug?: string | null
          sentry_traces_sample_rate?: number | null
          tracking_enabled?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          display_name: string | null
          id: string
          updated_at: string
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string | null
          id: string
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string | null
          id?: string
          updated_at?: string
        }
        Relationships: []
      }
      reviews: {
        Row: {
          body: string | null
          booking_id: string
          company_id: string
          created_at: string
          customer_id: string
          id: string
          is_published: boolean
          owner_replied_at: string | null
          owner_reply: string | null
          rating: number
          title: string | null
          updated_at: string
        }
        Insert: {
          body?: string | null
          booking_id: string
          company_id: string
          created_at?: string
          customer_id: string
          id?: string
          is_published?: boolean
          owner_replied_at?: string | null
          owner_reply?: string | null
          rating: number
          title?: string | null
          updated_at?: string
        }
        Update: {
          body?: string | null
          booking_id?: string
          company_id?: string
          created_at?: string
          customer_id?: string
          id?: string
          is_published?: boolean
          owner_replied_at?: string | null
          owner_reply?: string | null
          rating?: number
          title?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "reviews_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: true
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reviews_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      seo_meta: {
        Row: {
          analysis: Json
          breadcrumb_label: string | null
          canonical: string | null
          company_id: string | null
          created_at: string
          description: string | null
          entity_id: string
          entity_type: Database["public"]["Enums"]["seo_entity_type"]
          focus_keyword: string | null
          id: string
          og_description: string | null
          og_image: string | null
          og_title: string | null
          redirect_code: number | null
          redirect_to: string | null
          robots_follow: boolean
          robots_index: boolean
          schema_json: Json | null
          schema_type: string | null
          score: number
          title: string | null
          twitter_card: string | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          analysis?: Json
          breadcrumb_label?: string | null
          canonical?: string | null
          company_id?: string | null
          created_at?: string
          description?: string | null
          entity_id: string
          entity_type: Database["public"]["Enums"]["seo_entity_type"]
          focus_keyword?: string | null
          id?: string
          og_description?: string | null
          og_image?: string | null
          og_title?: string | null
          redirect_code?: number | null
          redirect_to?: string | null
          robots_follow?: boolean
          robots_index?: boolean
          schema_json?: Json | null
          schema_type?: string | null
          score?: number
          title?: string | null
          twitter_card?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          analysis?: Json
          breadcrumb_label?: string | null
          canonical?: string | null
          company_id?: string | null
          created_at?: string
          description?: string | null
          entity_id?: string
          entity_type?: Database["public"]["Enums"]["seo_entity_type"]
          focus_keyword?: string | null
          id?: string
          og_description?: string | null
          og_image?: string | null
          og_title?: string | null
          redirect_code?: number | null
          redirect_to?: string | null
          robots_follow?: boolean
          robots_index?: boolean
          schema_json?: Json | null
          schema_type?: string | null
          score?: number
          title?: string | null
          twitter_card?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "seo_meta_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      seo_redirects: {
        Row: {
          company_id: string | null
          created_at: string
          from_path: string
          hits: number
          id: string
          status_code: number
          to_path: string
          updated_at: string
        }
        Insert: {
          company_id?: string | null
          created_at?: string
          from_path: string
          hits?: number
          id?: string
          status_code?: number
          to_path: string
          updated_at?: string
        }
        Update: {
          company_id?: string | null
          created_at?: string
          from_path?: string
          hits?: number
          id?: string
          status_code?: number
          to_path?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "seo_redirects_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      services: {
        Row: {
          buffer_after_min: number
          buffer_before_min: number
          cancellation_window_hours: number
          capacity: number
          company_id: string
          created_at: string
          description: string | null
          duration_minutes: number
          id: string
          is_active: boolean
          is_recurring: boolean
          location_id: string | null
          name: string
          price_cents: number
          recurrence_rule: string | null
          sort_order: number
          updated_at: string
        }
        Insert: {
          buffer_after_min?: number
          buffer_before_min?: number
          cancellation_window_hours?: number
          capacity?: number
          company_id: string
          created_at?: string
          description?: string | null
          duration_minutes?: number
          id?: string
          is_active?: boolean
          is_recurring?: boolean
          location_id?: string | null
          name: string
          price_cents?: number
          recurrence_rule?: string | null
          sort_order?: number
          updated_at?: string
        }
        Update: {
          buffer_after_min?: number
          buffer_before_min?: number
          cancellation_window_hours?: number
          capacity?: number
          company_id?: string
          created_at?: string
          description?: string | null
          duration_minutes?: number
          id?: string
          is_active?: boolean
          is_recurring?: boolean
          location_id?: string | null
          name?: string
          price_cents?: number
          recurrence_rule?: string | null
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "services_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "services_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
        ]
      }
      staff_availability: {
        Row: {
          created_at: string
          end_time: string
          id: string
          staff_id: string
          start_time: string
          updated_at: string
          weekday: number
        }
        Insert: {
          created_at?: string
          end_time: string
          id?: string
          staff_id: string
          start_time: string
          updated_at?: string
          weekday: number
        }
        Update: {
          created_at?: string
          end_time?: string
          id?: string
          staff_id?: string
          start_time?: string
          updated_at?: string
          weekday?: number
        }
        Relationships: [
          {
            foreignKeyName: "staff_availability_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "staff_members"
            referencedColumns: ["id"]
          },
        ]
      }
      staff_calendar_connections: {
        Row: {
          access_token: string
          calendar_id: string
          company_id: string
          created_at: string
          google_email: string | null
          id: string
          last_sync_at: string | null
          provider: string
          refresh_token: string
          staff_id: string
          sync_token: string | null
          token_expires_at: string | null
          updated_at: string
        }
        Insert: {
          access_token: string
          calendar_id?: string
          company_id: string
          created_at?: string
          google_email?: string | null
          id?: string
          last_sync_at?: string | null
          provider?: string
          refresh_token: string
          staff_id: string
          sync_token?: string | null
          token_expires_at?: string | null
          updated_at?: string
        }
        Update: {
          access_token?: string
          calendar_id?: string
          company_id?: string
          created_at?: string
          google_email?: string | null
          id?: string
          last_sync_at?: string | null
          provider?: string
          refresh_token?: string
          staff_id?: string
          sync_token?: string | null
          token_expires_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "staff_calendar_connections_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "staff_calendar_connections_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "staff_members"
            referencedColumns: ["id"]
          },
        ]
      }
      staff_members: {
        Row: {
          avatar_url: string | null
          bio: string | null
          company_id: string
          created_at: string
          display_name: string
          id: string
          location_id: string | null
          sort_order: number
          title: string | null
          updated_at: string
          user_id: string | null
        }
        Insert: {
          avatar_url?: string | null
          bio?: string | null
          company_id: string
          created_at?: string
          display_name: string
          id?: string
          location_id?: string | null
          sort_order?: number
          title?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          avatar_url?: string | null
          bio?: string | null
          company_id?: string
          created_at?: string
          display_name?: string
          id?: string
          location_id?: string | null
          sort_order?: number
          title?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "staff_members_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "staff_members_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
        ]
      }
      staff_time_off: {
        Row: {
          created_at: string
          ends_at: string
          id: string
          reason: string | null
          staff_id: string
          starts_at: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          ends_at: string
          id?: string
          reason?: string | null
          staff_id: string
          starts_at: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          ends_at?: string
          id?: string
          reason?: string | null
          staff_id?: string
          starts_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "staff_time_off_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "staff_members"
            referencedColumns: ["id"]
          },
        ]
      }
      subscriptions: {
        Row: {
          cancel_at_period_end: boolean
          company_id: string
          created_at: string
          current_period_end: string | null
          current_period_start: string | null
          id: string
          payment_provider: string | null
          plan_id: string
          provider_customer_id: string | null
          provider_subscription_id: string | null
          status: Database["public"]["Enums"]["subscription_status"]
          trial_ends_at: string | null
          updated_at: string
        }
        Insert: {
          cancel_at_period_end?: boolean
          company_id: string
          created_at?: string
          current_period_end?: string | null
          current_period_start?: string | null
          id?: string
          payment_provider?: string | null
          plan_id: string
          provider_customer_id?: string | null
          provider_subscription_id?: string | null
          status?: Database["public"]["Enums"]["subscription_status"]
          trial_ends_at?: string | null
          updated_at?: string
        }
        Update: {
          cancel_at_period_end?: boolean
          company_id?: string
          created_at?: string
          current_period_end?: string | null
          current_period_start?: string | null
          id?: string
          payment_provider?: string | null
          plan_id?: string
          provider_customer_id?: string | null
          provider_subscription_id?: string | null
          status?: Database["public"]["Enums"]["subscription_status"]
          trial_ends_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscriptions_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: true
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscriptions_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_domains: {
        Row: {
          cert_last_issued_at: string | null
          cert_renews_at: string | null
          cert_status: Database["public"]["Enums"]["tenant_domain_cert_status"]
          check_attempts: number
          company_id: string
          created_at: string
          hostname: string
          id: string
          is_primary: boolean
          last_checked_at: string | null
          status: Database["public"]["Enums"]["tenant_domain_status"]
          updated_at: string
          verification_method: Database["public"]["Enums"]["tenant_domain_verify_method"]
          verification_token: string
        }
        Insert: {
          cert_last_issued_at?: string | null
          cert_renews_at?: string | null
          cert_status?: Database["public"]["Enums"]["tenant_domain_cert_status"]
          check_attempts?: number
          company_id: string
          created_at?: string
          hostname: string
          id?: string
          is_primary?: boolean
          last_checked_at?: string | null
          status?: Database["public"]["Enums"]["tenant_domain_status"]
          updated_at?: string
          verification_method?: Database["public"]["Enums"]["tenant_domain_verify_method"]
          verification_token: string
        }
        Update: {
          cert_last_issued_at?: string | null
          cert_renews_at?: string | null
          cert_status?: Database["public"]["Enums"]["tenant_domain_cert_status"]
          check_attempts?: number
          company_id?: string
          created_at?: string
          hostname?: string
          id?: string
          is_primary?: boolean
          last_checked_at?: string | null
          status?: Database["public"]["Enums"]["tenant_domain_status"]
          updated_at?: string
          verification_method?: Database["public"]["Enums"]["tenant_domain_verify_method"]
          verification_token?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenant_domains_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      testimonials: {
        Row: {
          author_avatar_url: string | null
          author_name: string
          author_role: string | null
          created_at: string
          id: string
          is_published: boolean
          quote: string
          rating: number
          sort_order: number
          updated_at: string
        }
        Insert: {
          author_avatar_url?: string | null
          author_name: string
          author_role?: string | null
          created_at?: string
          id?: string
          is_published?: boolean
          quote: string
          rating?: number
          sort_order?: number
          updated_at?: string
        }
        Update: {
          author_avatar_url?: string | null
          author_name?: string
          author_role?: string | null
          created_at?: string
          id?: string
          is_published?: boolean
          quote?: string
          rating?: number
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      wallet_ledger: {
        Row: {
          amount_cents: number
          booking_id: string | null
          company_id: string
          created_at: string
          currency: string
          description: string | null
          external_ref: string | null
          id: string
          kind: string
        }
        Insert: {
          amount_cents: number
          booking_id?: string | null
          company_id: string
          created_at?: string
          currency?: string
          description?: string | null
          external_ref?: string | null
          id?: string
          kind: string
        }
        Update: {
          amount_cents?: number
          booking_id?: string | null
          company_id?: string
          created_at?: string
          currency?: string
          description?: string | null
          external_ref?: string | null
          id?: string
          kind?: string
        }
        Relationships: [
          {
            foreignKeyName: "wallet_ledger_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wallet_ledger_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      can_edit_cms: { Args: { _uid: string }; Returns: boolean }
      get_gtm_id: { Args: never; Returns: string }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_company_member: {
        Args: { _company: string; _user: string }
        Returns: boolean
      }
      mark_abandoned_checkouts: { Args: never; Returns: number }
      slugify: { Args: { input: string }; Returns: string }
      tenant_domain_edge_check: {
        Args: { _hostname: string }
        Returns: {
          allowed: boolean
          company_id: string
          slug: string
        }[]
      }
    }
    Enums: {
      app_role: "super_admin" | "owner" | "staff"
      booking_status:
        | "pending"
        | "confirmed"
        | "completed"
        | "cancelled"
        | "no_show"
      cms_kind: "blog" | "doc" | "legal"
      seo_entity_type:
        | "landing"
        | "marketing_page"
        | "cms_post"
        | "tenant_home"
        | "tenant_page"
        | "service"
        | "event"
        | "location"
        | "blog_post"
      subscription_status:
        | "trialing"
        | "active"
        | "past_due"
        | "cancelled"
        | "paused"
      support_ticket_category:
        | "account_recovery"
        | "billing"
        | "technical"
        | "other"
      support_ticket_status: "open" | "in_progress" | "resolved" | "closed"
      tenant_domain_cert_status: "none" | "pending" | "issued" | "renew_failed"
      tenant_domain_status:
        | "pending"
        | "verifying"
        | "verified"
        | "active"
        | "failed"
        | "removed"
      tenant_domain_verify_method: "txt" | "http" | "cname"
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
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
      app_role: ["super_admin", "owner", "staff"],
      booking_status: [
        "pending",
        "confirmed",
        "completed",
        "cancelled",
        "no_show",
      ],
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
      subscription_status: [
        "trialing",
        "active",
        "past_due",
        "cancelled",
        "paused",
      ],
      support_ticket_category: [
        "account_recovery",
        "billing",
        "technical",
        "other",
      ],
      support_ticket_status: ["open", "in_progress", "resolved", "closed"],
      tenant_domain_cert_status: ["none", "pending", "issued", "renew_failed"],
      tenant_domain_status: [
        "pending",
        "verifying",
        "verified",
        "active",
        "failed",
        "removed",
      ],
      tenant_domain_verify_method: ["txt", "http", "cname"],
    },
  },
} as const
