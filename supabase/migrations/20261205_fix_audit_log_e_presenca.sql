-- Corrige a incompatibilidade entre o esquema que está na base ao vivo
-- e as funções/triggers atuais (audit_log sem home_id/details e
-- presence_sensors sem person_name).
--
-- Executa este ficheiro no SQL Editor do Supabase
-- (projeto ovyniziwplckiqkzkypm) para repor os convites, a auditoria e
-- o registo de presença com nome.

ALTER TABLE public.audit_log
  ADD COLUMN IF NOT EXISTS home_id uuid REFERENCES public.homes(id) ON DELETE CASCADE;

ALTER TABLE public.audit_log
  ADD COLUMN IF NOT EXISTS details jsonb;

ALTER TABLE public.presence_sensors
  ADD COLUMN IF NOT EXISTS person_name text;

GRANT SELECT ON public.audit_log TO authenticated;
GRANT UPDATE (occupied, source, person_name) ON public.presence_sensors TO authenticated;

-- Garante que o PostgREST recarrega o esquema imediatamente.
NOTIFY pgrst, 'reload schema';
