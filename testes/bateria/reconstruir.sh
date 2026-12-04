#!/usr/bin/env bash
# @arquivo  reconstruir.sh: compila o app com a chave de teste e reinicia (com "banco", recria o banco antes).
# @tipo     teste
# @usa      env.sh, h/db-reset.sh, h/srv.sh
# @usado-por quem roda a bateria
# Laço de trabalho: (opcional: recria o banco com as migrações do app) + compila o app com a chave de teste + reinicia o app.
# uso: bash reconstruir.sh [banco]
set -e
source "$(dirname "$0")/env.sh"; source "$W/segredos.env"
if [ "$1" = "banco" ]; then bash "$H/db-reset.sh" | tail -2; fi
bash "$H/srv.sh" app stop
(cd "$APP_DIR" && NEXT_TELEMETRY_DISABLED=1 NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321 NEXT_PUBLIC_SUPABASE_ANON_KEY=$ANON_KEY npx next build > "$W/logs/build.log" 2>&1) || { echo "COMPILAÇÃO FALHOU"; grep -n -E "Error|error|Failed" "$W/logs/build.log" | head -20; tail -25 "$W/logs/build.log"; exit 1; }
bash "$H/srv.sh" app start
for i in $(seq 1 80); do curl -sf -o /dev/null http://localhost:3201/login && break; sleep 0.5; done
curl -s -o /dev/null -w "app no ar: /login %{http_code}\n" http://localhost:3201/login
