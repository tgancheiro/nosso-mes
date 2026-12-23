-- Tempo real: avisa os aparelhos conectados quando algo muda nestas tabelas.
-- As regras de segurança (RLS) continuam valendo: cada aparelho só recebe avisos da própria casa.
do $$
declare t text;
begin
  foreach t in array array['lancamentos', 'pagamentos', 'pessoas', 'categorias', 'saldos'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
