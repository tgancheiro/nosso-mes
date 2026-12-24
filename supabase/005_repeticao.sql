-- Lançamentos que se repetem: mensais (renovados sozinhos) e parcelados.
-- Todos os lançamentos de uma mesma repetição compartilham o campo "serie".

alter table public.lancamentos
  add column if not exists repeticao text check (repeticao in ('mensal', 'parcelado', 'encerrada')),
  add column if not exists serie uuid,
  add column if not exists parcela integer,
  add column if not exists total_parcelas integer;

-- Impede que dois aparelhos criem a mesma parcela ao mesmo tempo.
create unique index if not exists lancamentos_serie_parcela on public.lancamentos (serie, parcela);
