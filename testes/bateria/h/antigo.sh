#!/usr/bin/env bash
# @arquivo  antigo.sh: sobe o ambiente dos testes ANTIGOS (testes/*.mjs): Supabase falso, e-mail falso e o app.
# @tipo     teste
# @usa      env.sh, testes/mock-supabase.mjs, testes/mock-fluxos.mjs, testes/smtp-falso.mjs
# @usado-por quem roda os testes antigos
# Sobe o ambiente que os testes ANTIGOS do repositório pedem: Supabase falso (54321), e-mail falso (2525) e o app em 127.0.0.1:3100.
# uso: antigo.sh start [mock-supabase|mock-fluxos] [VAR=valor ...] | stop
source "$(dirname "$0")/../env.sh"
[ -f "$W/segredos.env" ] && source "$W/segredos.env"   # só existe depois do montar-ambiente.sh
# @cuidado  Padrões com ^ (início da linha de comando): sem isso o pkill mata também o terminal que só cita estes nomes.
parar() { pkill -f '^node [^ ]*testes/mock-supabase\.mjs'; pkill -f '^node [^ ]*testes/mock-fluxos\.mjs'; pkill -f '^node [^ ]*testes/smtp-falso\.mjs'; pkill -f '^(npm exec |sh -c |node [^ ]*/)?next start -H 127\.0\.0\.1 -p 3100'; pkill -f '^next-server'; sleep 1; }
case "$1" in
  stop) parar ;;
  start) parar; mock=${2:-mock-supabase}; shift; shift
    cd $APP_DIR
    env "$@" setsid nohup node testes/$mock.mjs > $W/run/antigos/mock.log 2>&1 &
    setsid nohup node testes/smtp-falso.mjs > $W/run/antigos/smtp.log 2>&1 &
    NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321 NEXT_PUBLIC_SUPABASE_ANON_KEY=$ANON_KEY \
      APP_URL=http://127.0.0.1:3100 SMTP_HOST=127.0.0.1 SMTP_PORT=2525 SMTP_USER=x SMTP_PASS=x SMTP_DE='beelo <contato@beeloapp.com>' \
      setsid nohup npx next start -H 127.0.0.1 -p 3100 > $W/run/antigos/app.log 2>&1 &
    for i in $(seq 1 40); do curl -s -o /dev/null http://127.0.0.1:3100/login && break; sleep 0.5; done
    curl -s -o /dev/null -w "app %{http_code}\n" http://127.0.0.1:3100/login; curl -s -o /dev/null -w "mock %{http_code}\n" http://127.0.0.1:54321/__log ;;
esac
