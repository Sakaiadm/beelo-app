-- @migracao 0044: moedas e desafios mais justos (testes de 03/12: itens T1, T2, T11, T28, T33 e decisão D3).
-- @altera   ra_desafio_periodos (coluna moedas), ra_cofrinho (índice ra_cofrinho_proprio)
-- @altera   ra_desafio_base, ra_desafio_calc (troca de texto), ra_desafio_premiar, ra_desafios_atualizar (só um texto)
-- @altera   ra_moedas_dia, ra_moedas_atualizar, ra_desfazer, ra_conferir
-- @cria     gatilhos ra_desafio_travas (em ra_desafios) e ra_tarefa_criador (em ra_tarefas)
-- @decisao  03/12 Thomas (relatório dos testes, "pode tocar"): T1 contar só depois que o desafio foi criado e pagar no máximo 1 prêmio de
--           desafio próprio por semana; T2 tarefa criada pelo próprio Acompanhado só vale moeda depois de conferida
--           por um Responsável; T11 travar meta e ciclo para quem não é Responsável; D3 depois de ganhar, ninguém tira.
-- @cuidado  Pode rodar mais de uma vez. Os 7 blocos podem ser colados um por vez, NESTA ordem.
-- @cuidado  Não muda nem apaga dado nenhum das famílias: só cria uma coluna, um índice e troca regras (funções e gatilhos).

-- ===== Bloco 1: coluna e índice novos =====
-- moedas: quantas moedas a semana (ou o mês) cumprida pagou de verdade. Vazio = período antigo (a tela usa o valor do desafio).
alter table public.ra_desafio_periodos add column if not exists moedas int;
-- @regra T1: 1 prêmio de desafio PRÓPRIO por pessoa em cada semana (semana = início do período). O índice garante, mesmo com dois toques ao mesmo tempo.
create unique index if not exists ra_cofrinho_proprio on public.ra_cofrinho(membro_id, semana) where tipo = 'desafio_proprio';

-- ===== Bloco 2: ra_desafio_base: o que já estava feito ANTES de o desafio existir não conta =====
-- @regra T1: no dia em que o desafio nasce, a tarefa concluída antes da criação fica de fora (nem como feita, nem como tarefa do dia).
--        Os dias anteriores à criação saem em ra_desafio_calc (bloco 3). A comparação com a semana passada (tipo "melhor") continua inteira.
create or replace function public.ra_desafio_base(d public.ra_desafios, p_ini date, p_fim date)
returns table(data date, membro_id uuid, categoria_id uuid, criada_por uuid, ok boolean)
language sql stable security definer set search_path = public as $$
  select o.data, o.membro_id, t.categoria_id, t.criada_por,
         (o.justificativa_status = 'aceita' or (o.status = 'cumprida' and (
            d.criterio = 'feita'
            or (d.criterio = 'no_dia' and (o.concluida_em at time zone 'America/Sao_Paulo')::date <= o.data)
            or (d.criterio = 'no_horario' and o.concluida_em <=
                ((o.data + coalesce(o.hora_fim, o.hora_inicio, time '23:59')) at time zone 'America/Sao_Paulo') + interval '59 seconds')))) as ok
    from public.ra_ocorrencias o join public.ra_tarefas t on t.id = o.tarefa_id
   where o.familia_id = d.familia_id and o.data between p_ini and p_fim
     and o.status not in ('adiada', 'cancelada')
     and not (o.status = 'cumprida' and o.concluida_em < d.criado_em and o.data >= (d.criado_em at time zone 'America/Sao_Paulo')::date)
     and (case when d.membro_id is null
               then o.membro_id in (select m.id from public.ra_membros m where m.familia_id = d.familia_id and m.ativo)
               else o.membro_id = d.membro_id end)
     and (d.dias_semana is null or extract(dow from o.data)::int = any(d.dias_semana))
     and (case d.alvo
            when 'categoria' then (t.categoria_id = any(d.categorias) or t.id = d.tarefa_id)
            when 'combo' then t.categoria_id = any(d.categorias)
            when 'tarefa' then t.id = d.tarefa_id
            when 'horario' then o.hora_inicio is not null
            when 'manha' then o.hora_inicio < time '12:00'
            when 'noite' then o.hora_inicio >= time '18:00'
            else true end)
$$;

