#!/usr/bin/env bash
# @arquivo  conferir-nomes.sh: procura, no código do app, nome usado sem existir (variável esquecida ou escrita errada).
# @tipo     teste
# @usa      conferir-nomes.config.mjs, eslint (vem do ambiente; não é dependência do app)
# @usado-por quem vai compilar ou abrir um PR
# @cuidado  A compilação (npm run build) NÃO acusa esse erro: a tela só quebra quando alguém abre.
#           Em 04/12 a tela de Relatórios quebrou assim ("hoje is not defined"), por isso este conferidor existe.
# uso: bash testes/bateria/conferir-nomes.sh        (leva poucos segundos; sai com erro se achar algo)
B="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"; APP_DIR="$(cd "$B/../.." && pwd)"
ES="${PW_ROOT:-/opt/node-tools}/node_modules/.bin/eslint"; [ -x "$ES" ] || ES="$(command -v eslint || true)"
[ -n "$ES" ] || { echo "não achei o eslint (procurei em ${PW_ROOT:-/opt/node-tools}/node_modules/.bin e no PATH)"; exit 2; }
cd "$APP_DIR" && "$ES" --no-config-lookup --config "$B/conferir-nomes.config.mjs" app components lib public/sw.js public/cofrinho-mel.js middleware.js instrumentation.js next.config.mjs \
  && echo "OK: nenhum nome usado sem existir."
