#!/usr/bin/env bash
# @arquivo  religar.sh: religa o ambiente local dos testes depois de a máquina reiniciar (não apaga nada, não recompila).
# @tipo     teste
# @usa      env.sh, h/srv.sh
# @usado-por quem roda a bateria
# Religa o ambiente LOCAL dos testes depois de o computador (ou o contêiner) reiniciar: o banco e os arquivos continuam no disco,
# só os programas param. Sobe o banco com o relógio de teste e liga os serviços. Não apaga nada e não recompila o app.
# uso: bash religar.sh          (depois, se o código do app mudou: bash reconstruir.sh)
# @cuidado  Se o banco nunca foi montado nesta máquina, use o montar-ambiente.sh.
set -e
source "$(dirname "$0")/env.sh"
D=/var/tmp/beelo-teste-pg
[ -d "$D/data" ] || { echo "não achei o banco local em $D: rode o montar-ambiente.sh"; exit 1; }
[ -f "$RELOGIO_SO" ] || { mkdir -p "$RELOGIO_DIR"; gcc -O2 -fPIC -shared -o "$RELOGIO_SO" "$H/relogio/relogio.c" -ldl; chmod 644 "$RELOGIO_SO"; }
[ -f "$RELOGIO_ARQ" ] || relogio_por "$RELOGIO_INICIO"
if ! "$PGBIN/pg_isready" -q -h 127.0.0.1 -p 54329; then
  rm -f "$D/data/postmaster.pid"   # sobra de quando o banco foi desligado à força
  # A saída vai toda para /dev/null: sem isso o servidor fica segurando a saída de quem chamou e o comando nunca termina.
  su postgres -c "LD_PRELOAD=$RELOGIO_SO RELOGIO_ARQ=$RELOGIO_ARQ $PGBIN/pg_ctl -D $D/data -o \"-k $D -p 54329 -c listen_addresses=127.0.0.1 -c timezone=UTC -c max_connections=200 -c fsync=off -c synchronous_commit=off -c full_page_writes=off\" -l $D/log start" >/dev/null 2>&1 </dev/null
  for i in $(seq 1 40); do "$PGBIN/pg_isready" -q -h 127.0.0.1 -p 54329 && break; sleep 0.5; done
fi
"$PGBIN/pg_isready" -h 127.0.0.1 -p 54329
for s in ponte smtp push app proxy proxy2; do bash "$H/srv.sh" $s start; done
for i in $(seq 1 80); do curl -sf -o /dev/null http://localhost:3201/login && break; sleep 0.5; done
curl -s -o /dev/null -w "app no ar: /login %{http_code}\n" http://localhost:3201/login
relogio_ver
