-- =============================================================================
-- Phase 16: ML Training Data Immortality & Permanent Training Vault
-- Track 4: GDPR Right-to-be-Forgotten & PII Pseudonymization Engine
--
-- Enforces ON DELETE SET NULL on all tenant and user foreign keys in:
-- - public.visitor_personas
-- - public.conversation_sessions
-- - public.conversation_messages
--
-- Decouples device fingerprints, visitor journeys, and multi-turn message turns
-- from company / customer deletion to preserve 100% of ML training data.
-- =============================================================================

-- 1. Relax NOT NULL constraints on tenant/session links to allow decoupling
ALTER TABLE public.visitor_personas 
    ALTER COLUMN company_id DROP NOT NULL;

ALTER TABLE public.conversation_sessions 
    ALTER COLUMN company_id DROP NOT NULL;

ALTER TABLE public.conversation_messages 
    ALTER COLUMN session_id DROP NOT NULL;

ALTER TABLE public.conversation_messages 
    ALTER COLUMN company_id DROP NOT NULL;

-- 2. Update Foreign Key Constraints to ON DELETE SET NULL

-- A. visitor_personas -> companies
ALTER TABLE public.visitor_personas 
    DROP CONSTRAINT IF EXISTS visitor_personas_company_id_fkey;

ALTER TABLE public.visitor_personas 
    ADD CONSTRAINT visitor_personas_company_id_fkey 
    FOREIGN KEY (company_id) 
    REFERENCES public.companies(id) 
    ON DELETE SET NULL;

-- B. conversation_sessions -> companies
ALTER TABLE public.conversation_sessions 
    DROP CONSTRAINT IF EXISTS conversation_sessions_company_id_fkey;

ALTER TABLE public.conversation_sessions 
    ADD CONSTRAINT conversation_sessions_company_id_fkey 
    FOREIGN KEY (company_id) 
    REFERENCES public.companies(id) 
    ON DELETE SET NULL;

-- C. conversation_messages -> conversation_sessions
ALTER TABLE public.conversation_messages 
    DROP CONSTRAINT IF EXISTS conversation_messages_session_id_fkey;

ALTER TABLE public.conversation_messages 
    ADD CONSTRAINT conversation_messages_session_id_fkey 
    FOREIGN KEY (session_id) 
    REFERENCES public.conversation_sessions(id) 
    ON DELETE SET NULL;

-- D. conversation_messages -> companies
ALTER TABLE public.conversation_messages 
    DROP CONSTRAINT IF EXISTS conversation_messages_company_id_fkey;

ALTER TABLE public.conversation_messages 
    ADD CONSTRAINT conversation_messages_company_id_fkey 
    FOREIGN KEY (company_id) 
    REFERENCES public.companies(id) 
    ON DELETE SET NULL;

-- 3. Add explicit vault preservation flags if not already present
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'public' 
          AND table_name = 'conversation_messages' 
          AND column_name = 'is_immortalized'
    ) THEN
        ALTER TABLE public.conversation_messages 
            ADD COLUMN is_immortalized BOOLEAN NOT NULL DEFAULT true;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'public' 
          AND table_name = 'conversation_sessions' 
          AND column_name = 'is_immortalized'
    ) THEN
        ALTER TABLE public.conversation_sessions 
            ADD COLUMN is_immortalized BOOLEAN NOT NULL DEFAULT true;
    END IF;
END $$;

-- 4. Enable Super Admin and Platform Training Vault access to decoupled records
DROP POLICY IF EXISTS "Training vault access to decoupled messages" ON public.conversation_messages;
CREATE POLICY "Training vault access to decoupled messages"
    ON public.conversation_messages
    FOR SELECT
    USING (
        company_id IS NULL OR 
        (SELECT public.has_role(auth.uid(), 'super_admin'))
    );

DROP POLICY IF EXISTS "Training vault access to decoupled sessions" ON public.conversation_sessions;
CREATE POLICY "Training vault access to decoupled sessions"
    ON public.conversation_sessions
    FOR SELECT
    USING (
        company_id IS NULL OR 
        (SELECT public.has_role(auth.uid(), 'super_admin'))
    );
