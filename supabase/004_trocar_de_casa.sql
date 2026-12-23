-- Entrar por convite mesmo já tendo uma casa, desde que a casa atual tenha sido criada
-- por engano: só a própria pessoa participa dela e não há nenhum lançamento.
-- Nesse caso a casa vazia é apagada e a pessoa passa para a casa do convite.
create or replace function public.entrar_na_casa(p_codigo text, p_meu_nome text) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_casa uuid;
  v_atual uuid;
begin
  if v_user is null then
    raise exception 'Faça login primeiro.';
  end if;
  if coalesce(trim(p_meu_nome), '') = '' then
    raise exception 'Informe o seu nome.';
  end if;

  select id into v_casa from public.casas where codigo_convite = upper(trim(p_codigo));
  if v_casa is null then
    raise exception 'Código de convite não encontrado.';
  end if;

  select casa_id into v_atual from public.membros where user_id = v_user;
  if v_atual = v_casa then
    raise exception 'Você já participa desta casa.';
  end if;
  if v_atual is not null then
    if exists (select 1 from public.membros where casa_id = v_atual and user_id <> v_user) then
      raise exception 'Você já participa de uma casa com outras pessoas.';
    end if;
    if exists (select 1 from public.lancamentos where casa_id = v_atual) then
      raise exception 'A sua casa atual já tem lançamentos. Apague-os antes de entrar em outra casa.';
    end if;
    delete from public.casas where id = v_atual;
  end if;

  insert into public.membros (casa_id, user_id, nome) values (v_casa, v_user, trim(p_meu_nome));
  return v_casa;
end;
$$;

revoke execute on function public.entrar_na_casa(text, text) from public, anon;
grant execute on function public.entrar_na_casa(text, text) to authenticated;
