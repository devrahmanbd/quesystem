-- =============================================================================
-- Phase 5: Autonomous Support Agent & Action Engine Schema (Hardened Enterprise Standard)
-- Track 2: Nemotron Stack, Telemetry Harvesting, ML Immortality & Moderation Invariants
-- =============================================================================

-- Enable pgvector if available, with graceful fallback
DO $$
BEGIN
    CREATE EXTENSION IF NOT EXISTS vector;
EXCEPTION
    WHEN OTHERS THEN
        RAISE NOTICE 'pgvector extension not installed; falling back to JSONB vector storage.';
END $$;

-- 1. Visitor Personas (ML Telemetry & Fingerprint, explicitly decoupled from auth.users)
CREATE TABLE IF NOT EXISTS public.visitor_personas (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
    fingerprint_hash TEXT NOT NULL,
    ip_address TEXT,
    cf_connecting_ip TEXT,
    country TEXT,
    city TEXT,
    user_agent TEXT,
    browser TEXT,
    os TEXT,
    device_class TEXT,
    screen_res TEXT,
    language TEXT,
    referrer TEXT,
    utm_source TEXT,
    utm_medium TEXT,
    utm_campaign TEXT,
    journey_pages TEXT[] DEFAULT '{}'::TEXT[],
    lead_score NUMERIC DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_visitor_personas_company_hash ON public.visitor_personas(company_id, fingerprint_hash);
CREATE INDEX IF NOT EXISTS idx_visitor_personas_created_at ON public.visitor_personas(created_at);

-- 2. Conversation Sessions (Triage, Human Takeover, Priority & Lifecycle)
CREATE TABLE IF NOT EXISTS public.conversation_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
    visitor_persona_id UUID REFERENCES public.visitor_personas(id) ON DELETE SET NULL,
    customer_id UUID REFERENCES public.customer_accounts(id) ON DELETE SET NULL,
    channel TEXT NOT NULL DEFAULT 'web_chat' CHECK (channel IN ('web_chat', 'sms', 'whatsapp')),
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'human_takeover', 'escalated', 'waiting_customer', 'resolved', 'closed')),
    priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
    agent_paused BOOLEAN NOT NULL DEFAULT false,
    takeover_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    internal_notes TEXT,
    unread_staff_messages INT NOT NULL DEFAULT 0,
    last_message_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    turn_count INT NOT NULL DEFAULT 0,
    sentiment_score NUMERIC DEFAULT 0,
    satisfaction_rating INT CHECK (satisfaction_rating BETWEEN 1 AND 5),
    resolution_outcome TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_conv_sessions_company_status ON public.conversation_sessions(company_id, status);
CREATE INDEX IF NOT EXISTS idx_conv_sessions_priority ON public.conversation_sessions(priority, last_message_at DESC);
CREATE INDEX IF NOT EXISTS idx_conv_sessions_customer ON public.conversation_sessions(customer_id);
CREATE INDEX IF NOT EXISTS idx_conv_sessions_persona ON public.conversation_sessions(visitor_persona_id);

-- 3. Conversation Messages (Multi-turn ReAct messages, tool outputs & operator replies)
CREATE TABLE IF NOT EXISTS public.conversation_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id UUID NOT NULL REFERENCES public.conversation_sessions(id) ON DELETE CASCADE,
    company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
    role TEXT NOT NULL CHECK (role IN ('user', 'assistant', 'system', 'tool', 'human_agent')),
    sender_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    content TEXT NOT NULL DEFAULT '',
    tool_name TEXT,
    tool_call_id TEXT,
    tool_args JSONB,
    tool_result JSONB,
    tokens_used INT DEFAULT 0,
    latency_ms INT DEFAULT 0,
    reward_score NUMERIC DEFAULT 0,
    is_pseudonymized BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_conv_messages_session ON public.conversation_messages(session_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_conv_messages_company ON public.conversation_messages(company_id);

-- 4. Support Tickets (Structured escalation tickets)
CREATE SEQUENCE IF NOT EXISTS support_ticket_seq START 1001;

CREATE TABLE IF NOT EXISTS public.support_tickets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
    session_id UUID REFERENCES public.conversation_sessions(id) ON DELETE SET NULL,
    ticket_number TEXT NOT NULL UNIQUE DEFAULT ('TICK-' || nextval('support_ticket_seq')::TEXT),
    customer_name TEXT NOT NULL,
    customer_email TEXT,
    customer_phone TEXT,
    subject TEXT NOT NULL,
    description TEXT NOT NULL,
    priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'closed')),
    assigned_staff_id UUID REFERENCES public.staff_members(id) ON DELETE SET NULL,
    internal_notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- NOTE (chain repair 2026-11-17): support_tickets was first defined as the PLATFORM
