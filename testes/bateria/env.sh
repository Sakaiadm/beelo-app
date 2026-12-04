# @arquivo  env.sh: pastas, portas e relógio do ambiente LOCAL dos testes (a bateria). É lido pelos outros roteiros (source env.sh).
# @tipo     teste
# @usa      nada
# @usado-por montar-ambiente.sh, desmontar-ambiente.sh, religar.sh, reconstruir.sh e tudo em h/
# @cuidado  Aqui não vai nenhum segredo. Os segredos de teste são gerados na hora e ficam FORA do repositório ($W/segredos.env).
#
# As pastas:
#   B       = esta pasta (testes/bateria), dentro do repositório.
#   H       = B/h, onde ficam os roteiros.
#   APP_DIR = o repositório onde esta bateria está. O app testado é SEMPRE o deste repositório, no estado em que estiver.
#   W       = pasta de trabalho, FORA do repositório: resultados (out/), logins guardados e arquivos de apoio (run/), logs/,
#             segredos de teste (segredos.env) e certificado (cert/). Nada disso vai para o GitHub.
# @cuidado  As quatro vêm SEMPRE daqui (não aceitam valor vindo do terminal). Em 04/12 uma pasta vinda de fora fez o banco
#           ser recriado sem as migrações.
export B="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
export H="$B/h"
export APP_DIR="$(cd "$B/../.." && pwd)"
export W=/var/tmp/beelo-teste
export PGBIN=/usr/lib/postgresql/16/bin
export PGHOST=127.0.0.1
export PGPORT=54329
export PGUSER=postgres
export PGDATABASE=ra
export PW_ROOT=${PW_ROOT:-/opt/node-tools}   # onde o Playwright está instalado (o ambiente em nuvem já traz)
mkdir -p "$W/out" "$W/run/estados" "$W/run/ponte" "$W/run/push" "$W/run/antigos" "$W/logs"

# ── Relógio de teste (h/relogio/relogio.c) ─────────────────────────────────────────────────────────────────────────
# Os roteiros foram escritos numa quinta à noite e dependem disso (tarefa das 08:00 já atrasada, "Treino" de terça e quinta...).
# Por isso o banco, o app, os serviços, os roteiros e o navegador rodam com um relógio próprio: a bateria começa sempre
# em quinta, 03/12/2026, 19:30 (Brasília). O relógio só ANDA enquanto um roteiro roda (h/r.sh); entre um e outro fica parado.
# @cuidado  A pasta fica fora de $W porque o Postgres (usuário postgres) precisa ler a biblioteca e o arquivo da hora.
export RELOGIO_DIR=/var/tmp/beelo-teste-relogio
export RELOGIO_SO=$RELOGIO_DIR/relogio.so
export RELOGIO_ARQ=$RELOGIO_DIR/hora.txt
export RELOGIO_INICIO=1796337000                      # 2026-12-03 19:30:00 em Brasília
relogio_real()  { env -u LD_PRELOAD date +%s; }       # a hora de verdade, em segundos
relogio_agora() { local c; c=$(cat "$RELOGIO_ARQ" 2>/dev/null); case "$c" in =*) echo "${c#=}";; ''|*[!0-9+-]*) relogio_real;; *) echo $(( $(relogio_real) + c ));; esac; }
relogio_gravar(){ printf '%s' "$1" > "$RELOGIO_ARQ.novo" && chmod 644 "$RELOGIO_ARQ.novo" && mv -f "$RELOGIO_ARQ.novo" "$RELOGIO_ARQ"; }
relogio_por()   { relogio_gravar "=$1"; }                                       # para o relógio nesse instante (segundos)
relogio_parar() { relogio_por "$(relogio_agora)"; }                              # para na hora de teste de agora
relogio_andar() { relogio_gravar "$(( $(relogio_agora) - $(relogio_real) ))"; }  # volta a andar a partir de onde parou
relogio_ver()   { TZ=America/Sao_Paulo env -u LD_PRELOAD date -d @"$(relogio_agora)" +'%A %d/%m/%Y %H:%M:%S (Brasília)'; }
