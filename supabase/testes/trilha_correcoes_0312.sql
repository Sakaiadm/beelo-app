-- @arquivo trilha_correcoes_0312.sql: teste das correções dos testes de 03/12 (migrações 0044 a 0047). Transação que termina em RAISE com o relatório.
-- @tipo    teste
-- @cuidado Não deixa nada no banco: o RAISE do fim desfaz tudo. Os nomes dos casos (T1, T2, D3...) são os do relatório de 03/12.
-- Uso: depois de bash testes/banco-local.sh, rode: psql -h /var/tmp/pgra -p 5499 -U postgres -d ra -f supabase/testes/trilha_correcoes_0312.sql
do $$
declare
  r text := ''; nok int := 0; nfalha int := 0; ok boolean; n int; n2 int; msg text; j jsonb; v text;
  hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  seg date := hoje - ((extract(dow from hoje)::int + 6) % 7);
  gU uuid := gen_random_uuid(); aU uuid := gen_random_uuid();
  fam uuid; G uuid; A uuid; pai text; ado text;
  tfA uuid; tfP uuid; tfO uuid; tfN uuid; ocP uuid; ocO uuid;
  d1 uuid; d2 uuid; o1 uuid; o2 uuid; g1 uuid; oX uuid; p1 uuid; p2 uuid; p3 uuid; p4 uuid;
  d public.ra_desafios; per public.ra_desafio_periodos;
  -- Avisos (migração 0045)
  mU uuid := gen_random_uuid(); vU uuid := gen_random_uuid(); mae_id uuid; vo_id uuid; mae text; vovo text;
  tk1 uuid; tk2 uuid; tk3 uuid; tk4 uuid; oc1 uuid; oc2 uuid; ap1 uuid; ap2 uuid; ap3 uuid; nt1 uuid; n3 int; txt text;
  sgr text := 'segredo-da-trilha-com-mais-de-24-letras';
  agora timestamp := now() at time zone 'America/Sao_Paulo';
  e_pai1 text := 'https://fcm.googleapis.com/fcm/send/co-pai-1';
