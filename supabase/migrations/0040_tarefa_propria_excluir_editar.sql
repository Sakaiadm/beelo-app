-- @migracao 0040: quem cria tarefa para si consegue excluir e editar (horário) a própria tarefa.
-- @cria   ra_excluir_tarefa(uuid), ra_ajustar_ocorrencias_tarefa(uuid, time, time, uuid)
-- @cuidado a política ra_oc_upd só deixa o Responsável mexer em ra_ocorrencias; sem estas funções, o
--          Acompanhado desativava a tarefa mas as ocorrências pendentes ficavam (a tarefa "não saía").
-- Seguro rodar de novo (create or replace).

-- Quem pode mexer na tarefa: Responsável do grupo, ou quem criou a tarefa para si mesmo.
create or replace function public.ra_excluir_tarefa(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare t public.ra_tarefas;
begin
  select * into t from public.ra_tarefas where id = p_id;
  if t.id is null or t.familia_id <> public.ra_minha_familia() then raise exception 'Tarefa não encontrada'; end if;
  if not (public.ra_sou_gestor() or (t.criada_por = public.ra_meu_id() and t.responsavel_id = public.ra_meu_id())) then
    raise exception 'Sem permissão para excluir esta tarefa';
  end if;
  update public.ra_tarefas set ativa = false where id = p_id;
  update public.ra_ocorrencias set status = 'cancelada'
   where tarefa_id = p_id and status = 'pendente' and data >= (now() at time zone 'America/Sao_Paulo')::date;
end $$;
revoke execute on function public.ra_excluir_tarefa(uuid) from public, anon;
grant execute on function public.ra_excluir_tarefa(uuid) to authenticated;

-- Depois de editar a tarefa: leva horário e pessoa para as ocorrências futuras ainda pendentes.
create or replace function public.ra_ajustar_ocorrencias_tarefa(p_id uuid, p_inicio time, p_fim time, p_membro uuid) returns void
language plpgsql security definer set search_path = public as $$
declare t public.ra_tarefas;
begin
  select * into t from public.ra_tarefas where id = p_id;
  if t.id is null or t.familia_id <> public.ra_minha_familia() then raise exception 'Tarefa não encontrada'; end if;
  if not (public.ra_sou_gestor() or (t.criada_por = public.ra_meu_id() and t.responsavel_id = public.ra_meu_id())) then
    raise exception 'Sem permissão para editar esta tarefa';
  end if;
  update public.ra_ocorrencias set hora_inicio = p_inicio, hora_fim = p_fim, membro_id = coalesce(p_membro, membro_id)
   where tarefa_id = p_id and status = 'pendente' and data >= (now() at time zone 'America/Sao_Paulo')::date;
end $$;
revoke execute on function public.ra_ajustar_ocorrencias_tarefa(uuid, time, time, uuid) from public, anon;
grant execute on function public.ra_ajustar_ocorrencias_tarefa(uuid, time, time, uuid) to authenticated;
