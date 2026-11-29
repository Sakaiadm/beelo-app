-- @migracao 0039: moeda única do beelo (1 moeda = R$ 0,25 por padrão), ganhos do dia e renovação automática com pausa
-- @altera ra_cofrinho (colunas dia e tipo; estrelinhas e semanas viram "moedas" na conta 'estrelas')
-- @altera ra_premios, ra_premio_pedidos, ra_desafios (valores convertidos para moedas, uma vez só)
-- @altera ra_familias (moeda_centavos: 25, 50 ou 100), ra_premios (valor_reais), ra_desafios (renovou_auto, pausado_auto)
-- @cria função ra_moedas_atualizar (ganhos do dia: tarefas, dia bom, dia completo, sequência)
-- @cria função ra_desafios_auto_renovar (renova 1 vez sozinho e avisa; na 2ª vez sem resposta pausa e avisa)
-- @cria função ra_desafio_confirmar_auto (Responsável confirma o desafio renovado sozinho)
-- @cria função ra_moeda_valor (Responsável escolhe 25, 50 ou 100 centavos para prêmios novos)
-- @decisao 28/11 Thomas: moeda única em todo o beelo; criança nunca vê reais; a troca do valor só vale para prêmios novos;
--          ~800 moedas por mês numa rotina normal; renovação automática 1 vez com aviso e, na 2ª sem resposta, pausa.
-- @cuidado A conversão dos valores antigos roda UMA vez (marca em ra_marcas), então é seguro rodar este arquivo de novo.
-- @cuidado Na conta continua o nome 'estrelas' (é a moeda única); 'semanas' deixa de existir nos dados novos.

-- ===== Bloco 1: marcas, colunas novas e limites =====
create table if not exists public.ra_marcas (chave text primary key, feita_em timestamptz not null default now());
alter table public.ra_marcas enable row level security;

alter table public.ra_familias add column if not exists moeda_centavos int not null default 25;
alter table public.ra_familias drop constraint if exists ra_familias_moeda_centavos_chk;
alter table public.ra_familias add constraint ra_familias_moeda_centavos_chk check (moeda_centavos in (25, 50, 100));
alter table public.ra_premios add column if not exists valor_reais numeric(10, 2);
alter table public.ra_cofrinho add column if not exists dia date;
alter table public.ra_cofrinho add column if not exists tipo text;
create unique index if not exists ra_cofrinho_dia_tipo on public.ra_cofrinho(membro_id, dia, tipo) where tipo is not null;
alter table public.ra_desafios add column if not exists renovou_auto int not null default 0;
alter table public.ra_desafios add column if not exists pausado_auto boolean not null default false;
alter table public.ra_premios drop constraint if exists ra_premios_custo_check;
alter table public.ra_premios add constraint ra_premios_custo_check check (custo between 1 and 100000);
alter table public.ra_desafios drop constraint if exists ra_desafios_estrelas_check;
alter table public.ra_desafios add constraint ra_desafios_estrelas_check check (estrelas between 0 and 1000);

-- ===== Bloco 2: converte o que já existe (uma vez só) =====
-- estrelinhas x10; semanas conquistadas x50 (uma semana boa valia ~50 moedas); ganho dos desafios x5 (10 vira 50).
do $$
begin
  if exists (select 1 from public.ra_marcas where chave = '0039_moedas') then return; end if;
  update public.ra_cofrinho set valor = valor * 10 where moeda = 'estrelas';
  update public.ra_cofrinho set valor = valor * 50, moeda = 'estrelas' where moeda = 'semanas';
  update public.ra_premios set custo = custo * 10 where moeda = 'estrelas';
  update public.ra_premios set custo = custo * 50, moeda = 'estrelas' where moeda = 'semanas';
  update public.ra_premio_pedidos set custo = custo * 10 where moeda = 'estrelas';
  update public.ra_premio_pedidos set custo = custo * 50, moeda = 'estrelas' where moeda = 'semanas';
  update public.ra_desafios set estrelas = case when estrelas > 0 then estrelas * 5 else 50 end, recompensa = 'estrelas'
   where recompensa in ('estrelas', 'semanas');
  update public.ra_desafios set estrelas_normal = estrelas_normal * 5 where estrelas_normal is not null;
  insert into public.ra_marcas(chave) values ('0039_moedas');
