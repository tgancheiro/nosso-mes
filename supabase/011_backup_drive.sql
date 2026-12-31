-- Backup automático no Google Drive e restauração.

-- Uma linha por casa que ligou o backup. Guarda a autorização do Google (refresh_token).
-- Sem política: o app não lê nem altera esta tabela; só o programa de backup.
create table if not exists public.backup_drive (
  casa_id uuid primary key references public.casas on delete cascade,
  refresh_token text not null,
  conta text,
  pasta_id text,
  conectado_por uuid references auth.users on delete set null,
  conectado_em timestamptz not null default now(),
  verificado_em timestamptz,
  ultimo_backup timestamptz,
  ultima_marca text,
  ultimo_erro text
);
alter table public.backup_drive enable row level security;
revoke all on public.backup_drive from anon, authenticated;
grant all on public.backup_drive to service_role;

-- Pedido de autorização em andamento (vale por 15 minutos). Também fechado para o app.
create table if not exists public.backup_pedidos (
  estado text primary key,
  casa_id uuid not null references public.casas on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  criado_em timestamptz not null default now()
);
alter table public.backup_pedidos enable row level security;
revoke all on public.backup_pedidos from anon, authenticated;
grant all on public.backup_pedidos to service_role;

-- O programa de backup só lê os dados (as cinco primeiras tabelas já tinham sido liberadas para os avisos).
grant select on public.casas, public.membros, public.pessoas, public.categorias, public.lancamentos,
  public.pagamentos, public.caixinhas, public.aportes, public.saldos to service_role;

-- Restaura um backup na casa de quem chamou: apaga os dados atuais da casa e grava os do arquivo.
-- Roda com as permissões da própria pessoa (as regras de segurança continuam valendo) e é tudo ou nada:
-- se qualquer linha falhar, nada é alterado.
create or replace function public.restaurar_backup(p_copia jsonb) returns json
language plpgsql set search_path = ''
as $$
declare
  v_casa uuid := public.minha_casa();
  t jsonb := p_copia -> 'tabelas';
  n_l integer;
  n_p integer;
