export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type AppRole = "super_admin" | "owner" | "staff" | "workspace_admin" | "content_editor" | "marketing_manager";
export type BookingStatus = "pending" | "confirmed" | "completed" | "cancelled" | "no_show";
export type SeoEntityType = "landing" | "marketing_page" | "cms_post" | "tenant_home" | "tenant_page" | "service" | "event" | "location" | "blog_post";

export type Database = {
  __InternalSupabase: { PostgrestVersion: "14.5" };
  public: {
    Tables: {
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
      conversation_messages: {
        Row: {
          id: string;
          session_id: string;
          company_id: string;
          role: "user" | "assistant" | "system" | "tool" | "human_agent";
          sender_id: string | null;
          content: string;
          tool_name: string | null;
          tool_call_id: string | null;
          tool_args: Json | null;
          tool_result: Json | null;
          tokens_used: number;
          latency_ms: number;
          reward_score: number;
          is_pseudonymized: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          session_id: string;
          company_id: string;
          role: "user" | "assistant" | "system" | "tool" | "human_agent";
          sender_id?: string | null;
          content?: string;
          tool_name?: string | null;
          tool_call_id?: string | null;
          tool_args?: Json | null;
          tool_result?: Json | null;
          tokens_used?: number;
          latency_ms?: number;
          reward_score?: number;
          is_pseudonymized?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          session_id?: string;
          company_id?: string;
          role?: "user" | "assistant" | "system" | "tool" | "human_agent";
          sender_id?: string | null;
          content?: string;
          tool_name?: string | null;
          tool_call_id?: string | null;
          tool_args?: Json | null;
          tool_result?: Json | null;
          tokens_used?: number;
          latency_ms?: number;
          reward_score?: number;
          is_pseudonymized?: boolean;
          created_at?: string;
        };
        Relationships: [];
      };
      conversation_sessions: {
        Row: {
          id: string;
          company_id: string;
          visitor_persona_id: string | null;
          customer_id: string | null;
          channel: "web_chat" | "sms" | "whatsapp";
          status: "active" | "human_takeover" | "escalated" | "waiting_customer" | "resolved" | "closed";
          priority: "low" | "medium" | "high" | "urgent";
          agent_paused: boolean;
          takeover_by: string | null;
          internal_notes: string | null;
          unread_staff_messages: number;
          last_message_at: string;
          turn_count: number;
          sentiment_score: number;
          satisfaction_rating: number | null;
          resolution_outcome: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          visitor_persona_id?: string | null;
          customer_id?: string | null;
          channel?: "web_chat" | "sms" | "whatsapp";
          status?: "active" | "human_takeover" | "escalated" | "waiting_customer" | "resolved" | "closed";
          priority?: "low" | "medium" | "high" | "urgent";
          agent_paused?: boolean;
          takeover_by?: string | null;
          internal_notes?: string | null;
          unread_staff_messages?: number;
          last_message_at?: string;
          turn_count?: number;
          sentiment_score?: number;
          satisfaction_rating?: number | null;
          resolution_outcome?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          company_id?: string;
          visitor_persona_id?: string | null;
          customer_id?: string | null;
          channel?: "web_chat" | "sms" | "whatsapp";
          status?: "active" | "human_takeover" | "escalated" | "waiting_customer" | "resolved" | "closed";
          priority?: "low" | "medium" | "high" | "urgent";
          agent_paused?: boolean;
          takeover_by?: string | null;
          internal_notes?: string | null;
          unread_staff_messages?: number;
          last_message_at?: string;
          turn_count?: number;
          sentiment_score?: number;
          satisfaction_rating?: number | null;
          resolution_outcome?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      support_tickets: {
        Row: {
          id: string;
          company_id: string;
          session_id: string | null;
          ticket_number: string;
          customer_name: string;
          customer_email: string | null;
          customer_phone: string | null;
          subject: string;
          description: string;
          priority: "low" | "medium" | "high" | "urgent";
          status: "open" | "in_progress" | "closed";
          assigned_staff_id: string | null;
          internal_notes: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          session_id?: string | null;
          ticket_number: string;
          customer_name: string;
          customer_email?: string | null;
          customer_phone?: string | null;
          subject: string;
          description: string;
          priority?: "low" | "medium" | "high" | "urgent";
          status?: "open" | "in_progress" | "closed";
          assigned_staff_id?: string | null;
          internal_notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          company_id?: string;
          session_id?: string | null;
          ticket_number?: string;
          customer_name?: string;
          customer_email?: string | null;
          customer_phone?: string | null;
          subject?: string;
          description?: string;
          priority?: "low" | "medium" | "high" | "urgent";
          status?: "open" | "in_progress" | "closed";
          assigned_staff_id?: string | null;
          internal_notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      visitor_personas: {
        Row: {
          id: string;
          company_id: string;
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
          journey_pages: string[];
          lead_score: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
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
          journey_pages?: string[];
          lead_score?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          company_id?: string;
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
          journey_pages?: string[];
          lead_score?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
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
      audit_log: {
        Row: {
          id: string;
          actor_id: string | null;
          action: string;
          target_type: string | null;
          target_id: string | null;
          metadata: Json;
          created_at: unknown /* timestamptz */;
        };
        Insert: {
          id?: string;
          actor_id?: string | null;
          action: string;
          target_type?: string | null;
          target_id?: string | null;
          metadata?: Json;
          created_at?: unknown /* timestamptz */;
        };
        Update: {
          id?: string;
          actor_id?: string | null;
          action?: string;
          target_type?: string | null;
          target_id?: string | null;
          metadata?: Json;
          created_at?: unknown /* timestamptz */;
        };
        Relationships: [];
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
          scheduled_at: unknown /* timestamptz */;
          status: unknown /* booking_status */;
          created_at: unknown /* timestamptz */;
          updated_at: unknown /* timestamptz */;
          party_size: unknown /* int4 */;
          cancelled_at: unknown /* timestamptz */ | null;
          cancel_reason: string | null;
          google_event_id: string | null;
          google_calendar_id: string | null;
          location_id: string | null;
          management_token: string;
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
          scheduled_at: unknown /* timestamptz */;
          status?: unknown /* booking_status */;
          created_at?: unknown /* timestamptz */;
          updated_at?: unknown /* timestamptz */;
          party_size?: unknown /* int4 */;
          cancelled_at?: unknown /* timestamptz */ | null;
          cancel_reason?: string | null;
          google_event_id?: string | null;
          google_calendar_id?: string | null;
          location_id?: string | null;
          management_token?: string;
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
          scheduled_at?: unknown /* timestamptz */;
          status?: unknown /* booking_status */;
          created_at?: unknown /* timestamptz */;
          updated_at?: unknown /* timestamptz */;
          party_size?: unknown /* int4 */;
          cancelled_at?: unknown /* timestamptz */ | null;
          cancel_reason?: string | null;
          google_event_id?: string | null;
          google_calendar_id?: string | null;
          location_id?: string | null;
          management_token?: string;
        };
        Relationships: [];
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
      cms_operation_events: {
        Row: {
          id: string;
          operation_id: string;
          command: string;
          post_id: string | null;
          actor_id: string | null;
          result: Json;
          created_at: unknown /* timestamptz */;
        };
        Insert: {
          id?: string;
          operation_id: string;
          command: string;
          post_id?: string | null;
          actor_id?: string | null;
          result?: Json;
          created_at?: unknown /* timestamptz */;
        };
        Update: {
          id?: string;
          operation_id?: string;
          command?: string;
          post_id?: string | null;
          actor_id?: string | null;
          result?: Json;
          created_at?: unknown /* timestamptz */;
        };
        Relationships: [];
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
          is_published: unknown /* bool */;
          created_at: unknown /* timestamptz */;
          updated_at: unknown /* timestamptz */;
          is_suspended: unknown /* bool */;
          suspended_at: unknown /* timestamptz */ | null;
          suspended_reason: string | null;
          timezone: string;
          secondary_color: string | null;
          font_heading: string | null;
          font_body: string | null;
          custom_css: string | null;
          custom_domain: string | null;
          template_key: string;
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
          is_published?: unknown /* bool */;
          created_at?: unknown /* timestamptz */;
          updated_at?: unknown /* timestamptz */;
          is_suspended?: unknown /* bool */;
          suspended_at?: unknown /* timestamptz */ | null;
          suspended_reason?: string | null;
          timezone?: string;
          secondary_color?: string | null;
          font_heading?: string | null;
          font_body?: string | null;
          custom_css?: string | null;
          custom_domain?: string | null;
          template_key?: string;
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
          is_published?: unknown /* bool */;
          created_at?: unknown /* timestamptz */;
          updated_at?: unknown /* timestamptz */;
          is_suspended?: unknown /* bool */;
          suspended_at?: unknown /* timestamptz */ | null;
          suspended_reason?: string | null;
          timezone?: string;
          secondary_color?: string | null;
          font_heading?: string | null;
          font_body?: string | null;
          custom_css?: string | null;
          custom_domain?: string | null;
          template_key?: string;
        };
        Relationships: [];
      };
      company_holidays: {
        Row: {
          id: string;
          company_id: string;
          holiday_date: string;
          label: string | null;
          created_at: unknown /* timestamptz */;
          updated_at: unknown /* timestamptz */;
        };
        Insert: {
          id?: string;
          company_id: string;
          holiday_date: string;
          label?: string | null;
          created_at?: unknown /* timestamptz */;
          updated_at?: unknown /* timestamptz */;
        };
        Update: {
          id?: string;
          company_id?: string;
          holiday_date?: string;
          label?: string | null;
          created_at?: unknown /* timestamptz */;
          updated_at?: unknown /* timestamptz */;
        };
        Relationships: [];
      };
      company_member_role_history: {
        Row: {
          id: string;
          company_id: string;
          user_id: string;
          role: unknown /* app_role */;
          action: string;
          previous_role: unknown /* app_role */ | null;
          actor_id: string | null;
          reason: string | null;
          created_at: unknown /* timestamptz */;
        };
        Insert: {
          id?: string;
          company_id: string;
          user_id: string;
          role: unknown /* app_role */;
          action: string;
          previous_role?: unknown /* app_role */ | null;
          actor_id?: string | null;
          reason?: string | null;
          created_at?: unknown /* timestamptz */;
        };
        Update: {
          id?: string;
          company_id?: string;
          user_id?: string;
          role?: unknown /* app_role */;
          action?: string;
          previous_role?: unknown /* app_role */ | null;
          actor_id?: string | null;
          reason?: string | null;
          created_at?: unknown /* timestamptz */;
        };
        Relationships: [];
      };
      company_members: {
        Row: {
          id: string;
          company_id: string;
          user_id: string;
          role: unknown /* app_role */;
          created_at: unknown /* timestamptz */;
        };
        Insert: {
          id?: string;
          company_id: string;
          user_id: string;
          role?: unknown /* app_role */;
          created_at?: unknown /* timestamptz */;
        };
        Update: {
          id?: string;
          company_id?: string;
          user_id?: string;
          role?: unknown /* app_role */;
          created_at?: unknown /* timestamptz */;
        };
        Relationships: [];
      };
      company_schedule_versions: {
        Row: {
          company_id: string;
          version: unknown /* int4 */;
          updated_at: unknown /* timestamptz */;
        };
        Insert: {
          company_id: string;
          version?: unknown /* int4 */;
          updated_at?: unknown /* timestamptz */;
        };
        Update: {
          company_id?: string;
          version?: unknown /* int4 */;
          updated_at?: unknown /* timestamptz */;
        };
        Relationships: [];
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
          created_at: unknown /* timestamptz */;
          updated_at: unknown /* timestamptz */;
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
          created_at?: unknown /* timestamptz */;
          updated_at?: unknown /* timestamptz */;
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
          created_at?: unknown /* timestamptz */;
          updated_at?: unknown /* timestamptz */;
        };
        Relationships: [];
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
          created_at: unknown /* timestamptz */;
          updated_at: unknown /* timestamptz */;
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
          created_at?: unknown /* timestamptz */;
          updated_at?: unknown /* timestamptz */;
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
          created_at?: unknown /* timestamptz */;
          updated_at?: unknown /* timestamptz */;
        };
        Relationships: [];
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
        Relationships: [];
      };
      custom_roles: {
        Row: {
          id: string;
          company_id: string;
          name: string;
          description: string | null;
          created_by: string | null;
          created_at: unknown /* timestamptz */;
          updated_at: unknown /* timestamptz */;
        };
        Insert: {
          id?: string;
          company_id: string;
          name: string;
          description?: string | null;
          created_by?: string | null;
          created_at?: unknown /* timestamptz */;
          updated_at?: unknown /* timestamptz */;
        };
        Update: {
          id?: string;
          company_id?: string;
          name?: string;
          description?: string | null;
          created_by?: string | null;
          created_at?: unknown /* timestamptz */;
          updated_at?: unknown /* timestamptz */;
        };
        Relationships: [];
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
          created_at: unknown /* timestamptz */;
        };
        Insert: {
          id?: string;
          company_id: string;
          actor_id?: string | null;
          action: string;
          domain?: string | null;
          outcome?: string | null;
          details?: Json;
          created_at?: unknown /* timestamptz */;
        };
        Update: {
          id?: string;
          company_id?: string;
          actor_id?: string | null;
          action?: string;
          domain?: string | null;
          outcome?: string | null;
          details?: Json;
          created_at?: unknown /* timestamptz */;
        };
        Relationships: [];
      };
      experiments: {
        Row: {
          id: string;
          key: string;
          description: string | null;
          enabled: unknown /* bool */;
          variants: Json;
          created_at: unknown /* timestamptz */;
          updated_at: unknown /* timestamptz */;
        };
        Insert: {
          id?: string;
          key: string;
          description?: string | null;
          enabled?: unknown /* bool */;
          variants?: Json;
          created_at?: unknown /* timestamptz */;
          updated_at?: unknown /* timestamptz */;
        };
        Update: {
          id?: string;
          key?: string;
          description?: string | null;
          enabled?: unknown /* bool */;
          variants?: Json;
          created_at?: unknown /* timestamptz */;
          updated_at?: unknown /* timestamptz */;
        };
        Relationships: [];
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
          replied_at: unknown /* timestamptz */ | null;
          replied_by: string | null;
          user_agent: string | null;
          created_at: unknown /* timestamptz */;
          updated_at: unknown /* timestamptz */;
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
          replied_at?: unknown /* timestamptz */ | null;
          replied_by?: string | null;
          user_agent?: string | null;
          created_at?: unknown /* timestamptz */;
          updated_at?: unknown /* timestamptz */;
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
          replied_at?: unknown /* timestamptz */ | null;
          replied_by?: string | null;
          user_agent?: string | null;
          created_at?: unknown /* timestamptz */;
          updated_at?: unknown /* timestamptz */;
          form_id?: string | null;
        };
        Relationships: [];
      };
      forms: {
        Row: {
          id: string;
          company_id: string;
          name: string;
          slug: string;
          schema: Json;
          settings: Json;
          is_active: unknown /* bool */;
          submission_count: unknown /* int4 */;
          created_at: unknown /* timestamptz */;
          updated_at: unknown /* timestamptz */;
        };
        Insert: {
          id?: string;
          company_id: string;
          name: string;
          slug: string;
          schema?: Json;
          settings?: Json;
          is_active?: unknown /* bool */;
          submission_count?: unknown /* int4 */;
          created_at?: unknown /* timestamptz */;
          updated_at?: unknown /* timestamptz */;
        };
        Update: {
          id?: string;
          company_id?: string;
          name?: string;
          slug?: string;
          schema?: Json;
          settings?: Json;
          is_active?: unknown /* bool */;
          submission_count?: unknown /* int4 */;
          created_at?: unknown /* timestamptz */;
          updated_at?: unknown /* timestamptz */;
        };
        Relationships: [];
      };
      gallery_items: {
        Row: {
          id: string;
          company_id: string;
          title: string | null;
          caption: string | null;
          image_url: string;
          sort_order: unknown /* int4 */;
          created_at: unknown /* timestamptz */;
        };
        Insert: {
          id?: string;
          company_id: string;
          title?: string | null;
          caption?: string | null;
          image_url: string;
          sort_order?: unknown /* int4 */;
          created_at?: unknown /* timestamptz */;
        };
        Update: {
          id?: string;
          company_id?: string;
          title?: string | null;
          caption?: string | null;
          image_url?: string;
          sort_order?: unknown /* int4 */;
          created_at?: unknown /* timestamptz */;
        };
        Relationships: [];
      };
      inbound_webhook_events: {
        Row: {
          provider: string;
          event_id: string;
          event_type: string;
          payload_sha256: string;
          status: string;
          attempts: unknown /* int4 */;
          processing_started_at: unknown /* timestamptz */;
          processed_at: unknown /* timestamptz */ | null;
          failed_at: unknown /* timestamptz */ | null;
          last_error: string | null;
          created_at: unknown /* timestamptz */;
          updated_at: unknown /* timestamptz */;
        };
        Insert: {
          provider: string;
          event_id: string;
          event_type: string;
          payload_sha256: string;
          status?: string;
          attempts?: unknown /* int4 */;
          processing_started_at?: unknown /* timestamptz */;
          processed_at?: unknown /* timestamptz */ | null;
          failed_at?: unknown /* timestamptz */ | null;
          last_error?: string | null;
          created_at?: unknown /* timestamptz */;
          updated_at?: unknown /* timestamptz */;
        };
        Update: {
          provider?: string;
          event_id?: string;
          event_type?: string;
          payload_sha256?: string;
          status?: string;
          attempts?: unknown /* int4 */;
          processing_started_at?: unknown /* timestamptz */;
          processed_at?: unknown /* timestamptz */ | null;
          failed_at?: unknown /* timestamptz */ | null;
          last_error?: string | null;
          created_at?: unknown /* timestamptz */;
          updated_at?: unknown /* timestamptz */;
        };
        Relationships: [];
      };
      locations: {
        Row: {
          id: string;
          company_id: string;
          name: string;
          address: string | null;
          phone: string | null;
          timezone: string | null;
          is_active: unknown /* bool */;
          sort_order: unknown /* int4 */;
          created_at: unknown /* timestamptz */;
          updated_at: unknown /* timestamptz */;
        };
        Insert: {
          id?: string;
          company_id: string;
          name: string;
          address?: string | null;
          phone?: string | null;
          timezone?: string | null;
          is_active?: unknown /* bool */;
          sort_order?: unknown /* int4 */;
          created_at?: unknown /* timestamptz */;
          updated_at?: unknown /* timestamptz */;
        };
        Update: {
          id?: string;
          company_id?: string;
          name?: string;
          address?: string | null;
          phone?: string | null;
          timezone?: string | null;
          is_active?: unknown /* bool */;
          sort_order?: unknown /* int4 */;
          created_at?: unknown /* timestamptz */;
          updated_at?: unknown /* timestamptz */;
        };
        Relationships: [];
      };
      media_assets: {
        Row: {
          id: string;
          company_id: string;
          storage_path: string;
          mime_type: string | null;
          size_bytes: unknown /* int4 */ | null;
          width: unknown /* int4 */ | null;
          height: unknown /* int4 */ | null;
          alt: string | null;
          created_by: string | null;
          created_at: unknown /* timestamptz */;
          updated_at: unknown /* timestamptz */;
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
          size_bytes?: unknown /* int4 */ | null;
          width?: unknown /* int4 */ | null;
          height?: unknown /* int4 */ | null;
          alt?: string | null;
          created_by?: string | null;
          created_at?: unknown /* timestamptz */;
          updated_at?: unknown /* timestamptz */;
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
          size_bytes?: unknown /* int4 */ | null;
          width?: unknown /* int4 */ | null;
          height?: unknown /* int4 */ | null;
          alt?: string | null;
          created_by?: string | null;
          created_at?: unknown /* timestamptz */;
          updated_at?: unknown /* timestamptz */;
          folder_id?: string | null;
          focal_point?: Json | null;
          caption?: string | null;
          updated_by?: string | null;
        };
        Relationships: [];
      };
      media_folders: {
        Row: {
          id: string;
          company_id: string;
          name: string;
          parent_id: string | null;
          created_by: string | null;
          created_at: unknown /* timestamptz */;
          updated_at: unknown /* timestamptz */;
        };
        Insert: {
          id?: string;
          company_id: string;
          name: string;
          parent_id?: string | null;
          created_by?: string | null;
          created_at?: unknown /* timestamptz */;
          updated_at?: unknown /* timestamptz */;
        };
        Update: {
          id?: string;
          company_id?: string;
          name?: string;
          parent_id?: string | null;
          created_by?: string | null;
          created_at?: unknown /* timestamptz */;
          updated_at?: unknown /* timestamptz */;
        };
        Relationships: [];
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
          position: unknown /* int4 */;
          created_at: unknown /* timestamptz */;
          updated_at: unknown /* timestamptz */;
        };
        Insert: {
          id?: string;
          menu_id: string;
          label: string;
          target_type?: string;
          target_id?: string | null;
          href?: string | null;
          parent_id?: string | null;
          position?: unknown /* int4 */;
          created_at?: unknown /* timestamptz */;
          updated_at?: unknown /* timestamptz */;
        };
        Update: {
          id?: string;
          menu_id?: string;
          label?: string;
          target_type?: string;
          target_id?: string | null;
          href?: string | null;
          parent_id?: string | null;
          position?: unknown /* int4 */;
          created_at?: unknown /* timestamptz */;
          updated_at?: unknown /* timestamptz */;
        };
        Relationships: [];
      };
      nav_menus: {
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
      navigation: {
        Row: {
          id: string;
          company_id: string;
          label: string;
          href: string;
          position: unknown /* int4 */;
          parent_id: string | null;
          created_at: unknown /* timestamptz */;
          updated_at: unknown /* timestamptz */;
        };
        Insert: {
          id?: string;
          company_id: string;
          label: string;
          href: string;
          position?: unknown /* int4 */;
          parent_id?: string | null;
          created_at?: unknown /* timestamptz */;
          updated_at?: unknown /* timestamptz */;
        };
        Update: {
          id?: string;
          company_id?: string;
          label?: string;
          href?: string;
          position?: unknown /* int4 */;
          parent_id?: string | null;
          created_at?: unknown /* timestamptz */;
          updated_at?: unknown /* timestamptz */;
        };
        Relationships: [];
      };
      not_found_log: {
        Row: {
          id: string;
          company_id: string;
          path: string;
          hits: unknown /* int4 */;
          first_seen: unknown /* timestamptz */;
          last_seen: unknown /* timestamptz */;
        };
        Insert: {
          id?: string;
          company_id: string;
          path: string;
          hits?: unknown /* int4 */;
          first_seen?: unknown /* timestamptz */;
          last_seen?: unknown /* timestamptz */;
        };
        Update: {
          id?: string;
          company_id?: string;
          path?: string;
          hits?: unknown /* int4 */;
          first_seen?: unknown /* timestamptz */;
          last_seen?: unknown /* timestamptz */;
        };
        Relationships: [];
      };
      oauth_state: {
        Row: {
          state: string;
          user_id: string;
          staff_id: string;
          created_at: unknown /* timestamptz */;
        };
        Insert: {
          state: string;
          user_id: string;
          staff_id: string;
          created_at?: unknown /* timestamptz */;
        };
        Update: {
          state?: string;
          user_id?: string;
          staff_id?: string;
          created_at?: unknown /* timestamptz */;
        };
        Relationships: [];
      };
      observability_prune_log: {
        Row: {
          id: string;
          ran_at: unknown /* timestamptz */;
          analytics_deleted: unknown /* int8 */;
          errors_deleted: unknown /* int8 */;
          notifications_deleted: unknown /* int8 */;
          duration_ms: unknown /* int4 */;
          ok: unknown /* bool */;
          error: string | null;
        };
        Insert: {
          id?: string;
          ran_at?: unknown /* timestamptz */;
          analytics_deleted?: unknown /* int8 */;
          errors_deleted?: unknown /* int8 */;
          notifications_deleted?: unknown /* int8 */;
          duration_ms?: unknown /* int4 */;
          ok?: unknown /* bool */;
          error?: string | null;
        };
        Update: {
          id?: string;
          ran_at?: unknown /* timestamptz */;
          analytics_deleted?: unknown /* int8 */;
          errors_deleted?: unknown /* int8 */;
          notifications_deleted?: unknown /* int8 */;
          duration_ms?: unknown /* int4 */;
          ok?: unknown /* bool */;
          error?: string | null;
        };
        Relationships: [];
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
          previous_version: unknown /* int4 */;
          next_version: unknown /* int4 */;
          reason: string | null;
          created_at: unknown /* timestamptz */;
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
          previous_version: unknown /* int4 */;
          next_version: unknown /* int4 */;
          reason?: string | null;
          created_at?: unknown /* timestamptz */;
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
          previous_version?: unknown /* int4 */;
          next_version?: unknown /* int4 */;
          reason?: string | null;
          created_at?: unknown /* timestamptz */;
        };
        Relationships: [];
      };
      page_versions: {
        Row: {
          id: string;
          page_id: string;
          version_no: unknown /* int4 */;
          blocks: Json;
          seo: Json;
          created_by: string | null;
          created_at: unknown /* timestamptz */;
          note: string | null;
          is_autosave: unknown /* bool */;
          block_text: string | null;
          search_vector: unknown /* tsvector */ | null;
        };
        Insert: {
          id?: string;
          page_id: string;
          version_no: unknown /* int4 */;
          blocks?: Json;
          seo?: Json;
          created_by?: string | null;
          created_at?: unknown /* timestamptz */;
          note?: string | null;
          is_autosave?: unknown /* bool */;
          block_text?: string | null;
          search_vector?: unknown /* tsvector */ | null;
        };
        Update: {
          id?: string;
          page_id?: string;
          version_no?: unknown /* int4 */;
          blocks?: Json;
          seo?: Json;
          created_by?: string | null;
          created_at?: unknown /* timestamptz */;
          note?: string | null;
          is_autosave?: unknown /* bool */;
          block_text?: string | null;
          search_vector?: unknown /* tsvector */ | null;
        };
        Relationships: [];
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
          created_at: unknown /* timestamptz */;
          updated_at: unknown /* timestamptz */;
          scheduled_for: unknown /* timestamptz */ | null;
          scheduled_version_id: string | null;
          published_at: unknown /* timestamptz */ | null;
          operation_version: unknown /* int4 */;
          parent_id: string | null;
          menu_order: unknown /* int4 */;
          template: string;
          trashed_at: unknown /* timestamptz */ | null;
          slug_history: string[];
          created_by: string | null;
          updated_by: string | null;
          search_vector: unknown /* tsvector */ | null;
        };
        Insert: {
          id?: string;
          company_id: string;
          slug: string;
          title: string;
          status?: string;
          published_version_id?: string | null;
          seo?: Json;
          created_at?: unknown /* timestamptz */;
          updated_at?: unknown /* timestamptz */;
          scheduled_for?: unknown /* timestamptz */ | null;
          scheduled_version_id?: string | null;
          published_at?: unknown /* timestamptz */ | null;
          operation_version?: unknown /* int4 */;
          parent_id?: string | null;
          menu_order?: unknown /* int4 */;
          template?: string;
          trashed_at?: unknown /* timestamptz */ | null;
          slug_history?: string[];
          created_by?: string | null;
          updated_by?: string | null;
          search_vector?: unknown /* tsvector */ | null;
        };
        Update: {
          id?: string;
          company_id?: string;
          slug?: string;
          title?: string;
          status?: string;
          published_version_id?: string | null;
          seo?: Json;
          created_at?: unknown /* timestamptz */;
          updated_at?: unknown /* timestamptz */;
          scheduled_for?: unknown /* timestamptz */ | null;
          scheduled_version_id?: string | null;
          published_at?: unknown /* timestamptz */ | null;
          operation_version?: unknown /* int4 */;
          parent_id?: string | null;
          menu_order?: unknown /* int4 */;
          template?: string;
          trashed_at?: unknown /* timestamptz */ | null;
          slug_history?: string[];
          created_by?: string | null;
          updated_by?: string | null;
          search_vector?: unknown /* tsvector */ | null;
        };
        Relationships: [];
      };
      permissions: {
        Row: {
          key: string;
          category: string;
          description: string;
          created_at: unknown /* timestamptz */;
        };
        Insert: {
          key: string;
          category: string;
          description: string;
          created_at?: unknown /* timestamptz */;
        };
        Update: {
          key?: string;
          category?: string;
          description?: string;
          created_at?: unknown /* timestamptz */;
        };
        Relationships: [];
      };
      plans: {
        Row: {
          id: string;
          code: string;
          name: string;
          price_cents: unknown /* int4 */;
          currency: string;
          features: Json;
          max_bookings_per_month: unknown /* int4 */ | null;
          max_staff: unknown /* int4 */ | null;
          is_active: unknown /* bool */;
          sort_order: unknown /* int4 */;
          created_at: unknown /* timestamptz */;
          updated_at: unknown /* timestamptz */;
          custom_roles_enabled: unknown /* bool */ | null;
          description: string | null;
          highlight: unknown /* bool */;
          max_forms: unknown /* int4 */ | null;
          max_submissions_per_month: unknown /* int4 */ | null;
          max_pages: unknown /* int4 */ | null;
          max_locations: unknown /* int4 */ | null;
          max_customers: unknown /* int4 */ | null;
          max_branches: unknown /* int4 */ | null;
          max_blog_posts: unknown /* int4 */ | null;
          max_newsletter_subscribers: unknown /* int4 */ | null;
          media_storage_mb: unknown /* int4 */ | null;
          allow_remove_branding: unknown /* bool */;
          allow_custom_domain: unknown /* bool */;
          allow_white_label: unknown /* bool */;
          allow_priority_support: unknown /* bool */;
          billing_interval: string;
          trial_days: unknown /* int4 */;
          stripe_price_id: string | null;
        };
        Insert: {
          id?: string;
          code: string;
          name: string;
          price_cents?: unknown /* int4 */;
          currency?: string;
          features?: Json;
          max_bookings_per_month?: unknown /* int4 */ | null;
          max_staff?: unknown /* int4 */ | null;
          is_active?: unknown /* bool */;
          sort_order?: unknown /* int4 */;
          created_at?: unknown /* timestamptz */;
          updated_at?: unknown /* timestamptz */;
          custom_roles_enabled?: unknown /* bool */ | null;
          description?: string | null;
          highlight?: unknown /* bool */;
          max_forms?: unknown /* int4 */ | null;
          max_submissions_per_month?: unknown /* int4 */ | null;
          max_pages?: unknown /* int4 */ | null;
          max_locations?: unknown /* int4 */ | null;
          max_customers?: unknown /* int4 */ | null;
          max_branches?: unknown /* int4 */ | null;
          max_blog_posts?: unknown /* int4 */ | null;
          max_newsletter_subscribers?: unknown /* int4 */ | null;
          media_storage_mb?: unknown /* int4 */ | null;
          allow_remove_branding?: unknown /* bool */;
          allow_custom_domain?: unknown /* bool */;
          allow_white_label?: unknown /* bool */;
          allow_priority_support?: unknown /* bool */;
          billing_interval?: string;
          trial_days?: unknown /* int4 */;
          stripe_price_id?: string | null;
        };
        Update: {
          id?: string;
          code?: string;
          name?: string;
          price_cents?: unknown /* int4 */;
          currency?: string;
          features?: Json;
          max_bookings_per_month?: unknown /* int4 */ | null;
          max_staff?: unknown /* int4 */ | null;
          is_active?: unknown /* bool */;
          sort_order?: unknown /* int4 */;
          created_at?: unknown /* timestamptz */;
          updated_at?: unknown /* timestamptz */;
          custom_roles_enabled?: unknown /* bool */ | null;
          description?: string | null;
          highlight?: unknown /* bool */;
          max_forms?: unknown /* int4 */ | null;
          max_submissions_per_month?: unknown /* int4 */ | null;
          max_pages?: unknown /* int4 */ | null;
          max_locations?: unknown /* int4 */ | null;
          max_customers?: unknown /* int4 */ | null;
          max_branches?: unknown /* int4 */ | null;
          max_blog_posts?: unknown /* int4 */ | null;
          max_newsletter_subscribers?: unknown /* int4 */ | null;
          media_storage_mb?: unknown /* int4 */ | null;
          allow_remove_branding?: unknown /* bool */;
          allow_custom_domain?: unknown /* bool */;
          allow_white_label?: unknown /* bool */;
          allow_priority_support?: unknown /* bool */;
          billing_interval?: string;
          trial_days?: unknown /* int4 */;
          stripe_price_id?: string | null;
        };
        Relationships: [];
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
          created_at: unknown /* timestamptz */;
        };
        Insert: {
          id?: string;
          operation_id: string;
          post_id?: string | null;
          company_id?: string | null;
          command: string;
          actor_id?: string | null;
          result?: Json;
          created_at?: unknown /* timestamptz */;
        };
        Update: {
          id?: string;
          operation_id?: string;
          post_id?: string | null;
          company_id?: string | null;
          command?: string;
          actor_id?: string | null;
          result?: Json;
          created_at?: unknown /* timestamptz */;
        };
        Relationships: [];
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
          trashed_at: unknown /* timestamptz */ | null;
          published_at: unknown /* timestamptz */ | null;
          scheduled_for: unknown /* timestamptz */ | null;
          seo: Json;
          comment_status: string;
          operation_version: unknown /* int4 */;
          author_id: string | null;
          created_by: string | null;
          updated_by: string | null;
          created_at: unknown /* timestamptz */;
          updated_at: unknown /* timestamptz */;
          content_text: string | null;
          search_vector: unknown /* tsvector */ | null;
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
          trashed_at?: unknown /* timestamptz */ | null;
          published_at?: unknown /* timestamptz */ | null;
          scheduled_for?: unknown /* timestamptz */ | null;
          seo?: Json;
          comment_status?: string;
          operation_version?: unknown /* int4 */;
          author_id?: string | null;
          created_by?: string | null;
          updated_by?: string | null;
          created_at?: unknown /* timestamptz */;
          updated_at?: unknown /* timestamptz */;
          content_text?: string | null;
          search_vector?: unknown /* tsvector */ | null;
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
          trashed_at?: unknown /* timestamptz */ | null;
          published_at?: unknown /* timestamptz */ | null;
          scheduled_for?: unknown /* timestamptz */ | null;
          seo?: Json;
          comment_status?: string;
          operation_version?: unknown /* int4 */;
          author_id?: string | null;
          created_by?: string | null;
          updated_by?: string | null;
          created_at?: unknown /* timestamptz */;
          updated_at?: unknown /* timestamptz */;
          content_text?: string | null;
          search_vector?: unknown /* tsvector */ | null;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          id: string;
          display_name: string | null;
          avatar_url: string | null;
          created_at: unknown /* timestamptz */;
          updated_at: unknown /* timestamptz */;
        };
        Insert: {
          id: string;
          display_name?: string | null;
          avatar_url?: string | null;
          created_at?: unknown /* timestamptz */;
          updated_at?: unknown /* timestamptz */;
        };
        Update: {
          id?: string;
          display_name?: string | null;
          avatar_url?: string | null;
          created_at?: unknown /* timestamptz */;
          updated_at?: unknown /* timestamptz */;
        };
        Relationships: [];
      };
      reviews: {
        Row: {
          id: string;
          booking_id: string;
          company_id: string;
          customer_id: string;
          rating: unknown /* int2 */;
          title: string | null;
          body: string | null;
          is_published: unknown /* bool */;
          owner_reply: string | null;
          owner_replied_at: unknown /* timestamptz */ | null;
          created_at: unknown /* timestamptz */;
          updated_at: unknown /* timestamptz */;
        };
        Insert: {
          id?: string;
          booking_id: string;
          company_id: string;
          customer_id: string;
          rating: unknown /* int2 */;
          title?: string | null;
          body?: string | null;
          is_published?: unknown /* bool */;
          owner_reply?: string | null;
          owner_replied_at?: unknown /* timestamptz */ | null;
          created_at?: unknown /* timestamptz */;
          updated_at?: unknown /* timestamptz */;
        };
        Update: {
          id?: string;
          booking_id?: string;
          company_id?: string;
          customer_id?: string;
          rating?: unknown /* int2 */;
          title?: string | null;
          body?: string | null;
          is_published?: unknown /* bool */;
          owner_reply?: string | null;
          owner_replied_at?: unknown /* timestamptz */ | null;
          created_at?: unknown /* timestamptz */;
          updated_at?: unknown /* timestamptz */;
        };
        Relationships: [];
      };
      role_permissions: {
        Row: {
          role: unknown /* app_role */;
          permission_key: string;
        };
        Insert: {
          role: unknown /* app_role */;
          permission_key: string;
        };
        Update: {
          role?: unknown /* app_role */;
          permission_key?: string;
        };
        Relationships: [];
      };
      seo_keywords: {
        Row: {
          id: string;
          company_id: string | null;
          entity_type: unknown /* seo_entity_type */ | null;
          entity_id: string | null;
          keyword: string;
          last_position: unknown /* int4 */ | null;
          last_checked: unknown /* timestamptz */ | null;
          created_at: unknown /* timestamptz */;
        };
        Insert: {
          id?: string;
          company_id?: string | null;
          entity_type?: unknown /* seo_entity_type */ | null;
          entity_id?: string | null;
          keyword: string;
          last_position?: unknown /* int4 */ | null;
          last_checked?: unknown /* timestamptz */ | null;
          created_at?: unknown /* timestamptz */;
        };
        Update: {
          id?: string;
          company_id?: string | null;
          entity_type?: unknown /* seo_entity_type */ | null;
          entity_id?: string | null;
          keyword?: string;
          last_position?: unknown /* int4 */ | null;
          last_checked?: unknown /* timestamptz */ | null;
          created_at?: unknown /* timestamptz */;
        };
        Relationships: [];
      };
      seo_meta: {
        Row: {
          id: string;
          entity_type: unknown /* seo_entity_type */;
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
          robots_index: unknown /* bool */;
          robots_follow: unknown /* bool */;
          schema_type: string | null;
          schema_json: Json | null;
          breadcrumb_label: string | null;
          redirect_to: string | null;
          redirect_code: unknown /* int4 */ | null;
          score: unknown /* int4 */;
          analysis: Json;
          updated_by: string | null;
          created_at: unknown /* timestamptz */;
          updated_at: unknown /* timestamptz */;
        };
        Insert: {
          id?: string;
          entity_type: unknown /* seo_entity_type */;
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
          robots_index?: unknown /* bool */;
          robots_follow?: unknown /* bool */;
          schema_type?: string | null;
          schema_json?: Json | null;
          breadcrumb_label?: string | null;
          redirect_to?: string | null;
          redirect_code?: unknown /* int4 */ | null;
          score?: unknown /* int4 */;
          analysis?: Json;
          updated_by?: string | null;
          created_at?: unknown /* timestamptz */;
          updated_at?: unknown /* timestamptz */;
        };
        Update: {
          id?: string;
          entity_type?: unknown /* seo_entity_type */;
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
          robots_index?: unknown /* bool */;
          robots_follow?: unknown /* bool */;
          schema_type?: string | null;
          schema_json?: Json | null;
          breadcrumb_label?: string | null;
          redirect_to?: string | null;
          redirect_code?: unknown /* int4 */ | null;
          score?: unknown /* int4 */;
          analysis?: Json;
          updated_by?: string | null;
          created_at?: unknown /* timestamptz */;
          updated_at?: unknown /* timestamptz */;
        };
        Relationships: [];
      };
      seo_redirects: {
        Row: {
          id: string;
          company_id: string | null;
          from_path: string;
          to_path: string;
          status_code: unknown /* int4 */;
          hits: unknown /* int4 */;
          created_at: unknown /* timestamptz */;
          updated_at: unknown /* timestamptz */;
          active: unknown /* bool */;
          created_by: string | null;
        };
        Insert: {
          id?: string;
          company_id?: string | null;
          from_path: string;
          to_path: string;
          status_code?: unknown /* int4 */;
          hits?: unknown /* int4 */;
          created_at?: unknown /* timestamptz */;
          updated_at?: unknown /* timestamptz */;
          active?: unknown /* bool */;
          created_by?: string | null;
        };
        Update: {
          id?: string;
          company_id?: string | null;
          from_path?: string;
          to_path?: string;
          status_code?: unknown /* int4 */;
          hits?: unknown /* int4 */;
          created_at?: unknown /* timestamptz */;
          updated_at?: unknown /* timestamptz */;
          active?: unknown /* bool */;
          created_by?: string | null;
        };
        Relationships: [];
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
          enable_breadcrumbs: unknown /* bool */;
          enable_faq_schema: unknown /* bool */;
          noindex_archives: unknown /* bool */;
          auto_internal_links: unknown /* bool */;
          allow_ai_bots: unknown /* bool */;
          disallow_paths: string[] | null;
          created_at: unknown /* timestamptz */;
          updated_at: unknown /* timestamptz */;
        };
        Insert: {
          id?: string;
          company_id?: string | null;
          site_name?: string | null;
          title_template?: string | null;
          default_og_image?: string | null;
          twitter_handle?: string | null;
          organization_json?: Json | null;
          enable_breadcrumbs?: unknown /* bool */;
          enable_faq_schema?: unknown /* bool */;
          noindex_archives?: unknown /* bool */;
          auto_internal_links?: unknown /* bool */;
          allow_ai_bots?: unknown /* bool */;
          disallow_paths?: string[] | null;
          created_at?: unknown /* timestamptz */;
          updated_at?: unknown /* timestamptz */;
        };
        Update: {
          id?: string;
          company_id?: string | null;
          site_name?: string | null;
          title_template?: string | null;
          default_og_image?: string | null;
          twitter_handle?: string | null;
          organization_json?: Json | null;
          enable_breadcrumbs?: unknown /* bool */;
          enable_faq_schema?: unknown /* bool */;
          noindex_archives?: unknown /* bool */;
          auto_internal_links?: unknown /* bool */;
          allow_ai_bots?: unknown /* bool */;
          disallow_paths?: string[] | null;
          created_at?: unknown /* timestamptz */;
          updated_at?: unknown /* timestamptz */;
        };
        Relationships: [];
      };
      services: {
        Row: {
          id: string;
          company_id: string;
          name: string;
          description: string | null;
          duration_minutes: unknown /* int4 */;
          price_cents: unknown /* int4 */;
          is_active: unknown /* bool */;
          sort_order: unknown /* int4 */;
          created_at: unknown /* timestamptz */;
          updated_at: unknown /* timestamptz */;
          buffer_before_min: unknown /* int4 */;
          buffer_after_min: unknown /* int4 */;
          capacity: unknown /* int4 */;
          is_recurring: unknown /* bool */;
          recurrence_rule: string | null;
          cancellation_window_hours: unknown /* int4 */;
          location_id: string | null;
          is_event: unknown /* bool */;
          event_start_at: unknown /* timestamptz */ | null;
          event_end_at: unknown /* timestamptz */ | null;
          max_party_size: unknown /* int4 */;
          allow_group: unknown /* bool */;
          min_notice_minutes: unknown /* int4 */;
          booking_window_days: unknown /* int4 */;
        };
        Insert: {
          id?: string;
          company_id: string;
          name: string;
          description?: string | null;
          duration_minutes?: unknown /* int4 */;
          price_cents?: unknown /* int4 */;
          is_active?: unknown /* bool */;
          sort_order?: unknown /* int4 */;
          created_at?: unknown /* timestamptz */;
          updated_at?: unknown /* timestamptz */;
          buffer_before_min?: unknown /* int4 */;
          buffer_after_min?: unknown /* int4 */;
          capacity?: unknown /* int4 */;
          is_recurring?: unknown /* bool */;
          recurrence_rule?: string | null;
          cancellation_window_hours?: unknown /* int4 */;
          location_id?: string | null;
          is_event?: unknown /* bool */;
          event_start_at?: unknown /* timestamptz */ | null;
          event_end_at?: unknown /* timestamptz */ | null;
          max_party_size?: unknown /* int4 */;
          allow_group?: unknown /* bool */;
          min_notice_minutes?: unknown /* int4 */;
          booking_window_days?: unknown /* int4 */;
        };
        Update: {
          id?: string;
          company_id?: string;
          name?: string;
          description?: string | null;
          duration_minutes?: unknown /* int4 */;
          price_cents?: unknown /* int4 */;
          is_active?: unknown /* bool */;
          sort_order?: unknown /* int4 */;
          created_at?: unknown /* timestamptz */;
          updated_at?: unknown /* timestamptz */;
          buffer_before_min?: unknown /* int4 */;
          buffer_after_min?: unknown /* int4 */;
          capacity?: unknown /* int4 */;
          is_recurring?: unknown /* bool */;
          recurrence_rule?: string | null;
          cancellation_window_hours?: unknown /* int4 */;
          location_id?: string | null;
          is_event?: unknown /* bool */;
          event_start_at?: unknown /* timestamptz */ | null;
          event_end_at?: unknown /* timestamptz */ | null;
          max_party_size?: unknown /* int4 */;
          allow_group?: unknown /* bool */;
          min_notice_minutes?: unknown /* int4 */;
          booking_window_days?: unknown /* int4 */;
        };
        Relationships: [];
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
          token_expires_at: unknown /* timestamptz */ | null;
          sync_token: string | null;
          last_sync_at: unknown /* timestamptz */ | null;
          created_at: unknown /* timestamptz */;
          updated_at: unknown /* timestamptz */;
          sync_status: string;
          last_sync_error: string | null;
          last_sync_event_count: unknown /* int4 */;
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
          token_expires_at?: unknown /* timestamptz */ | null;
          sync_token?: string | null;
          last_sync_at?: unknown /* timestamptz */ | null;
          created_at?: unknown /* timestamptz */;
          updated_at?: unknown /* timestamptz */;
          sync_status?: string;
          last_sync_error?: string | null;
          last_sync_event_count?: unknown /* int4 */;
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
          token_expires_at?: unknown /* timestamptz */ | null;
          sync_token?: string | null;
          last_sync_at?: unknown /* timestamptz */ | null;
          created_at?: unknown /* timestamptz */;
          updated_at?: unknown /* timestamptz */;
          sync_status?: string;
          last_sync_error?: string | null;
          last_sync_event_count?: unknown /* int4 */;
        };
        Relationships: [];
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
          sort_order: unknown /* int4 */;
          created_at: unknown /* timestamptz */;
          updated_at: unknown /* timestamptz */;
          location_id: string | null;
        };
        Insert: {
          id?: string;
          company_id: string;
          user_id?: string | null;
          display_name: string;
          title?: string | null;
          bio?: string | null;
          avatar_url?: string | null;
          sort_order?: unknown /* int4 */;
          created_at?: unknown /* timestamptz */;
          updated_at?: unknown /* timestamptz */;
          location_id?: string | null;
        };
        Update: {
          id?: string;
          company_id?: string;
          user_id?: string | null;
          display_name?: string;
          title?: string | null;
          bio?: string | null;
          avatar_url?: string | null;
          sort_order?: unknown /* int4 */;
          created_at?: unknown /* timestamptz */;
          updated_at?: unknown /* timestamptz */;
          location_id?: string | null;
        };
        Relationships: [];
      };
      staff_time_off: {
        Row: {
          id: string;
          staff_id: string;
          starts_at: unknown /* timestamptz */;
          ends_at: unknown /* timestamptz */;
          reason: string | null;
          created_at: unknown /* timestamptz */;
          updated_at: unknown /* timestamptz */;
        };
        Insert: {
          id?: string;
          staff_id: string;
          starts_at: unknown /* timestamptz */;
          ends_at: unknown /* timestamptz */;
          reason?: string | null;
          created_at?: unknown /* timestamptz */;
          updated_at?: unknown /* timestamptz */;
        };
        Update: {
          id?: string;
          staff_id?: string;
          starts_at?: unknown /* timestamptz */;
          ends_at?: unknown /* timestamptz */;
          reason?: string | null;
          created_at?: unknown /* timestamptz */;
          updated_at?: unknown /* timestamptz */;
        };
        Relationships: [];
      };
      subscriptions: {
        Row: {
          id: string;
          company_id: string;
          plan_id: string;
          status: string;
          current_period_start: unknown /* timestamptz */ | null;
          current_period_end: unknown /* timestamptz */ | null;
          stripe_subscription_id: string | null;
          stripe_customer_id: string | null;
          cancel_at_period_end: unknown /* bool */;
          created_at: unknown /* timestamptz */;
          updated_at: unknown /* timestamptz */;
          trial_ends_at: unknown /* timestamptz */ | null;
        };
        Insert: {
          id?: string;
          company_id: string;
          plan_id: string;
          status?: string;
          current_period_start?: unknown /* timestamptz */ | null;
          current_period_end?: unknown /* timestamptz */ | null;
          stripe_subscription_id?: string | null;
          stripe_customer_id?: string | null;
          cancel_at_period_end?: unknown /* bool */;
          created_at?: unknown /* timestamptz */;
          updated_at?: unknown /* timestamptz */;
          trial_ends_at?: unknown /* timestamptz */ | null;
        };
        Update: {
          id?: string;
          company_id?: string;
          plan_id?: string;
          status?: string;
          current_period_start?: unknown /* timestamptz */ | null;
          current_period_end?: unknown /* timestamptz */ | null;
          stripe_subscription_id?: string | null;
          stripe_customer_id?: string | null;
          cancel_at_period_end?: unknown /* bool */;
          created_at?: unknown /* timestamptz */;
          updated_at?: unknown /* timestamptz */;
          trial_ends_at?: unknown /* timestamptz */ | null;
        };
        Relationships: [];
      };
      system_updates: {
        Row: {
          id: string;
          target_tag: string;
          status: string;
          requested_by: string | null;
          created_at: unknown /* timestamptz */;
          started_at: unknown /* timestamptz */ | null;
          finished_at: unknown /* timestamptz */ | null;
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
          created_at?: unknown /* timestamptz */;
          started_at?: unknown /* timestamptz */ | null;
          finished_at?: unknown /* timestamptz */ | null;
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
          created_at?: unknown /* timestamptz */;
          started_at?: unknown /* timestamptz */ | null;
          finished_at?: unknown /* timestamptz */ | null;
          error?: string | null;
          previous_tag?: string | null;
          log?: string;
          progress?: Json;
          kind?: string;
        };
        Relationships: [];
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
          created_at: unknown /* timestamptz */;
        };
        Insert: {
          id?: string;
          tenant_id: string;
          scope: string;
          entry_type: string;
          entry_value: string;
          reason?: string;
          created_by: string;
          created_at?: unknown /* timestamptz */;
        };
        Update: {
          id?: string;
          tenant_id?: string;
          scope?: string;
          entry_type?: string;
          entry_value?: string;
          reason?: string;
          created_by?: string;
          created_at?: unknown /* timestamptz */;
        };
        Relationships: [];
      };
      user_custom_roles: {
        Row: {
          user_id: string;
          custom_role_id: string;
          assigned_at: unknown /* timestamptz */;
        };
        Insert: {
          user_id: string;
          custom_role_id: string;
          assigned_at?: unknown /* timestamptz */;
        };
        Update: {
          user_id?: string;
          custom_role_id?: string;
          assigned_at?: unknown /* timestamptz */;
        };
        Relationships: [];
      };
      user_roles: {
        Row: {
          id: string;
          user_id: string;
          role: unknown /* app_role */;
        };
        Insert: {
          id?: string;
          user_id: string;
          role: unknown /* app_role */;
        };
        Update: {
          id?: string;
          user_id?: string;
          role?: unknown /* app_role */;
        };
        Relationships: [];
      };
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
      db_query_hotspots: {
        Row: {
          query_hash: string | null;
          query_preview: string | null;
          calls: unknown /* int8 */ | null;
          total_ms: number | null;
          mean_ms: number | null;
          max_ms: number | null;
          per_call_ms: number | null;
          row_count: unknown /* int8 */ | null;
          cache_hits: unknown /* int8 */ | null;
          disk_reads: unknown /* int8 */ | null;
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
          published_at: unknown /* timestamptz */ | null;
          version_id: string | null;
          version_no: unknown /* int4 */ | null;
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
      assert_governed_page_blocks: { Args: {
            _blocks: Json;
          }; Returns: unknown };
      availability_slots_authoritative: { Args: {
            _company_id: string;
            _service_id: string;
            _staff_id: string;
            _local_date: string;
            _party_size: number;
          }; Returns: number };
      booking_blocks_for_day: { Args: {
            _company_id: string;
            _staff_id: string;
            _day: string;
          }; Returns: number };
      booking_by_management_token: { Args: {
            _token: string;
          }; Returns: Json };
      booking_overlap_party: { Args: {
            _company_id: string;
            _service_id: string;
            _staff_id: string;
            _slot_start: string;
            _slot_end: string;
            _buffer_before_minutes: number;
            _buffer_after_minutes: number;
            _is_event: boolean;
            _exclude_booking_id: string;
          }; Returns: number };
      booking_round_robin_staff: { Args: {
            _company_id: string;
          }; Returns: string };
      booking_team_has_clash: { Args: {
            _company_id: string;
            _slot_start: string;
            _slot_end: string;
            _exclude_booking_id: string;
          }; Returns: boolean };
      bump_company_schedule_version: { Args: {
            _company_id: string;
          }; Returns: unknown };
      bump_company_schedule_version_from_company_row: { Args: {
            never
          }; Returns: unknown };
      bump_company_schedule_version_from_staff_row: { Args: {
            never
          }; Returns: unknown };
      cancel_booking_by_customer: { Args: {
            _booking_id: string;
            _customer_email: string;
            _reason: string;
          }; Returns: Json };
      cancel_booking_by_management_token: { Args: {
            _token: string;
            _reason: string;
          }; Returns: Json };
      claim_inbound_webhook_event: { Args: {
            _provider: string;
            _event_id: string;
            _event_type: string;
          }; Returns: boolean };
      complete_inbound_webhook_event: { Args: {
            _provider: string;
            _event_id: string;
          }; Returns: unknown };
      count_abuse_reports: { Args: {
            _tenant_id: string;
          }; Returns: number };
      count_service_bookings: { Args: {
            _service_id: string;
            _from: string;
            _to: string;
          }; Returns: number };
      create_page_draft_for_editor: { Args: {
            _company_id: string;
            _slug: string;
            _title: string;
            _blocks: Json;
            _seo: Json;
            _operation_id: string;
          }; Returns: string };
      create_public_booking_serialized: { Args: {
            _company_id: string;
            _service_id: string;
            _staff_id: string;
            _scheduled_at: string;
            _customer_name: string;
            _customer_email: string;
            _customer_phone: string;
            _notes: string;
            _party_size: number;
            _question_answers: Json;
            _customer_account_id: string;
          }; Returns: Json };
      enforce_cms_operation_event_integrity: { Args: {
            never
          }; Returns: unknown };
      enforce_company_member_role_history_integrity: { Args: {
            never
          }; Returns: unknown };
      enforce_page_lifecycle_event_integrity: { Args: {
            never
          }; Returns: unknown };
      enforce_page_versions_integrity: { Args: {
            never
          }; Returns: unknown };
      enforce_post_operation_event_integrity: { Args: {
            never
          }; Returns: unknown };
      enforce_post_revisions_integrity: { Args: {
            never
          }; Returns: unknown };
      fail_inbound_webhook_event: { Args: {
            _provider: string;
            _event_id: string;
            _error: string;
          }; Returns: unknown };
      get_db_hotspots: { Args: {
            _limit: number;
          }; Returns: number };
      handle_new_user: { Args: {
            never
          }; Returns: unknown };
      has_permission: { Args: {
            _user_id: string;
            _permission: string;
            _company_id: string;
          }; Returns: boolean };
      has_role: { Args: {
            _user_id: string;
            _role: unknown;
          }; Returns: boolean };
      is_booking_slot_available_authoritative: { Args: {
            _company_id: string;
            _service_id: string;
            _slot_start: string;
            _party_size: number;
          }; Returns: boolean };
      is_company_member: { Args: {
            _company: string;
            _user: string;
          }; Returns: boolean };
      is_email_blocklisted: { Args: {
            _email: string;
            _tenant_id: string;
          }; Returns: boolean };
      jsonb_text: { Args: {
            node: Json;
          }; Returns: string };
      page_versions_fill_block_text: { Args: {
            never
          }; Returns: unknown };
      pg_stat_statements: { Args: {
            showtext: boolean;
            userid: unknown;
            dbid: unknown;
            toplevel: boolean;
            queryid: number;
            query: string;
            plans: number;
            total_plan_time: unknown;
            min_plan_time: unknown;
            max_plan_time: unknown;
            mean_plan_time: unknown;
            stddev_plan_time: unknown;
            calls: number;
            total_exec_time: unknown;
            min_exec_time: unknown;
            max_exec_time: unknown;
            mean_exec_time: unknown;
            stddev_exec_time: unknown;
            rows: number;
            shared_blks_hit: number;
            shared_blks_read: number;
            shared_blks_dirtied: number;
            shared_blks_written: number;
            local_blks_hit: number;
            local_blks_read: number;
            local_blks_dirtied: number;
            local_blks_written: number;
            temp_blks_read: number;
            temp_blks_written: number;
            shared_blk_read_time: unknown;
            shared_blk_write_time: unknown;
            local_blk_read_time: unknown;
            local_blk_write_time: unknown;
            temp_blk_read_time: unknown;
            temp_blk_write_time: unknown;
            wal_records: number;
            wal_fpi: number;
            wal_bytes: number;
            wal_buffers_full: number;
            jit_functions: number;
            jit_generation_time: unknown;
            jit_inlining_count: number;
            jit_inlining_time: unknown;
            jit_optimization_count: number;
            jit_optimization_time: unknown;
            jit_emission_count: number;
            jit_emission_time: unknown;
            jit_deform_count: number;
            jit_deform_time: unknown;
            parallel_workers_to_launch: number;
            parallel_workers_launched: number;
            stats_since: string;
            minmax_stats_since: string;
          }; Returns: unknown[] };
      pg_stat_statements_info: { Args: {
            dealloc: number;
            stats_reset: string;
          }; Returns: unknown };
      pg_stat_statements_reset: { Args: {
            userid: unknown;
            dbid: unknown;
            queryid: number;
            minmax_only: boolean;
          }; Returns: string };
      posts_fill_content_text: { Args: {
            never
          }; Returns: unknown };
      promote_scheduled_pages: { Args: {
            never
          }; Returns: number };
      prune_observability: { Args: {
            _analytics_days: number;
            _errors_days: number;
            _notifications_days: number;
          }; Returns: number };
      purge_stale_autosaves: { Args: {
            never
          }; Returns: number };
      record_company_member_role_history: { Args: {
            never
          }; Returns: unknown };
      record_not_found: { Args: {
            _company_id: string;
            _path: string;
          }; Returns: unknown };
      reschedule_booking_by_management_token: { Args: {
            _token: string;
            _scheduled_at: string;
          }; Returns: Json };
      reset_db_hotspots: { Args: {
            never
          }; Returns: unknown };
      save_page_draft_for_editor: { Args: {
            _page_id: string;
            _expected_version: number;
            _operation_id: string;
            _title: string;
            _blocks: Json;
            _seo: Json;
            _note: string;
          }; Returns: string };
      set_updated_at: { Args: {
            never
          }; Returns: unknown };
      slugify: { Args: {
            input: string;
          }; Returns: string };
      touch_updated_at: { Args: {
            never
          }; Returns: unknown };
      transition_page_for_governed_publication: { Args: {
            _page_id: string;
            _expected_version: number;
            _operation_id: string;
            _command: string;
            _reason: string;
          }; Returns: string };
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
  };
};

export type Tables = Database["public"]["Tables"];
export type Views = Database["public"]["Views"];
