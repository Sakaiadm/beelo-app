-- @arquivo  trilha_permissoes.sql: testes do banco para quem pode chamar cada função (migrações 0049 e 0050).
-- @cuidado  roda numa transação e termina com RAISE EXCEPTION com o relatório: nada fica gravado.
-- @regra    Função interna (não confere quem pede) não pode ser chamada por quem está logado. A fila de avisos é a única
--           parte aberta para quem não entrou. Função interna nova: entra na lista "internas" daqui e na migração dela.
-- @cuidado  Esta trilha existe porque a 0049 deu permissão de "logado" para todas as ra_* de uma vez e reabriu as internas
--           (um Acompanhado conseguia se dar moedas chamando o banco direto). A 0050 fechou de novo.
-- Uso: depois de rodar as migrações num Postgres local (veja testes/banco-local.sh):
--   psql -d ra -f supabase/testes/trilha_permissoes.sql
do $$
declare
  r text := ''; nok int := 0; nfalha int := 0; n int; v text;
  d0 date := (now() at time zone 'America/Sao_Paulo')::date;
  gU uuid := gen_random_uuid(); fU uuid := gen_random_uuid();
  fam uuid; G uuid; F uuid;
  internas text[] := array['ra_moedas_dia', 'ra_desafio_base', 'ra_desafio_calc', 'ra_desafio_premiar',
                           'ra_notificar', 'ra_notificar_gestores', 'ra_notificar_gestores_tipo', 'ra_log',
                           'ra_seed_categorias', 'ra_gerar_lembretes', 'ra_push_definir_segredo', 'ra_push_segredo_ok',
                           'ra_push_host_ok', 'ra_link_tela', 'ra_txt_falta'];
  fila text[] := array['ra_push_pendentes', 'ra_push_concluir', 'ra_push_fila', 'ra_push_concluir2'];
  -- O que as telas chamam com a pessoa logada: tem de continuar aberto para ela.
  do_app text[] := array['ra_eu', 'ra_sessao', 'ra_vincular', 'ra_concluir2', 'ra_conferir', 'ra_desfazer', 'ra_cheguei',
                         'ra_moedas_atualizar', 'ra_push_inscrever', 'ra_push_conferir', 'ra_push_cancelar', 'ra_push_teste',
                         'ra_propor_tela', 'ra_responder_tela', 'ra_relatar'];
