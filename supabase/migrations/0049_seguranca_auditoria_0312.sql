-- @migracao 0049: correções da auditoria de segurança de 03/12/2026 (itens A2, M1, M4, B1, B2, B3, B5).
-- @altera   permissões de execução das funções ra_*, obter_token_painel_por_email, assinar_boletim_token, ra_relatar
-- @cria     tabela painel_token_envios; gatilhos ra_familia_travas (ra_familias) e ra_foto_hora (ra_ocorrencias); índice ra_membros_email_lower_key
-- @decisao  04/12 Thomas: "pode aplicar" nos 15 itens da auditoria. A1 e M2 já estão na 0044 (outra frente); não repetidos aqui.
-- @cuidado  Pode rodar mais de uma vez. Não apaga nem muda dado de nenhuma família. Colar um bloco por vez, NESTA ordem.
-- @cuidado  Depois de rodar, abrir o beelo, entrar, concluir uma tarefa e abrir o Painel de Preços para conferir que tudo segue igual.

-- ═══ BLOCO 1 (M1): funções do banco só para quem entrou ═══
-- @regra Só ra_push_pendentes e ra_push_concluir seguem abertas (a VPS chama com a chave pública e confere um segredo por dentro).
--        Todas as outras funções ra_* passam a aceitar só quem está logado.
-- @cuidado O Painel de Preços (outro app no mesmo banco) não é mexido aqui; só o token dele (bloco 2).
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as assinatura, p.proname
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.prokind = 'f' and p.proname like 'ra\_%'
  loop
    execute format('revoke execute on function %s from public, anon', f.assinatura);
    if f.proname in ('ra_push_pendentes', 'ra_push_concluir') then
      execute format('grant execute on function %s to anon, authenticated, service_role', f.assinatura);
    else
      execute format('grant execute on function %s to authenticated, service_role', f.assinatura);
    end if;
  end loop;
  -- Função interna do Supabase (liga a trava por família em tabela nova): ninguém chama pela internet.
  begin
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  exception when undefined_function then null; end;
end $$;

-- ═══ BLOCO 2 (A2): o acesso do assinante do Painel de Preços só vai por e-mail ═══
-- @regra Antes, quem digitasse o e-mail de um assinante recebia o token na tela. Agora a tela recebe vazio e o token
--        vai só para o e-mail cadastrado (no máximo 1 envio a cada 10 minutos por e-mail).
-- @regra assinar_boletim_token: só devolve o token na primeira inscrição; quem já era assinante recebe pelo e-mail.
-- @cuidado Se o Painel de Preços mostrava o token direto na tela, ele precisa mostrar "enviamos para o seu e-mail".
create table if not exists public.painel_token_envios (
  email text not null,
  em timestamptz not null default now()
);
create index if not exists painel_token_envios_email_em on public.painel_token_envios (email, em desc);
alter table public.painel_token_envios enable row level security;  -- sem política: só as funções abaixo mexem
revoke all on public.painel_token_envios from anon, authenticated;

create or replace function public.obter_token_painel_por_email(p_email text) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare v_email text := lower(trim(coalesce(p_email, ''))); a record;
begin
  select email, nome, token into a from public.painel_assinantes where email = v_email and status = 'ativo' limit 1;
  if found and not exists (select 1 from public.painel_token_envios where email = v_email and em > now() - interval '10 minutes') then
    insert into public.painel_token_envios(email) values (v_email);
    begin
      perform public.enviar_confirmacao_assinatura(a.email, a.nome, a.token);
    exception when others then null;  -- falha de e-mail não pode quebrar a tela
    end;
  end if;
  return null;  -- nunca devolve o token na tela
end $$;
grant execute on function public.obter_token_painel_por_email(text) to anon, authenticated, service_role;

create or replace function public.assinar_boletim_token(p_email text, p_nome text default null, p_telefone text default null, p_cidade text default null, p_estado text default null)
returns text language plpgsql security definer set search_path = public, extensions as $$
declare v_token text; v_novo boolean; v_nome_final text; v_ant text;
begin
  if p_email is null or trim(p_email) = '' or p_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'e-mail inválido';
  end if;
  select status into v_ant from public.painel_assinantes where email = lower(trim(p_email));
  with ins as (
    insert into public.painel_assinantes (email, nome, telefone, cidade, estado, status, cancelado_em)
    values (lower(trim(p_email)), nullif(trim(p_nome), ''), nullif(trim(p_telefone), ''), nullif(trim(p_cidade), ''), nullif(trim(p_estado), ''), 'ativo', null)
    on conflict (email) do update
      set nome = coalesce(nullif(trim(excluded.nome), ''), painel_assinantes.nome),
          telefone = coalesce(nullif(trim(excluded.telefone), ''), painel_assinantes.telefone),
          cidade = coalesce(nullif(trim(excluded.cidade), ''), painel_assinantes.cidade),
          estado = coalesce(nullif(trim(excluded.estado), ''), painel_assinantes.estado),
          status = 'ativo', cancelado_em = null
    returning token, nome, (xmax = 0) as is_new
  )
  select token, nome, is_new into v_token, v_nome_final, v_novo from ins;
  if v_novo or v_ant = 'cancelado' then
    begin
      perform public.enviar_confirmacao_assinatura(lower(trim(p_email)), v_nome_final, v_token);
    exception when others then null;
    end;
  end if;
  return case when v_novo then v_token else null end;  -- quem já era assinante recebe o token só por e-mail
