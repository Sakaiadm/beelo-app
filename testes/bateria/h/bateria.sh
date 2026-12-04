#!/usr/bin/env bash
# @arquivo  bateria.sh: roda vários roteiros em ordem e mostra o resumo de cada um.
# @tipo     teste
# @usa      env.sh, h/r.sh
# @usado-por h/cadeia.sh e quem roda a bateria
# Roda vários roteiros em ordem (com o relógio de teste) e mostra o resumo de cada um.
# uso: bash h/bateria.sh 01 02 03 04a ...     (cada nome é o começo do arquivo depois de "e2e-"; "prep" = prep-desafios.mjs)
source "$(dirname "$0")/../env.sh"
cd "$H"
for n in "$@"; do
  if [ "$n" = "prep" ]; then arq=prep-desafios.mjs; else arq=$(ls e2e-$n*.mjs 2>/dev/null | head -1); fi
  [ -z "$arq" ] && { echo "=== $n: roteiro não encontrado"; continue; }
  nome=${arq%.mjs}; ini=$(relogio_real)
  bash "$H/r.sh" "$arq" > "$W/logs/$nome.out" 2>&1; st=$?
  echo "=== $nome: $(grep -c '^✓' "$W/logs/$nome.out") passaram, $(grep -c '^✗' "$W/logs/$nome.out") falharam, $(( $(relogio_real) - ini )) s (saída $st), relógio $(TZ=America/Sao_Paulo env -u LD_PRELOAD date -d @"$(relogio_agora)" +%H:%M:%S)"
  grep -n '^✗' "$W/logs/$nome.out" | cut -c1-${LARG:-330}
  [ $st -ne 0 ] && [ "$(grep -c '^[✓✗]' "$W/logs/$nome.out")" = "0" ] && tail -6 "$W/logs/$nome.out" | cut -c1-300
done
true
