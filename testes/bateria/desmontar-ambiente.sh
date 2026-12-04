#!/usr/bin/env bash
# @arquivo  desmontar-ambiente.sh: desliga os serviços locais dos testes e apaga os bancos locais de teste.
# @tipo     teste
# @usa      env.sh, h/srv.sh, h/antigo.sh
# @usado-por quem rodou a bateria e quer limpar a máquina
# uso: bash testes/bateria/desmontar-ambiente.sh          (guarda os resultados e os segredos de teste em $W)
#      bash testes/bateria/desmontar-ambiente.sh tudo     (apaga também a pasta de trabalho $W inteira)
source "$(dirname "$0")/env.sh"
for s in proxy2 proxy app push smtp ponte; do bash "$H/srv.sh" $s stop; done
bash "$H/antigo.sh" stop >/dev/null 2>&1 || true
# banco dos roteiros novos (porta 54329) e banco das trilhas antigas do repositório (testes/banco-local.sh, porta 5499)
for D in /var/tmp/beelo-teste-pg /var/tmp/pgra; do
  if [ -d "$D/data" ]; then su postgres -c "$PGBIN/pg_ctl -D $D/data -m fast stop" >/dev/null 2>&1 || true; rm -rf "$D"; echo "banco local apagado: $D"; fi
done
rm -rf "$RELOGIO_DIR" && echo "relógio de teste apagado"
if [ "$1" = "tudo" ]; then rm -rf "$W" && echo "pasta de trabalho apagada: $W"; else echo "resultados guardados em $W/out"; fi
echo "ambiente desmontado"
