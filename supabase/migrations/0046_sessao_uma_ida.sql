-- @migracao 0046: função ra_sessao(), que devolve numa ida só ao banco tudo o que o topo de toda tela precisa
-- @altera   nada em tabelas nem em dados; só cria a função ra_sessao. Seguro rodar de novo.
-- @decisao  04/12 (desempenho): o topo de toda tela fazia 7 consultas ao mesmo tempo (ra_eu, pessoas, jeito de ver,
--           avisos não lidos, grupo, administrador geral e e-mails). Nos registros do Supabase esse grupo levava
--           cerca de 1 segundo (e 3 segundos em 1 a cada 10 vezes), porque cada consulta abre a sua conexão "fria".
--           Com uma função só, é 1 ida e 1 conexão.
-- @cuidado  SECURITY DEFINER: a função repete, uma a uma, as mesmas regras que o banco já aplica (RLS):
--           pessoas e grupo só do próprio grupo (ra_minha_familia), avisos só os da própria pessoa (ra_meu_id),
--           e-mails só para Pai e Mãe (ra_emails_grupo). Em "membros" só vão as colunas que o papel
--           "authenticated" já pode ler na tabela (o e-mail não é uma delas), conferidas na hora por has_column_privilege.
--           Se uma dessas regras mudar em outra migração, mude aqui também.
-- @usado-por lib/sessao.js (se a função ainda não existir no banco, o app usa as 7 consultas de antes).

-- ═══ PARTE 1 (única): a função ═══
create or replace function public.ra_sessao() returns jsonb
language sql stable security definer set search_path = public as $$
  with eu as (
    select m.* from public.ra_membros m join public.ra_familias f on f.id = m.familia_id
     where m.user_id = auth.uid() and m.ativo and f.ativa limit 1
  )
  select jsonb_build_object(
    -- a própria pessoa (igual à ra_eu); null quando o login ainda não está ligado a ninguém
    'eu', (select to_jsonb(eu) from eu),
    -- pessoas do grupo, só com as colunas liberadas para leitura (sem e-mail), na ordem de sempre (papel, nome)
    'membros', coalesce((select jsonb_agg((select jsonb_object_agg(c.key, c.value) from jsonb_each(to_jsonb(m)) c
                                            where has_column_privilege('authenticated', 'public.ra_membros', c.key, 'SELECT'))
                                          order by m.papel, m.nome)
                           from public.ra_membros m where m.familia_id = (select familia_id from eu)), '[]'::jsonb),
    'familia', (select to_jsonb(f) from public.ra_familias f where f.id = (select familia_id from eu)),
    'nao_lidas', (select count(*) from public.ra_notificacoes n where n.para_membro = (select id from eu) and n.lida = false),
    'super', public.ra_sou_super(),
    -- e-mails: a ra_emails_grupo só devolve linhas para Pai e Mãe
    'emails', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'email', e.email)) from public.ra_emails_grupo() e), '[]'::jsonb)
  )
$$;
revoke execute on function public.ra_sessao() from public, anon;
grant execute on function public.ra_sessao() to authenticated;