-- ticket table (user_id/contact_email/message, no company_id), while this file
-- describes the TENANT ticket shape the agent's create_support_ticket tool writes.
-- The two shapes collide on one table name; resolving them (separate table vs
-- merged shape + code change) is a Wave 5 decision. This index is created only
-- if company_id exists, so the chain applies either way.
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'support_tickets' AND column_name = 'company_id') THEN
    CREATE INDEX IF NOT EXISTS idx_support_tickets_company ON public.support_tickets(company_id, status);
  END IF;
END $$;

-- 5. Callback Requests (Instant phone callback queue)
CREATE TABLE IF NOT EXISTS public.callback_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
    session_id UUID REFERENCES public.conversation_sessions(id) ON DELETE SET NULL,
    customer_name TEXT NOT NULL,
    phone_e164 TEXT NOT NULL,
    preferred_window TEXT,
    reason TEXT,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'cancelled')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_callback_requests_company ON public.callback_requests(company_id, status);

-- 6. Company Knowledge Base (Dense semantic vector store & tenant policies)
CREATE TABLE IF NOT EXISTS public.company_knowledge_base (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'faq',
    embedding JSONB, -- JSON array representation guaranteeing portable serialization
    is_published BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_knowledge_base_company ON public.company_knowledge_base(company_id, is_published);

-- ─── Automated Timestamp Maintenance ───────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.set_updated_at_ai()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_visitor_personas_updated_at ON public.visitor_personas;
CREATE TRIGGER trg_visitor_personas_updated_at
    BEFORE UPDATE ON public.visitor_personas
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at_ai();

DROP TRIGGER IF EXISTS trg_conv_sessions_updated_at ON public.conversation_sessions;
CREATE TRIGGER trg_conv_sessions_updated_at
    BEFORE UPDATE ON public.conversation_sessions
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at_ai();

DROP TRIGGER IF EXISTS trg_support_tickets_updated_at ON public.support_tickets;
CREATE TRIGGER trg_support_tickets_updated_at
    BEFORE UPDATE ON public.support_tickets
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at_ai();

DROP TRIGGER IF EXISTS trg_knowledge_base_updated_at ON public.company_knowledge_base;
CREATE TRIGGER trg_knowledge_base_updated_at
    BEFORE UPDATE ON public.company_knowledge_base
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at_ai();

-- ─── Automatic Session Turn Counter & Activity Tracking ────────────────────────

CREATE OR REPLACE FUNCTION public.track_conversation_message_activity()
RETURNS TRIGGER AS $$
BEGIN
    UPDATE public.conversation_sessions
    SET turn_count = turn_count + 1,
        last_message_at = NEW.created_at,
        unread_staff_messages = CASE
            WHEN NEW.role = 'user' THEN unread_staff_messages + 1
            ELSE unread_staff_messages
        END
    WHERE id = NEW.session_id;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_conv_messages_activity ON public.conversation_messages;
CREATE TRIGGER trg_conv_messages_activity
    AFTER INSERT ON public.conversation_messages
    FOR EACH ROW EXECUTE FUNCTION public.track_conversation_message_activity();

-- ─── Anonymous Customer Insert Helpers (Public Chat Admissions) ───────────────

CREATE OR REPLACE FUNCTION public.admit_public_chat_session(
    _company_id UUID,
    _fingerprint_hash TEXT,
    _channel TEXT DEFAULT 'web_chat'
)
RETURNS UUID AS $$
DECLARE
    _persona_id UUID;
    _session_id UUID;
BEGIN
    -- Upsert visitor persona
    INSERT INTO public.visitor_personas (company_id, fingerprint_hash)
    VALUES (_company_id, _fingerprint_hash)
    RETURNING id INTO _persona_id;

    -- Create conversation session
    INSERT INTO public.conversation_sessions (company_id, visitor_persona_id, channel, status, priority)
    VALUES (_company_id, _persona_id, _channel, 'active', 'medium')
    RETURNING id INTO _session_id;

    RETURN _session_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ─── Row Level Security (RLS) Policies ─────────────────────────────────────────

ALTER TABLE public.visitor_personas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversation_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversation_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.callback_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.company_knowledge_base ENABLE ROW LEVEL SECURITY;

-- 1. visitor_personas
DROP POLICY IF EXISTS "Super admins full access visitor personas" ON public.visitor_personas;
CREATE POLICY "Super admins full access visitor personas"
    ON public.visitor_personas FOR ALL
    USING (public.has_role(auth.uid(), 'super_admin'));

DROP POLICY IF EXISTS "Tenant members access own visitor personas" ON public.visitor_personas;
CREATE POLICY "Tenant members access own visitor personas"
    ON public.visitor_personas FOR ALL
    USING (
        company_id IN (
            SELECT company_id FROM public.company_members WHERE user_id = auth.uid()
        )
    );

-- 2. conversation_sessions
DROP POLICY IF EXISTS "Super admins full access conversation sessions" ON public.conversation_sessions;
CREATE POLICY "Super admins full access conversation sessions"
    ON public.conversation_sessions FOR ALL
    USING (public.has_role(auth.uid(), 'super_admin'));

DROP POLICY IF EXISTS "Tenant members access own conversation sessions" ON public.conversation_sessions;
CREATE POLICY "Tenant members access own conversation sessions"
    ON public.conversation_sessions FOR ALL
    USING (
        company_id IN (
            SELECT company_id FROM public.company_members WHERE user_id = auth.uid()
        )
    );

DROP POLICY IF EXISTS "Public insert conversation sessions" ON public.conversation_sessions;
CREATE POLICY "Public insert conversation sessions"
    ON public.conversation_sessions FOR INSERT
    WITH CHECK (true);

-- 3. conversation_messages
DROP POLICY IF EXISTS "Super admins full access conversation messages" ON public.conversation_messages;
CREATE POLICY "Super admins full access conversation messages"
    ON public.conversation_messages FOR ALL
    USING (public.has_role(auth.uid(), 'super_admin'));

DROP POLICY IF EXISTS "Tenant members access own conversation messages" ON public.conversation_messages;
CREATE POLICY "Tenant members access own conversation messages"
    ON public.conversation_messages FOR ALL
    USING (
        company_id IN (
            SELECT company_id FROM public.company_members WHERE user_id = auth.uid()
        )
    );

DROP POLICY IF EXISTS "Public insert conversation messages" ON public.conversation_messages;
CREATE POLICY "Public insert conversation messages"
    ON public.conversation_messages FOR INSERT
    WITH CHECK (role IN ('user'));

-- 4. support_tickets
DROP POLICY IF EXISTS "Super admins full access support tickets" ON public.support_tickets;
CREATE POLICY "Super admins full access support tickets"
    ON public.support_tickets FOR ALL
    USING (public.has_role(auth.uid(), 'super_admin'));

DROP POLICY IF EXISTS "Tenant members access own support tickets" ON public.support_tickets;
-- See the collision note at the support_tickets index above: this policy
-- needs company_id, which the platform-shaped table lacks.
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'support_tickets' AND column_name = 'company_id') THEN
    EXECUTE $q$CREATE POLICY "Tenant members access own support tickets" ON public.support_tickets FOR ALL USING (company_id IN (SELECT company_id FROM public.company_members WHERE user_id = auth.uid()))$q$;
  END IF;
