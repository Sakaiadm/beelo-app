#!/usr/bin/env bash
# @arquivo  r.sh: roda um roteiro com o relógio de teste andando.
# @tipo     teste
# @usa      env.sh
# @usado-por h/bateria.sh, montar-ambiente.sh
# Roda um roteiro com o relógio de teste andando. Quando o roteiro termina, o relógio para na hora em que ele acabou,
# e o próximo roteiro continua dali. Assim a hora de teste só anda enquanto algum roteiro está rodando.
# uso (de qualquer pasta): bash h/r.sh e2e-04a-tarefas-criar.mjs      |      SO=T04,T30 bash h/r.sh e2e-04a-tarefas-criar.mjs
source "$(dirname "$0")/../env.sh"
cd "$H"
if [ ! -f "$RELOGIO_SO" ]; then node "$@"; exit $?; fi
relogio_andar; sleep 0.4
LD_PRELOAD=$RELOGIO_SO node "$@"; st=$?
relogio_parar
exit $st
