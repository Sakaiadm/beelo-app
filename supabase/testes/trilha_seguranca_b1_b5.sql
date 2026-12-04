-- @arquivo  trilha_seguranca_b1_b5.sql: testes do banco para dois itens da auditoria de segurança de 03/12 (B1 e B5, migração 0049).
-- @cuidado  roda numa transação e termina com RAISE EXCEPTION com o relatório: nada fica gravado.
-- @regra    B1: quem não é Responsável só grava e corrige o SEU lançamento de tempo de tela. Não mexe no do irmão,
--           não passa o seu para o nome do irmão e não lança no nome dele. O Responsável continua corrigindo o de todos.
-- @regra    B5: no máximo 10 relatos ("Reportar ou sugerir") por pessoa a cada hora. O 11º recebe uma frase em português,
--           que a tela mostra como está (lib/rede.js só esconde texto técnico). O limite é por pessoa, não por grupo.
-- @cuidado  As conferências rodam como a pessoa logada (papel "authenticated"), para as regras por linha (RLS) valerem.
--           Como dono do banco tudo passa, e o teste não provaria nada.
-- Uso: depois de rodar as migrações num Postgres local (veja testes/banco-local.sh):
--   psql -d ra -f supabase/testes/trilha_seguranca_b1_b5.sql
do $$
declare
  r text := ''; nok int := 0; nfalha int := 0; n int; v text; i int;
  ontem date := (now() at time zone 'America/Sao_Paulo')::date - 1;
  gU uuid := gen_random_uuid(); aU uuid := gen_random_uuid(); bU uuid := gen_random_uuid();
  fam uuid; G uuid; A uuid; B uuid; fa text; fb text;
