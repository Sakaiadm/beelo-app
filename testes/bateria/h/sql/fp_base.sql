-- @arquivo  fp_base.sql: "impressão digital" das funções, políticas e tabelas, para comparar o banco local com a produção.
-- @tipo     teste
-- @usa      catálogo do Postgres
-- @usado-por quem confere se o local está igual à produção
create or replace temp view fp as
with f as (
  select 'F' c, p.proname||'('||pg_get_function_identity_arguments(p.oid)||')' n,
    left(md5(regexp_replace(p.prosrc,'\s','','g')||'|'||p.prosecdef||'|'||coalesce(array_to_string(p.proconfig,','),'')||'|'||pg_get_function_result(p.oid)||'|'||p.provolatile::text),6) h
  from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 'ra\_%'
), pol as (
  select 'P' c, schemaname||'.'||tablename||'.'||policyname n, left(md5(cmd||'|'||array_to_string(roles,',')||'|'||permissive||'|'||coalesce(regexp_replace(qual,'[\s()]','','g'),'')||'|'||coalesce(regexp_replace(with_check,'[\s()]','','g'),'')),6) h
  from pg_policies where (schemaname='public' and tablename like 'ra\_%') or schemaname='storage'
), tab as (
  select 'T' c, c.relname::text n, left(md5(c.relrowsecurity||'|'||c.relforcerowsecurity||'|'||string_agg(a.attname||':'||format_type(a.atttypid,a.atttypmod)||':'||a.attnotnull||':'||coalesce(regexp_replace(pg_get_expr(d.adbin,d.adrelid),'[\s()]','','g'),''), ',' order by a.attname)),6) h
  from pg_class c join pg_namespace n on n.oid=c.relnamespace join pg_attribute a on a.attrelid=c.oid and a.attnum>0 and not a.attisdropped left join pg_attrdef d on d.adrelid=c.oid and d.adnum=a.attnum
  where n.nspname='public' and c.relkind='r' and c.relname like 'ra\_%' group by c.relname, c.relrowsecurity, c.relforcerowsecurity
), trg as (
  select 'G' c, n.nspname||'.'||c.relname||'.'||t.tgname n, left(md5(regexp_replace(pg_get_triggerdef(t.oid),'[\s()]','','g')||t.tgenabled::text),6) h
  from pg_trigger t join pg_class c on c.oid=t.tgrelid join pg_namespace n on n.oid=c.relnamespace where not t.tgisinternal and ((n.nspname='public' and c.relname like 'ra\_%') or (n.nspname='auth' and c.relname='users'))
), con as (
  select 'C' c, c.relname||'.'||o.conname n, left(md5(regexp_replace(pg_get_constraintdef(o.oid),'[\s()]','','g')),6) h
  from pg_constraint o join pg_class c on c.oid=o.conrelid join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname like 'ra\_%'
), idx as (
  select 'I' c, indexname::text n, left(md5(regexp_replace(indexdef,'[\s()]','','g')),6) h from pg_indexes where schemaname='public' and tablename like 'ra\_%'
), acl as (
  select 'A' c, 't:'||c.relname n,
    (case when has_table_privilege('anon',c.oid,'select') then 's' else '-' end)||(case when has_table_privilege('anon',c.oid,'insert') then 'i' else '-' end)||(case when has_table_privilege('anon',c.oid,'update') then 'u' else '-' end)||(case when has_table_privilege('anon',c.oid,'delete') then 'd' else '-' end)||'/'||
    (case when has_table_privilege('authenticated',c.oid,'select') then 's' else '-' end)||(case when has_table_privilege('authenticated',c.oid,'insert') then 'i' else '-' end)||(case when has_table_privilege('authenticated',c.oid,'update') then 'u' else '-' end)||(case when has_table_privilege('authenticated',c.oid,'delete') then 'd' else '-' end) h
  from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' and c.relname like 'ra\_%'
  union all
  select 'X', p.proname||'('||pg_get_function_identity_arguments(p.oid)||')', (case when has_function_privilege('anon',p.oid,'execute') then 'x' else '-' end)||'/'||(case when has_function_privilege('authenticated',p.oid,'execute') then 'x' else '-' end)
  from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 'ra\_%'
  union all
  select 'K', c.relname||'.'||a.attname, (case when has_column_privilege('anon',c.oid,a.attnum,'select') then 's' else '-' end)||'/'||(case when has_column_privilege('authenticated',c.oid,a.attnum,'select') then 's' else '-' end)||(case when has_column_privilege('authenticated',c.oid,a.attnum,'insert') then 'i' else '-' end)||(case when has_column_privilege('authenticated',c.oid,a.attnum,'update') then 'u' else '-' end)
  from pg_class c join pg_namespace n on n.oid=c.relnamespace join pg_attribute a on a.attrelid=c.oid and a.attnum>0 and not a.attisdropped where n.nspname='public' and c.relkind='r' and c.relname like 'ra\_%'
)
select * from f union all select * from pol union all select * from tab union all select * from trg union all select * from con union all select * from idx union all select * from acl;
