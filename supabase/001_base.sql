-- Nosso Mês: estrutura inicial do banco.
-- Cada casa só enxerga os próprios dados (RLS em todas as tabelas).

-- ---------- Casa e membros ----------

create table public.casas (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  codigo_convite text not null unique
    default upper(substr(md5(gen_random_uuid()::text), 1, 8)),
  criada_em timestamptz not null default now()
);

create table public.membros (
  casa_id uuid not null references public.casas on delete cascade,
  user_id uuid not null unique references auth.users on delete cascade,
  nome text not null,
  entrou_em timestamptz not null default now(),
  primary key (casa_id, user_id)
);

-- Casa do usuário logado. Usada pelas regras de segurança.
create function public.minha_casa() returns uuid
language sql stable security definer set search_path = ''
as $$
  select casa_id from public.membros where user_id = (select auth.uid()) limit 1
$$;

-- ---------- Cadastros ----------

create table public.pessoas (
  id uuid primary key default gen_random_uuid(),
  casa_id uuid not null default public.minha_casa() references public.casas on delete cascade,
  nome text not null,
  criado_em timestamptz not null default now()
);
create unique index pessoas_nome_unico on public.pessoas (casa_id, lower(nome));

create table public.categorias (
  id uuid primary key default gen_random_uuid(),
  casa_id uuid not null default public.minha_casa() references public.casas on delete cascade,
  nome text not null,
  tipo text not null check (tipo in ('entrada', 'saida')),
  palavras text[] not null default '{}',
  criado_em timestamptz not null default now()
);
create unique index categorias_nome_unico on public.categorias (casa_id, tipo, lower(nome));

-- ---------- Lançamentos e pagamentos ----------

create table public.lancamentos (
  id uuid primary key default gen_random_uuid(),
  casa_id uuid not null default public.minha_casa() references public.casas on delete cascade,
  tipo text not null check (tipo in ('entrada', 'saida')),
  descricao text not null default '',
  pessoa_id uuid references public.pessoas on delete set null,
  categoria_id uuid references public.categorias on delete set null,
  valor numeric(12,2) not null check (valor > 0),
  data date not null default current_date,
  vencimento date,
  observacao text not null default '',
  criado_por uuid default auth.uid() references auth.users on delete set null,
  criado_em timestamptz not null default now()
);
create index lancamentos_casa_data on public.lancamentos (casa_id, data);
create index lancamentos_casa_venc on public.lancamentos (casa_id, vencimento);

create table public.pagamentos (
  id uuid primary key default gen_random_uuid(),
  casa_id uuid not null default public.minha_casa() references public.casas on delete cascade,
  lancamento_id uuid not null references public.lancamentos on delete cascade,
  valor numeric(12,2) not null check (valor > 0),
  data date not null default current_date,
  observacao text not null default '',
  criado_por uuid default auth.uid() references auth.users on delete set null,
  criado_em timestamptz not null default now()
);
create index pagamentos_lancamento on public.pagamentos (lancamento_id);
create index pagamentos_casa_data on public.pagamentos (casa_id, data);

-- ---------- Projetos pessoais ----------

create table public.caixinhas (
  id uuid primary key default gen_random_uuid(),
  casa_id uuid not null default public.minha_casa() references public.casas on delete cascade,
  nome text not null,
  tipo text not null check (tipo in ('guardar', 'quitar')),
  meta_total numeric(12,2),
  meta_mensal numeric(12,2),
  saldo_devedor_inicial numeric(12,2),
  arquivada boolean not null default false,
  criado_em timestamptz not null default now()
);

create table public.aportes (
  id uuid primary key default gen_random_uuid(),
  casa_id uuid not null default public.minha_casa() references public.casas on delete cascade,
  caixinha_id uuid not null references public.caixinhas on delete cascade,
  valor numeric(12,2) not null check (valor <> 0),
  data date not null default current_date,
  observacao text not null default '',
  criado_por uuid default auth.uid() references auth.users on delete set null,
  criado_em timestamptz not null default now()
);
create index aportes_caixinha on public.aportes (caixinha_id);

create table public.saldos (
  id uuid primary key default gen_random_uuid(),
  casa_id uuid not null default public.minha_casa() references public.casas on delete cascade,
  valor numeric(12,2) not null,
  data date not null default current_date,
  observacao text not null default '',
  criado_em timestamptz not null default now()
);

-- ---------- Segurança ----------

alter table public.casas enable row level security;
alter table public.membros enable row level security;
alter table public.pessoas enable row level security;
alter table public.categorias enable row level security;
alter table public.lancamentos enable row level security;
alter table public.pagamentos enable row level security;
alter table public.caixinhas enable row level security;
alter table public.aportes enable row level security;
alter table public.saldos enable row level security;

create policy casa_ver on public.casas for select to authenticated
  using (id = public.minha_casa());