begin
  insert into auth.users(id, instance_id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  values (gU, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'b1-pai@teste.local', '{}', '{}', now(), now()),
         (aU, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'b1-ana@teste.local', '{}', '{}', now(), now()),
         (bU, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'b1-beto@teste.local', '{}', '{}', now(), now());
  insert into public.ra_familias(nome) values ('TESTE B1 B5') returning id into fam;
  insert into public.ra_membros(familia_id, email, nome, papel, user_id) values (fam, 'b1-pai@teste.local', 'Pai Teste', 'gestor', gU) returning id into G;
  insert into public.ra_membros(familia_id, email, nome, papel, user_id) values (fam, 'b1-ana@teste.local', 'Ana Teste', 'filho', aU) returning id into A;
  insert into public.ra_membros(familia_id, email, nome, papel, user_id) values (fam, 'b1-beto@teste.local', 'Beto Teste', 'filho', bU) returning id into B;
  fa := fam::text || '/' || A::text || '/uso.jpg'; fb := fam::text || '/' || B::text || '/uso.jpg';
  -- Cada um com o seu lançamento de ontem (gravado pelo dono do banco, só para montar a cena).
  insert into public.ra_tela_real(familia_id, membro_id, data, min_celular, min_total, foto_celular) values (fam, A, ontem, 60, 60, fa), (fam, B, ontem, 90, 90, fb);

  -- ═══ SEÇÃO: B1, com a Ana (Acompanhada) logada ═══
  perform set_config('request.jwt.claims', json_build_object('sub', aU, 'email', 'b1-ana@teste.local', 'role', 'authenticated')::text, true);

  execute 'set local role authenticated';
  begin update public.ra_tela_real set min_celular = 600, min_total = 600 where membro_id = B and data = ontem; get diagnostics n = row_count; v := n || ' linha';
  exception when others then v := sqlerrm; end;
  execute 'reset role';
  if (select min_total from public.ra_tela_real where membro_id = B and data = ontem) = 90 then nok := nok + 1; r := r || E'OK  1 A Ana não muda o lançamento do irmão (ele continua com 90 min)\n';
  else nfalha := nfalha + 1; r := r || 'FALHA 1 a Ana mudou o lançamento do Beto: ' || v || E'\n'; end if;

  execute 'set local role authenticated';
  begin update public.ra_tela_real set min_celular = 61, min_total = 61 where membro_id = A and data = ontem; get diagnostics n = row_count; v := n || ' linha';
  exception when others then v := sqlerrm; end;
  execute 'reset role';
  if v = '1 linha' then nok := nok + 1; r := r || E'OK  2 A Ana continua corrigindo o lançamento dela\n';
  else nfalha := nfalha + 1; r := r || 'FALHA 2 a Ana não corrigiu o próprio lançamento: ' || v || E'\n'; end if;

  -- Passar o lançamento dela para o nome do irmão, num dia em que ele ainda não lançou (era o furo do item B1).
  delete from public.ra_tela_real where membro_id = B;
  execute 'set local role authenticated';
  begin update public.ra_tela_real set membro_id = B, foto_celular = fb where membro_id = A and data = ontem; get diagnostics n = row_count; v := case when n = 0 then '0 linha' else 'passou' end;
  exception when others then v := sqlerrm; end;
  execute 'reset role';
  select count(*) into n from public.ra_tela_real where membro_id = B;
  if n = 0 and v <> 'passou' then nok := nok + 1; r := r || E'OK  3 A Ana não passa o lançamento dela para o nome do irmão\n';
  else nfalha := nfalha + 1; r := r || 'FALHA 3 lançamento passado para o Beto: ' || v || ', linhas dele: ' || n || E'\n'; end if;

  execute 'set local role authenticated';
  begin insert into public.ra_tela_real(familia_id, membro_id, data, min_celular, min_total, foto_celular) values (fam, B, ontem, 600, 600, fb); v := 'passou';
  exception when others then v := sqlerrm; end;
  execute 'reset role';
  select count(*) into n from public.ra_tela_real where membro_id = B;
  if n = 0 and v <> 'passou' then nok := nok + 1; r := r || E'OK  4 A Ana não lança tempo de tela no nome do irmão\n';
  else nfalha := nfalha + 1; r := r || 'FALHA 4 lançamento criado no nome do Beto: ' || v || E'\n'; end if;

  -- O jeito que a tela grava ("salvar por cima se já existe"), apontado para o irmão.
  insert into public.ra_tela_real(familia_id, membro_id, data, min_celular, min_total, foto_celular) values (fam, B, ontem, 90, 90, fb);
  execute 'set local role authenticated';
  begin insert into public.ra_tela_real(familia_id, membro_id, data, min_celular, min_total, foto_celular) values (fam, B, ontem, 600, 600, fb)
        on conflict (membro_id, data) do update set min_celular = excluded.min_celular, min_total = excluded.min_total; v := 'passou';
  exception when others then v := sqlerrm; end;
  execute 'reset role';
  if (select min_total from public.ra_tela_real where membro_id = B and data = ontem) = 90 and v <> 'passou' then nok := nok + 1; r := r || E'OK  5 "Salvar por cima" no nome do irmão também é barrado\n';
  else nfalha := nfalha + 1; r := r || 'FALHA 5 salvar por cima no nome do Beto: ' || v || E'\n'; end if;

  -- ═══ SEÇÃO: B1, com o Responsável logado ═══
  perform set_config('request.jwt.claims', json_build_object('sub', gU, 'email', 'b1-pai@teste.local', 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin update public.ra_tela_real set min_celular = 80, min_total = 80 where membro_id = B and data = ontem; get diagnostics n = row_count; v := n || ' linha';
  exception when others then v := sqlerrm; end;
  execute 'reset role';
  if v = '1 linha' and (select min_total from public.ra_tela_real where membro_id = B and data = ontem) = 80 then nok := nok + 1; r := r || E'OK  6 O Responsável continua corrigindo o lançamento de qualquer filho\n';
  else nfalha := nfalha + 1; r := r || 'FALHA 6 o Responsável não corrigiu o lançamento do Beto: ' || v || E'\n'; end if;

  -- ═══ SEÇÃO: B5, relatos por hora ═══
  perform set_config('request.jwt.claims', json_build_object('sub', aU, 'email', 'b1-ana@teste.local', 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  v := 'passou';
  begin for i in 1..10 loop perform public.ra_relatar('problema', 'Relato de teste número ' || i, null, 'Hoje (/hoje)', 'Acompanhado', 'teste'); end loop;
  exception when others then v := sqlerrm; end;
  execute 'reset role';
  select count(*) into n from public.ra_relatos where membro_id = A;
  if v = 'passou' and n = 10 then nok := nok + 1; r := r || E'OK  7 Os 10 primeiros relatos da hora entram\n';
  else nfalha := nfalha + 1; r := r || 'FALHA 7 relatos dentro do limite: ' || v || ', gravados: ' || n || E'\n'; end if;

  execute 'set local role authenticated';
  begin perform public.ra_relatar('problema', 'Relato de teste número 11', null, 'Hoje (/hoje)', 'Acompanhado', 'teste'); v := 'passou';
  exception when others then v := sqlerrm; end;
  execute 'reset role';
  select count(*) into n from public.ra_relatos where membro_id = A;
  if n = 10 and v = 'Você já enviou vários relatos agora. Tente de novo daqui a pouco.' then nok := nok + 1; r := r || E'OK  8 O 11º relato da hora é barrado, com a frase que a tela mostra\n';
  else nfalha := nfalha + 1; r := r || 'FALHA 8 relato acima do limite: ' || v || ', gravados: ' || n || E'\n'; end if;

  -- O limite é de cada pessoa: o irmão, que não mandou nada, manda normalmente.
  perform set_config('request.jwt.claims', json_build_object('sub', bU, 'email', 'b1-beto@teste.local', 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin perform public.ra_relatar('sugestao', 'Sugestão de teste do Beto', null, 'Hoje (/hoje)', 'Acompanhado', 'teste'); v := 'passou';
  exception when others then v := sqlerrm; end;
  execute 'reset role';
  if v = 'passou' then nok := nok + 1; r := r || E'OK  9 O limite é por pessoa: o irmão manda o relato dele\n';
  else nfalha := nfalha + 1; r := r || 'FALHA 9 relato do Beto: ' || v || E'\n'; end if;

  -- Passada uma hora, a pessoa volta a mandar (os 10 relatos da Ana ficam com 61 minutos).
  update public.ra_relatos set criado_em = now() - interval '61 minutes' where membro_id = A;
  perform set_config('request.jwt.claims', json_build_object('sub', aU, 'email', 'b1-ana@teste.local', 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin perform public.ra_relatar('problema', 'Relato de teste depois de uma hora', null, 'Hoje (/hoje)', 'Acompanhado', 'teste'); v := 'passou';
  exception when others then v := sqlerrm; end;
  execute 'reset role';
  if v = 'passou' then nok := nok + 1; r := r || E'OK  10 Depois de uma hora, a pessoa volta a mandar\n';
  else nfalha := nfalha + 1; r := r || 'FALHA 10 relato depois de uma hora: ' || v || E'\n'; end if;

  raise exception E'RELATORIO_TESTES\nAprovados: %  Falhas: %\n%', nok, nfalha, r;
end $$;
