#!/usr/bin/env bash
# @arquivo  cadeia.sh: bateria do começo: recria o banco e roda os roteiros pedidos em ordem.
# @tipo     teste
# @usa      env.sh, h/db-reset.sh, h/bateria.sh
# @usado-por quem roda a bateria
# Bateria do começo: recria o banco, roda os roteiros pedidos em ordem e devolve o nome da família depois do roteiro 03
# (o caso G11 troca o nome e, enquanto o T19 não estiver corrigido, não consegue voltar).
# uso: bash h/cadeia.sh 01 02 03 04a ...
source "$(dirname "$0")/../env.sh"
bash "$H/db-reset.sh" | tail -1
# Banco novo, caixa de e-mails nova: sem isso os e-mails da rodada anterior entram na conta (o correio falso só zera ao ligar).
echo '[]' > /tmp/emails-teste.json
for n in "$@"; do
  bash "$H/bateria.sh" "$n"
  if [ "$n" = "03" ]; then psql -X -q -d ra -c "update ra_familias set nome='Família Teste Colmeia' where nome='Família Teste Colmeia 2'"; fi
done
relogio_ver
