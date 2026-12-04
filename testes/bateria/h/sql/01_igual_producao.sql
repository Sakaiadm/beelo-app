-- @arquivo  01_igual_producao.sql: ajustes para o banco local ficar igual ao de produção.
-- @tipo     teste
-- @usa      tabelas ra_*
-- @usado-por h/db-reset.sh
-- Ajustes para o banco local ficar igual ao de produção (diferenças achadas na conferência de 03/12/2026):
-- 1) em produção o papel "anon" não tem nenhum privilégio nestas tabelas (migração "rotina_ativa_sem_anon", que não está no repositório)
revoke all on public.ra_adiamentos, public.ra_categorias, public.ra_familias, public.ra_historico, public.ra_membros, public.ra_notificacoes,
  public.ra_ocorrencias, public.ra_tarefas, public.ra_tela_previsto, public.ra_tela_proposta, public.ra_tela_real from anon;
-- 2) a coluna sexo de produção tem esta checagem (nenhuma migração do repositório cria a coluna)
alter table public.ra_membros add constraint ra_membros_sexo_check check (sexo is null or sexo = any (array['m'::text, 'f'::text]));

-- Só na cópia de testes (SQL 0045): o serviço de aviso de mentira (h/push-falso.mjs, https://127.0.0.1:8443) entra na lista de endereços aceitos.
insert into public.ra_config(chave, valor) values ('push_hosts_extra', '127.0.0.1:8443')
on conflict (chave) do update set valor = excluded.valor;