-- ===== Bloco 3: ra_desafio_calc: os dias antes da criação viram "não conta" =====
-- @cuidado Edita a função existente por troca de texto (como a 0036 e a 0037), em vez de copiar ela inteira.
--          Se já foi trocado, não faz nada. Se um trecho não for achado, para com erro e NADA é alterado.
do $$
declare v_def text; v_novo text;
begin
  v_def := pg_get_functiondef('public.ra_desafio_calc(public.ra_desafios,date,date,date)'::regprocedure);
  if position('v_de date' in v_def) > 0 then raise notice '0044: ra_desafio_calc já estava trocada, nada a fazer.'; return; end if;
  -- (a) v_de = primeiro dia que conta: o início do período ou o dia em que o desafio foi criado, o que vier depois.
  v_novo := replace(v_def, 'v_real int; v_pr int;',
    'v_real int; v_pr int;' || chr(10) || '  v_de date := greatest(p_ini, (d.criado_em at time zone ''America/Sao_Paulo'')::date);');
  if v_novo = v_def then raise exception '0044: trecho (a) não encontrado em ra_desafio_calc. Nada foi alterado.'; end if;
  v_def := v_novo;
  -- (b) e (c) tempo de tela dentro do combinado: dia anterior à criação não conta.
  v_novo := replace(v_def, 'if v_pr is null then v_st := ''livre'';', 'if v_pr is null or dd < v_de then v_st := ''livre'';');
  if v_novo = v_def then raise exception '0044: trecho (b) não encontrado em ra_desafio_calc. Nada foi alterado.'; end if;
  v_def := v_novo;
  v_novo := replace(v_def, 'if v_pr is not null then v_pos := v_pos + 1; end if;', 'if v_pr is not null and dd >= v_de then v_pos := v_pos + 1; end if;');
  if v_novo = v_def then raise exception '0044: trecho (c) não encontrado em ra_desafio_calc. Nada foi alterado.'; end if;
  v_def := v_novo;
  -- (d) as contas do período olham de v_de em diante (a comparação com a semana passada usa outras datas e fica como está).
  v_novo := replace(v_def, 'public.ra_desafio_base(d, p_ini, p_fim)', 'public.ra_desafio_base(d, v_de, p_fim)');
  if v_novo = v_def then raise exception '0044: trecho (d) não encontrado em ra_desafio_calc. Nada foi alterado.'; end if;
  v_def := v_novo;
  -- (e) "Feito com capricho": pedido de refazer de antes da criação não conta.
  v_novo := replace(v_def, '::date between p_ini and p_fim;', '::date between v_de and p_fim;');
  if v_novo = v_def then raise exception '0044: trecho (e) não encontrado em ra_desafio_calc. Nada foi alterado.'; end if;
  execute v_novo;
end $$;