end $$;

-- ===== Bloco 3: textos das mensagens (estrelinhas/semanas viram moedas) e limites dos desejos =====
do $$
declare v_def text; v_novo text;
begin
  v_def := pg_get_functiondef('public.ra_desafio_premiar(public.ra_desafios,public.ra_desafio_periodos)'::regprocedure);
  v_novo := replace(v_def, ' estrelinhas no cofrinho!', ' moedas no cofrinho!');
  if v_novo <> v_def then execute v_novo; end if;

  v_def := pg_get_functiondef('public.ra_premio_pedir(uuid,uuid)'::regprocedure);
  v_novo := replace(v_def, 'case when pr.moeda = ''semanas'' then ''semanas'' else ''estrelinhas'' end', '''moedas''');
  v_novo := replace(v_novo, 'case when pr.moeda = ''semanas'' then '' semanas'' else '' estrelinhas'' end', ''' moedas''');
  if v_novo <> v_def then execute v_novo; end if;

  v_def := pg_get_functiondef('public.ra_desejo_responder(uuid,boolean,text,int,text,text)'::regprocedure);
  v_novo := replace(v_def, 'p_custo > 1000', 'p_custo > 100000');
  if v_novo <> v_def then execute v_novo; end if;
end $$;

-- ===== Bloco 4: ganhos do dia (idempotente: roda a cada abertura e só acerta o que mudou) =====
-- Tarefa feita 1 moeda (2 no horário); dia bom +10 (80% das tarefas); dia completo +20; sequência +5 (3 dias bons) e +20 (7).
create or replace function public.ra_moedas_atualizar() returns int
language plpgsql security definer set search_path = public as $$
declare
  v_fam uuid := public.ra_minha_familia(); v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  m record; r record; v_run int; v_n int := 0;
begin
  if v_fam is null then return 0; end if;
  if not coalesce((select desafios_beta from public.ra_familias where id = v_fam), false) then return 0; end if;
  perform public.ra_gerar_ocorrencias(v_hoje - 2, v_hoje);
  for m in select id from public.ra_membros where familia_id = v_fam and ativo loop
    perform pg_advisory_xact_lock(hashtext('cofrinho' || m.id::text));
    v_run := 0;
    for r in
      select g.d::date as dia,
             count(o.id) filter (where o.status not in ('adiada', 'cancelada')) as n,
             count(o.id) filter (where o.status = 'cumprida') as f,
             count(o.id) filter (where o.status = 'cumprida' and o.concluida_em <=
               ((o.data + coalesce(o.hora_fim, o.hora_inicio, time '23:59')) at time zone 'America/Sao_Paulo') + interval '59 seconds') as h
        from generate_series((v_hoje - 35)::timestamp, v_hoje::timestamp, interval '1 day') g(d)
        left join public.ra_ocorrencias o on o.membro_id = m.id and o.data = g.d::date
       group by g.d order by g.d
    loop
      v_run := case when r.n > 0 and r.f * 100 >= 80 * r.n then v_run + 1 else 0 end;
      if r.dia >= v_hoje - 2 then
        -- cada tipo: grava o valor certo do dia (ou tira, se a condição deixou de valer)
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

create or replace function public.ra_moedas_dia(p_fam uuid, p_membro uuid, p_dia date, p_tipo text, p_motivo text, p_valor int) returns int
language plpgsql security definer set search_path = public as $$
begin
  if p_valor > 0 then
    insert into public.ra_cofrinho(familia_id, membro_id, moeda, valor, motivo, dia, tipo)
    values (p_fam, p_membro, 'estrelas', p_valor, p_motivo, p_dia, p_tipo)
    on conflict (membro_id, dia, tipo) where tipo is not null
    do update set valor = excluded.valor, motivo = excluded.motivo where public.ra_cofrinho.valor <> excluded.valor;
    return 1;
  end if;
  delete from public.ra_cofrinho where membro_id = p_membro and dia = p_dia and tipo = p_tipo;
  return 0;
end $$;

