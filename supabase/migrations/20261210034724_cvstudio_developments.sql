CREATE TABLE public.cvstudio_developments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND length(slug) <= 70),
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 150),
  logo_url text NOT NULL DEFAULT '',
  public_url text NOT NULL DEFAULT '',
  admin_url text NOT NULL DEFAULT '',
  commercial_status text NOT NULL DEFAULT 'desarrollo' CHECK (commercial_status IN ('demo','desarrollo','contratado','independiente')),
  publish_status text NOT NULL DEFAULT 'pendiente' CHECK (publish_status IN ('pendiente','publicado','retirado')),
  repository text NOT NULL DEFAULT '',
  hosting text NOT NULL DEFAULT '',
  database_name text NOT NULL DEFAULT '',
  storage_name text NOT NULL DEFAULT '',
  ownership text NOT NULL DEFAULT '',
  published_version text NOT NULL DEFAULT '',
  deployment_history text NOT NULL DEFAULT '',
  backups text NOT NULL DEFAULT '',
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  archived_at timestamptz,
  CONSTRAINT cvstudio_development_metadata_size CHECK (
    length(logo_url) + length(public_url) + length(admin_url) + length(repository) +
    length(hosting) + length(database_name) + length(storage_name) + length(ownership) +
    length(published_version) + length(deployment_history) + length(backups) + length(notes) <= 20000
  )
);

ALTER TABLE public.cvstudio_developments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.cvstudio_developments FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.cvstudio_developments TO authenticated;

CREATE POLICY "Dirección lee desarrollos" ON public.cvstudio_developments FOR SELECT TO authenticated
USING ((SELECT public.cvstudio_brand_access()));
CREATE POLICY "Dirección registra desarrollos" ON public.cvstudio_developments FOR INSERT TO authenticated
WITH CHECK ((SELECT public.cvstudio_brand_access()));
CREATE POLICY "Dirección actualiza desarrollos" ON public.cvstudio_developments FOR UPDATE TO authenticated
USING ((SELECT public.cvstudio_brand_access())) WITH CHECK ((SELECT public.cvstudio_brand_access()));

CREATE FUNCTION public.cvstudio_development_touch() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  NEW.created_at := OLD.created_at;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.cvstudio_development_touch() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER cvstudio_development_touch BEFORE UPDATE ON public.cvstudio_developments
FOR EACH ROW EXECUTE FUNCTION public.cvstudio_development_touch();

INSERT INTO public.cvstudio_developments(slug,name,logo_url,public_url,admin_url,commercial_status,publish_status,repository,hosting,database_name,storage_name,ownership,published_version,deployment_history,notes)
VALUES ('underground-radio','UR Underground Radio','https://cvstudio.com.ar/demos/underground-radio/assets/logo.svg','https://cvstudio.com.ar/demos/underground-radio/','https://cvstudio.com.ar/demos/underground-radio/admin/','demo','publicado','https://github.com/cvstudio-ar/cvstudio-ar.github.io','Cloudflare · cvstudio-demos','Estado de demo cifrado por navegador','Workers Static Assets e IndexedDB para cargas de prueba','CVStudio Argentina','96bf309','https://github.com/cvstudio-ar/cvstudio-ar.github.io/actions/workflows/cloudflare-demos.yml','La transmisión definitiva queda a cargo del proveedor de la radio.');