-- ===== Bloco 4: ra_desafio_premiar: desafio próprio paga moedas 1 vez por semana; guarda quanto pagou =====
-- @regra T1: "próprio" = criado pela própria pessoa, que não é Responsável. O desafio continua "cumprido" (selo, mural, ciclo);
--        só as moedas é que valem 1 vez por semana. Desafio criado por um Responsável segue como era.
create or replace function public.ra_desafio_premiar(d public.ra_desafios, per public.ra_desafio_periodos) returns void
language plpgsql security definer set search_path = public as $$
declare v_nome text; v_txt text := ''; v_proprio boolean; v_pago int := 0;
begin
  if d.membro_id is not null then select nome into v_nome from public.ra_membros where id = d.membro_id; end if;
  if d.recompensa = 'estrelas' and d.membro_id is not null and d.estrelas > 0 then
    v_proprio := d.criado_por = d.membro_id
      and exists (select 1 from public.ra_membros m where m.id = d.membro_id and m.papel <> 'gestor');
    if exists (select 1 from public.ra_cofrinho where periodo_id = per.id and valor > 0) then
      v_pago := 1;
    elsif v_proprio then
      insert into public.ra_cofrinho(familia_id, membro_id, moeda, valor, motivo, periodo_id, semana, tipo)
      values (d.familia_id, d.membro_id, 'estrelas', d.estrelas, d.titulo, per.id, per.inicio, 'desafio_proprio')
      on conflict (membro_id, semana) where tipo = 'desafio_proprio' do nothing;
      get diagnostics v_pago = row_count;
    else
      insert into public.ra_cofrinho(familia_id, membro_id, moeda, valor, motivo, periodo_id)
      values (d.familia_id, d.membro_id, 'estrelas', d.estrelas, d.titulo, per.id);
      v_pago := 1;
    end if;
    update public.ra_desafio_periodos set moedas = case when v_pago > 0 then d.estrelas else 0 end where id = per.id;
    v_txt := case when v_pago > 0 then ' +' || d.estrelas || ' moedas no cofrinho!'
                  when d.periodo = 'mes' then ' As moedas do mês já vieram em outro desafio.'
                  else ' As moedas da semana já vieram em outro desafio.' end;
  elsif d.recompensa = 'semanas' and d.membro_id is not null then
    if not exists (select 1 from public.ra_cofrinho where membro_id = d.membro_id and moeda = 'semanas' and valor > 0
                    and semana = public.ra_periodo_inicio('semana', per.inicio)) then
      insert into public.ra_cofrinho(familia_id, membro_id, moeda, valor, motivo, periodo_id, semana)
      values (d.familia_id, d.membro_id, 'semanas', 1, d.titulo, per.id, public.ra_periodo_inicio('semana', per.inicio));
      v_txt := ' Mais uma semana conquistada!';
    end if;
  end if;
  if coalesce(d.premio, '') <> '' and not exists (select 1 from public.ra_premio_pedidos where periodo_id = per.id) then
    insert into public.ra_premio_pedidos(familia_id, membro_id, periodo_id, nome, custo, status)
    values (d.familia_id, d.membro_id, per.id, d.premio, 0, 'pedido');
  end if;
  if d.membro_id is null then
    insert into public.ra_notificacoes(familia_id, para_membro, titulo, link)
    select d.familia_id, m.id, 'A família cumpriu o desafio: ' || d.titulo || coalesce(' Prêmio: ' || d.premio, ''), '/desafios'
      from public.ra_membros m where m.familia_id = d.familia_id and m.ativo;
  else
    perform public.ra_notificar(d.familia_id, d.membro_id, 'Desafio cumprido: ' || d.titulo || '.' || v_txt, '/desafios');
    insert into public.ra_notificacoes(familia_id, para_membro, titulo, link)
    select d.familia_id, m.id, v_nome || ' cumpriu o desafio: ' || d.titulo, '/desafios'
      from public.ra_membros m where m.familia_id = d.familia_id and m.ativo and m.papel = 'gestor' and m.id <> d.membro_id;
  end if;
end $$;

-- T33: o aviso de meta impossível dizia "bater" em produção e "cumprir" no repositório. Fica "cumprir" nos dois.
do $$
declare v_def text;
begin
  v_def := pg_get_functiondef('public.ra_desafios_atualizar()'::regprocedure);
  if position('não dá mais para bater' in v_def) > 0 then
    execute replace(v_def, 'não dá mais para bater', 'não dá mais para cumprir');
  end if;
end $$;

-- ===== Bloco 5: moedas do dia =====
-- @regra D3: dia bom, dia completo e sequência, depois de ganhos, não somem nem diminuem por causa de tarefa nova.
--        A conta das tarefas feitas continua exata (desfazer devolve as moedas da tarefa).
create or replace function public.ra_moedas_dia(p_fam uuid, p_membro uuid, p_dia date, p_tipo text, p_motivo text, p_valor int) returns int
language plpgsql security definer set search_path = public as $$
begin
  if p_valor > 0 then
    insert into public.ra_cofrinho(familia_id, membro_id, moeda, valor, motivo, dia, tipo)
    values (p_fam, p_membro, 'estrelas', p_valor, p_motivo, p_dia, p_tipo)
    on conflict (membro_id, dia, tipo) where tipo is not null
    do update set valor = excluded.valor, motivo = excluded.motivo
     where case when p_tipo = 'tarefas' then public.ra_cofrinho.valor <> excluded.valor else public.ra_cofrinho.valor < excluded.valor end;
    return 1;
  end if;
  if p_tipo <> 'tarefas' then
    return (select count(*)::int from public.ra_cofrinho where membro_id = p_membro and dia = p_dia and tipo = p_tipo);
  end if;
  delete from public.ra_cofrinho where membro_id = p_membro and dia = p_dia and tipo = p_tipo;
  return 0;
end $$;