END $$;

DROP POLICY IF EXISTS "Public insert support tickets" ON public.support_tickets;
CREATE POLICY "Public insert support tickets"
    ON public.support_tickets FOR INSERT
    WITH CHECK (true);

-- 5. callback_requests
DROP POLICY IF EXISTS "Super admins full access callback requests" ON public.callback_requests;
CREATE POLICY "Super admins full access callback requests"
    ON public.callback_requests FOR ALL
    USING (public.has_role(auth.uid(), 'super_admin'));

DROP POLICY IF EXISTS "Tenant members access own callback requests" ON public.callback_requests;
CREATE POLICY "Tenant members access own callback requests"
    ON public.callback_requests FOR ALL
    USING (
        company_id IN (
            SELECT company_id FROM public.company_members WHERE user_id = auth.uid()
        )
    );

DROP POLICY IF EXISTS "Public insert callback requests" ON public.callback_requests;
CREATE POLICY "Public insert callback requests"
    ON public.callback_requests FOR INSERT
    WITH CHECK (true);

-- 6. company_knowledge_base
DROP POLICY IF EXISTS "Super admins full access company knowledge base" ON public.company_knowledge_base;
CREATE POLICY "Super admins full access company knowledge base"
    ON public.company_knowledge_base FOR ALL
    USING (public.has_role(auth.uid(), 'super_admin'));

DROP POLICY IF EXISTS "Tenant members access own company knowledge base" ON public.company_knowledge_base;
CREATE POLICY "Tenant members access own company knowledge base"
    ON public.company_knowledge_base FOR ALL
    USING (
        company_id IN (
            SELECT company_id FROM public.company_members WHERE user_id = auth.uid()
        )
    );

DROP POLICY IF EXISTS "Public read published company knowledge base" ON public.company_knowledge_base;
CREATE POLICY "Public read published company knowledge base"
    ON public.company_knowledge_base FOR SELECT
    USING (is_published = true);

-- Realtime replication
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.conversation_sessions;
        ALTER PUBLICATION supabase_realtime ADD TABLE public.conversation_messages;
    END IF;
END $$;
