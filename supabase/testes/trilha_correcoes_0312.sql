-- @arquivo trilha_correcoes_0312.sql: teste das correções dos testes de 03/12 (migrações 0044 em diante). Transação que termina em RAISE com o relatório.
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

  execute 'reset role';
  raise exception E'\nTRILHA CORREÇÕES DE 03/12: % ok, % falharam\n%', nok, nfalha, r;
end $$;
