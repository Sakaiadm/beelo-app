-- @migracao 0045: avisos no celular controlados por aparelho e avisos mais certos (testes de 03/12: T3, T6, T7, T20, T26, T29, T30 e decisões D6 e D7).
-- @cria     tabela ra_push_envios; colunas falhas e tentar_em em ra_push_inscricoes
-- @cria     ra_push_host_ok, ra_push_conferir, ra_push_fila, ra_push_concluir2, ra_link_tela, ra_txt_falta
-- @cria     gatilhos ra_desafio_novo (em ra_desafios) e ra_tela_combinado_novo (em ra_tela_previsto)
-- @altera   ra_push_inscrever, ra_push_teste, ra_notificar_gestores_tipo, ra_propor_tela, ra_responder_tela, ra_gerar_lembretes (3 trocas de texto)
-- @altera   permissão de ra_notificacoes (quem usa o app só muda a coluna "lida")
-- @decisao  03/12 Thomas (relatório dos testes, "pode tocar"): T3 aparelho com defeito espera, sem segurar os outros, e só entram endereços
--           dos serviços oficiais de aviso; T6 quem já recebeu não recebe de novo; T7 conferir de quem é o aparelho; T20 não avisar quem fez
--           a ação; T26 dizer o tempo que falta de verdade; T29 texto e destino dos avisos de tempo de tela; T30 só link de dentro do app;
--           D6 quem confere também recebe "concluiu"; D7 avisar a pessoa quando nasce um desafio ou um combinado de tempo de tela.
-- @cuidado  Pode rodar mais de uma vez. Os 10 blocos podem ser colados um por vez, NESTA ordem.
-- @cuidado  Não muda nem apaga dado nenhum das famílias. As funções antigas ra_push_pendentes e ra_push_concluir ficam como estão:
--           o app que está no ar continua enviando por elas até a VPS ser atualizada (por isso o SQL roda ANTES do comando da VPS).

-- ===== Bloco 1: controle do envio por aparelho =====
-- @banco ra_push_envios: uma linha para cada aviso que já chegou em cada aparelho. É o que impede o aviso repetido (T6).
create table if not exists public.ra_push_envios (
  notif_id uuid not null references public.ra_notificacoes(id) on delete cascade,
  inscricao_id uuid not null references public.ra_push_inscricoes(id) on delete cascade,
  enviado_em timestamptz not null default now(),
  primary key (notif_id, inscricao_id)
);
create index if not exists ra_push_envios_insc on public.ra_push_envios(inscricao_id);
-- Sem regra de acesso nenhuma: só as funções do beelo leem e gravam aqui.
alter table public.ra_push_envios enable row level security;
revoke all on public.ra_push_envios from public, anon, authenticated;
-- falhas: quantas vezes seguidas o envio para o aparelho falhou. tentar_em: até quando ele fica esperando (T3).
alter table public.ra_push_inscricoes add column if not exists falhas int not null default 0;
alter table public.ra_push_inscricoes add column if not exists tentar_em timestamptz;
-- @regra T30: quem usa o app só marca o aviso como lido. O texto e o link do aviso só mudam pelas funções do beelo.
revoke update on public.ra_notificacoes from public, anon, authenticated;
grant update (lida) on public.ra_notificacoes to authenticated;

