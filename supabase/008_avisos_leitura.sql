-- O programa de avisos (que roda dentro do Supabase) precisa LER as contas para montar a notificação.
-- Só leitura, e só para o papel interno do servidor; o app e as pessoas continuam com as mesmas permissões.
grant select on public.membros, public.lancamentos, public.pagamentos, public.pessoas, public.categorias to service_role;
