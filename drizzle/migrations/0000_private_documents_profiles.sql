CREATE TABLE public.profiles (
 id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
 full_name text NOT NULL DEFAULT '', avatar_url text,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.profiles TO authenticated;
GRANT UPDATE (full_name, avatar_url) ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY profiles_read_own ON public.profiles FOR SELECT TO authenticated USING (id = auth.uid());
CREATE POLICY profiles_update_own ON public.profiles FOR UPDATE TO authenticated USING (id = auth.uid()) WITH CHECK (id = auth.uid());
CREATE FUNCTION public.create_pdfcreature_profile() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$ BEGIN INSERT INTO public.profiles(id, full_name) VALUES(NEW.id, COALESCE(NEW.raw_user_meta_data->>'full_name','')); RETURN NEW; END; $$;
CREATE TRIGGER pdfcreature_profile_signup AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.create_pdfcreature_profile();
INSERT INTO public.profiles(id, full_name) SELECT id, COALESCE(raw_user_meta_data->>'full_name','') FROM auth.users ON CONFLICT DO NOTHING;
CREATE FUNCTION public.touch_pdfcreature_updated_at() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$ BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;
CREATE TRIGGER profiles_touch BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.touch_pdfcreature_updated_at();
CREATE TABLE public.documents (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL DEFAULT auth.uid(),
 name text NOT NULL CHECK (length(name) BETWEEN 1 AND 200), original_filename text NOT NULL,
 storage_path text NOT NULL UNIQUE, mime_type text NOT NULL DEFAULT 'application/pdf' CHECK (mime_type = 'application/pdf'),
 size_bytes bigint NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 26214400), page_count integer NOT NULL CHECK (page_count > 0),
 source text NOT NULL CHECK (source IN ('scan','image_import','PDF_upload')),
 content_hash text NOT NULL, local_id text NOT NULL,
 processing_status text NOT NULL DEFAULT 'ready' CHECK(processing_status IN ('ready','deleting')),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(user_id, content_hash)
);
GRANT SELECT, INSERT, DELETE ON public.documents TO authenticated;
GRANT UPDATE (name, processing_status) ON public.documents TO authenticated;
GRANT ALL ON public.documents TO service_role;
ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;
CREATE POLICY documents_read_own ON public.documents FOR SELECT TO authenticated USING(user_id = auth.uid());
CREATE POLICY documents_insert_own ON public.documents FOR INSERT TO authenticated WITH CHECK(user_id = auth.uid() AND storage_path = user_id::text || '/' || id::text || '/document.pdf');
CREATE POLICY documents_update_own ON public.documents FOR UPDATE TO authenticated USING(user_id = auth.uid()) WITH CHECK(user_id = auth.uid());
CREATE POLICY documents_delete_own ON public.documents FOR DELETE TO authenticated USING(user_id = auth.uid());
CREATE INDEX documents_owner_date ON public.documents(user_id, created_at DESC);
CREATE TRIGGER documents_touch BEFORE UPDATE ON public.documents FOR EACH ROW EXECUTE FUNCTION public.touch_pdfcreature_updated_at();
CREATE POLICY pdfcreature_storage_select ON storage.objects FOR SELECT TO authenticated USING(bucket_id='pdfcreature-documents' AND (storage.foldername(name))[1]=auth.uid()::text);
CREATE POLICY pdfcreature_storage_insert ON storage.objects FOR INSERT TO authenticated WITH CHECK(bucket_id='pdfcreature-documents' AND (storage.foldername(name))[1]=auth.uid()::text AND lower(storage.extension(name))='pdf');
CREATE POLICY pdfcreature_storage_update ON storage.objects FOR UPDATE TO authenticated USING(bucket_id='pdfcreature-documents' AND (storage.foldername(name))[1]=auth.uid()::text) WITH CHECK(bucket_id='pdfcreature-documents' AND (storage.foldername(name))[1]=auth.uid()::text AND lower(storage.extension(name))='pdf');
CREATE POLICY pdfcreature_storage_delete ON storage.objects FOR DELETE TO authenticated USING(bucket_id='pdfcreature-documents' AND (storage.foldername(name))[1]=auth.uid()::text);
CREATE TABLE public.ai_usage (
 user_id uuid PRIMARY KEY, window_start timestamptz NOT NULL DEFAULT now(), request_count integer NOT NULL DEFAULT 0
);
GRANT ALL ON public.ai_usage TO service_role;
ALTER TABLE public.ai_usage ENABLE ROW LEVEL SECURITY;
CREATE FUNCTION public.consume_pdfcreature_ai_request() RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE allowed boolean;
BEGIN
 IF auth.uid() IS NULL THEN RETURN false; END IF;
 INSERT INTO public.ai_usage(user_id, window_start, request_count) VALUES(auth.uid(),now(),1)
 ON CONFLICT(user_id) DO UPDATE SET window_start=CASE WHEN ai_usage.window_start < now()-interval '1 hour' THEN now() ELSE ai_usage.window_start END,
 request_count=CASE WHEN ai_usage.window_start < now()-interval '1 hour' THEN 1 ELSE ai_usage.request_count+1 END
 WHERE ai_usage.window_start < now()-interval '1 hour' OR ai_usage.request_count < 20 RETURNING true INTO allowed;
 RETURN COALESCE(allowed,false);
END; $$;
REVOKE ALL ON FUNCTION public.consume_pdfcreature_ai_request() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.consume_pdfcreature_ai_request() TO authenticated;