end $$;
grant execute on function public.assinar_boletim_token(text, text, text, text, text) to anon, authenticated, service_role;

-- ═══ BLOCO 3 (M4, B1, B2, B5): travas pequenas ═══
-- @regra M4: Guia da Mel (guia_mel) e grupo ativo/inativo (ativa) só o administrador geral muda. Pai e Mãe não mudam por fora da tela.
-- @cuidado security INVOKER de propósito: current_user diz quem grava. Funções do banco (definer) e o administrador passam.
create or replace function public.ra_tg_familia_travas() returns trigger
language plpgsql set search_path = public as $$
begin
  if current_user in ('authenticated', 'anon')
     and (new.guia_mel is distinct from old.guia_mel or new.ativa is distinct from old.ativa)
     and not public.ra_sou_super() then
    raise exception 'Só o administrador geral muda isto.';
  end if;
  return new;
end $$;
drop trigger if exists ra_familia_travas on public.ra_familias;
create trigger ra_familia_travas before update on public.ra_familias for each row execute function public.ra_tg_familia_travas();

-- @regra B1: o lançamento de tempo de tela fica sempre com quem é dono dele (o Acompanhado não passa para o irmão).
drop policy if exists ra_tr_upd on public.ra_tela_real;
create policy ra_tr_upd on public.ra_tela_real for update to authenticated
  using (familia_id = public.ra_minha_familia() and (membro_id = public.ra_meu_id() or public.ra_sou_gestor()))
  with check (familia_id = public.ra_minha_familia() and (membro_id = public.ra_meu_id() or public.ra_sou_gestor()));

-- @regra B2: e-mail com letra maiúscula e minúscula conta como o mesmo (o índice antigo continua; este acrescenta a regra).
create unique index if not exists ra_membros_email_lower_key on public.ra_membros (lower(email)) where email is not null;

-- @regra B5: no máximo 10 relatos por pessoa a cada hora, e textos com tamanho limitado.
create or replace function public.ra_relatar(p_tipo text, p_texto text, p_foto text, p_tela text, p_papel text, p_aparelho text)
returns void language plpgsql security definer set search_path = public as $$
declare v_eu uuid := public.ra_meu_id(); v_fam uuid := public.ra_minha_familia(); v_nome text;
begin
  if v_eu is null then raise exception 'Entre no beelo primeiro'; end if;
  if (select count(*) from public.ra_relatos where membro_id = v_eu and criado_em > now() - interval '1 hour') >= 10 then
    raise exception 'Você já enviou vários relatos agora. Tente de novo daqui a pouco.';
  end if;
  insert into public.ra_relatos(familia_id, membro_id, tipo, texto, foto_path, tela, papel, aparelho)
  values (v_fam, v_eu, p_tipo, left(p_texto, 2000), left(p_foto, 300), left(p_tela, 200), left(p_papel, 60), left(p_aparelho, 200));
  select nome into v_nome from public.ra_membros where id = v_eu;
  insert into public.ra_notificacoes(familia_id, para_membro, titulo, link)
  select m.familia_id, m.id, case when p_tipo = 'problema' then 'Novo problema relatado por ' else 'Nova sugestão de ' end || coalesce(v_nome, 'um testador'), '/config/relatos'
    from public.ra_membros m join public.ra_superadmins s on lower(s.email) = lower(m.email) where m.ativo;
end $$;
grant execute on function public.ra_relatar(text, text, text, text, text, text) to authenticated, service_role;

-- ═══ BLOCO 4 (B3): a hora da foto nunca é depois do envio ═══
-- @regra A hora da foto vem do celular (não dá para provar). O banco só garante o que dá: ela não pode ser mais nova
--        do que o momento em que o arquivo chegou no armazenamento. O Responsável continua vendo a foto para conferir.
create or replace function public.ra_tg_foto_hora() returns trigger
language plpgsql security definer set search_path = public, storage as $$
declare v_env timestamptz;
begin
  if new.foto_path is not null and new.foto_tirada_em is not null
     and (tg_op = 'INSERT' or new.foto_path is distinct from old.foto_path) then
    select coalesce(o.updated_at, o.created_at) into v_env from storage.objects o
     where o.bucket_id = 'rotina-fotos' and o.name = new.foto_path limit 1;
    if v_env is not null and new.foto_tirada_em > v_env + interval '2 minutes' then
      new.foto_tirada_em := v_env;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists ra_foto_hora on public.ra_ocorrencias;
create trigger ra_foto_hora before insert or update on public.ra_ocorrencias for each row execute function public.ra_tg_foto_hora();
