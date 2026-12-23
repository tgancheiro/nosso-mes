-- Troca o código de convite da casa. O código antigo deixa de valer na hora.
create function public.novo_codigo_convite() returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_casa uuid := public.minha_casa();
  v_codigo text;
begin
  if v_casa is null then
    raise exception 'Você não participa de uma casa.';
  end if;
  v_codigo := upper(substr(md5(gen_random_uuid()::text), 1, 8));
  update public.casas set codigo_convite = v_codigo where id = v_casa;
  return v_codigo;
end;
$$;

revoke execute on function public.novo_codigo_convite() from public, anon;
grant execute on function public.novo_codigo_convite() to authenticated;
