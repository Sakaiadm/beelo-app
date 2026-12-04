-- @migracao 0047: as regras de lançar o tempo de tela passam a valer também no banco (testes de 03/12: T10 e D2).
-- @altera   ra_tg_tela_real (gatilho da tabela ra_tela_real: antes só travava correção antiga e guardava o histórico)
-- @decisao  03/12 Thomas (relatório dos testes, "pode tocar"): T10 "Passar as regras para o banco: só o dia de ontem e só
--           depois da hora combinada." D2 "O print do tempo de tela é obrigatório?": "Obrigatório".
-- @regra    Valem para o Acompanhado (quem não é Responsável nem "Outro"), igual à tela (app/acoes.js, salvarTelaReal):
--           1) Só o dia de ontem. Hoje e dias que ainda vêm: nunca. Dia mais antigo: só enquanto a tarefa "Lançar o tempo de tela"
--              daquele dia espera a resposta de uma justificativa (é o que o Hoje mostra em "Ficou de outro dia").
--           2) O dia de ontem só a partir da hora combinada ("Lançar de", a hora de início da tarefa de tempo de tela).
--           3) Cada aparelho lançado precisa da sua foto, enviada pela própria pessoa (no formato "Total", uma foto).
-- @regra    Responsável e "Outro" continuam como antes: a tela também não aplica essas regras a eles.
-- @cuidado  Pode rodar mais de uma vez. Não muda nem apaga dado nenhum das famílias: só confere o que for gravado daqui para a frente.
-- @cuidado  A regra da foto feita até 1 hora antes continua só na tela: o banco não guarda a hora da foto do tempo de tela.
-- @cuidado  As frases de erro aparecem para a pessoa: português simples, sem palavras em inglês (lib/rede.js esconde texto técnico).
--           Mudou a regra aqui, mude também em app/acoes.js (salvarTelaReal) e em components/Tarefa.js (avisos antes de preencher).
create or replace function public.ra_tg_tela_real() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  me uuid := public.ra_meu_id();
  m public.ra_membros;
  v_agora timestamp := now() at time zone 'America/Sao_Paulo';
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  v_abre time;
  v_pasta text;
begin
  -- Como já era (0001): quem não é Responsável só corrige o lançamento de ontem ou de hoje.
  if tg_op = 'UPDATE' then
    if not public.ra_sou_gestor() and old.data < v_hoje - 1 then
      raise exception 'Prazo de correção encerrado; peça aos pais';
    end if;
    new.atualizado_em := now();
  end if;

  -- Regras novas: só para o Acompanhado que está com a conta aberta. Sem conta aberta (rotinas do próprio banco), nada muda.
  if me is not null then
    select * into m from public.ra_membros where id = me;
    if m.papel <> 'gestor' and coalesce(m.funcao, 'filho') not in ('pai', 'mae', 'outro', 'supervisor') then
      -- 1) Só o dia de ontem (T10).
      if new.data >= v_hoje then
        raise exception 'Só dá para lançar o tempo de tela de ontem.';
      end if;
      if new.data < v_hoje - 1 and not exists (
           select 1 from public.ra_ocorrencias o join public.ra_tarefas t on t.id = o.tarefa_id
            where o.membro_id = new.membro_id and t.especial = 'tela' and o.data = new.data + 1
              and o.status = 'pendente' and o.justificativa_status = 'pendente') then
        raise exception 'Só dá para lançar o tempo de tela de ontem.';
      end if;
      -- 2) O dia de ontem só depois da hora combinada (T10). Sem hora combinada, vale o dia todo.
      if new.data = v_hoje - 1 then
        select min(t.hora_inicio) into v_abre from public.ra_tarefas t
         where t.responsavel_id = new.membro_id and t.especial = 'tela' and t.ativa;
        if v_abre is not null and v_agora::time < v_abre then
          raise exception 'Ainda não é a hora de lançar. Volte a partir das %, combinado?', to_char(v_abre, 'HH24"h"MI');
        end if;
      end if;
      -- 3) Foto obrigatória em cada aparelho lançado (D2). No formato "Total", basta uma foto.
      if new.min_celular is not null and coalesce(new.foto_celular, '') = '' then
        raise exception 'Falta a foto do celular. Toque na câmera ou na galeria.';
      end if;
      if new.min_computador is not null and coalesce(new.foto_computador, '') = '' then
        raise exception 'Falta a foto do computador. Toque na câmera ou na galeria.';
      end if;
      if new.min_celular is null and new.min_computador is null
         and coalesce(new.foto_celular, '') = '' and coalesce(new.foto_computador, '') = '' then
        raise exception 'Falta a foto do tempo de tela. Toque na câmera ou na galeria.';
      end if;
      -- A foto tem de ser da própria pessoa: o caminho começa com o grupo e a pessoa (mesma conferência de ra_concluir2).
      v_pasta := new.familia_id::text || '/' || new.membro_id::text || '/%';
      if (coalesce(new.foto_celular, '') <> '' and new.foto_celular not like v_pasta)
         or (coalesce(new.foto_computador, '') <> '' and new.foto_computador not like v_pasta) then
        raise exception 'Foto inválida. Faça uma nova, é rapidinho!';
      end if;
    end if;
  end if;

  insert into public.ra_historico(familia_id, membro_id, acao, detalhe)
  values (new.familia_id, public.ra_meu_id(), 'tela_real_' || lower(tg_op),
          jsonb_build_object('data', new.data, 'cel', new.min_celular, 'pc', new.min_computador, 'total', new.min_total));
  return new;
end $$;