begin
  if v_casa is null then
    raise exception 'Você não participa de nenhuma casa.';
  end if;
  if t is null or jsonb_typeof(t -> 'lancamentos') <> 'array' or jsonb_typeof(t -> 'pagamentos') <> 'array'
     or jsonb_typeof(t -> 'pessoas') <> 'array' or jsonb_typeof(t -> 'categorias') <> 'array' then
    raise exception 'Este arquivo não é um backup válido do Nosso Mês.';
  end if;

  delete from public.aportes where casa_id = v_casa;
  delete from public.pagamentos where casa_id = v_casa;
  delete from public.lancamentos where casa_id = v_casa;
  delete from public.caixinhas where casa_id = v_casa;
  delete from public.saldos where casa_id = v_casa;
  delete from public.categorias where casa_id = v_casa;
  delete from public.pessoas where casa_id = v_casa;

  insert into public.pessoas (id, casa_id, nome, criado_em)
  select x.id, v_casa, x.nome, coalesce(x.criado_em, now())
  from jsonb_to_recordset(t -> 'pessoas') as x(id uuid, nome text, criado_em timestamptz);

  insert into public.categorias (id, casa_id, nome, tipo, palavras, criado_em)
  select x.id, v_casa, x.nome, x.tipo, coalesce(x.palavras, '{}'), coalesce(x.criado_em, now())
  from jsonb_to_recordset(t -> 'categorias') as x(id uuid, nome text, tipo text, palavras text[], criado_em timestamptz);

  insert into public.lancamentos (id, casa_id, tipo, descricao, pessoa_id, categoria_id, valor, data, vencimento,
    observacao, criado_por, criado_em, repeticao, serie, parcela, total_parcelas)
  select x.id, v_casa, x.tipo, coalesce(x.descricao, ''), x.pessoa_id, x.categoria_id, x.valor, x.data, x.vencimento,
    coalesce(x.observacao, ''),
    (select m.user_id from public.membros m where m.casa_id = v_casa and m.user_id = x.criado_por),
    coalesce(x.criado_em, now()), x.repeticao, x.serie, x.parcela, x.total_parcelas
  from jsonb_to_recordset(t -> 'lancamentos') as x(id uuid, tipo text, descricao text, pessoa_id uuid, categoria_id uuid,
    valor numeric, data date, vencimento date, observacao text, criado_por uuid, criado_em timestamptz,
    repeticao text, serie uuid, parcela integer, total_parcelas integer);
  get diagnostics n_l = row_count;

  insert into public.pagamentos (id, casa_id, lancamento_id, valor, data, observacao, criado_por, criado_em)
  select x.id, v_casa, x.lancamento_id, x.valor, x.data, coalesce(x.observacao, ''),
    (select m.user_id from public.membros m where m.casa_id = v_casa and m.user_id = x.criado_por),
    coalesce(x.criado_em, now())
  from jsonb_to_recordset(t -> 'pagamentos') as x(id uuid, lancamento_id uuid, valor numeric, data date,
    observacao text, criado_por uuid, criado_em timestamptz);
  get diagnostics n_p = row_count;

  insert into public.caixinhas (id, casa_id, nome, tipo, meta_total, meta_mensal, saldo_devedor_inicial, arquivada,
    criado_em, concluida_em)
  select x.id, v_casa, x.nome, x.tipo, x.meta_total, x.meta_mensal, x.saldo_devedor_inicial, coalesce(x.arquivada, false),
    coalesce(x.criado_em, now()), x.concluida_em
  from jsonb_to_recordset(coalesce(t -> 'caixinhas', '[]'::jsonb)) as x(id uuid, nome text, tipo text, meta_total numeric,
    meta_mensal numeric, saldo_devedor_inicial numeric, arquivada boolean, criado_em timestamptz, concluida_em date);

  insert into public.aportes (id, casa_id, caixinha_id, valor, data, observacao, criado_por, criado_em)
  select x.id, v_casa, x.caixinha_id, x.valor, x.data, coalesce(x.observacao, ''),
    (select m.user_id from public.membros m where m.casa_id = v_casa and m.user_id = x.criado_por),
    coalesce(x.criado_em, now())
  from jsonb_to_recordset(coalesce(t -> 'aportes', '[]'::jsonb)) as x(id uuid, caixinha_id uuid, valor numeric, data date,
    observacao text, criado_por uuid, criado_em timestamptz);

  insert into public.saldos (id, casa_id, valor, data, observacao, criado_em)
  select x.id, v_casa, x.valor, x.data, coalesce(x.observacao, ''), coalesce(x.criado_em, now())
  from jsonb_to_recordset(coalesce(t -> 'saldos', '[]'::jsonb)) as x(id uuid, valor numeric, data date, observacao text,
    criado_em timestamptz);

  return json_build_object('lancamentos', n_l, 'pagamentos', n_p);
end $$;

revoke all on function public.restaurar_backup(jsonb) from public, anon;
grant execute on function public.restaurar_backup(jsonb) to authenticated;

-- Agenda: de hora em hora o banco chama o programa de backup, que só grava no Drive se algo mudou.
do $$
begin
  if exists (select 1 from cron.job where jobname = 'nosso-mes-backup') then
    perform cron.unschedule('nosso-mes-backup');
  end if;
end $$;

select cron.schedule(
  'nosso-mes-backup',
  '7 * * * *',
  $$select net.http_post(
      url := 'https://yjqhdczrgsvecbdaoars.supabase.co/functions/v1/backup',
      -- A chave abaixo é a pública do projeto (a mesma que fica dentro do app).
      headers := '{"Content-Type": "application/json", "apikey": "sb_publishable_YFCOkSDOv5daugfguex6Iw_8izDqm3h", "Authorization": "Bearer sb_publishable_YFCOkSDOv5daugfguex6Iw_8izDqm3h"}'::jsonb,
      body := '{}'::jsonb
    )$$
);
