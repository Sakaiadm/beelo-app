#!/usr/bin/env bash
# @arquivo  montar-ambiente.sh: monta do zero o ambiente LOCAL dos testes do beelo, com 1 comando.
# @tipo     teste
# @usa      env.sh, h/preparar.mjs, h/db-reset.sh, h/srv.sh, h/r.sh, h/fumaca.mjs, h/relogio/relogio.c
# @usado-por quem vai rodar a bateria (ver LEIA-ME.md)
# @cuidado  Tudo aqui é local e descartável: nada toca na produção. Os segredos são gerados na hora, só para teste,
#           e ficam FORA do repositório, em $W/segredos.env (nunca copiar para o repositório, para o chat ou para outro lugar).
# @cuidado  O app é compilado com o endereço e a chave DE TESTE, dentro da pasta .next do repositório. Depois dos testes,
#           um "npm run build" comum desfaz isso (e a bateria deixa de funcionar até rodar o reconstruir.sh).
#
# Monta: banco Postgres local com as migrações reais do repositório, "Supabase" de teste (h/ponte.mjs), o app deste
# repositório compilado apontando para ele, e-mail falso, aviso de celular falso e os dois proxies.
# uso: bash testes/bateria/montar-ambiente.sh        (testa o código que estiver no repositório naquele momento)
set -e
source "$(dirname "$0")/env.sh"
D=/var/tmp/beelo-teste-pg

echo "1/7 dependências dos roteiros (pg e axe-core) e relógio de teste"
(cd "$H" && npm ci --no-audit --no-fund >/dev/null)
# Relógio de teste: biblioteca pequena em C (precisa de gcc). A bateria começa sempre em quinta, 03/12/2026, 19:30 (ver env.sh).
mkdir -p "$RELOGIO_DIR"; chmod 755 "$RELOGIO_DIR"
gcc -O2 -fPIC -shared -o "$RELOGIO_SO" "$H/relogio/relogio.c" -ldl; chmod 644 "$RELOGIO_SO"
relogio_por "$RELOGIO_INICIO"

echo "2/7 dependências do app ($APP_DIR)"
[ -d "$APP_DIR/node_modules" ] || (cd "$APP_DIR" && npm ci --no-audit --no-fund >/dev/null)

echo "3/7 banco Postgres local (porta 54329) com todas as migrações"
if ! "$PGBIN/pg_isready" -q -h 127.0.0.1 -p 54329; then
  rm -rf "$D"; mkdir -p "$D"; chown postgres "$D"
  # @cuidado  O banco sobe com o relógio de teste. A saída vai toda para /dev/null: sem isso o servidor fica segurando
  #           a saída de quem chamou e o comando nunca termina (aconteceu em 04/12).
  su postgres -c "$PGBIN/initdb -D $D/data -A trust -E UTF8 --locale=C.UTF-8 >/dev/null && LD_PRELOAD=$RELOGIO_SO RELOGIO_ARQ=$RELOGIO_ARQ $PGBIN/pg_ctl -D $D/data -o \"-k $D -p 54329 -c listen_addresses=127.0.0.1 -c timezone=UTC -c max_connections=200 -c fsync=off -c synchronous_commit=off -c full_page_writes=off\" -l $D/log start" >/dev/null 2>&1 </dev/null
  for i in $(seq 1 20); do "$PGBIN/pg_isready" -q -h 127.0.0.1 -p 54329 && break; sleep 0.5; done
fi
# Os segredos de teste nascem antes do banco: o db-reset.sh grava no banco o segredo do envio de avisos.
node "$H/preparar.mjs" "$W/segredos.env"
bash "$H/db-reset.sh"

echo "4/7 certificado do aviso de celular falso"
mkdir -p "$W/cert"
# O certificado é feito com o relógio de teste um dia ANTES do começo da bateria: assim ele já vale na hora de teste.
if [ ! -f "$W/cert/push.crt" ]; then
  relogio_por $((RELOGIO_INICIO - 86400)); sleep 0.4
  LD_PRELOAD=$RELOGIO_SO openssl req -x509 -newkey rsa:2048 -nodes -keyout "$W/cert/push.key" -out "$W/cert/push.crt" -days 3650 \
    -subj "/CN=127.0.0.1" -addext "subjectAltName=IP:127.0.0.1,DNS:localhost" 2>/dev/null
  chmod 600 "$W/cert/push.key"
  relogio_por "$RELOGIO_INICIO"; sleep 0.4
fi
CAS=/root/.ccr/ca-bundle.crt; [ -f "$CAS" ] || CAS=/etc/ssl/certs/ca-certificates.crt
cat "$CAS" "$W/cert/push.crt" > "$W/cert/ca-junto.crt"

echo "5/7 compilar o app (a chave de teste entra na compilação; trocou a chave, compile de novo)"
source "$W/segredos.env"
(cd "$APP_DIR" && NEXT_TELEMETRY_DISABLED=1 NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321 NEXT_PUBLIC_SUPABASE_ANON_KEY=$ANON_KEY npx next build > "$W/logs/build.log" 2>&1) \
  || { echo "a compilação falhou:"; tail -30 "$W/logs/build.log"; exit 1; }

echo "6/7 ligar os serviços"
for s in ponte smtp push app proxy proxy2; do bash "$H/srv.sh" $s start; done
# -f: só segue quando o app responde de verdade (o proxy sozinho responde 502 enquanto o app sobe)
for i in $(seq 1 80); do curl -sf -o /dev/null http://localhost:3201/login && break; sleep 0.5; done

echo "7/7 conferência rápida"
bash "$H/r.sh" fumaca.mjs
relogio_por "$RELOGIO_INICIO"   # a bateria começa do começo
