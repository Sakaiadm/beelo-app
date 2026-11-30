-- @arquivo  0042_acompanhado_lanca_previsto.sql
-- @tipo     migração
-- @banco    ra_tela_previsto (policy ra_tp_adulto)
-- @decisao  30/11 Thomas: chave "Lança o tempo combinado" no cadastro. Ligada, a pessoa (adulto "Outro", ligada de início; adolescente, desligada
--           de início) define o PRÓPRIO tempo combinado. Adulto só perde se a chave for desligada de propósito.
-- @cuidado  só o próprio previsto da própria pessoa; a chave fica em ra_membros.permissoes->>'lancar_previsto'.
drop policy if exists ra_tp_adulto on public.ra_tela_previsto;
create policy ra_tp_adulto on public.ra_tela_previsto for all using (
  familia_id = public.ra_minha_familia() and membro_id = public.ra_meu_id()
  and exists (select 1 from public.ra_membros m where m.id = public.ra_meu_id()
              and ((m.funcao = 'outro' and coalesce(m.permissoes->>'lancar_previsto', 'true') <> 'false') or m.permissoes->>'lancar_previsto' = 'true')))
  with check (
  familia_id = public.ra_minha_familia() and membro_id = public.ra_meu_id() and criado_por = public.ra_meu_id()
  and exists (select 1 from public.ra_membros m where m.id = public.ra_meu_id()
              and ((m.funcao = 'outro' and coalesce(m.permissoes->>'lancar_previsto', 'true') <> 'false') or m.permissoes->>'lancar_previsto' = 'true')));