-- ===== Bloco 2: só endereços dos serviços oficiais de aviso =====
-- @regra T3: o aparelho só entra se o endereço for do Google (Chrome, Edge no Android, Samsung), da Apple (Safari e iPhone),
--        da Mozilla (Firefox) ou da Microsoft (Edge no Windows). Qualquer outro endereço é recusado.
-- @cuidado A chave push_hosts_extra em ra_config existe só na cópia de testes (serviço de aviso de mentira). Em produção ela não existe.
create or replace function public.ra_push_host_ok(p_endpoint text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare v text[]; v_host text; v_porta text;
begin
  -- Só aceita "https://nome-do-servidor/..." ou com porta. Com usuário, senha ou letras estranhas no meio, não casa e é recusado.
  v := regexp_match(lower(coalesce(p_endpoint, '')), '^https://([a-z0-9.-]+)(:[0-9]+)?(/|$)');
  if v is null then return false; end if;
  v_host := v[1]; v_porta := coalesce(v[2], '');
  if v_porta in ('', ':443') and (
       v_host in ('fcm.googleapis.com', 'android.googleapis.com', 'jmt17.google.com')
       or v_host like '%.push.services.mozilla.com'
       or v_host like '%.notify.windows.com'
       or v_host like '%.push.apple.com') then
    return true;
  end if;
  return exists (select 1 from public.ra_config c, unnest(string_to_array(c.valor, ',')) h
                  where c.chave = 'push_hosts_extra' and trim(h) = v_host || v_porta);
end $$;
revoke execute on function public.ra_push_host_ok(text) from public, anon, authenticated;

-- ===== Bloco 3: ligar os avisos num aparelho =====
-- @regra T3: recusa endereço fora da lista; no máximo 10 aparelhos por pessoa (os mais antigos saem).
-- @regra T6: aparelho que acabou de entrar começa do próximo aviso (não recebe de uma vez os que estavam na fila).
create or replace function public.ra_push_inscrever(p_endpoint text, p_p256dh text, p_auth text, p_aparelho text default null)
returns void language plpgsql security definer set search_path = public as $$
declare me public.ra_membros := public.ra_eu(); v_id uuid;
begin
  if me.id is null then raise exception 'Sem acesso'; end if;
  if coalesce(p_endpoint,'') not like 'https://%' or char_length(p_endpoint) >= 2000 or coalesce(p_p256dh,'') = '' or coalesce(p_auth,'') = '' then
    raise exception 'Aparelho inválido';
  end if;
  if not public.ra_push_host_ok(p_endpoint) then
    raise exception 'Este navegador ainda não recebe os avisos do beelo. Tente pelo Chrome ou pelo Safari.';
  end if;
  insert into public.ra_push_inscricoes(membro_id, familia_id, endpoint, p256dh, auth, aparelho)
  values (me.id, me.familia_id, p_endpoint, p_p256dh, p_auth, left(p_aparelho, 80))
  on conflict (endpoint) do update set membro_id = excluded.membro_id, familia_id = excluded.familia_id,
    p256dh = excluded.p256dh, auth = excluded.auth, aparelho = excluded.aparelho, falhas = 0, tentar_em = null
  returning id into v_id;
  insert into public.ra_push_envios(notif_id, inscricao_id)
  select n.id, v_id from public.ra_notificacoes n where n.para_membro = me.id and n.push_em is null
  on conflict do nothing;
  delete from public.ra_push_inscricoes i
   where i.membro_id = me.id and i.id <> v_id
     and i.id not in (select x.id from public.ra_push_inscricoes x where x.membro_id = me.id order by x.criado_em desc, x.id limit 10);
end $$;
revoke execute on function public.ra_push_inscrever(text, text, text, text) from public, anon;
grant execute on function public.ra_push_inscrever(text, text, text, text) to authenticated;

-- ===== Bloco 4: de quem é este aparelho, e o aviso de teste =====
-- @regra T7: o app pergunta "este aparelho está no meu nome?". Resposta: meu, outro ou livre.
--        Com p_tirar ligado, o cadastro de OUTRA pessoa neste aparelho sai (quem entrou agora é outra pessoa).
-- @cuidado Só quem tem o endereço do aparelho (o próprio aparelho) consegue perguntar por ele.
create or replace function public.ra_push_conferir(p_endpoint text, p_tirar boolean default false)
returns text language plpgsql security definer set search_path = public as $$
declare v_eu uuid := public.ra_meu_id(); v_dono uuid;
begin
  if v_eu is null then raise exception 'Sem acesso'; end if;
  select i.membro_id into v_dono from public.ra_push_inscricoes i where i.endpoint = p_endpoint;
  if v_dono is null then return 'livre'; end if;
  if v_dono = v_eu then return 'meu'; end if;
  if not coalesce(p_tirar, false) then return 'outro'; end if;
  delete from public.ra_push_inscricoes where endpoint = p_endpoint;
  return 'livre';
end $$;
revoke execute on function public.ra_push_conferir(text, boolean) from public, anon;
grant execute on function public.ra_push_conferir(text, boolean) to authenticated;

-- @regra T3: "Enviar um teste" cria no máximo 1 aviso por minuto (tocar várias vezes não enche a fila).
create or replace function public.ra_push_teste()
returns void language plpgsql security definer set search_path = public as $$
declare me public.ra_membros := public.ra_eu();
begin
  if me.id is null then raise exception 'Sem acesso'; end if;
  if exists (select 1 from public.ra_notificacoes n where n.para_membro = me.id
              and n.titulo = 'Teste: os avisos no celular estão funcionando' and n.criado_em > now() - interval '1 minute') then
    return;
  end if;
  insert into public.ra_notificacoes(familia_id, para_membro, titulo, link)
  values (me.familia_id, me.id, 'Teste: os avisos no celular estão funcionando', '/notificacoes');
end $$;

-- ===== Bloco 5: a fila nova (o servidor pede o que falta enviar) =====
-- @rpc ra_push_fila: devolve pares aviso + aparelho que ainda não receberam. Usada por lib/despachante.js com o segredo.
-- @regra T6: o par que já foi enviado não volta. T3: aparelho esperando (tentar_em) fica de fora, cada aparelho leva no
--        máximo 10 avisos por volta e quem já falhou vai para o fim da fila. Assim um aparelho ruim não segura os outros.
create or replace function public.ra_push_fila(p_segredo text, p_limite int default 40)
returns table(notif_id uuid, inscricao_id uuid, titulo text, link text, endpoint text, p256dh text, auth text, nao_lidas int)
language plpgsql security definer set search_path = public as $$
begin
  if not public.ra_push_segredo_ok(p_segredo) then raise exception 'Acesso negado'; end if;
  perform public.ra_gerar_lembretes();
  -- Fecha o aviso que não tem mais para onde ir: muito antigo, ou nenhum aparelho da pessoa ficou sem receber.
  update public.ra_notificacoes n set push_em = now()
   where n.push_em is null
     and (n.criado_em < now() - interval '1 day'
          or not exists (select 1 from public.ra_push_inscricoes i
                          where i.membro_id = n.para_membro
                            and not exists (select 1 from public.ra_push_envios e where e.notif_id = n.id and e.inscricao_id = i.id)));
  -- O controle de aviso já fechado não serve mais (a tabela fica sempre pequena).
  delete from public.ra_push_envios e using public.ra_notificacoes n where n.id = e.notif_id and n.push_em is not null;
  return query
  select q.notif_id, q.inscricao_id, q.titulo, q.link, q.endpoint, q.p256dh, q.auth, q.nao_lidas
    from (select n.id as notif_id, i.id as inscricao_id, n.titulo, n.link, i.endpoint, i.p256dh, i.auth,
                 (select count(*)::int from public.ra_notificacoes x where x.para_membro = n.para_membro and not x.lida) as nao_lidas,
                 n.criado_em, i.falhas,
                 row_number() over (partition by i.id order by n.criado_em, n.id) as ordem
            from public.ra_notificacoes n
            join public.ra_push_inscricoes i on i.membro_id = n.para_membro
           where n.push_em is null
             and (i.tentar_em is null or i.tentar_em <= now())
             and not exists (select 1 from public.ra_push_envios e where e.notif_id = n.id and e.inscricao_id = i.id)) q
   where q.ordem <= 10
   order by (q.falhas > 0), q.criado_em, q.notif_id
   limit greatest(1, least(p_limite, 200));
end $$;
revoke execute on function public.ra_push_fila(text, int) from public;
grant execute on function public.ra_push_fila(text, int) to anon, authenticated;

-- ===== Bloco 6: o servidor conta o que aconteceu em cada envio =====
-- @rpc ra_push_concluir2: p_enviados = [{"n": aviso, "i": aparelho}], p_falhas = aparelhos que falharam agora, p_mortos = aparelhos que não existem mais.
-- @regra T3: aparelho que falhou espera 2, 4, 8 e depois 15 minutos. Quando recebe de novo, volta ao normal.
create or replace function public.ra_push_concluir2(p_segredo text, p_enviados jsonb, p_falhas uuid[], p_mortos uuid[])
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.ra_push_segredo_ok(p_segredo) then raise exception 'Acesso negado'; end if;
  delete from public.ra_push_inscricoes where id = any(coalesce(p_mortos, '{}'));
  insert into public.ra_push_envios(notif_id, inscricao_id)
  select (x->>'n')::uuid, (x->>'i')::uuid from jsonb_array_elements(coalesce(p_enviados, '[]'::jsonb)) x
   where exists (select 1 from public.ra_notificacoes n where n.id = (x->>'n')::uuid)
     and exists (select 1 from public.ra_push_inscricoes i where i.id = (x->>'i')::uuid)
  on conflict do nothing;
  update public.ra_push_inscricoes i set falhas = 0, tentar_em = null
   where (i.falhas > 0 or i.tentar_em is not null)
     and i.id in (select (x->>'i')::uuid from jsonb_array_elements(coalesce(p_enviados, '[]'::jsonb)) x)
     and not (i.id = any(coalesce(p_falhas, '{}')));
  update public.ra_push_inscricoes i set falhas = i.falhas + 1,
         tentar_em = now() + least(interval '15 minutes', interval '1 minute' * power(2, least(i.falhas + 1, 4)))
   where i.id = any(coalesce(p_falhas, '{}'));
  -- Fecha o aviso que já chegou em todos os aparelhos da pessoa.
  update public.ra_notificacoes n set push_em = now()
   where n.push_em is null
     and n.id in (select (x->>'n')::uuid from jsonb_array_elements(coalesce(p_enviados, '[]'::jsonb)) x)
     and not exists (select 1 from public.ra_push_inscricoes i
                      where i.membro_id = n.para_membro
                        and not exists (select 1 from public.ra_push_envios e where e.notif_id = n.id and e.inscricao_id = i.id));
end $$;
revoke execute on function public.ra_push_concluir2(text, jsonb, uuid[], uuid[]) from public;
grant execute on function public.ra_push_concluir2(text, jsonb, uuid[], uuid[]) to anon, authenticated;

-- ===== Bloco 7: avisos aos Responsáveis: sem avisar quem fez, e incluindo quem confere =====
-- @regra T20: quem fez a ação não recebe o aviso dela. Avisos automáticos (sem ninguém logado) continuam indo para todos.
-- @regra D6: quem não é Responsável mas tem a chave "Confere tarefas" também recebe o aviso de tarefa concluída.
--        Para essa pessoa o aviso abre a Agenda (é lá que ela confere; o Painel é só dos Responsáveis).
create or replace function public.ra_notificar_gestores_tipo(p_familia uuid, p_tipo text, p_titulo text, p_link text, p_com_foto boolean default false)
returns void language sql security definer set search_path = public as $$
  insert into public.ra_notificacoes(familia_id, para_membro, titulo, link)
  select p_familia, m.id, p_titulo, case when m.papel = 'gestor' then p_link else '/agenda' end
    from public.ra_membros m
   where m.familia_id = p_familia and m.ativo
     and m.id is distinct from public.ra_meu_id()
     and (m.papel = 'gestor'
          or (p_tipo = 'concluida' and coalesce((m.permissoes->>'conferir')::boolean, m.funcao = 'supervisor')))
     and case when p_tipo = 'concluida'
              then coalesce(m.notif->>'concluida', 'todas') = 'todas' or (m.notif->>'concluida' = 'com_foto' and p_com_foto)
              else coalesce((m.notif->>p_tipo)::boolean, true) end
$$;
revoke execute on function public.ra_notificar_gestores_tipo(uuid, text, text, text, boolean) from public, anon, authenticated;

-- ===== Bloco 8: avisos do tempo de tela com o texto de hoje e o destino certo =====
-- @regra T29: quem tem a tela do Combinado abre nela; quem não tem (criança e adolescente sem a chave) abre em Hoje,
--        onde fica a tarefa "Lançar tempo de tela". É a mesma conta de telaVisivel() em lib/papeis.js.
create or replace function public.ra_link_tela(p_membro uuid) returns text
language sql stable security definer set search_path = public as $$
  select coalesce((
    select case when m.papel = 'gestor'
                  or (m.tela_ativo and not coalesce(m.modo_crianca, false)
                      and case when m.funcao in ('outro', 'supervisor') then coalesce(m.permissoes->>'lancar_previsto', 'true') <> 'false'
                               else coalesce(m.permissoes->>'lancar_previsto', '') = 'true' end)
                then '/tela' else '/hoje' end
      from public.ra_membros m where m.id = p_membro), '/hoje')
$$;
revoke execute on function public.ra_link_tela(uuid) from public, anon, authenticated;

-- O pedido aparece no Painel dos Responsáveis com os botões de resposta: o aviso leva para lá, com a mesma frase do cartão.
create or replace function public.ra_propor_tela(p_data date, p_cel integer, p_pc integer, p_total integer, p_motivo text)
returns void language plpgsql security definer set search_path = public as $$
declare me public.ra_membros := public.ra_eu();
begin
  if me.id is null or me.papel <> 'filho' then raise exception 'Apenas filhos'; end if;
  if char_length(coalesce(p_motivo,'')) < 3 then raise exception 'Escreva o motivo'; end if;
  insert into public.ra_tela_proposta(familia_id, membro_id, data, min_celular, min_computador, min_total, motivo)
  values (me.familia_id, me.id, p_data, p_cel, p_pc, p_total, left(p_motivo, 500));
  perform public.ra_notificar_gestores_tipo(me.familia_id, 'tela',
    me.nome || ' propôs outro tempo de tela para ' || to_char(p_data, 'DD/MM'), '/painel');
end $$;

create or replace function public.ra_responder_tela(p_id uuid, p_aprovar boolean)
returns void language plpgsql security definer set search_path = public as $$
declare pr public.ra_tela_proposta;
begin
  if not public.ra_sou_gestor() then raise exception 'Apenas pais'; end if;
  update public.ra_tela_proposta set status = case when p_aprovar then 'aprovado' else 'recusado' end, respondido_por = public.ra_meu_id()
   where id = p_id and familia_id = public.ra_minha_familia() and status = 'pendente' returning * into pr;
  if not found then raise exception 'Proposta não encontrada'; end if;
  if p_aprovar then
    insert into public.ra_tela_previsto(familia_id, membro_id, formato, dias_semana, vigencia_inicio, vigencia_fim, fixado,
      min_celular, min_computador, min_total, origem, criado_por)
    values (pr.familia_id, pr.membro_id, case when pr.min_total is not null then 'total' else 'aparelho' end,
      array[extract(dow from pr.data)::int], pr.data, pr.data, false, pr.min_celular, pr.min_computador, pr.min_total, 'proposta', public.ra_meu_id());
  end if;
  perform public.ra_notificar(pr.familia_id, pr.membro_id,
    'Pedido de tempo de tela para ' || to_char(pr.data, 'DD/MM') || ' ' || case when p_aprovar then 'aprovado' else 'recusado' end,
    public.ra_link_tela(pr.membro_id));
end $$;

-- ===== Bloco 9: avisar a pessoa quando nasce um desafio ou um combinado de tempo de tela =====
-- @regra D7: desafio criado por outra pessoa avisa quem vai fazer. Desafio da família avisa todos, menos quem criou.
create or replace function public.ra_tg_desafio_novo() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not new.ativo then return new; end if;
  if new.membro_id is null then
    insert into public.ra_notificacoes(familia_id, para_membro, titulo, link)
    select new.familia_id, m.id, 'A família tem um desafio novo: ' || new.titulo, '/desafios'
      from public.ra_membros m where m.familia_id = new.familia_id and m.ativo and m.id <> new.criado_por;
  elsif new.membro_id <> new.criado_por then
    perform public.ra_notificar(new.familia_id, new.membro_id, 'Você tem um desafio novo: ' || new.titulo, '/desafios');
  end if;
  return new;
end $$;
revoke execute on function public.ra_tg_desafio_novo() from public, anon, authenticated;
drop trigger if exists ra_desafio_novo on public.ra_desafios;
create trigger ra_desafio_novo after insert on public.ra_desafios for each row execute function public.ra_tg_desafio_novo();

-- @regra D7: combinado de tempo de tela definido por outra pessoa avisa quem vai seguir. O combinado que nasce de um
--        pedido aprovado não repete (o "pedido aprovado" já avisa). Um Salvar pode gravar mais de uma linha: avisa uma vez só.
create or replace function public.ra_tg_tela_combinado_novo() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_txt constant text := 'Tempo de tela: tem combinado novo para você.';
begin
  if new.criado_por = new.membro_id or new.origem = 'proposta' then return new; end if;
  if not exists (select 1 from public.ra_membros m where m.id = new.membro_id and m.ativo and m.tela_ativo) then return new; end if;
  if exists (select 1 from public.ra_notificacoes n where n.para_membro = new.membro_id and n.titulo = v_txt
              and n.criado_em > now() - interval '10 minutes') then return new; end if;
  perform public.ra_notificar(new.familia_id, new.membro_id, v_txt, public.ra_link_tela(new.membro_id));
  return new;
end $$;
revoke execute on function public.ra_tg_tela_combinado_novo() from public, anon, authenticated;
drop trigger if exists ra_tela_combinado_novo on public.ra_tela_previsto;
create trigger ra_tela_combinado_novo after insert on public.ra_tela_previsto for each row execute function public.ra_tg_tela_combinado_novo();

-- ===== Bloco 10: lembretes: tempo que falta de verdade, destino certo e conferência automática =====
-- @regra T26: o lembrete diz quanto falta de verdade ("Daqui a 20 min"), arredondando de 5 em 5 minutos.
create or replace function public.ra_txt_falta(p_falta interval) returns text
language sql immutable set search_path = public as $$
  select case when b.m < 2 then 'Daqui a pouco'
              when b.m < 10 then 'Daqui a ' || ceil(b.m)::int || ' min'
              when b.r >= 60 then 'Daqui a 1 h'
              else 'Daqui a ' || b.r || ' min' end
    from (select a.m, (round(a.m / 5.0) * 5)::int as r
            from (select extract(epoch from p_falta) / 60.0 as m) a) b
$$;
revoke execute on function public.ra_txt_falta(interval) from public, anon, authenticated;

-- @cuidado Edita ra_gerar_lembretes por troca de texto (como a 0041 e a 0044), em vez de copiar a função inteira.
--          Cada troca que já foi feita é pulada. Se um trecho não for achado, para com erro e NADA é alterado.
do $$
declare v_def text; v_novo text;
begin
  v_def := pg_get_functiondef('public.ra_gerar_lembretes()'::regprocedure);
  -- (a) T26: o tempo que falta de verdade no lembrete da tarefa prioritária.
  if position('ra_txt_falta' in v_def) = 0 then
    v_novo := replace(v_def,
      '''Daqui a '' || case when r.lembrete_min = 60 then ''1 h'' else r.lembrete_min || '' min'' end || '': '' || r.titulo',
      'public.ra_txt_falta((v_agora::date + r.hora_inicio) - v_agora) || '': '' || r.titulo');
    if v_novo = v_def then raise exception '0045: trecho (a) não encontrado em ra_gerar_lembretes. Nada foi alterado.'; end if;
    v_def := v_novo;
  end if;
  -- (b) T29: "Hora de lançar o tempo de tela" abre em Hoje, onde a tarefa está (a tela do Combinado não lança o tempo usado).
  if position('''Hora de lançar o tempo de tela'', ''/hoje'');' in v_def) = 0 then
    v_novo := replace(v_def, '''Hora de lançar o tempo de tela'', ''/tela'');', '''Hora de lançar o tempo de tela'', ''/hoje'');');
    if v_novo = v_def then raise exception '0045: trecho (b) não encontrado em ra_gerar_lembretes. Nada foi alterado.'; end if;
    v_def := v_novo;
  end if;
  -- (c) T2: a conferência automática não vale para a tarefa que o próprio Acompanhado (ou Outro) criou para si:
  --     essa espera um Responsável conferir (é a regra das moedas da 0044).
  if position('t.criada_por = o.membro_id' in v_def) = 0 then
    v_novo := replace(v_def,
      'and exists (select 1 from public.ra_familias f where f.id = o.familia_id and f.conferir_auto);',
      'and exists (select 1 from public.ra_familias f where f.id = o.familia_id and f.conferir_auto)' || chr(10) ||
      '     and not exists (select 1 from public.ra_tarefas t join public.ra_membros m on m.id = o.membro_id' || chr(10) ||
      '                      where t.id = o.tarefa_id and t.criada_por = o.membro_id and m.papel <> ''gestor'');');
    if v_novo = v_def then raise exception '0045: trecho (c) não encontrado em ra_gerar_lembretes. Nada foi alterado.'; end if;
    v_def := v_novo;
  end if;
  execute v_def;
end $$;
revoke execute on function public.ra_gerar_lembretes() from public, anon, authenticated;
