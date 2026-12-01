-- @migracao 0043: categorias fixas para todas as famílias (sem cadastro): cria Música, garante Cursos e Outros, tira Recados/Rua
-- @altera ra_categorias (insere Música/Cursos/Outros que faltam, apaga Recados/Rua), ra_tarefas e ra_desafios.categorias (Recados/Rua passa para Outros), função ra_seed_categorias
-- @decisao 01/12 Thomas: a pessoa não cadastra mais categorias; o app já traz o conjunto pronto. Outros e "Sem categoria" só aparecem no seletor da tarefa.
-- @cuidado Seguro rodar de novo. Não mexe nas migrações antigas. Rodar na ordem, parte 1, 2, 3.

-- ═══ PARTE 1: a lista fixa passa a ser a oficial (famílias novas já nascem assim) ═══
create or replace function public.ra_seed_categorias(p_fam uuid) returns void
language sql security definer set search_path = public as $$
  insert into public.ra_categorias(familia_id, nome, cor, ordem)
  select p_fam, c.nome, c.cor, c.ordem
    from (values ('Casa','laranja',1),('Estudo','indigo',2),('Esporte e lazer','verde',3),('Pet','teal',4),('Social','rosa',5),
                 ('Saúde','vermelho',6),('Cuidado pessoal','ciano',7),('Espiritual','amarelo',8),('Financeiro','oliva',9),
                 ('Trabalho','marrom',10),('Música','roxo',11),('Cursos','azul',12),('Outros','cinza',99)) as c(nome, cor, ordem)
   where not exists (select 1 from public.ra_categorias x where x.familia_id = p_fam and lower(x.nome) = lower(c.nome))
$$;
revoke execute on function public.ra_seed_categorias(uuid) from authenticated;

-- ═══ PARTE 2: famílias que já existem ganham o que faltar (Música, Cursos, Outros) ═══
do $$ declare f record; begin
  for f in select id from public.ra_familias loop perform public.ra_seed_categorias(f.id); end loop;
end $$;

-- ═══ PARTE 3: Recados/Rua sai; o que estava nela passa para Outros ═══
update public.ra_tarefas t set categoria_id = o.id
  from public.ra_categorias r
  join public.ra_categorias o on o.familia_id = r.familia_id and lower(o.nome) = 'outros'
 where lower(r.nome) = 'recados/rua' and t.categoria_id = r.id;

update public.ra_desafios d set categorias = (
    select coalesce(array_agg(distinct coalesce(m.oid, c)), '{}')
      from unnest(d.categorias) as c
      left join (select r.id as rid, o.id as oid from public.ra_categorias r
                   join public.ra_categorias o on o.familia_id = r.familia_id and lower(o.nome) = 'outros'
                  where lower(r.nome) = 'recados/rua') m on m.rid = c)
 where exists (select 1 from public.ra_categorias r where lower(r.nome) = 'recados/rua' and r.id = any(d.categorias));

delete from public.ra_categorias where lower(nome) = 'recados/rua';
