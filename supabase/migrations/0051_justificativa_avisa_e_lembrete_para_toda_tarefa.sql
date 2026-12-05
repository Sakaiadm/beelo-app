-- @migracao 0051: T14 (aviso a quem justificou) e D5 (lembrete para toda tarefa com horário, com a opção "Na hora").
-- @altera   ra_tarefas (a constraint de lembrete_min passa a aceitar 0); ra_avaliar_justificativa (avisa quem justificou);
--           ra_gerar_lembretes (sem o filtro de Prioritária; "Na hora" avisa de 0 a 30 min depois do horário).
-- @regra    Justificativa: quem justificou recebe "Justificativa aceita: <tarefa>" ou "Justificativa não aceita: <tarefa>",
--           e o aviso leva para /hoje. Só Pai e Mãe da mesma família decidem.
-- @regra    Lembrete: 0 = "Na hora" (o aviso sai no horário, ou até 30 min depois se o envio atrasar).
--           15, 30 e 60 = antes do horário, como antes.
-- @cuidado  Não apaga nem muda dado de nenhuma família. Pode rodar mais de uma vez: a constraint é trocada de novo,
--           e a função só muda se ainda estiver na versão antiga.

-- D5 · a coluna lembrete_min aceita 0 ("Na hora"). Antes aceitava só 15, 30 ou 60.
alter table public.ra_tarefas drop constraint if exists ra_tarefas_lembrete_min_chk;
alter table public.ra_tarefas add constraint ra_tarefas_lembrete_min_chk check (lembrete_min is null or lembrete_min in (0, 15, 30, 60));

-- T14 · @rpc ra_avaliar_justificativa: guarda a resposta e avisa a pessoa que justificou.
-- @cuidado a função continua só para Pai e Mãe da mesma família; o aviso sai pela ra_notificar.
create or replace function public.ra_avaliar_justificativa(p_oc uuid, p_aceitar boolean) returns void
language plpgsql security definer set search_path = public as $$
declare o public.ra_ocorrencias;
begin
  if not public.ra_sou_gestor() then raise exception 'Apenas pais'; end if;
  update public.ra_ocorrencias set justificativa_status = case when p_aceitar then 'aceita' else 'recusada' end
   where id = p_oc and familia_id = public.ra_minha_familia()
   returning * into o;
  if found then
    perform public.ra_notificar(o.familia_id, o.membro_id,
      'Justificativa ' || case when p_aceitar then 'aceita' else 'não aceita' end || ': ' || (select t.titulo from public.ra_tarefas t where t.id = o.tarefa_id),
      '/hoje');
  end if;
  perform public.ra_log('avaliar_justificativa', jsonb_build_object('ocorrencia', p_oc, 'aceita', p_aceitar));
end $$;

-- D5 · @rpc ra_gerar_lembretes: o lembrete de tarefa com horário vale para toda tarefa (não só a Prioritária).
-- "Na hora" (0 minutos) avisa do horário até 30 min depois; os outros avisam antes do horário, como antes.
-- A função atual é lida do próprio banco e trocada trecho por trecho. Cada trecho tem que existir uma única vez,
-- senão a migração para sem mudar nada. Se a função já estiver na versão nova, não faz nada.
do $$
declare
  v text := pg_get_functiondef('public.ra_gerar_lembretes()'::regprocedure);
  trocas text[][] := array[
    array[$q$and t.prioritaria and t.ativa and t.lembrete_min is not null$q$,
          $q$and t.ativa and t.lembrete_min is not null$q$],
    array[$q$and v_agora < (o.data + o.hora_inicio)
$q$,
          $q$and v_agora < (o.data + o.hora_inicio) + make_interval(mins => case when t.lembrete_min = 0 then 30 else 0 end)
$q$],
    array[$q$public.ra_txt_falta((v_agora::date + r.hora_inicio) - v_agora) || ': ' || r.titulo$q$,
          $q$case when r.lembrete_min = 0 then 'Está na hora: ' || r.titulo else public.ra_txt_falta((v_agora::date + r.hora_inicio) - v_agora) || ': ' || r.titulo end$q$],
    array[$q$|| ' (às ' || to_char(r.hora_inicio, 'HH24:MI') || ')', '/hoje');$q$,
          $q$|| case when r.lembrete_min = 0 then '' else ' (às ' || to_char(r.hora_inicio, 'HH24:MI') || ')' end, '/hoje');$q$]
  ];
begin
  if position('case when t.lembrete_min = 0 then 30 else 0 end' in v) > 0 then
    raise notice 'beelo 0051: ra_gerar_lembretes já está na versão nova. Nada foi alterado.';
    return;
  end if;
  for i in 1 .. array_length(trocas, 1) loop
    if position(trocas[i][1] in v) = 0 then
      raise exception 'beelo 0051: trecho % não achado em ra_gerar_lembretes. Nada foi alterado.', i;
    end if;
    if position(trocas[i][1] in substr(v, position(trocas[i][1] in v) + length(trocas[i][1]))) > 0 then
      raise exception 'beelo 0051: trecho % aparece mais de uma vez em ra_gerar_lembretes. Nada foi alterado.', i;
    end if;
    v := replace(v, trocas[i][1], trocas[i][2]);
  end loop;
  execute v;
end $$;