-- @regra T2: tarefa que o próprio Acompanhado (ou Outro) criou para si só entra na conta das moedas depois de
--        conferida por um Responsável. Até lá fica de fora: não ajuda nem atrapalha o dia bom e o dia completo.
create or replace function public.ra_moedas_atualizar() returns int
language plpgsql security definer set search_path = public as $$
declare
  v_fam uuid := public.ra_minha_familia(); v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  m record; r record; v_run int; v_n int := 0;
begin
  if v_fam is null then return 0; end if;
  if not coalesce((select desafios_beta from public.ra_familias where id = v_fam), false) then return 0; end if;
  perform public.ra_gerar_ocorrencias(v_hoje - 2, v_hoje);
  for m in select id, papel from public.ra_membros where familia_id = v_fam and ativo loop
    perform pg_advisory_xact_lock(hashtext('cofrinho' || m.id::text));
    v_run := 0;
    for r in
      select g.d::date as dia,
             count(o.id) filter (where o.status not in ('adiada', 'cancelada')) as n,
             count(o.id) filter (where o.status = 'cumprida') as f,
             count(o.id) filter (where o.status = 'cumprida' and o.concluida_em <=
               ((o.data + coalesce(o.hora_fim, o.hora_inicio, time '23:59')) at time zone 'America/Sao_Paulo') + interval '59 seconds') as h
        from generate_series((v_hoje - 35)::timestamp, v_hoje::timestamp, interval '1 day') g(d)
        left join (select x.id, x.data, x.status, x.concluida_em, x.hora_inicio, x.hora_fim
                     from public.ra_ocorrencias x join public.ra_tarefas t on t.id = x.tarefa_id
                    where x.membro_id = m.id and x.data >= v_hoje - 35
                      and not (m.papel <> 'gestor' and t.criada_por = x.membro_id and x.conferido is distinct from 'conferido')) o
               on o.data = g.d::date
       group by g.d order by g.d
    loop
      v_run := case when r.n > 0 and r.f * 100 >= 80 * r.n then v_run + 1 else 0 end;
      if r.dia >= v_hoje - 2 then
        -- tarefas: o valor certo do dia. Os bônus (dia bom, dia completo, sequência) só entram ou sobem (ra_moedas_dia).
        v_n := v_n + public.ra_moedas_dia(v_fam, m.id, r.dia, 'tarefas', 'Tarefas feitas', (r.f + r.h)::int);
        v_n := v_n + public.ra_moedas_dia(v_fam, m.id, r.dia, 'dia_bom', 'Dia bom', case when v_run > 0 then 10 else 0 end);
        v_n := v_n + public.ra_moedas_dia(v_fam, m.id, r.dia, 'dia_completo', 'Dia completo', case when r.n > 0 and r.f = r.n then 20 else 0 end);
        v_n := v_n + public.ra_moedas_dia(v_fam, m.id, r.dia, 'sequencia', case when v_run % 7 = 0 then 'Sequência de 7 dias' else 'Sequência de 3 dias' end,
                         case when v_run > 0 and v_run % 7 = 0 then 20 when v_run > 0 and v_run % 7 = 3 then 5 else 0 end);
      end if;
    end loop;
  end loop;
  return v_n;
end $$;

-- ===== Bloco 6: desfazer e "Refazer" tiram o bônus do dia (ele volta sozinho se o dia continuar bom) =====
-- @cuidado Sem isto, a regra D3 abriria um furo: marcar tudo, ganhar o bônus, desfazer e ficar com as moedas.
--          Só mexe em dia que ainda é recalculado (hoje e os 2 dias anteriores); dia mais antigo fica como está.
create or replace function public.ra_desfazer(p_oc uuid) returns void
language plpgsql security definer set search_path = public as $$
declare o public.ra_ocorrencias;
begin
  update public.ra_ocorrencias set status = 'pendente', concluida_em = null
   where id = p_oc and membro_id = public.ra_meu_id() and status = 'cumprida' and conferido is null
     and concluida_em > now() - interval '1 day' returning * into o;
  if not found then raise exception 'Não é possível desfazer'; end if;
  delete from public.ra_cofrinho where membro_id = o.membro_id and dia = o.data and tipo in ('dia_bom', 'dia_completo', 'sequencia')
     and o.data >= (now() at time zone 'America/Sao_Paulo')::date - 2;
  perform public.ra_log('desfazer', jsonb_build_object('ocorrencia', p_oc));
end $$;