-- ===== Bloco 5: renovação automática (1 vez sozinho; na 2ª sem resposta, pausa) e valor da moeda =====
create or replace function public.ra_desafios_auto_renovar() returns int
language plpgsql security definer set search_path = public as $$
declare
  v_fam uuid := public.ra_minha_familia(); v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  d public.ra_desafios; v_ini date; n int; v_nome text; v_feitos int := 0;
begin
  if v_fam is null then return 0; end if;
  -- Só mexe depois de 1 dia de descanso: os Responsáveis já foram avisados quando o ciclo terminou.
  for d in select * from public.ra_desafios
            where familia_id = v_fam and ativo and descansando_em is not null and not pausado_auto
              and descansando_em < now() - interval '1 day' and not encerrado_troca order by criado_em loop
    select nome into v_nome from public.ra_membros where id = d.membro_id;
    if d.renovou_auto = 0 then
      select count(*) into n from public.ra_desafios x
       where x.familia_id = d.familia_id and x.ativo and x.descansando_em is null and x.id <> d.id and x.membro_id is not distinct from d.membro_id;
      continue when n >= (case when d.membro_id is null then 1 else 2 end);
      v_ini := public.ra_periodo_inicio('semana', v_hoje);
      update public.ra_desafios set ciclo_inicio = v_ini, ciclo_fim = v_ini + 7 * ciclo_semanas - 1, ciclo_feitas = null,
             descansando_em = null, renovou_auto = 1 where id = d.id;
      perform public.ra_notificar_gestores(d.familia_id, 'Renovei o desafio' || coalesce(' de ' || v_nome, ' da família') || ' por mais ' || d.ciclo_semanas
        || ' semanas: ' || d.titulo || '. Quer mudar?', '/desafios');
    else
      update public.ra_desafios set pausado_auto = true where id = d.id;
      perform public.ra_notificar_gestores(d.familia_id, 'Pausei o desafio' || coalesce(' de ' || v_nome, ' da família') || ': ' || d.titulo
        || '. Já renovei uma vez sem resposta. Retomar ou trocar?', '/desafios');
    end if;
    v_feitos := v_feitos + 1;
  end loop;
  return v_feitos;
end $$;

-- Responsável diz "Manter": o desafio renovado sozinho vira escolha dele (a contagem do automático recomeça).
create or replace function public.ra_desafio_confirmar_auto(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.ra_sou_gestor() then raise exception 'Só os responsáveis podem fazer isso'; end if;
  update public.ra_desafios set renovou_auto = 0, pausado_auto = false where id = p_id and familia_id = public.ra_minha_familia();
end $$;

create or replace function public.ra_moeda_valor(p_centavos int) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.ra_sou_gestor() then raise exception 'Só os responsáveis podem fazer isso'; end if;
  if p_centavos not in (25, 50, 100) then raise exception 'Valor inválido'; end if;
  update public.ra_familias set moeda_centavos = p_centavos where id = public.ra_minha_familia();
end $$;

-- Renovar de verdade (Responsável) zera a conta do automático e tira a pausa.
do $$
declare v_def text; v_novo text;
begin
  v_def := pg_get_functiondef('public.ra_desafio_renovar(uuid,int,int)'::regprocedure);
  if v_def like '%renovou_auto%' then return; end if;
  v_novo := replace(v_def, 'ciclo_feitas = null, descansando_em = null,', 'ciclo_feitas = null, descansando_em = null, renovou_auto = 0, pausado_auto = false,');
  if v_novo = v_def then raise exception 'beelo 0039: trecho não encontrado em ra_desafio_renovar'; end if;
  execute v_novo;
end $$;

revoke execute on function public.ra_moedas_atualizar(), public.ra_moedas_dia(uuid, uuid, date, text, text, int), public.ra_desafios_auto_renovar(),
  public.ra_desafio_confirmar_auto(uuid), public.ra_moeda_valor(int) from public, anon;
grant execute on function public.ra_moedas_atualizar(), public.ra_desafios_auto_renovar(),
  public.ra_desafio_confirmar_auto(uuid), public.ra_moeda_valor(int) to authenticated;
revoke execute on function public.ra_moedas_dia(uuid, uuid, date, text, text, int) from authenticated;

notify pgrst, 'reload schema';
