#!/usr/bin/env bash
# @arquivo  srv.sh: liga e desliga os serviços locais do teste (ponte, app, smtp, push, proxy, proxy2).
# @tipo     teste
# @usa      env.sh, h/ponte.mjs, h/push-falso.mjs, h/proxy-teste.mjs, testes/smtp-falso.mjs
# @usado-por montar-ambiente.sh, religar.sh, reconstruir.sh, desmontar-ambiente.sh
# Liga/desliga os serviços locais do teste. Uso: srv.sh ponte|app|smtp|push start|stop|status
source "$(dirname "$0")/../env.sh"
[ -f "$W/segredos.env" ] && source "$W/segredos.env"   # só existe depois do montar-ambiente.sh
# Todos os serviços rodam com o relógio de teste (ver env.sh). Sem a biblioteca compilada, rodam com a hora de verdade.
[ -f "$RELOGIO_SO" ] && export LD_PRELOAD=$RELOGIO_SO
nome=$1; acao=$2; pidf=$W/run/$nome.pid; logf=$W/logs/$nome.log
# @cuidado  Os padrões começam com ^ (início da linha de comando) de propósito: sem isso o pkill também mata
#           qualquer terminal cujo comando apenas CITE estes nomes (aconteceu em 04/12).
PX='(npm exec |sh -c |node [^ ]*/)?next start -H 127\.0\.0\.1 -p 3100'
padrao_de() { case "$1" in ponte) echo '^node [^ ]*/h/ponte\.mjs';; app) echo "^next-server|^$PX";; smtp) echo '^node [^ ]*smtp-falso\.mjs';; proxy) echo '^node [^ ]*proxy-teste\.mjs 3201';; proxy2) echo '^node [^ ]*proxy-teste\.mjs 3202';; push) echo '^node [^ ]*push-falso\.mjs';; esac; }
# Para o serviço: mata o grupo inteiro (npx cria filhos) e, por garantia, qualquer processo com o mesmo padrão.
parar() {
  if [ -f $pidf ]; then p=$(cat $pidf); kill -- -$p 2>/dev/null; kill $p 2>/dev/null; fi
  pd=$(padrao_de $nome)
  for i in 1 2 3 4 5 6; do
    pgrep -f "$pd" >/dev/null || break
    [ $i -ge 3 ] && pkill -9 -f "$pd" || pkill -f "$pd"
    sleep 0.5
  done
  rm -f $pidf
}
case "$nome:$acao" in
  ponte:start) parar
    JWT_SECRET=$JWT_SECRET PONTE_DIR=$W/run/ponte PONTE_LOG=$W/logs/ponte-pedidos.jsonl SITE_URL=http://localhost:3201 OTP_INTERVALO_S=${OTP_INTERVALO_S:-0} \
      setsid nohup node $H/ponte.mjs > $logf 2>&1 & echo $! > $pidf ;;
  smtp:start) parar
    setsid nohup node $APP_DIR/testes/smtp-falso.mjs > $logf 2>&1 & echo $! > $pidf ;;
  push:start) parar
    setsid nohup node $H/push-falso.mjs > $logf 2>&1 & echo $! > $pidf ;;
  app:start) parar
    # @cuidado  O parêntese inteiro vai para o arquivo de log: sem isso, o processo de espera fica segurando a saída
    #           de quem chamou (um "montar-ambiente.sh | tail" nunca terminava).
    ( cd $APP_DIR && exec env NODE_EXTRA_CA_CERTS=$W/cert/ca-junto.crt SSL_CERT_FILE=$W/cert/ca-junto.crt \
      NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321 NEXT_PUBLIC_SUPABASE_ANON_KEY=$ANON_KEY \
      VAPID_PUBLIC_KEY=$VAPID_PUBLIC_KEY VAPID_PRIVATE_KEY=$VAPID_PRIVATE_KEY VAPID_ASSUNTO=https://beeloapp.com PUSH_SEGREDO=$PUSH_SEGREDO PUSH_INTERVALO_S=10 \
      APP_URL=http://localhost:3201 SMTP_HOST=127.0.0.1 SMTP_PORT=2525 SMTP_USER=teste@beelo.local SMTP_PASS=teste SMTP_DE='beelo <contato@beeloapp.com>' \
      CADASTRO_ABERTO=${CADASTRO_ABERTO-1} \
      setsid nohup npx next start -H 127.0.0.1 -p 3100 ) > $logf 2>&1 < /dev/null & echo $! > $pidf ;;
  proxy:start) parar
    setsid nohup node $H/proxy-teste.mjs 3201 juntar > $logf 2>&1 & echo $! > $pidf ;;
  proxy2:start) parar
    setsid nohup node $H/proxy-teste.mjs 3202 repassar > $logf 2>&1 & echo $! > $pidf ;;
  *:stop) parar ;;
  *:status) pgrep -f "$(padrao_de $nome)" >/dev/null && echo "$nome ligado (pid $(pgrep -f "$(padrao_de $nome)" | tr '\n' ' '))" || echo "$nome desligado" ;;
esac
