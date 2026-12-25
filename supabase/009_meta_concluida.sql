-- Meta quitada: fica guardada como conquista, com a data da quitação.
alter table public.caixinhas add column if not exists concluida_em date;
