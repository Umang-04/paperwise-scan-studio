CREATE TABLE public.ai_service_state (id integer PRIMARY KEY DEFAULT 1 CHECK(id=1), blocked_message text NOT NULL, blocked_kind text NOT NULL, updated_at timestamptz NOT NULL DEFAULT now());
GRANT ALL ON public.ai_service_state TO service_role;
ALTER TABLE public.ai_service_state ENABLE ROW LEVEL SECURITY;