create or replace function public.ra_conferir(p_oc uuid, p_valor text) returns void
language plpgsql security definer set search_path = public as $$
declare o public.ra_ocorrencias;
begin
  if not public.ra_pode('conferir') then raise exception 'Apenas pais'; end if;
  if p_valor not in ('conferido', 'refazer') then raise exception 'Valor inválido'; end if;
  update public.ra_ocorrencias set conferido = p_valor,
    status = case when p_valor = 'refazer' then 'pendente' else status end
   where id = p_oc and familia_id = public.ra_minha_familia() and membro_id <> public.ra_meu_id() returning * into o;
  if not found then raise exception 'Tarefa não encontrada'; end if;
  if p_valor = 'refazer' then
    delete from public.ra_cofrinho where membro_id = o.membro_id and dia = o.data and tipo in ('dia_bom', 'dia_completo', 'sequencia')
       and o.data >= (now() at time zone 'America/Sao_Paulo')::date - 2;
    perform public.ra_notificar(o.familia_id, o.membro_id, 'Refazer: ' || (select titulo from public.ra_tarefas where id = o.tarefa_id), '/hoje');
  end if;
  perform public.ra_log('conferir', jsonb_build_object('ocorrencia', p_oc, 'valor', p_valor));
end $$;

-- ===== Bloco 7: travas para quem não é Responsável e mexe direto na tabela =====
-- @regra T11: no próprio desafio, quem não é Responsável só faz o que as telas oferecem: subir a meta, "Pegar mais leve"
--        (um passo, uma vez, e só na semana que ficou impossível) e "Subir de novo". Ciclo, descanso, título e o resto não mudam.
-- @cuidado security INVOKER de propósito: current_user diz quem está gravando. Pelo app (PostgREST) é "authenticated";
--          dentro das funções do beelo (security definer) é o dono da função, e aí o gatilho deixa passar.
create or replace function public.ra_tg_desafio_travas() returns trigger
language plpgsql security invoker set search_path = public as $$
begin
  if current_user not in ('authenticated', 'anon') or public.ra_sou_gestor() then return new; end if;
  new.ciclo_semanas := old.ciclo_semanas; new.ciclo_inicio := old.ciclo_inicio; new.ciclo_fim := old.ciclo_fim; new.ciclo_feitas := old.ciclo_feitas;
  new.descansando_em := old.descansando_em; new.ativo := old.ativo; new.encerrado_em := old.encerrado_em; new.encerrado_troca := old.encerrado_troca;
  new.dia_bom_pct := old.dia_bom_pct; new.impossivel_avisado := old.impossivel_avisado; new.renovou_auto := old.renovou_auto; new.pausado_auto := old.pausado_auto;
  new.titulo := old.titulo; new.descricao := old.descricao; new.icone := old.icone; new.estrelas_normal := old.estrelas_normal;
  if new.meta < old.meta then
    if old.meta_normal is not null or new.meta < greatest(1, floor(old.meta * 0.7)::int)
       or not exists (select 1 from public.ra_desafio_periodos p
                       where p.desafio_id = old.id and p.status = 'andamento' and coalesce((p.detalhe->>'impossivel')::boolean, false)) then
      raise exception 'Só os responsáveis diminuem a meta do desafio.';
    end if;
    new.meta_normal := old.meta;
  elsif old.meta_normal is not null and new.meta >= old.meta_normal then
    new.meta_normal := null;
  else
    new.meta_normal := old.meta_normal;
  end if;
  return new;
end $$;
revoke execute on function public.ra_tg_desafio_travas() from public, anon, authenticated;
drop trigger if exists ra_desafio_travas on public.ra_desafios;
create trigger ra_desafio_travas before update on public.ra_desafios for each row execute function public.ra_tg_desafio_travas();

-- @regra T2: quem criou a tarefa não muda nunca (senão o Acompanhado trocaria o criador para a tarefa "virar" de um Responsável).
create or replace function public.ra_tg_tarefa_criador() returns trigger
language plpgsql set search_path = public as $$
begin
  new.criada_por := old.criada_por;
  return new;
end $$;
revoke execute on function public.ra_tg_tarefa_criador() from public, anon, authenticated;
drop trigger if exists ra_tarefa_criador on public.ra_tarefas;
create trigger ra_tarefa_criador before update on public.ra_tarefas for each row execute function public.ra_tg_tarefa_criador();

notify pgrst, 'reload schema';
