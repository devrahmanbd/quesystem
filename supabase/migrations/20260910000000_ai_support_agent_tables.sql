-- =============================================================================
-- Phase 5: Autonomous Support Agent & Action Engine Schema
-- Track 2: Nemotron Stack, Telemetry Harvesting, ML Immortality & Moderation Invariants
-- =============================================================================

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
CREATE TABLE IF NOT EXISTS public.support_tickets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
    session_id UUID REFERENCES public.conversation_sessions(id) ON DELETE SET NULL,
    ticket_number TEXT NOT NULL UNIQUE,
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

CREATE INDEX IF NOT EXISTS idx_support_tickets_company ON public.support_tickets(company_id, status);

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
    embedding JSONB, -- Stored as JSON array or pgvector for zero-friction portability
    is_published BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_knowledge_base_company ON public.company_knowledge_base(company_id, is_published);

-- ─── Row Level Security (RLS) Policies ─────────────────────────────────────────

ALTER TABLE public.visitor_personas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversation_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversation_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.callback_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.company_knowledge_base ENABLE ROW LEVEL SECURITY;

-- Helper macro: company member access or super_admin access
-- 1. visitor_personas
CREATE POLICY "Super admins full access visitor personas"
    ON public.visitor_personas FOR ALL
    USING (public.has_role(auth.uid(), 'super_admin'));

CREATE POLICY "Tenant members access own visitor personas"
    ON public.visitor_personas FOR ALL
    USING (
        company_id IN (
            SELECT company_id FROM public.company_members WHERE user_id = auth.uid()
        )
    );

-- 2. conversation_sessions
CREATE POLICY "Super admins full access conversation sessions"
    ON public.conversation_sessions FOR ALL
    USING (public.has_role(auth.uid(), 'super_admin'));

CREATE POLICY "Tenant members access own conversation sessions"
    ON public.conversation_sessions FOR ALL
    USING (
        company_id IN (
            SELECT company_id FROM public.company_members WHERE user_id = auth.uid()
        )
    );

-- 3. conversation_messages
CREATE POLICY "Super admins full access conversation messages"
    ON public.conversation_messages FOR ALL
    USING (public.has_role(auth.uid(), 'super_admin'));

CREATE POLICY "Tenant members access own conversation messages"
    ON public.conversation_messages FOR ALL
    USING (
        company_id IN (
            SELECT company_id FROM public.company_members WHERE user_id = auth.uid()
        )
    );

-- 4. support_tickets
CREATE POLICY "Super admins full access support tickets"
    ON public.support_tickets FOR ALL
    USING (public.has_role(auth.uid(), 'super_admin'));

CREATE POLICY "Tenant members access own support tickets"
    ON public.support_tickets FOR ALL
    USING (
        company_id IN (
            SELECT company_id FROM public.company_members WHERE user_id = auth.uid()
        )
    );

-- 5. callback_requests
CREATE POLICY "Super admins full access callback requests"
    ON public.callback_requests FOR ALL
    USING (public.has_role(auth.uid(), 'super_admin'));

CREATE POLICY "Tenant members access own callback requests"
    ON public.callback_requests FOR ALL
    USING (
        company_id IN (
            SELECT company_id FROM public.company_members WHERE user_id = auth.uid()
        )
    );

-- 6. company_knowledge_base
CREATE POLICY "Super admins full access company knowledge base"
    ON public.company_knowledge_base FOR ALL
    USING (public.has_role(auth.uid(), 'super_admin'));

CREATE POLICY "Tenant members access own company knowledge base"
    ON public.company_knowledge_base FOR ALL
    USING (
        company_id IN (
            SELECT company_id FROM public.company_members WHERE user_id = auth.uid()
        )
    );

CREATE POLICY "Public read published company knowledge base"
    ON public.company_knowledge_base FOR SELECT
    USING (is_published = true);

-- Enable Realtime replication on conversation sessions and messages for instant operator takeover
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.conversation_sessions;
        ALTER PUBLICATION supabase_realtime ADD TABLE public.conversation_messages;
    END IF;
END $$;
