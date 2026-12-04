-- @migracao 0050: fecha de novo as funções internas do banco que a 0049 abriu para quem está logado, e deixa a fila nova de avisos aberta para a VPS.
-- @altera   só permissões de execução das funções ra_* (nenhuma função muda por dentro, nenhuma tabela muda)
-- @decisao  04/12: conserto de um efeito do bloco 1 da 0049, achado ao juntar a 0049 com as 0044 a 0047. Não cria regra nova:
--           volta ao que as migrações 0001 a 0043 já tinham decidido para estas funções e mantém a regra M1 da auditoria.
-- @regra    Função INTERNA = só outra função do banco, o agendador ou o editor SQL chama. Ela não confere quem pede
--           (dá moedas, paga desafio, manda aviso, troca o segredo dos avisos). Por isso ninguém chama pela internet,
--           nem quem está logado. O bloco 1 da 0049 deu permissão de "logado" para todas as ra_* de uma vez e reabriu estas.
-- @regra    Fila de avisos do celular: a VPS chama com a chave pública e a função confere o segredo por dentro. Valem as
--           duas antigas (ra_push_pendentes, ra_push_concluir) e as duas da 0045 (ra_push_fila, ra_push_concluir2).
--           Sem isto, num banco montado na ordem dos números, a 0049 tira a permissão das duas novas e nenhum aviso sai.
-- @cuidado  Rodar DEPOIS da 0049. Pode rodar antes ou depois das 0044 a 0047, e mais de uma vez: só mexe no que existe.
-- @cuidado  Se a 0049 for rodada de novo, rodar esta de novo logo depois: o bloco 1 da 0049 desfaz o que está aqui.
-- @cuidado  Nunca dar "grant ... to authenticated" em laço para todas as ra_*: é isso que reabre as internas.
--           Função interna nova: entra na lista do bloco 1 e na trilha supabase/testes/trilha_permissoes.sql.
-- @cuidado  Não muda nem apaga dado de nenhuma família.
do $$
declare f record;
begin
  -- ═══ BLOCO 1: internas e funções de gatilho, fechadas para quem chega pela internet (com ou sem login) ═══
  -- Função de gatilho roda sozinha quando a tabela muda: fechar a permissão não desliga o gatilho.
  for f in
    select p.oid::regprocedure as assinatura
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.prokind = 'f' and p.proname like 'ra\_%'
       and (p.prorettype = 'trigger'::regtype
            or p.proname in ('ra_moedas_dia', 'ra_desafio_base', 'ra_desafio_calc', 'ra_desafio_premiar',
                             'ra_notificar', 'ra_notificar_gestores', 'ra_notificar_gestores_tipo', 'ra_log',
                             'ra_seed_categorias', 'ra_gerar_lembretes', 'ra_push_definir_segredo', 'ra_push_segredo_ok',
                             'ra_push_host_ok', 'ra_link_tela', 'ra_txt_falta'))
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.assinatura);
  end loop;

  -- ═══ BLOCO 2: fila de avisos, aberta para a VPS (a função confere o segredo) ═══
  for f in
    select p.oid::regprocedure as assinatura
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.prokind = 'f'
       and p.proname in ('ra_push_pendentes', 'ra_push_concluir', 'ra_push_fila', 'ra_push_concluir2')
  loop
    execute format('grant execute on function %s to anon, authenticated, service_role', f.assinatura);
  end loop;

  -- ═══ BLOCO 3: todas as outras ra_*, nunca para quem não entrou (regra M1 da 0049) ═══
  -- Quem está logado fica como estava: aqui só se tira, não se dá permissão.
  for f in
    select p.oid::regprocedure as assinatura
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.prokind = 'f' and p.proname like 'ra\_%'
       and p.proname not in ('ra_push_pendentes', 'ra_push_concluir', 'ra_push_fila', 'ra_push_concluir2')
  loop
    execute format('revoke execute on function %s from public, anon', f.assinatura);
  end loop;
end $$;
