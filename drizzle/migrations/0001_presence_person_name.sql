ALTER TABLE public.presence_sensors ADD COLUMN IF NOT EXISTS person_name text;
GRANT UPDATE (occupied, source, person_name) ON public.presence_sensors TO authenticated;
CREATE OR REPLACE FUNCTION public.trg_presence_audit()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _label text;
BEGIN
  NEW.updated_at := now();
  IF OLD.occupied IS DISTINCT FROM NEW.occupied OR OLD.person_name IS DISTINCT FROM NEW.person_name THEN
    IF NEW.occupied THEN
      _label := NEW.room || ': presença detetada';
      IF NEW.person_name IS NOT NULL AND btrim(NEW.person_name) <> '' THEN
        _label := _label || ' (' || NEW.person_name || ')';
      END IF;
    ELSE
      _label := NEW.room || ': presença vazia';
    END IF;
    PERFORM public.record_audit(NEW.home_id, _label, NULL);
  END IF;
  RETURN NEW;
END $$;
NOTIFY pgrst, 'reload schema';