begin
  -- ═══ Montagem: um Responsável (Pai) e um adolescente (Caio), com os desafios ligados ═══
  insert into auth.users(id, instance_id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at) values
    (gU, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'co-pai@teste.local', '{}', '{}', now(), now()),
    (aU, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'co-caio@teste.local', '{}', '{}', now(), now());
  insert into public.ra_familias(nome, desafios_beta) values ('CORRECOES', true) returning id into fam;
  insert into public.ra_membros(familia_id, email, nome, papel, user_id) values (fam, 'co-pai@teste.local', 'Pai', 'gestor', gU) returning id into G;
  insert into public.ra_membros(familia_id, email, nome, papel, user_id, modo_crianca, funcao) values (fam, 'co-caio@teste.local', 'Caio', 'filho', aU, false, 'filho') returning id into A;
  pai := json_build_object('sub', gU, 'email', 'co-pai@teste.local', 'role', 'authenticated')::text;
  ado := json_build_object('sub', aU, 'email', 'co-caio@teste.local', 'role', 'authenticated')::text;

  -- ═══ T1: o desafio só conta o que foi feito depois que ele existe ═══
  -- Tarefa diária do Caio, feita às 9h em 7 dias seguidos (de hoje-10 a hoje-4). Acabou em hoje-4 para não gerar mais nada.
  insert into public.ra_tarefas(familia_id, titulo, responsavel_id, tipo, recorrencia, data_inicio, data_fim, criada_por)
  values (fam, 'Arrumar a cama', A, 'recorrente', 'diaria', hoje - 20, hoje - 4, G) returning id into tfA;
  insert into public.ra_ocorrencias(tarefa_id, familia_id, membro_id, data, status, concluida_em)
  select tfA, fam, A, dg::date, 'cumprida', ((dg::date + time '09:00') at time zone 'America/Sao_Paulo')
    from generate_series(hoje - 10, hoje - 4, interval '1 day') dg;
  -- d1 nasceu à 0h30 de hoje-7: os 3 dias anteriores não contam; d2 nasceu ao meio-dia: a tarefa das 9h daquele dia também não conta.
  insert into public.ra_desafios(familia_id, membro_id, titulo, tipo, alvo, meta, coringa, recompensa, criado_por, criado_em, ativo)
  values (fam, A, 'Sete dias', 'dias', 'todas', 7, false, 'nenhuma', G, ((hoje - 7 + time '00:30') at time zone 'America/Sao_Paulo'), false) returning id into d1;
  insert into public.ra_desafios(familia_id, membro_id, titulo, tipo, alvo, meta, coringa, recompensa, criado_por, criado_em, ativo)
  values (fam, A, 'Sete dias B', 'dias', 'todas', 7, false, 'nenhuma', G, ((hoje - 7 + time '12:00') at time zone 'America/Sao_Paulo'), false) returning id into d2;
  select * into d from public.ra_desafios where id = d1;
  j := public.ra_desafio_calc(d, hoje - 10, hoje - 4, hoje);
  ok := (j->>'possivel')::int = 4 and (j->>'progresso')::int = 4 and (j->>'meta')::int = 4 and j->'dias'->0->>'s' = 'livre' and j->'dias'->3->>'s' = 'ok';
  r := r || case when ok then 'OK  ' else 'FALHOU ' end || format(E'T1a Dias antes da criação não contam (possível %s, feitos %s, meta %s)\n', j->>'possivel', j->>'progresso', j->>'meta');
  if ok then nok := nok + 1; else nfalha := nfalha + 1; end if;
  select * into d from public.ra_desafios where id = d2;
  j := public.ra_desafio_calc(d, hoje - 10, hoje - 4, hoje);
  ok := (j->>'possivel')::int = 3 and (j->>'progresso')::int = 3 and j->'dias'->3->>'s' = 'livre';
  r := r || case when ok then 'OK  ' else 'FALHOU ' end || format(E'T1b No dia da criação, o que já estava feito não conta (possível %s, feitos %s)\n', j->>'possivel', j->>'progresso');
  if ok then nok := nok + 1; else nfalha := nfalha + 1; end if;
  -- Semana seguinte à criação: conta inteira, como antes.
  select * into d from public.ra_desafios where id = d2;
  update public.ra_desafios set criado_em = now() - interval '40 days' where id = d2 returning * into d;
  j := public.ra_desafio_calc(d, hoje - 10, hoje - 4, hoje);
  ok := (j->>'possivel')::int = 7 and (j->>'cumprido')::boolean;
  r := r || case when ok then 'OK  ' else 'FALHOU ' end || format(E'T1c Desafio antigo conta a semana inteira (possível %s)\n', j->>'possivel');
  if ok then nok := nok + 1; else nfalha := nfalha + 1; end if;

  -- ═══ T1: desafio escolhido pela própria pessoa paga moedas 1 vez por semana ═══
  insert into public.ra_desafios(familia_id, membro_id, titulo, tipo, alvo, meta, recompensa, estrelas, criado_por, ativo)
  values (fam, A, 'Mexer o corpo', 'dias', 'todas', 4, 'estrelas', 10, A, false) returning id into o1;
  insert into public.ra_desafios(familia_id, membro_id, titulo, tipo, alvo, meta, recompensa, estrelas, criado_por, ativo)
  values (fam, A, 'Leitor da semana', 'dias', 'todas', 4, 'estrelas', 10, A, false) returning id into o2;
  insert into public.ra_desafios(familia_id, membro_id, titulo, tipo, alvo, meta, recompensa, estrelas, criado_por, ativo)
  values (fam, A, 'Quarto em ordem', 'dias', 'todas', 4, 'estrelas', 50, G, false) returning id into g1;
  insert into public.ra_desafio_periodos(desafio_id, familia_id, membro_id, inicio, fim, status) values (o1, fam, A, seg, seg + 6, 'cumprido') returning id into p1;
  insert into public.ra_desafio_periodos(desafio_id, familia_id, membro_id, inicio, fim, status) values (o2, fam, A, seg, seg + 6, 'cumprido') returning id into p2;
  insert into public.ra_desafio_periodos(desafio_id, familia_id, membro_id, inicio, fim, status) values (g1, fam, A, seg, seg + 6, 'cumprido') returning id into p3;
  insert into public.ra_desafio_periodos(desafio_id, familia_id, membro_id, inicio, fim, status) values (o2, fam, A, seg + 7, seg + 13, 'cumprido') returning id into p4;
  select * into d from public.ra_desafios where id = o1; select * into per from public.ra_desafio_periodos where id = p1;
  perform public.ra_desafio_premiar(d, per); perform public.ra_desafio_premiar(d, per); -- duas vezes: não pode pagar em dobro
  select coalesce(sum(valor), 0), count(*) into n, n2 from public.ra_cofrinho where membro_id = A and periodo_id = p1;
  ok := n = 10 and n2 = 1 and (select moedas from public.ra_desafio_periodos where id = p1) = 10;
  r := r || case when ok then 'OK  ' else 'FALHOU ' end || format(E'T1d O 1º desafio próprio da semana paga 10 moedas, uma vez (%s em %s lançamentos)\n', n, n2);
  if ok then nok := nok + 1; else nfalha := nfalha + 1; end if;
  select * into d from public.ra_desafios where id = o2; select * into per from public.ra_desafio_periodos where id = p2;
  perform public.ra_desafio_premiar(d, per);
  select count(*) into n from public.ra_cofrinho where membro_id = A and periodo_id = p2;
  select count(*) into n2 from public.ra_notificacoes where para_membro = A and titulo = 'Desafio cumprido: Leitor da semana. As moedas da semana já vieram em outro desafio.';
  ok := n = 0 and n2 = 1 and (select moedas from public.ra_desafio_periodos where id = p2) = 0;
  r := r || case when ok then 'OK  ' else 'FALHOU ' end || format(E'T1e O 2º desafio próprio da mesma semana fica cumprido, sem moedas, e o aviso explica (%s lançamentos, %s avisos)\n', n, n2);
  if ok then nok := nok + 1; else nfalha := nfalha + 1; end if;
  select * into d from public.ra_desafios where id = g1; select * into per from public.ra_desafio_periodos where id = p3;
  perform public.ra_desafio_premiar(d, per);
  select coalesce(sum(valor), 0) into n from public.ra_cofrinho where membro_id = A and periodo_id = p3;
  ok := n = 50 and (select moedas from public.ra_desafio_periodos where id = p3) = 50;
  r := r || case when ok then 'OK  ' else 'FALHOU ' end || format(E'T1f Desafio criado pelo Responsável paga normalmente na mesma semana (%s)\n', n);
  if ok then nok := nok + 1; else nfalha := nfalha + 1; end if;
  select * into d from public.ra_desafios where id = o2; select * into per from public.ra_desafio_periodos where id = p4;
  perform public.ra_desafio_premiar(d, per);
  select coalesce(sum(valor), 0) into n from public.ra_cofrinho where membro_id = A and periodo_id = p4;
  ok := n = 10;
  r := r || case when ok then 'OK  ' else 'FALHOU ' end || format(E'T1g Na semana seguinte o desafio próprio volta a pagar (%s)\n', n);
  if ok then nok := nok + 1; else nfalha := nfalha + 1; end if;

  -- ═══ T2: tarefa criada pelo próprio Acompanhado só vale moeda depois de conferida ═══
  insert into public.ra_tarefas(familia_id, titulo, responsavel_id, tipo, data_inicio, criada_por) values (fam, 'Lavar a louça', A, 'pontual', hoje, G) returning id into tfP;
  insert into public.ra_tarefas(familia_id, titulo, responsavel_id, tipo, data_inicio, criada_por) values (fam, 'Tarefa que eu criei', A, 'pontual', hoje, A) returning id into tfO;
  insert into public.ra_ocorrencias(tarefa_id, familia_id, membro_id, data, status, concluida_em) values (tfP, fam, A, hoje, 'cumprida', now()) on conflict (tarefa_id, data) do update set status = 'cumprida', concluida_em = now() returning id into ocP;
  insert into public.ra_ocorrencias(tarefa_id, familia_id, membro_id, data, status, concluida_em) values (tfO, fam, A, hoje, 'cumprida', now()) on conflict (tarefa_id, data) do update set status = 'cumprida', concluida_em = now() returning id into ocO;
  perform set_config('request.jwt.claims', pai, true); execute 'set local role authenticated';
  perform public.ra_moedas_atualizar();
  execute 'reset role';
  select coalesce(sum(valor), 0) into n from public.ra_cofrinho where membro_id = A and dia = hoje and tipo = 'tarefas';
  select coalesce(sum(valor), 0) into n2 from public.ra_cofrinho where membro_id = A and dia = hoje and tipo in ('dia_bom', 'dia_completo');
  ok := n = 2 and n2 = 30;
  r := r || case when ok then 'OK  ' else 'FALHOU ' end || format(E'T2a Tarefa própria ainda não conferida não vale moeda; a do Responsável vale (%s de tarefas, %s de bônus)\n', n, n2);
  if ok then nok := nok + 1; else nfalha := nfalha + 1; end if;
  perform set_config('request.jwt.claims', pai, true); execute 'set local role authenticated';
  perform public.ra_conferir(ocO, 'conferido');
  perform public.ra_moedas_atualizar();
  execute 'reset role';
  select coalesce(sum(valor), 0) into n from public.ra_cofrinho where membro_id = A and dia = hoje and tipo = 'tarefas';
  ok := n = 4;
  r := r || case when ok then 'OK  ' else 'FALHOU ' end || format(E'T2b Depois de conferida por um Responsável, a tarefa própria passa a valer (%s)\n', n);
  if ok then nok := nok + 1; else nfalha := nfalha + 1; end if;
  perform set_config('request.jwt.claims', ado, true); execute 'set local role authenticated';
  update public.ra_tarefas set criada_por = G where id = tfO;
  execute 'reset role';
  ok := (select criada_por from public.ra_tarefas where id = tfO) = A;
  r := r || case when ok then 'OK  ' else 'FALHOU ' end || E'T2c O Acompanhado não consegue trocar quem criou a tarefa\n';
  if ok then nok := nok + 1; else nfalha := nfalha + 1; end if;

  -- ═══ D3: depois de ganhar, ninguém tira (tarefa nova não derruba o bônus; desfazer tira) ═══
  insert into public.ra_tarefas(familia_id, titulo, responsavel_id, tipo, data_inicio, criada_por) values (fam, 'Tarefa que chegou depois', A, 'pontual', hoje, G) returning id into tfN;
  insert into public.ra_ocorrencias(tarefa_id, familia_id, membro_id, data, status) values (tfN, fam, A, hoje, 'pendente') on conflict (tarefa_id, data) do nothing;
  insert into public.ra_tarefas(familia_id, titulo, responsavel_id, tipo, data_inicio, criada_por) values (fam, 'Outra que chegou depois', A, 'pontual', hoje, G) returning id into tfN;
  insert into public.ra_ocorrencias(tarefa_id, familia_id, membro_id, data, status) values (tfN, fam, A, hoje, 'pendente') on conflict (tarefa_id, data) do nothing;
  perform set_config('request.jwt.claims', pai, true); execute 'set local role authenticated';
  perform public.ra_moedas_atualizar();
  execute 'reset role';
  select coalesce(sum(valor), 0) into n from public.ra_cofrinho where membro_id = A and dia = hoje and tipo in ('dia_bom', 'dia_completo');
  ok := n = 30;
  r := r || case when ok then 'OK  ' else 'FALHOU ' end || format(E'D3a Tarefa nova no dia não tira o dia bom nem o dia completo já ganhos (%s)\n', n);
  if ok then nok := nok + 1; else nfalha := nfalha + 1; end if;
  perform set_config('request.jwt.claims', ado, true); execute 'set local role authenticated';
  perform public.ra_desfazer(ocP);
  perform public.ra_moedas_atualizar();
  execute 'reset role';
  select coalesce(sum(valor), 0) into n from public.ra_cofrinho where membro_id = A and dia = hoje and tipo in ('dia_bom', 'dia_completo');
  select coalesce(sum(valor), 0) into n2 from public.ra_cofrinho where membro_id = A and dia = hoje and tipo = 'tarefas';
  ok := n = 0 and n2 = 2;
  r := r || case when ok then 'OK  ' else 'FALHOU ' end || format(E'D3b Desfazer a tarefa devolve as moedas dela e o bônus do dia (bônus %s, tarefas %s)\n', n, n2);
  if ok then nok := nok + 1; else nfalha := nfalha + 1; end if;

  -- ═══ T11: quem não é Responsável não mexe em meta e ciclo por fora das telas ═══
  perform set_config('request.jwt.claims', ado, true); execute 'set local role authenticated';
  insert into public.ra_desafios(familia_id, membro_id, titulo, tipo, alvo, meta, dia_bom_pct, recompensa, estrelas, criado_por)
  values (fam, A, 'Semana em dia', 'dias', 'todas', 5, 80, 'estrelas', 50, A) returning id into oX;
  begin update public.ra_desafios set meta = 1 where id = oX; ok := false; msg := '';
  exception when others then ok := true; get stacked diagnostics msg = message_text; end;
  execute 'reset role';
  ok := ok and msg like 'Só os responsáveis%' and (select meta from public.ra_desafios where id = oX) = 5 and (select estrelas from public.ra_desafios where id = oX) = 10;
  r := r || case when ok then 'OK  ' else 'FALHOU ' end || format(E'T11a Adolescente não baixa a meta do próprio desafio direto no banco (%s)\n', msg);
  if ok then nok := nok + 1; else nfalha := nfalha + 1; end if;
  select ciclo_fim::text || '|' || coalesce(ciclo_feitas::text, '-') || '|' || titulo || '|' || coalesce(estrelas_normal::text, '-') || '|' || ativo::text into v from public.ra_desafios where id = oX;
  perform set_config('request.jwt.claims', ado, true); execute 'set local role authenticated';
  update public.ra_desafios set ciclo_fim = ciclo_fim + 70, ciclo_feitas = 9, titulo = 'Trocado', estrelas_normal = 1000, descansando_em = now(), meta = 6 where id = oX;
  execute 'reset role';
  ok := (select ciclo_fim::text || '|' || coalesce(ciclo_feitas::text, '-') || '|' || titulo || '|' || coalesce(estrelas_normal::text, '-') || '|' || ativo::text from public.ra_desafios where id = oX) = v
        and (select meta from public.ra_desafios where id = oX) = 6 and (select descansando_em from public.ra_desafios where id = oX) is null;
  r := r || case when ok then 'OK  ' else 'FALHOU ' end || E'T11b Ciclo, título e descanso ficam como estavam; subir a meta pode\n';
  if ok then nok := nok + 1; else nfalha := nfalha + 1; end if;
  -- "Pegar mais leve" só na semana que ficou impossível, um passo (6 vira 4), uma vez; depois "Subir de novo".
  insert into public.ra_desafio_periodos(desafio_id, familia_id, membro_id, inicio, fim, status, detalhe) values (oX, fam, A, seg, seg + 6, 'andamento', '{"impossivel": true}');
  perform set_config('request.jwt.claims', ado, true); execute 'set local role authenticated';
  update public.ra_desafios set meta = 4, meta_normal = 6, decisao = 'leve', semana_decidida = seg where id = oX;
  begin update public.ra_desafios set meta = 3 where id = oX; ok := false; exception when others then ok := true; end;
  execute 'reset role';
  ok := ok and (select meta from public.ra_desafios where id = oX) = 4 and (select meta_normal from public.ra_desafios where id = oX) = 6;
  r := r || case when ok then 'OK  ' else 'FALHOU ' end || E'T11c "Pegar mais leve" funciona na semana impossível (6 vira 4) e não repete\n';
  if ok then nok := nok + 1; else nfalha := nfalha + 1; end if;
  perform set_config('request.jwt.claims', ado, true); execute 'set local role authenticated';
  update public.ra_desafios set meta = 6, meta_normal = null, decisao = null where id = oX;
  execute 'reset role';
  ok := (select meta from public.ra_desafios where id = oX) = 6 and (select meta_normal from public.ra_desafios where id = oX) is null;
  r := r || case when ok then 'OK  ' else 'FALHOU ' end || E'T11d "Subir de novo" volta à meta normal\n';
  if ok then nok := nok + 1; else nfalha := nfalha + 1; end if;
  -- As funções do beelo continuam funcionando na sessão do adolescente (encerrar o próprio desafio).
  perform set_config('request.jwt.claims', ado, true); execute 'set local role authenticated';
  perform public.ra_desafio_encerrar(oX);
  execute 'reset role';
  ok := not (select ativo from public.ra_desafios where id = oX);
  r := r || case when ok then 'OK  ' else 'FALHOU ' end || E'T11e Encerrar o próprio desafio pelo app continua funcionando\n';
  if ok then nok := nok + 1; else nfalha := nfalha + 1; end if;
  perform set_config('request.jwt.claims', pai, true); execute 'set local role authenticated';
  update public.ra_desafios set meta = 2, ciclo_semanas = 8 where id = g1;
  execute 'reset role';
  ok := (select meta from public.ra_desafios where id = g1) = 2 and (select ciclo_semanas from public.ra_desafios where id = g1) = 8;
  r := r || case when ok then 'OK  ' else 'FALHOU ' end || E'T11f O Responsável continua mudando meta e ciclo\n';
  if ok then nok := nok + 1; else nfalha := nfalha + 1; end if;

  -- ═══════════════════════════════════════════════════════════════════════════════════════
  -- ═══ SEÇÃO: Avisos (migração 0045): T3, T6, T7, T20, T26, T29, T30 e decisões D6, D7 ═══
  execute 'reset role';
  insert into auth.users(id, instance_id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at) values
    (mU, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'co-mae@teste.local', '{}', '{}', now(), now()),
    (vU, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'co-vovo@teste.local', '{}', '{}', now(), now());
  insert into public.ra_membros(familia_id, email, nome, papel, user_id, funcao) values (fam, 'co-mae@teste.local', 'Mãe', 'gestor', mU, 'pai') returning id into mae_id;
  -- Vovó: papel "Outro" com a chave "Confere tarefas" ligada e tempo de tela ligado.
  insert into public.ra_membros(familia_id, email, nome, papel, user_id, funcao, permissoes, tela_ativo)
  values (fam, 'co-vovo@teste.local', 'Vovó', 'filho', vU, 'outro', '{"conferir": true}', true) returning id into vo_id;
  mae := json_build_object('sub', mU, 'email', 'co-mae@teste.local', 'role', 'authenticated')::text;
  vovo := json_build_object('sub', vU, 'email', 'co-vovo@teste.local', 'role', 'authenticated')::text;
  update public.ra_membros set tela_ativo = true where id = A;

  -- ═══ T20 e D6: quem recebe o aviso de tarefa concluída ═══
  insert into public.ra_tarefas(familia_id, titulo, responsavel_id, tipo, data_inicio, criada_por) values (fam, 'Pagar a conta de luz', G, 'pontual', hoje, G) returning id into tk1;
  insert into public.ra_ocorrencias(tarefa_id, familia_id, membro_id, data, status) values (tk1, fam, G, hoje, 'pendente')
    on conflict (tarefa_id, data) do update set status = 'pendente' returning id into oc1;
  insert into public.ra_tarefas(familia_id, titulo, responsavel_id, tipo, data_inicio, criada_por) values (fam, 'Regar as plantas', A, 'pontual', hoje, G) returning id into tk2;
  insert into public.ra_ocorrencias(tarefa_id, familia_id, membro_id, data, status) values (tk2, fam, A, hoje, 'pendente')
    on conflict (tarefa_id, data) do update set status = 'pendente' returning id into oc2;
  delete from public.ra_notificacoes where familia_id = fam;
  perform set_config('request.jwt.claims', pai, true); execute 'set local role authenticated';
  perform public.ra_concluir2(oc1, null, null);
  execute 'reset role';
  select count(*) into n from public.ra_notificacoes where para_membro = G and titulo like 'Pai concluiu:%';
  select count(*) into n2 from public.ra_notificacoes where para_membro = mae_id and titulo = 'Pai concluiu: Pagar a conta de luz' and link = '/painel';
  ok := n = 0 and n2 = 1;
  r := r || case when ok then 'OK  ' else 'FALHOU ' end || format(E'T20a Quem concluiu não recebe o próprio aviso; o outro Responsável recebe (%s para quem fez, %s para a Mãe)\n', n, n2);
  if ok then nok := nok + 1; else nfalha := nfalha + 1; end if;
  select count(*) into n from public.ra_notificacoes where para_membro = vo_id and titulo = 'Pai concluiu: Pagar a conta de luz' and link = '/agenda';
  select count(*) into n2 from public.ra_notificacoes where para_membro = A and titulo like 'Pai concluiu:%';
  ok := n = 1 and n2 = 0;
  r := r || case when ok then 'OK  ' else 'FALHOU ' end || format(E'D6a Quem tem a chave "Confere tarefas" recebe "concluiu" e abre na Agenda; quem não tem não recebe (%s, %s)\n', n, n2);
  if ok then nok := nok + 1; else nfalha := nfalha + 1; end if;
  -- A Vovó desliga o aviso em Meu perfil; o Caio conclui a tarefa dele.
  perform set_config('request.jwt.claims', vovo, true); execute 'set local role authenticated';
  perform public.ra_minhas_notif('{"concluida": "nenhuma"}'::jsonb);
  execute 'reset role';
  delete from public.ra_notificacoes where familia_id = fam;
  perform set_config('request.jwt.claims', ado, true); execute 'set local role authenticated';
  perform public.ra_concluir2(oc2, null, null);
  execute 'reset role';
  select count(*) into n from public.ra_notificacoes where para_membro in (G, mae_id) and titulo = 'Caio concluiu: Regar as plantas' and link = '/painel';
  select count(*) into n2 from public.ra_notificacoes where para_membro in (vo_id, A) and titulo like 'Caio concluiu:%';
  ok := n = 2 and n2 = 0;
  r := r || case when ok then 'OK  ' else 'FALHOU ' end || format(E'D6b Quem confere pode desligar esse aviso; os Responsáveis continuam recebendo (%s Responsáveis, %s outros)\n', n, n2);
  if ok then nok := nok + 1; else nfalha := nfalha + 1; end if;
  -- Aviso automático: sem ninguém logado (é assim que o servidor de avisos chama).
  delete from public.ra_notificacoes where familia_id = fam;
  perform set_config('request.jwt.claims', '', true);
  perform public.ra_notificar_gestores_tipo(fam, 'convite', 'Aviso automático de teste', '/config');
  select count(*) into n from public.ra_notificacoes where para_membro in (G, mae_id) and titulo = 'Aviso automático de teste' and link = '/config';
  select count(*) into n2 from public.ra_notificacoes where para_membro in (vo_id, A) and titulo = 'Aviso automático de teste';
  ok := n = 2 and n2 = 0;
  r := r || case when ok then 'OK  ' else 'FALHOU ' end || format(E'T20b Aviso automático continua indo para todos os Responsáveis, e só para eles (%s, %s)\n', n, n2);
  if ok then nok := nok + 1; else nfalha := nfalha + 1; end if;

  -- ═══ T3 e T6: avisos no celular controlados por aparelho ═══
  perform public.ra_push_definir_segredo(sgr);
  delete from public.ra_notificacoes where familia_id = fam;
  perform set_config('request.jwt.claims', pai, true); execute 'set local role authenticated';
  begin perform public.ra_push_inscrever('https://push.exemplo/co-pai', 'k', 'a', 'Teste'); ok := false; msg := '';
  exception when others then ok := true; get stacked diagnostics msg = message_text; end;
  perform public.ra_push_inscrever(e_pai1, 'k', 'a', 'Android · Chrome');
  perform public.ra_push_inscrever('https://web.push.apple.com/co-pai-2', 'k', 'a', 'iPhone/iPad · Safari');
  perform public.ra_push_teste(); perform public.ra_push_teste();
  execute 'reset role';
  select id into ap1 from public.ra_push_inscricoes where endpoint = e_pai1;
  select id into ap2 from public.ra_push_inscricoes where endpoint = 'https://web.push.apple.com/co-pai-2';
  ok := ok and msg like 'Este navegador%' and ap1 is not null and ap2 is not null;
  r := r || case when ok then 'OK  ' else 'FALHOU ' end || format(E'T3a Só entram aparelhos dos serviços oficiais de aviso: Google e Apple aceitos, outro endereço recusado (%s)\n', msg);
  if ok then nok := nok + 1; else nfalha := nfalha + 1; end if;
  select count(*) into n from public.ra_notificacoes where para_membro = G and titulo like 'Teste:%';
  select nf.id into nt1 from public.ra_notificacoes nf where nf.para_membro = G and nf.titulo like 'Teste:%' limit 1;
  ok := n = 1;
  r := r || case when ok then 'OK  ' else 'FALHOU ' end || format(E'T3b "Enviar um teste" duas vezes seguidas cria um aviso só (%s)\n', n);
  if ok then nok := nok + 1; else nfalha := nfalha + 1; end if;
  select count(*), count(distinct q.inscricao_id) into n, n2 from public.ra_push_fila(sgr, 200) q where q.notif_id = nt1;
  ok := n = 2 and n2 = 2;
  r := r || case when ok then 'OK  ' else 'FALHOU ' end || format(E'T6a A fila traz o aviso uma vez para cada aparelho da pessoa (%s linhas, %s aparelhos)\n', n, n2);
  if ok then nok := nok + 1; else nfalha := nfalha + 1; end if;
  -- O 1º aparelho recebeu; o 2º falhou.
  perform public.ra_push_concluir2(sgr, jsonb_build_array(jsonb_build_object('n', nt1, 'i', ap1)), array[ap2], null);
  select count(*) into n from public.ra_push_fila(sgr, 200) q where q.notif_id = nt1;
  ok := n = 0 and (select nf.push_em is null from public.ra_notificacoes nf where nf.id = nt1)
    and (select pi.falhas = 1 and pi.tentar_em > now() + interval '1 minute' and pi.tentar_em <= now() + interval '2 minutes' from public.ra_push_inscricoes pi where pi.id = ap2);
  r := r || case when ok then 'OK  ' else 'FALHOU ' end || format(E'T3c Aparelho que falhou fica esperando (2 minutos na 1ª vez) e o aviso continua guardado para ele (%s na fila)\n', n);
  if ok then nok := nok + 1; else nfalha := nfalha + 1; end if;
  update public.ra_push_inscricoes set tentar_em = now() - interval '1 second' where id = ap2;
  select count(*), count(*) filter (where q.inscricao_id = ap2) into n, n2 from public.ra_push_fila(sgr, 200) q where q.notif_id = nt1;
  ok := n = 1 and n2 = 1;
  r := r || case when ok then 'OK  ' else 'FALHOU ' end || format(E'T6b Passada a espera, o aviso volta só para o aparelho que não recebeu; o outro não recebe de novo (%s linhas)\n', n);
  if ok then nok := nok + 1; else nfalha := nfalha + 1; end if;
  perform public.ra_push_concluir2(sgr, jsonb_build_array(jsonb_build_object('n', nt1, 'i', ap2)), null, null);
  select count(*) into n from public.ra_push_fila(sgr, 200) q where q.notif_id = nt1;
  ok := n = 0 and (select nf.push_em is not null from public.ra_notificacoes nf where nf.id = nt1)
    and (select pi.falhas = 0 and pi.tentar_em is null from public.ra_push_inscricoes pi where pi.id = ap2)
    and (select count(*) from public.ra_push_envios where notif_id = nt1) = 0;
  r := r || case when ok then 'OK  ' else 'FALHOU ' end || E'T6c Entregue em todos os aparelhos, o aviso sai da fila e o aparelho que tinha falhado volta ao normal\n';
  if ok then nok := nok + 1; else nfalha := nfalha + 1; end if;
  -- 15 avisos para o Pai, com o 2º aparelho em espera.
  insert into public.ra_notificacoes(familia_id, para_membro, titulo, link) select fam, G, 'Aviso ' || x, '/painel' from generate_series(1, 15) x;
  update public.ra_push_inscricoes set falhas = 3, tentar_em = now() + interval '5 minutes' where id = ap2;
  select count(*), count(*) filter (where q.inscricao_id = ap1) into n, n2 from public.ra_push_fila(sgr, 200) q where q.inscricao_id in (ap1, ap2);
  ok := n = 10 and n2 = 10;
  r := r || case when ok then 'OK  ' else 'FALHOU ' end || format(E'T3d Aparelho em espera fica fora da fila e cada aparelho leva no máximo 10 avisos por volta (%s linhas, %s do aparelho bom)\n', n, n2);
  if ok then nok := nok + 1; else nfalha := nfalha + 1; end if;
  update public.ra_push_inscricoes set tentar_em = now() - interval '1 second' where id = ap2;
  select count(*), max(f.pos) filter (where f.inscricao_id = ap1), min(f.pos) filter (where f.inscricao_id = ap2) into n, n2, n3
    from public.ra_push_fila(sgr, 200) with ordinality as f(notif_id, inscricao_id, titulo, link, endpoint, p256dh, auth, nao_lidas, pos)
   where f.inscricao_id in (ap1, ap2);
  ok := n = 20 and n2 < n3;
  r := r || case when ok then 'OK  ' else 'FALHOU ' end || format(E'T3e Aparelho que já falhou vai para o fim da fila: quem está bom é atendido primeiro (%s linhas, bom até %s, ruim desde %s)\n', n, n2, n3);
  if ok then nok := nok + 1; else nfalha := nfalha + 1; end if;
  perform public.ra_push_concluir2(sgr, null, null, array[ap2]);
  ok := not exists (select 1 from public.ra_push_inscricoes where id = ap2);
  r := r || case when ok then 'OK  ' else 'FALHOU ' end || E'T3f Aparelho que não existe mais sai do cadastro\n';
  if ok then nok := nok + 1; else nfalha := nfalha + 1; end if;
  perform set_config('request.jwt.claims', pai, true); execute 'set local role authenticated';
  perform public.ra_push_inscrever('https://updates.push.services.mozilla.com/wpush/v2/co-pai-3', 'k', 'a', 'Windows · Firefox');
  execute 'reset role';
  select id into ap3 from public.ra_push_inscricoes where endpoint = 'https://updates.push.services.mozilla.com/wpush/v2/co-pai-3';
  select count(*) into n from public.ra_push_fila(sgr, 200) q where q.inscricao_id = ap3;
  insert into public.ra_notificacoes(familia_id, para_membro, titulo, link) values (fam, G, 'Aviso depois do aparelho novo', '/painel');
  select count(*) into n2 from public.ra_push_fila(sgr, 200) q where q.inscricao_id = ap3;
  ok := ap3 is not null and n = 0 and n2 = 1;
  r := r || case when ok then 'OK  ' else 'FALHOU ' end || format(E'T6d Aparelho que acabou de ligar os avisos não recebe os antigos de uma vez; recebe do próximo em diante (%s antigos, %s novo)\n', n, n2);
  if ok then nok := nok + 1; else nfalha := nfalha + 1; end if;
  ok := true;
  begin perform * from public.ra_push_fila('segredo-errado-segredo-errado-xx'); ok := false; exception when others then null; end;
  begin perform public.ra_push_concluir2('segredo-errado-segredo-errado-xx', null, null, null); ok := false; exception when others then null; end;
  execute 'set local role anon';   -- o servidor de avisos chama como visitante, com o segredo
  begin perform * from public.ra_push_fila(sgr); exception when others then ok := false; end;
  execute 'reset role';
  r := r || case when ok then 'OK  ' else 'FALHOU ' end || E'T3g A fila nova só responde a quem tem o segredo do servidor\n';
  if ok then nok := nok + 1; else nfalha := nfalha + 1; end if;

  -- ═══ T7: de quem é o aparelho ═══
  perform set_config('request.jwt.claims', pai, true); execute 'set local role authenticated';
  v := public.ra_push_conferir(e_pai1);
  execute 'reset role';
  perform set_config('request.jwt.claims', ado, true); execute 'set local role authenticated';
  msg := public.ra_push_conferir(e_pai1);
  txt := public.ra_push_conferir('https://fcm.googleapis.com/fcm/send/nao-existe');
  execute 'reset role';
  ok := v = 'meu' and msg = 'outro' and txt = 'livre' and exists (select 1 from public.ra_push_inscricoes where id = ap1);
  r := r || case when ok then 'OK  ' else 'FALHOU ' end || format(E'T7a O app sabe de quem é o aparelho: meu, de outra pessoa ou livre. Só perguntar não muda nada (%s, %s, %s)\n', v, msg, txt);
  if ok then nok := nok + 1; else nfalha := nfalha + 1; end if;
  perform set_config('request.jwt.claims', ado, true); execute 'set local role authenticated';
  v := public.ra_push_conferir(e_pai1, true);
  execute 'reset role';
  ok := v = 'livre' and not exists (select 1 from public.ra_push_inscricoes where id = ap1);
  r := r || case when ok then 'OK  ' else 'FALHOU ' end || format(E'T7b Outra pessoa entrou no aparelho: o cadastro de quem saiu é tirado e os avisos dela param de chegar ali (%s)\n', v);
  if ok then nok := nok + 1; else nfalha := nfalha + 1; end if;
  perform set_config('request.jwt.claims', ado, true); execute 'set local role authenticated';
  perform public.ra_push_inscrever(e_pai1, 'k2', 'a2', 'Android · Chrome');
  v := public.ra_push_conferir(e_pai1);
  for x in 1..11 loop perform public.ra_push_inscrever('https://fcm.googleapis.com/fcm/send/co-caio-' || x, 'k', 'a', 'Aparelho ' || x); end loop;
  execute 'reset role';
  ok := v = 'meu' and (select pi.membro_id from public.ra_push_inscricoes pi where pi.endpoint = e_pai1 limit 1) is not distinct from A
     or v = 'meu' and not exists (select 1 from public.ra_push_inscricoes pi where pi.endpoint = e_pai1);
  r := r || case when ok then 'OK  ' else 'FALHOU ' end || format(E'T7c Quem entrou liga os avisos e o aparelho passa a ser dele (%s)\n', v);
  if ok then nok := nok + 1; else nfalha := nfalha + 1; end if;
  select count(*) into n from public.ra_push_inscricoes where membro_id = A;
  ok := n = 10 and exists (select 1 from public.ra_push_inscricoes where endpoint = 'https://fcm.googleapis.com/fcm/send/co-caio-11');
  r := r || case when ok then 'OK  ' else 'FALHOU ' end || format(E'T3h No máximo 10 aparelhos por pessoa, e o que acabou de entrar nunca é o que sai (%s)\n', n);
  if ok then nok := nok + 1; else nfalha := nfalha + 1; end if;

  -- ═══ T30: quem usa o app não muda o link do aviso ═══
  insert into public.ra_notificacoes(familia_id, para_membro, titulo, link) values (fam, G, 'Aviso com link', '/painel') returning id into nt1;
  perform set_config('request.jwt.claims', pai, true); execute 'set local role authenticated';
  begin update public.ra_notificacoes set link = 'https://exemplo.invalid/' where id = nt1; ok := false; exception when others then ok := true; end;
  update public.ra_notificacoes set lida = true where id = nt1;
  execute 'reset role';
  ok := ok and (select nf.link = '/painel' and nf.lida from public.ra_notificacoes nf where nf.id = nt1);
  r := r || case when ok then 'OK  ' else 'FALHOU ' end || E'T30a Pelo app só dá para marcar o aviso como lido; o link não muda\n';
  if ok then nok := nok + 1; else nfalha := nfalha + 1; end if;

  -- ═══ D7: aviso quando nasce um desafio ou um combinado de tempo de tela ═══
  update public.ra_desafios set ativo = false where familia_id = fam;   -- libera o limite de desafios por pessoa
  delete from public.ra_notificacoes where familia_id = fam;
  perform set_config('request.jwt.claims', pai, true); execute 'set local role authenticated';
  insert into public.ra_desafios(familia_id, membro_id, titulo, tipo, alvo, meta, recompensa, criado_por) values (fam, A, 'Rei da leitura', 'dias', 'todas', 3, 'nenhuma', G);
  insert into public.ra_desafios(familia_id, membro_id, titulo, tipo, alvo, meta, recompensa, criado_por) values (fam, null, 'Jantar sem telas', 'dias', 'todas', 3, 'nenhuma', G);
  execute 'reset role';
  perform set_config('request.jwt.claims', ado, true); execute 'set local role authenticated';
  insert into public.ra_desafios(familia_id, membro_id, titulo, tipo, alvo, meta, recompensa, criado_por) values (fam, A, 'Meu desafio', 'dias', 'todas', 3, 'nenhuma', A);
  execute 'reset role';
  select count(*) into n from public.ra_notificacoes where para_membro = A and titulo = 'Você tem um desafio novo: Rei da leitura' and link = '/desafios';
  select count(*) into n2 from public.ra_notificacoes where para_membro = G and titulo like '%desafio novo:%';
  ok := n = 1 and n2 = 0;
  r := r || case when ok then 'OK  ' else 'FALHOU ' end || format(E'D7a Desafio criado pelo Responsável avisa a pessoa; quem criou não recebe (%s, %s)\n', n, n2);
  if ok then nok := nok + 1; else nfalha := nfalha + 1; end if;
  select count(*) into n from public.ra_notificacoes where para_membro in (A, mae_id, vo_id) and titulo = 'A família tem um desafio novo: Jantar sem telas' and link = '/desafios';
  select count(*) into n2 from public.ra_notificacoes where titulo in ('Você tem um desafio novo: Meu desafio', 'A família tem um desafio novo: Meu desafio');
  ok := n = 3 and n2 = 0;
  r := r || case when ok then 'OK  ' else 'FALHOU ' end || format(E'D7b Desafio da família avisa todos, menos quem criou; o que a própria pessoa escolheu não gera aviso (%s, %s)\n', n, n2);
  if ok then nok := nok + 1; else nfalha := nfalha + 1; end if;
  delete from public.ra_notificacoes where familia_id = fam;
  perform set_config('request.jwt.claims', pai, true); execute 'set local role authenticated';
  -- O mesmo Salvar pode gravar mais de uma linha (o combinado novo e o resto do antigo).
  insert into public.ra_tela_previsto(familia_id, membro_id, formato, dias_semana, vigencia_inicio, fixado, min_celular, criado_por) values (fam, A, 'aparelho', '{1,2,3}', hoje, true, 120, G);
  insert into public.ra_tela_previsto(familia_id, membro_id, formato, dias_semana, vigencia_inicio, fixado, min_celular, criado_por) values (fam, A, 'aparelho', '{4,5}', hoje, true, 90, G);
  insert into public.ra_tela_previsto(familia_id, membro_id, formato, dias_semana, vigencia_inicio, fixado, min_celular, criado_por) values (fam, vo_id, 'aparelho', '{1}', hoje, true, 60, G);
  execute 'reset role';
  perform set_config('request.jwt.claims', vovo, true); execute 'set local role authenticated';
  insert into public.ra_tela_previsto(familia_id, membro_id, formato, dias_semana, vigencia_inicio, fixado, min_celular, criado_por) values (fam, vo_id, 'aparelho', '{2}', hoje, true, 60, vo_id);
  execute 'reset role';
  select count(*) into n from public.ra_notificacoes where para_membro = A and titulo = 'Tempo de tela: tem combinado novo para você.' and link = '/hoje';
  select count(*) into n2 from public.ra_notificacoes where para_membro = vo_id and titulo = 'Tempo de tela: tem combinado novo para você.' and link = '/tela';
  select count(*) into n3 from public.ra_notificacoes where familia_id = fam and titulo = 'Tempo de tela: tem combinado novo para você.';
  ok := n = 1 and n2 = 1 and n3 = 2;
  r := r || case when ok then 'OK  ' else 'FALHOU ' end || format(E'D7c Combinado de tela definido por outra pessoa avisa uma vez só; o próprio não avisa (Caio %s em Hoje, Vovó %s na tela do Combinado, total %s)\n', n, n2, n3);
  if ok then nok := nok + 1; else nfalha := nfalha + 1; end if;

  -- ═══ T29: avisos do tempo de tela com o texto de hoje e o destino certo ═══
  delete from public.ra_notificacoes where familia_id = fam;
  txt := to_char(hoje + 1, 'DD/MM');
  perform set_config('request.jwt.claims', ado, true); execute 'set local role authenticated';
  perform public.ra_propor_tela(hoje + 1, 180, null, null, 'Trabalho da escola');
  execute 'reset role';
  select id into d1 from public.ra_tela_proposta where membro_id = A and status = 'pendente' limit 1;
  select count(*) into n from public.ra_notificacoes where para_membro in (G, mae_id) and titulo = 'Caio propôs outro tempo de tela para ' || txt and link = '/painel';
  ok := n = 2;
  r := r || case when ok then 'OK  ' else 'FALHOU ' end || format(E'T29a Pedido de tempo de tela: texto de hoje e abre no Painel, onde se responde (%s)\n', n);
  if ok then nok := nok + 1; else nfalha := nfalha + 1; end if;
  perform set_config('request.jwt.claims', pai, true); execute 'set local role authenticated';
  perform public.ra_responder_tela(d1, true);
  execute 'reset role';
  select count(*) into n from public.ra_notificacoes where para_membro = A and titulo = 'Pedido de tempo de tela para ' || txt || ' aprovado' and link = '/hoje';
  select count(*) into n2 from public.ra_notificacoes where para_membro = A and titulo = 'Tempo de tela: tem combinado novo para você.';
  ok := n = 1 and n2 = 0;
  r := r || case when ok then 'OK  ' else 'FALHOU ' end || format(E'T29b Resposta ao pedido: texto de hoje, abre em Hoje e não repete o aviso de combinado novo (%s, %s)\n', n, n2);
  if ok then nok := nok + 1; else nfalha := nfalha + 1; end if;
  ok := public.ra_link_tela(G) = '/tela' and public.ra_link_tela(A) = '/hoje' and public.ra_link_tela(vo_id) = '/tela';
  update public.ra_membros set permissoes = permissoes || '{"lancar_previsto": true}' where id = A;
  ok := ok and public.ra_link_tela(A) = '/tela';
  update public.ra_membros set modo_crianca = true where id = A;
  ok := ok and public.ra_link_tela(A) = '/hoje';
  update public.ra_membros set modo_crianca = false, permissoes = permissoes - 'lancar_previsto' where id = A;
  r := r || case when ok then 'OK  ' else 'FALHOU ' end || E'T29c O aviso de tela abre na tela do Combinado só para quem tem essa tela; para os outros abre em Hoje\n';
  if ok then nok := nok + 1; else nfalha := nfalha + 1; end if;

  -- ═══ T26, T29 e T2: lembretes automáticos (ra_gerar_lembretes) ═══
  delete from public.ra_notificacoes where familia_id = fam;
  update public.ra_familias set conferir_auto = true where id = fam;
  -- Duas tarefas do Caio concluídas há 3 dias, sem foto: uma criada pelo Pai, outra criada pelo próprio Caio.
  insert into public.ra_tarefas(familia_id, titulo, responsavel_id, tipo, data_inicio, criada_por) values (fam, 'Criada pelo Pai', A, 'pontual', hoje - 3, G) returning id into tk1;
  insert into public.ra_tarefas(familia_id, titulo, responsavel_id, tipo, data_inicio, criada_por) values (fam, 'Criada pelo Caio', A, 'pontual', hoje - 3, A) returning id into tk2;
  insert into public.ra_ocorrencias(tarefa_id, familia_id, membro_id, data, status, concluida_em) values (tk1, fam, A, hoje - 3, 'cumprida', now() - interval '3 days')
    on conflict (tarefa_id, data) do update set status = 'cumprida', concluida_em = now() - interval '3 days', conferido = null returning id into oc1;
  insert into public.ra_ocorrencias(tarefa_id, familia_id, membro_id, data, status, concluida_em) values (tk2, fam, A, hoje - 3, 'cumprida', now() - interval '3 days')
    on conflict (tarefa_id, data) do update set status = 'cumprida', concluida_em = now() - interval '3 days', conferido = null returning id into oc2;
  -- Perto da meia-noite não dá para montar "daqui a 20 minutos" no mesmo dia: esses dois casos ficam para a próxima rodada.
  if agora::time between time '00:10' and time '23:30' then
    insert into public.ra_tarefas(familia_id, titulo, responsavel_id, tipo, data_inicio, hora_inicio, prioritaria, lembrete_min, criada_por)
    values (fam, 'Dentista', A, 'pontual', hoje, (agora + interval '20 minutes')::time, true, 30, G) returning id into tk3;
    insert into public.ra_ocorrencias(tarefa_id, familia_id, membro_id, data, hora_inicio, status) values (tk3, fam, A, hoje, (agora + interval '20 minutes')::time, 'pendente')
      on conflict (tarefa_id, data) do update set hora_inicio = excluded.hora_inicio, status = 'pendente', lembrete_em = null;
    update public.ra_tarefas set ativa = false where responsavel_id = A and especial = 'tela';
    insert into public.ra_tarefas(familia_id, titulo, responsavel_id, tipo, recorrencia, data_inicio, hora_inicio, especial, criada_por)
    values (fam, 'Lançar tempo de tela', A, 'recorrente', 'diaria', hoje, (agora - interval '5 minutes')::time, 'tela', G) returning id into tk4;
    insert into public.ra_ocorrencias(tarefa_id, familia_id, membro_id, data, hora_inicio, status) values (tk4, fam, A, hoje, (agora - interval '5 minutes')::time, 'pendente')
      on conflict (tarefa_id, data) do update set hora_inicio = excluded.hora_inicio, status = 'pendente', lembrete_em = null;
  end if;
  perform set_config('request.jwt.claims', '', true);
  perform public.ra_gerar_lembretes();
  ok := (select conferido from public.ra_ocorrencias where id = oc1) = 'conferido' and (select conferido from public.ra_ocorrencias where id = oc2) is null;
  r := r || case when ok then 'OK  ' else 'FALHOU ' end || E'T2d A conferência automática não vale para a tarefa que o próprio Acompanhado criou: essa espera um Responsável\n';
  if ok then nok := nok + 1; else nfalha := nfalha + 1; end if;
  if tk3 is not null then
    select nf.titulo into msg from public.ra_notificacoes nf where nf.para_membro = A and nf.titulo like '%: Dentista (às %' limit 1;
    ok := msg like 'Daqui a 20 min: Dentista (às %';
    r := r || case when ok then 'OK  ' else 'FALHOU ' end || format(E'T26a O lembrete diz o tempo que falta de verdade: lembrete de 30 min, criado faltando 20 (%s)\n', coalesce(msg, 'sem aviso'));
    if ok then nok := nok + 1; else nfalha := nfalha + 1; end if;
    select count(*) into n from public.ra_notificacoes where para_membro = A and titulo = 'Hora de lançar o tempo de tela' and link = '/hoje';
    ok := n = 1;
    r := r || case when ok then 'OK  ' else 'FALHOU ' end || format(E'T29d "Hora de lançar o tempo de tela" abre em Hoje, onde está a tarefa (%s)\n', n);
    if ok then nok := nok + 1; else nfalha := nfalha + 1; end if;
  else
    r := r || E'--  T26a e T29d não rodaram agora (perto da meia-noite). Rode de novo em outro horário.\n';
  end if;
  ok := public.ra_txt_falta(interval '14 minutes 20 seconds') = 'Daqui a 15 min' and public.ra_txt_falta(interval '59 minutes') = 'Daqui a 1 h'
    and public.ra_txt_falta(interval '7 minutes 30 seconds') = 'Daqui a 8 min' and public.ra_txt_falta(interval '50 seconds') = 'Daqui a pouco';
  r := r || case when ok then 'OK  ' else 'FALHOU ' end || E'T26b O tempo que falta é arredondado de 5 em 5 minutos (15 min, 1 h, 8 min, daqui a pouco)\n';
  if ok then nok := nok + 1; else nfalha := nfalha + 1; end if;

  -- ═══ T27 (migração 0046): chegada e tempo de tela não são concluídos como tarefa comum ═══
  delete from public.ra_notificacoes where familia_id = fam;
  insert into public.ra_tarefas(familia_id, titulo, responsavel_id, tipo, data_inicio, hora_inicio, especial, criada_por)
  values (fam, 'Chegar na natação', A, 'pontual', hoje, time '07:30', 'chegada', G) returning id into tk1;
  insert into public.ra_ocorrencias(tarefa_id, familia_id, membro_id, data, hora_inicio, status) values (tk1, fam, A, hoje, time '07:30', 'pendente')
    on conflict (tarefa_id, data) do update set status = 'pendente', concluida_em = null, conferido = null returning id into oc1;
  update public.ra_tarefas set ativa = false where responsavel_id = A and especial = 'tela';
  insert into public.ra_tarefas(familia_id, titulo, responsavel_id, tipo, data_inicio, especial, criada_por)
  values (fam, 'Lançar o tempo de tela', A, 'pontual', hoje, 'tela', G) returning id into tk2;
  insert into public.ra_ocorrencias(tarefa_id, familia_id, membro_id, data, status) values (tk2, fam, A, hoje, 'pendente')
    on conflict (tarefa_id, data) do update set status = 'pendente', concluida_em = null, conferido = null returning id into oc2;
  perform set_config('request.jwt.claims', ado, true); execute 'set local role authenticated';
  ok := false; msg := 'aceitou';
  begin perform public.ra_concluir2(oc1, null, null); exception when others then get stacked diagnostics msg = message_text; ok := msg like 'Esta tarefa é de chegada%'; end;
  execute 'reset role';
  ok := ok and (select status from public.ra_ocorrencias where id = oc1) = 'pendente'
    and not exists (select 1 from public.ra_notificacoes where familia_id = fam and titulo like '%concluiu%');
  r := r || case when ok then 'OK  ' else 'FALHOU ' end || format(E'T27a Chegada não é concluída como tarefa comum, e ninguém recebe "concluiu" (%s)\n', msg);
  if ok then nok := nok + 1; else nfalha := nfalha + 1; end if;
  perform set_config('request.jwt.claims', ado, true); execute 'set local role authenticated';
  ok := false; msg := 'aceitou';
  begin perform public.ra_concluir(oc1, null); exception when others then get stacked diagnostics msg = message_text; ok := msg like 'Esta tarefa é de chegada%'; end;
  execute 'reset role';
  r := r || case when ok then 'OK  ' else 'FALHOU ' end || format(E'T27b A função antiga (ra_concluir) também recusa a chegada (%s)\n', msg);
  if ok then nok := nok + 1; else nfalha := nfalha + 1; end if;
  perform set_config('request.jwt.claims', ado, true); execute 'set local role authenticated';
  ok := false; msg := 'aceitou';
  begin perform public.ra_concluir2(oc2, null, null); exception when others then get stacked diagnostics msg = message_text; ok := msg like 'Esta tarefa fica pronta quando o tempo de tela%'; end;
  execute 'reset role';
  ok := ok and (select status from public.ra_ocorrencias where id = oc2) = 'pendente';
  r := r || case when ok then 'OK  ' else 'FALHOU ' end || format(E'T27c A tarefa de tempo de tela também não é concluída como tarefa comum (%s)\n', msg);
  if ok then nok := nok + 1; else nfalha := nfalha + 1; end if;
  -- O caminho certo continua funcionando: o botão de chegada marca, grava a hora e avisa os Responsáveis.
  perform set_config('request.jwt.claims', ado, true); execute 'set local role authenticated';
  perform public.ra_cheguei(oc1);
  execute 'reset role';
  select count(*) into n from public.ra_notificacoes where familia_id = fam and para_membro = G and titulo like 'Caio chegou na natação, %';
  ok := (select status from public.ra_ocorrencias where id = oc1) = 'cumprida' and n = 1;
  r := r || case when ok then 'OK  ' else 'FALHOU ' end || format(E'T27d O botão de chegada continua marcando e avisando o Responsável (%s aviso)\n', n);
  if ok then nok := nok + 1; else nfalha := nfalha + 1; end if;
  -- Tarefa comum continua sendo concluída como sempre.
  insert into public.ra_tarefas(familia_id, titulo, responsavel_id, tipo, data_inicio, criada_por) values (fam, 'Guardar a mochila', A, 'pontual', hoje, G) returning id into tk3;
  insert into public.ra_ocorrencias(tarefa_id, familia_id, membro_id, data, status) values (tk3, fam, A, hoje, 'pendente')
    on conflict (tarefa_id, data) do update set status = 'pendente', concluida_em = null, conferido = null returning id into oc2;
  perform set_config('request.jwt.claims', ado, true); execute 'set local role authenticated';
  perform public.ra_concluir2(oc2, null, null);
  execute 'reset role';
  ok := (select status from public.ra_ocorrencias where id = oc2) = 'cumprida';
  r := r || case when ok then 'OK  ' else 'FALHOU ' end || E'T27e Tarefa comum continua sendo concluída normalmente\n';
  if ok then nok := nok + 1; else nfalha := nfalha + 1; end if;

  -- ═══ T10 e D2 (migração 0047): as regras de lançar o tempo de tela valem também no banco ═══
  -- Caio (Acompanhado) grava direto na tabela, como quem conhece o caminho técnico. tk2 é a tarefa "Lançar o tempo de tela" dele (do T27).
  v := fam::text || '/' || A::text || '/print-da-trilha.jpg';
  update public.ra_tarefas set hora_inicio = null, hora_fim = null where id = tk2;
  delete from public.ra_tela_real where membro_id in (A, G, vo_id);
  -- T10a: dia que ainda vem, e o próprio dia de hoje.
  perform set_config('request.jwt.claims', ado, true); execute 'set local role authenticated';
  ok := false; msg := 'aceitou';
  begin insert into public.ra_tela_real(familia_id, membro_id, data, min_celular, min_total, foto_celular) values (fam, A, hoje + 1, 30, 30, v);
  exception when others then get stacked diagnostics msg = message_text; ok := msg = 'Só dá para lançar o tempo de tela de ontem.'; end;
  txt := 'aceitou';
  begin insert into public.ra_tela_real(familia_id, membro_id, data, min_celular, min_total, foto_celular) values (fam, A, hoje, 30, 30, v); ok := false;
  exception when others then get stacked diagnostics txt = message_text; ok := ok and txt = 'Só dá para lançar o tempo de tela de ontem.'; end;
  execute 'reset role';
  r := r || case when ok then 'OK  ' else 'FALHOU ' end || format(E'T10a O Acompanhado não lança dia que ainda vem nem o dia de hoje (amanhã: %s; hoje: %s)\n', msg, txt);
  if ok then nok := nok + 1; else nfalha := nfalha + 1; end if;
  -- T10b: dia antigo, sem justificativa esperando resposta.
  perform set_config('request.jwt.claims', ado, true); execute 'set local role authenticated';
  ok := false; msg := 'aceitou';
  begin insert into public.ra_tela_real(familia_id, membro_id, data, min_celular, min_total, foto_celular) values (fam, A, hoje - 10, 30, 30, v);
  exception when others then get stacked diagnostics msg = message_text; ok := msg = 'Só dá para lançar o tempo de tela de ontem.'; end;
  execute 'reset role';
  r := r || case when ok then 'OK  ' else 'FALHOU ' end || format(E'T10b O Acompanhado não lança um dia de 10 dias atrás (%s)\n', msg);
  if ok then nok := nok + 1; else nfalha := nfalha + 1; end if;
  -- T10c: o dia de ontem, antes da hora combinada. A hora de teste é "daqui a 1 hora" (por isso não roda perto da meia-noite).
  if agora::time < time '22:55' then
    update public.ra_tarefas set hora_inicio = (agora::time + interval '1 hour')::time where id = tk2;
    perform set_config('request.jwt.claims', ado, true); execute 'set local role authenticated';
    ok := false; msg := 'aceitou';
    begin insert into public.ra_tela_real(familia_id, membro_id, data, min_celular, min_total, foto_celular) values (fam, A, hoje - 1, 30, 30, v);
    exception when others then get stacked diagnostics msg = message_text;
      ok := msg = 'Ainda não é a hora de lançar. Volte a partir das ' || to_char((agora::time + interval '1 hour')::time, 'HH24"h"MI') || ', combinado?'; end;
    execute 'reset role';
    r := r || case when ok then 'OK  ' else 'FALHOU ' end || format(E'T10c O dia de ontem não é lançado antes da hora combinada (%s)\n', msg);
    if ok then nok := nok + 1; else nfalha := nfalha + 1; end if;
  else
    r := r || E'--  T10c não rodou agora (perto da meia-noite). Rode de novo em outro horário.\n';
  end if;
  -- D2: com a hora já aberta, falta só a foto. Cada aparelho lançado pede a sua; no formato "Total", uma foto.
  update public.ra_tarefas set hora_inicio = time '00:00' where id = tk2;
  perform set_config('request.jwt.claims', ado, true); execute 'set local role authenticated';
  ok := false; msg := 'aceitou';
  begin insert into public.ra_tela_real(familia_id, membro_id, data, min_celular, min_total) values (fam, A, hoje - 1, 30, 30);
  exception when others then get stacked diagnostics msg = message_text; ok := msg = 'Falta a foto do celular. Toque na câmera ou na galeria.'; end;
  execute 'reset role';
  r := r || case when ok then 'OK  ' else 'FALHOU ' end || format(E'D2a  Sem a foto do celular o lançamento não é aceito (%s)\n', msg);
  if ok then nok := nok + 1; else nfalha := nfalha + 1; end if;
  perform set_config('request.jwt.claims', ado, true); execute 'set local role authenticated';
  ok := false; msg := 'aceitou';
  begin insert into public.ra_tela_real(familia_id, membro_id, data, min_celular, min_computador, min_total, foto_celular) values (fam, A, hoje - 1, 30, 45, 75, v);
  exception when others then get stacked diagnostics msg = message_text; ok := msg = 'Falta a foto do computador. Toque na câmera ou na galeria.'; end;
  execute 'reset role';
  r := r || case when ok then 'OK  ' else 'FALHOU ' end || format(E'D2b  Com celular e computador, cada um pede a sua foto (%s)\n', msg);
  if ok then nok := nok + 1; else nfalha := nfalha + 1; end if;
  perform set_config('request.jwt.claims', ado, true); execute 'set local role authenticated';
  ok := false; msg := 'aceitou';
  begin insert into public.ra_tela_real(familia_id, membro_id, data, min_total) values (fam, A, hoje - 1, 90);
  exception when others then get stacked diagnostics msg = message_text; ok := msg = 'Falta a foto do tempo de tela. Toque na câmera ou na galeria.'; end;
  execute 'reset role';
  r := r || case when ok then 'OK  ' else 'FALHOU ' end || format(E'D2c  No formato "Total" também precisa de uma foto (%s)\n', msg);
  if ok then nok := nok + 1; else nfalha := nfalha + 1; end if;
  perform set_config('request.jwt.claims', ado, true); execute 'set local role authenticated';
  ok := false; msg := 'aceitou';
  begin insert into public.ra_tela_real(familia_id, membro_id, data, min_celular, min_total, foto_celular) values (fam, A, hoje - 1, 30, 30, fam::text || '/' || G::text || '/foto-do-pai.jpg');
  exception when others then get stacked diagnostics msg = message_text; ok := msg like 'Foto inválida.%'; end;
  execute 'reset role';
  r := r || case when ok then 'OK  ' else 'FALHOU ' end || format(E'D2d  Foto de outra pessoa não vale como foto do lançamento (%s)\n', msg);
  if ok then nok := nok + 1; else nfalha := nfalha + 1; end if;
  select count(*) into n from public.ra_tela_real where membro_id = A;
  ok := n = 0 and (select status from public.ra_ocorrencias where id = oc2) is not null;
  r := r || case when ok then 'OK  ' else 'FALHOU ' end || format(E'T10d Nenhuma das tentativas recusadas ficou gravada (%s linha)\n', n);
  if ok then nok := nok + 1; else nfalha := nfalha + 1; end if;
  -- T10e: o caminho certo continua funcionando. Ontem, depois da hora, com a foto: grava e a tarefa de hoje fica pronta.
  insert into public.ra_ocorrencias(tarefa_id, familia_id, membro_id, data, status) values (tk2, fam, A, hoje, 'pendente')
    on conflict (tarefa_id, data) do update set status = 'pendente', concluida_em = null, conferido = null returning id into oc1;
  perform set_config('request.jwt.claims', ado, true); execute 'set local role authenticated';
  ok := true; msg := 'aceitou';
  begin insert into public.ra_tela_real(familia_id, membro_id, data, min_celular, min_total, foto_celular) values (fam, A, hoje - 1, 30, 30, v);
  exception when others then get stacked diagnostics msg = message_text; ok := false; end;
  execute 'reset role';
  ok := ok and (select status from public.ra_ocorrencias where id = oc1) = 'cumprida';
  r := r || case when ok then 'OK  ' else 'FALHOU ' end || format(E'T10e Ontem, depois da hora e com a foto: grava e a tarefa "Lançar o tempo de tela" de hoje fica pronta (%s)\n', msg);
  if ok then nok := nok + 1; else nfalha := nfalha + 1; end if;
  -- T10f: corrigir o lançamento de ontem no mesmo dia continua valendo (com foto nova); sem foto, não.
  perform set_config('request.jwt.claims', ado, true); execute 'set local role authenticated';
  ok := true; msg := 'aceitou';
  begin update public.ra_tela_real set min_celular = 45, min_total = 45 where membro_id = A and data = hoje - 1;
  exception when others then get stacked diagnostics msg = message_text; ok := false; end;
  txt := 'aceitou';
  begin update public.ra_tela_real set min_celular = 50, min_total = 50, foto_celular = null where membro_id = A and data = hoje - 1; ok := false;
  exception when others then get stacked diagnostics txt = message_text; ok := ok and txt = 'Falta a foto do celular. Toque na câmera ou na galeria.'; end;
  execute 'reset role';
  ok := ok and (select min_celular from public.ra_tela_real where membro_id = A and data = hoje - 1) = 45;
  r := r || case when ok then 'OK  ' else 'FALHOU ' end || format(E'T10f A correção de ontem no mesmo dia continua valendo, e também pede a foto (com foto: %s; sem foto: %s)\n', msg, txt);
  if ok then nok := nok + 1; else nfalha := nfalha + 1; end if;
  -- T10g: dia mais antigo só enquanto a tarefa daquele dia espera a resposta de uma justificativa ("Ficou de outro dia" no Hoje).
  insert into public.ra_ocorrencias(tarefa_id, familia_id, membro_id, data, status, justificativa, justificativa_status, justificada_em)
  values (tk2, fam, A, hoje - 2, 'pendente', 'Esqueci de lançar', 'pendente', now())
    on conflict (tarefa_id, data) do update set status = 'pendente', justificativa = 'Esqueci de lançar', justificativa_status = 'pendente', concluida_em = null returning id into oc1;
  perform set_config('request.jwt.claims', ado, true); execute 'set local role authenticated';
  ok := true; msg := 'aceitou';
  begin insert into public.ra_tela_real(familia_id, membro_id, data, min_celular, min_total, foto_celular) values (fam, A, hoje - 3, 40, 40, v);
  exception when others then get stacked diagnostics msg = message_text; ok := false; end;
  execute 'reset role';
  ok := ok and (select status from public.ra_ocorrencias where id = oc1) = 'cumprida';
  r := r || case when ok then 'OK  ' else 'FALHOU ' end || format(E'T10g Dia antigo com justificativa esperando resposta ainda pode ser lançado (%s)\n', msg);
  if ok then nok := nok + 1; else nfalha := nfalha + 1; end if;
  -- Depois de respondida a justificativa (ou sem ela), o dia antigo fecha.
  insert into public.ra_ocorrencias(tarefa_id, familia_id, membro_id, data, status, justificativa, justificativa_status, justificada_em)
  values (tk2, fam, A, hoje - 4, 'pendente', 'Esqueci de lançar', 'aceita', now())
    on conflict (tarefa_id, data) do update set status = 'pendente', justificativa = 'Esqueci de lançar', justificativa_status = 'aceita', concluida_em = null;
  perform set_config('request.jwt.claims', ado, true); execute 'set local role authenticated';
  ok := false; msg := 'aceitou';
  begin insert into public.ra_tela_real(familia_id, membro_id, data, min_celular, min_total, foto_celular) values (fam, A, hoje - 5, 40, 40, v);
  exception when others then get stacked diagnostics msg = message_text; ok := msg = 'Só dá para lançar o tempo de tela de ontem.'; end;
  execute 'reset role';
  r := r || case when ok then 'OK  ' else 'FALHOU ' end || format(E'T10h Com a justificativa já respondida, o dia antigo não é mais lançado (%s)\n', msg);
  if ok then nok := nok + 1; else nfalha := nfalha + 1; end if;
  -- T10i: em nome de outra pessoa continua recusado (já era assim, pela regra de acesso da tabela).
  perform set_config('request.jwt.claims', ado, true); execute 'set local role authenticated';
  ok := false; msg := 'aceitou';
  begin insert into public.ra_tela_real(familia_id, membro_id, data, min_celular, min_total, foto_celular) values (fam, G, hoje - 1, 30, 30, v);
  exception when others then get stacked diagnostics msg = message_text; ok := true; end;
  execute 'reset role';
  r := r || case when ok then 'OK  ' else 'FALHOU ' end || E'T10i O Acompanhado continua sem conseguir lançar em nome de outra pessoa\n';
  if ok then nok := nok + 1; else nfalha := nfalha + 1; end if;
  -- T10j: Responsável e "Outro" continuam como antes: qualquer dia, sem hora e sem foto.
  update public.ra_tarefas set hora_inicio = time '23:59' where id = tk2;
  perform set_config('request.jwt.claims', pai, true); execute 'set local role authenticated';
  ok := true; msg := 'aceitou';
  begin
    insert into public.ra_tela_real(familia_id, membro_id, data, min_celular, min_total) values (fam, G, hoje - 10, 30, 30);
    insert into public.ra_tela_real(familia_id, membro_id, data, min_celular, min_total) values (fam, G, hoje - 1, 30, 30);
  exception when others then get stacked diagnostics msg = message_text; ok := false; end;
  execute 'reset role';
  perform set_config('request.jwt.claims', vovo, true); execute 'set local role authenticated';
  txt := 'aceitou';
  begin insert into public.ra_tela_real(familia_id, membro_id, data, min_celular, min_total) values (fam, vo_id, hoje - 10, 30, 30);
  exception when others then get stacked diagnostics txt = message_text; ok := false; end;
  execute 'reset role';
  r := r || case when ok then 'OK  ' else 'FALHOU ' end || format(E'T10j Responsável e "Outro" continuam lançando como antes (Pai: %s; Vovó: %s)\n', msg, txt);
  if ok then nok := nok + 1; else nfalha := nfalha + 1; end if;

  execute 'reset role';
  raise exception E'\nTRILHA CORREÇÕES DE 03/12: % ok, % falharam\n%', nok, nfalha, r;
end $$;
