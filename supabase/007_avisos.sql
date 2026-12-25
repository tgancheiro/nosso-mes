-- Avisos no celular (notificações): contas que vencem no dia seguinte.

-- Um registro por aparelho que aceitou receber avisos.
create table if not exists public.avisos_push (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  horario time not null default '18:00',
  fuso text not null default 'America/Sao_Paulo',
  ultimo_envio date,
  criado_em timestamptz not null default now()
);
alter table public.avisos_push enable row level security;
drop policy if exists proprio on public.avisos_push;
create policy proprio on public.avisos_push for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on public.avisos_push to authenticated;
grant all on public.avisos_push to service_role;

-- Chaves de envio, criadas pelo programa de avisos. Sem política: o app não consegue ler.
create table if not exists public.push_chaves (
  id integer primary key default 1 check (id = 1),
  publica text not null,
  privada jsonb not null,
  criado_em timestamptz not null default now()
);
alter table public.push_chaves enable row level security;
revoke all on public.push_chaves from anon, authenticated;
grant all on public.push_chaves to service_role;

-- Agenda: a cada 10 minutos o banco chama o programa de avisos, que envia para quem está no horário.
create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

do $$
begin
  if exists (select 1 from cron.job where jobname = 'nosso-mes-avisos') then
    perform cron.unschedule('nosso-mes-avisos');
  end if;
end $$;

select cron.schedule(
  'nosso-mes-avisos',
  '*/10 * * * *',
  $$select net.http_post(
      url := 'https://yjqhdczrgsvecbdaoars.supabase.co/functions/v1/avisos',
      -- A chave abaixo é a pública do projeto (a mesma que fica dentro do app).
      headers := '{"Content-Type": "application/json", "apikey": "sb_publishable_YFCOkSDOv5daugfguex6Iw_8izDqm3h", "Authorization": "Bearer sb_publishable_YFCOkSDOv5daugfguex6Iw_8izDqm3h"}'::jsonb,
      body := '{}'::jsonb
    )$$
);
