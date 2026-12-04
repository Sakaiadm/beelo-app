#!/usr/bin/env bash
# @arquivo  db-reset.sh: recria o banco local "ra" com o andaime e TODAS as migrações do repositório.
# @tipo     teste
# @usa      env.sh, h/sql/, supabase/migrations/
# @usado-por montar-ambiente.sh, reconstruir.sh, h/cadeia.sh
# Recria o banco local "ra" do zero com o andaime + todas as migrações do repositório (na mesma ordem do testes/banco-local.sh).
set -e
source "$(dirname "$0")/../env.sh"
R=${1:-$APP_DIR}
# Banco novo = bateria nova: o relógio de teste volta para o começo (quinta, 03/12/2026, 19:30) e fica parado até um roteiro rodar.
[ -f "$RELOGIO_SO" ] && { relogio_por "$RELOGIO_INICIO"; sleep 0.4; }
P="psql -h 127.0.0.1 -p 54329 -U postgres -v ON_ERROR_STOP=1 -q"
$P -d postgres -c "select pg_terminate_backend(pid) from pg_stat_activity where datname='ra' and pid<>pg_backend_pid()" >/dev/null
$P -d postgres -c "drop database if exists ra" -c "create database ra" >/dev/null
$P -d ra -f $H/sql/00_scaffold.sql
: > $W/logs/migracoes.log
for f in "$R"/supabase/migrations/*.sql; do
  case "$f" in *0020_*) $P -d ra -c "alter table public.ra_membros add column if not exists sexo text" ;; esac
  echo "== $(basename $f)" >> $W/logs/migracoes.log
  $P -d ra -f "$f" >> $W/logs/migracoes.log 2>&1 || { echo "FALHOU: $f"; tail -5 $W/logs/migracoes.log; exit 1; }
done
$P -d ra -f $H/sql/01_igual_producao.sql
# Segredo do envio de avisos: o app (PUSH_SEGREDO) e o banco precisam do mesmo. Sem isso o envio responde "Acesso negado"
# e nenhum lembrete é criado (em 03/12 isso foi feito à mão). O valor não aparece na tela.
if [ -f "$W/segredos.env" ]; then source "$W/segredos.env"; $P -d ra -Atc "select public.ra_push_definir_segredo('$PUSH_SEGREDO')" >/dev/null; fi
# A ponte guarda a lista de tabelas e funções na memória: depois de recriar o banco ela precisa ler de novo.
# Também limpa o correio de teste e os logins guardados, que eram do banco antigo.
if curl -s -o /dev/null -X POST http://127.0.0.1:54321/x/recarregar 2>/dev/null; then echo "ponte recarregada"; fi
: > "$W/run/ponte/correio.jsonl" 2>/dev/null || true; rm -f "$W"/run/estados/*.json
echo "banco pronto: $($P -d ra -Atc "select count(*)||' tabelas ra_, '||(select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 'ra\_%')||' funcoes ra_, '||(select count(*) from pg_policies where schemaname='public')||' politicas' from pg_tables where schemaname='public' and tablename like 'ra\_%'")"