begin
  insert into auth.users(id, instance_id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  values (gU, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'perm-pai@teste.local', '{}', '{}', now(), now()),
         (fU, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'perm-filho@teste.local', '{}', '{}', now(), now());
  insert into public.ra_familias(nome) values ('TESTE PERMISSOES') returning id into fam;
  insert into public.ra_membros(familia_id, email, nome, papel, user_id) values (fam, 'perm-pai@teste.local', 'Pai Teste', 'gestor', gU) returning id into G;
  insert into public.ra_membros(familia_id, email, nome, papel, user_id) values (fam, 'perm-filho@teste.local', 'Filho Teste', 'filho', fU) returning id into F;
  perform public.ra_push_definir_segredo('segredo-de-teste-com-mais-de-24-letras');

  -- ═══ SEÇÃO: O que a lista de permissões diz ═══
  select count(distinct p.proname) into n from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace
   where ns.nspname = 'public' and p.prokind = 'f' and p.proname = any(internas);
  if n = array_length(internas, 1) then nok := nok + 1; r := r || E'OK  1 As 15 funções internas da lista existem\n';
  else nfalha := nfalha + 1; r := r || 'FALHA 1 achei ' || n || ' de ' || array_length(internas, 1) || E' funções internas\n'; end if;

  select string_agg(distinct p.proname, ', ') into v from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace
   where ns.nspname = 'public' and p.prokind = 'f' and p.proname = any(internas) and has_function_privilege('authenticated', p.oid, 'execute');
  if v is null then nok := nok + 1; r := r || E'OK  2 Quem está logado não chama nenhuma função interna\n';
  else nfalha := nfalha + 1; r := r || 'FALHA 2 abertas para quem está logado: ' || v || E'\n'; end if;

  select string_agg(distinct p.proname, ', ') into v from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace
   where ns.nspname = 'public' and p.prokind = 'f' and p.proname like 'ra\_%' and p.prorettype = 'trigger'::regtype
     and (has_function_privilege('authenticated', p.oid, 'execute') or has_function_privilege('anon', p.oid, 'execute'));
  if v is null then nok := nok + 1; r := r || E'OK  3 Nenhuma função de gatilho fica aberta para a internet\n';
  else nfalha := nfalha + 1; r := r || 'FALHA 3 funções de gatilho abertas: ' || v || E'\n'; end if;

  select count(distinct p.proname) into n from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace
   where ns.nspname = 'public' and p.prokind = 'f' and p.proname = any(fila) and has_function_privilege('anon', p.oid, 'execute');
  if n = 4 then nok := nok + 1; r := r || E'OK  4 As 4 funções da fila de avisos aceitam a chave pública (a VPS)\n';
  else nfalha := nfalha + 1; r := r || 'FALHA 4 só ' || n || E' de 4 funções da fila aceitam a chave pública: os avisos no celular param\n'; end if;

  select string_agg(distinct p.proname, ', ') into v from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace
   where ns.nspname = 'public' and p.prokind = 'f' and p.proname like 'ra\_%' and not (p.proname = any(fila))
     and has_function_privilege('anon', p.oid, 'execute');
  if v is null then nok := nok + 1; r := r || E'OK  5 Fora a fila de avisos, quem não entrou não chama nenhuma ra_*\n';
  else nfalha := nfalha + 1; r := r || 'FALHA 5 abertas para quem não entrou: ' || v || E'\n'; end if;

  select string_agg(x, ', ') into v from unnest(do_app) x
   where not exists (select 1 from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace
                      where ns.nspname = 'public' and p.prokind = 'f' and p.proname = x and has_function_privilege('authenticated', p.oid, 'execute'));
  if v is null then nok := nok + 1; r := r || E'OK  6 O que as telas chamam continua aberto para quem está logado\n';
  else nfalha := nfalha + 1; r := r || 'FALHA 6 fechadas para quem está logado: ' || v || E'\n'; end if;

  -- ═══ SEÇÃO: Na prática, com um Acompanhado logado ═══
  perform set_config('request.jwt.claims', json_build_object('sub', fU, 'email', 'perm-filho@teste.local', 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin perform public.ra_moedas_dia(fam, F, d0, 'presente', 'Moedas de graça', 1000); v := 'passou';
  exception when insufficient_privilege then v := 'negado'; when others then v := sqlerrm; end;
  execute 'reset role';
  select count(*) into n from public.ra_cofrinho where membro_id = F;
  if v = 'negado' and n = 0 then nok := nok + 1; r := r || E'OK  7 O Acompanhado não consegue se dar moedas chamando o banco direto\n';
  else nfalha := nfalha + 1; r := r || 'FALHA 7 ra_moedas_dia: ' || v || ', linhas no cofrinho: ' || n || E'\n'; end if;

  execute 'set local role authenticated';
  begin perform public.ra_push_definir_segredo('segredo-trocado-por-quem-nao-devia-0000'); v := 'passou';
  exception when insufficient_privilege then v := 'negado'; when others then v := sqlerrm; end;
  execute 'reset role';
  if v = 'negado' and public.ra_push_segredo_ok('segredo-de-teste-com-mais-de-24-letras') then nok := nok + 1; r := r || E'OK  8 Quem está logado não troca o segredo dos avisos\n';
  else nfalha := nfalha + 1; r := r || 'FALHA 8 ra_push_definir_segredo: ' || v || E'\n'; end if;

  execute 'set local role authenticated';
  begin perform public.ra_notificar(fam, G, 'Aviso inventado', '/hoje'); v := 'passou';
  exception when insufficient_privilege then v := 'negado'; when others then v := sqlerrm; end;
  execute 'reset role';
  select count(*) into n from public.ra_notificacoes where para_membro = G and titulo = 'Aviso inventado';
  if v = 'negado' and n = 0 then nok := nok + 1; r := r || E'OK  9 Quem está logado não inventa aviso para outra pessoa\n';
  else nfalha := nfalha + 1; r := r || 'FALHA 9 ra_notificar: ' || v || ', avisos criados: ' || n || E'\n'; end if;

  -- Gatilho com a função fechada continua valendo para quem está logado (trava do grupo, migração 0049).
  perform set_config('request.jwt.claims', json_build_object('sub', gU, 'email', 'perm-pai@teste.local', 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin update public.ra_familias set guia_mel = not coalesce(guia_mel, false) where id = fam; get diagnostics n = row_count; v := 'passou (' || n || ' linha)';
  exception when others then v := sqlerrm; end;
  execute 'reset role';
  if v like 'Só o administrador geral%' then nok := nok + 1; r := r || E'OK  10 Gatilho com a função fechada continua valendo (o Responsável não muda o Guia da Mel por fora)\n';
  else nfalha := nfalha + 1; r := r || 'FALHA 10 trava do grupo: ' || v || E'\n'; end if;

  -- ═══ SEÇÃO: A fila de avisos, sem login ═══
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  execute 'set local role anon';
  begin perform * from public.ra_push_fila('segredo-errado-segredo-errado-000', 40); v := 'passou';
  exception when insufficient_privilege then v := 'sem permissão'; when others then v := sqlerrm; end;
  execute 'reset role';
  if v = 'Acesso negado' then nok := nok + 1; r := r || E'OK  11 Fila nova: com o segredo errado, nada sai\n';
  else nfalha := nfalha + 1; r := r || 'FALHA 11 ra_push_fila com segredo errado: ' || v || E'\n'; end if;

  execute 'set local role anon';
  begin perform * from public.ra_push_fila('segredo-de-teste-com-mais-de-24-letras', 40); v := 'passou';
  exception when insufficient_privilege then v := 'sem permissão'; when others then v := sqlerrm; end;
  execute 'reset role';
  if v = 'passou' then nok := nok + 1; r := r || E'OK  12 Fila nova: com o segredo certo, a VPS lê a fila sem login\n';
  else nfalha := nfalha + 1; r := r || 'FALHA 12 ra_push_fila com o segredo certo: ' || v || E'\n'; end if;

  execute 'set local role anon';
  begin perform public.ra_push_concluir2('segredo-de-teste-com-mais-de-24-letras', '[]'::jsonb, '{}'::uuid[], '{}'::uuid[]); v := 'passou';
  exception when insufficient_privilege then v := 'sem permissão'; when others then v := sqlerrm; end;
  execute 'reset role';
  if v = 'passou' then nok := nok + 1; r := r || E'OK  13 Fila nova: a VPS consegue dar baixa nos avisos enviados\n';
  else nfalha := nfalha + 1; r := r || 'FALHA 13 ra_push_concluir2: ' || v || E'\n'; end if;

  raise exception E'RELATORIO_TESTES\nAprovados: %  Falhas: %\n%', nok, nfalha, r;
end $$;
