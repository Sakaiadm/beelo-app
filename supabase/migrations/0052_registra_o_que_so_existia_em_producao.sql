-- @migracao 0052: registra no repositório o que já existia em produção e não estava nas migrações (T39).
-- @altera   ra_membros (coluna sexo e a regra ra_membros_sexo_check); permissões do visitante (anon) nas tabelas de dados ra_*.
-- @regra    Em produção esta migração não muda nada: a coluna, a regra e a falta de permissão do visitante já existem.
--           Ela só cria o que faltar e tira o que sobrou. Em produção não precisa ser rodada.
-- @cuidado  Pode rodar mais de uma vez.

-- Coluna de sexo do cadastro, com a mesma regra que existe em produção.
alter table public.ra_membros add column if not exists sexo text;
do $$
begin
  if not exists (select 1 from pg_constraint where conrelid = 'public.ra_membros'::regclass and conname = 'ra_membros_sexo_check') then
    alter table public.ra_membros add constraint ra_membros_sexo_check check (sexo is null or sexo = any (array['m'::text, 'f'::text]));
  end if;
end $$;

-- Visitante (anon) sem acesso às tabelas de dados, como em produção. Quem entra usa as funções ra_*, que conferem quem pede.
revoke all on table
  public.ra_aceites, public.ra_adiamentos, public.ra_categorias, public.ra_cofrinho, public.ra_config,
  public.ra_desafio_periodos, public.ra_desafios, public.ra_familias, public.ra_historico, public.ra_membros,
  public.ra_notificacoes, public.ra_ocorrencias, public.ra_premio_pedidos, public.ra_premios,
  public.ra_push_envios, public.ra_push_inscricoes, public.ra_superadmins, public.ra_tarefas,
  public.ra_tela_previsto, public.ra_tela_proposta, public.ra_tela_real
  from anon;