create policy casa_editar on public.casas for update to authenticated
  using (id = public.minha_casa()) with check (id = public.minha_casa());

create policy membros_ver on public.membros for select to authenticated
  using (casa_id = public.minha_casa());
create policy membros_editar on public.membros for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()) and casa_id = public.minha_casa());

create policy da_casa on public.pessoas for all to authenticated
  using (casa_id = public.minha_casa()) with check (casa_id = public.minha_casa());
create policy da_casa on public.categorias for all to authenticated
  using (casa_id = public.minha_casa()) with check (casa_id = public.minha_casa());
create policy da_casa on public.lancamentos for all to authenticated
  using (casa_id = public.minha_casa()) with check (casa_id = public.minha_casa());
create policy da_casa on public.pagamentos for all to authenticated
  using (casa_id = public.minha_casa()) with check (casa_id = public.minha_casa());
create policy da_casa on public.caixinhas for all to authenticated
  using (casa_id = public.minha_casa()) with check (casa_id = public.minha_casa());
create policy da_casa on public.aportes for all to authenticated
  using (casa_id = public.minha_casa()) with check (casa_id = public.minha_casa());
create policy da_casa on public.saldos for all to authenticated
  using (casa_id = public.minha_casa()) with check (casa_id = public.minha_casa());

grant select, update (nome) on public.casas to authenticated;
grant select, update (nome) on public.membros to authenticated;
grant select, insert, update, delete on
  public.pessoas, public.categorias, public.lancamentos, public.pagamentos,
  public.caixinhas, public.aportes, public.saldos
  to authenticated;

-- ---------- Criar casa e entrar numa casa ----------

create function public.criar_casa(p_nome text, p_meu_nome text) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_casa uuid;
begin
  if v_user is null then
    raise exception 'Faça login primeiro.';
  end if;
  if exists (select 1 from public.membros where user_id = v_user) then
    raise exception 'Você já participa de uma casa.';
  end if;
  if coalesce(trim(p_nome), '') = '' or coalesce(trim(p_meu_nome), '') = '' then
    raise exception 'Informe o nome da casa e o seu nome.';
  end if;

  insert into public.casas (nome) values (trim(p_nome)) returning id into v_casa;
  insert into public.membros (casa_id, user_id, nome) values (v_casa, v_user, trim(p_meu_nome));

  insert into public.categorias (casa_id, nome, tipo, palavras) values
    (v_casa, 'Salário', 'entrada', array['salário','salario','pagamento','holerite']),
    (v_casa, 'Honorários', 'entrada', array['honorário','honorarios','cliente']),
    (v_casa, 'Outras entradas', 'entrada', array[]::text[]),
    (v_casa, 'Mercado', 'saida', array['mercado','supermercado','feira','padaria','açougue']),
    (v_casa, 'Gasolina', 'saida', array['gasolina','posto','abastecimento','combustível','etanol','álcool']),
    (v_casa, 'Casa', 'saida', array['aluguel','condomínio','financiamento','prestação','iptu']),
    (v_casa, 'Luz, água e internet', 'saida', array['luz','energia','água','internet','celular','telefone','gás']),
    (v_casa, 'Saúde', 'saida', array['farmácia','remédio','médico','consulta','dentista','plano de saúde']),
    (v_casa, 'Educação', 'saida', array['escola','faculdade','curso','mensalidade','livro']),
    (v_casa, 'Lazer', 'saida', array['restaurante','lanche','cinema','viagem','pizza','ifood','bar']),
    (v_casa, 'Cartão de crédito', 'saida', array['cartão','fatura']),
    (v_casa, 'Outras saídas', 'saida', array[]::text[]);

  return v_casa;
end;
$$;

create function public.entrar_na_casa(p_codigo text, p_meu_nome text) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_casa uuid;
begin
  if v_user is null then
    raise exception 'Faça login primeiro.';
  end if;
  if exists (select 1 from public.membros where user_id = v_user) then
    raise exception 'Você já participa de uma casa.';
  end if;
  if coalesce(trim(p_meu_nome), '') = '' then
    raise exception 'Informe o seu nome.';
  end if;

  select id into v_casa from public.casas where codigo_convite = upper(trim(p_codigo));
  if v_casa is null then
    raise exception 'Código de convite não encontrado.';
  end if;

  insert into public.membros (casa_id, user_id, nome) values (v_casa, v_user, trim(p_meu_nome));
  return v_casa;
end;
$$;

revoke execute on function public.minha_casa() from public, anon;
revoke execute on function public.criar_casa(text, text) from public, anon;
revoke execute on function public.entrar_na_casa(text, text) from public, anon;
grant execute on function public.minha_casa() to authenticated;
grant execute on function public.criar_casa(text, text) to authenticated;
grant execute on function public.entrar_na_casa(text, text) to authenticated;
