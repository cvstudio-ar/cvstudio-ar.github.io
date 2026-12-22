CREATE TABLE public.cvstudio_season_campaign (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  decoration_enabled boolean NOT NULL DEFAULT false,
  snow_enabled boolean NOT NULL DEFAULT false,
  offer_enabled boolean NOT NULL DEFAULT false,
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 90),
  price integer NOT NULL CHECK (price BETWEEN 1 AND 999999999),
  description text NOT NULL CHECK (char_length(btrim(description)) BETWEEN 1 AND 220),
  starts_on date,
  ends_on date,
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  CHECK (starts_on IS NULL OR ends_on IS NULL OR starts_on <= ends_on)
);

ALTER TABLE public.cvstudio_season_campaign ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.cvstudio_season_campaign FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.cvstudio_season_campaign TO anon, authenticated;
GRANT UPDATE (decoration_enabled, snow_enabled, offer_enabled, title, price, description, starts_on, ends_on)
  ON TABLE public.cvstudio_season_campaign TO authenticated;

CREATE POLICY "Lectura pública de la campaña institucional"
  ON public.cvstudio_season_campaign FOR SELECT TO anon, authenticated USING (true);

CREATE POLICY "Dirección edita la campaña institucional"
  ON public.cvstudio_season_campaign FOR UPDATE TO authenticated
  USING ((SELECT public.cvstudio_brand_access()))
  WITH CHECK ((SELECT public.cvstudio_brand_access()));

CREATE FUNCTION public.cvstudio_season_campaign_touch()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  NEW.updated_at := clock_timestamp();
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.cvstudio_season_campaign_touch() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER cvstudio_season_campaign_touch BEFORE UPDATE ON public.cvstudio_season_campaign
FOR EACH ROW EXECUTE FUNCTION public.cvstudio_season_campaign_touch();

INSERT INTO public.cvstudio_season_campaign
  (decoration_enabled, snow_enabled, offer_enabled, title, price, description)
VALUES
  (true, true, true, 'Web personalizada por', 55000, 'Pago único · Sin cuotas mensuales · Hosting incluido.');
