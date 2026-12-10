-- SMS alerts for presence detection (Twilio via Vercel webhook)
-- Apply this in Supabase SQL Editor.

create table if not exists public.presence_sms_notifications (
  home_id uuid not null references public.homes(id) on delete cascade,
  room text not null,
  movement_active boolean not null default false,
  last_notified_at timestamptz,
  last_movement_ended_at timestamptz,
  last_message_sid text,
  last_error text,
  updated_at timestamptz not null default now(),
  primary key (home_id, room)
);

alter table public.presence_sms_notifications enable row level security;

-- No direct client access; only service_role (used by backend/webhook) should read/write.
revoke all on public.presence_sms_notifications from anon, authenticated;
grant all on public.presence_sms_notifications to service_role;

-- Optional: keep updated_at fresh
create or replace function public.touch_presence_sms_notifications()
returns trigger language plpgsql as 
begin
  new.updated_at = now();
  return new;
end;
;

drop trigger if exists trg_touch_presence_sms_notifications on public.presence_sms_notifications;
create trigger trg_touch_presence_sms_notifications
before update on public.presence_sms_notifications
for each row execute function public.touch_presence_sms_notifications();

-- Seed rows for existing sensors (safe to re-run)
insert into public.presence_sms_notifications (home_id, room, movement_active)
select home_id, room, false
from public.presence_sensors
on conflict (home_id, room) do nothing;
