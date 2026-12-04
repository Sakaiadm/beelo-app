# Bateria de testes do beelo

Esta pasta é a **base dos testes do beelo** desde as correções dos testes de 03/12/2026 (item T38).
Ela usa o app de verdade e um banco local com **todas as migrações reais** do repositório. Nada toca na produção.

- Nasceu na bateria de 03/12/2026 (layout novo, PR 156): 253 casos, 39 achados (T1 a T39), 13 decisões (D1 a D13).
- Relatório daquela bateria: https://claude.ai/artifact/R5CsUfTyDhyrMfr5KjY5t5 ("Testes do layout novo").
- Os testes antigos (`testes/*.mjs`, com Supabase falso) continuam valendo para o que é rápido de conferir. Veja o fim deste arquivo.

## O que tem aqui

| Pasta ou arquivo | O que é |
|---|---|
| `montar-ambiente.sh` | Monta o ambiente local do zero com 1 comando. |
| `religar.sh` | Religa o ambiente depois de a máquina reiniciar (não apaga nada). |
| `reconstruir.sh` | Compila o app de novo depois de uma mudança (`reconstruir.sh banco` recria o banco antes). |
| `desmontar-ambiente.sh` | Desliga tudo e apaga os bancos locais. |
| `env.sh` | Pastas, portas e o relógio de teste. Não tem segredo. |
| `conferir-nomes.sh` | Acha nome usado sem existir no código do app. Leva segundos e não precisa do ambiente montado. |
| `h/` | Os roteiros (`e2e-*.mjs`), o "Supabase" de teste (`ponte.mjs`), os serviços falsos e as utilidades (`lib/t.mjs`). |
| `h/sql/` | Andaime do banco local, ajustes para ficar igual à produção e a consulta de comparação (`fp_base.sql`). |

O que é gerado (resultados, fotos de tela, logs, logins guardados, segredos de teste, certificado) fica **fora do repositório**, em `/var/tmp/beelo-teste`.

## Montar o ambiente

Precisa de: PostgreSQL 16 em `/usr/lib/postgresql/16/bin`, Node 22, `gcc`, `openssl`, Playwright com o Chromium (o ambiente em nuvem do Claude já traz) e acesso ao npm.

```bash
bash testes/bateria/montar-ambiente.sh
```

O comando testa **o código que estiver no repositório naquele momento**. Ele instala `pg` e `axe-core` (só para os roteiros), cria um Postgres local na porta 54329 com todas as migrações, gera segredos só de teste, compila o app apontando para o "Supabase" de teste e liga os serviços:

| Serviço | Endereço | Para quê |
|---|---|---|
| ponte | `http://127.0.0.1:54321` | Faz o papel do Supabase (dados, login e arquivos) em cima do banco local. |
| app | `127.0.0.1:3100` | O app compilado (`next start`). |
| proxy | `http://localhost:3201` | Entrega a resposta inteira, como o nginx. É o endereço que os roteiros usam. |
| proxy2 | `http://localhost:3202` | Entrega aos pedaços. Só para medir o botão que fica girando (T4). |
| smtp | `127.0.0.1:2525` | E-mail falso (`testes/smtp-falso.mjs`). Não envia e-mail de verdade. |
| push | `https://127.0.0.1:8443` | Aviso de celular falso. Guarda o que o app mandaria. |

Comandos úteis: `bash testes/bateria/h/srv.sh <ponte|app|smtp|push|proxy|proxy2> <start|stop|status>` e `bash testes/bateria/h/r.sh fumaca.mjs` (conferência rápida de tudo).

## Rodar

```bash
bash testes/bateria/h/cadeia.sh 01 02 03 04a 04b 04c 05a 05b 06 prep 07a 07b 12 09 10    # do começo: recria o banco e roda em ordem
bash testes/bateria/h/bateria.sh 07b 12                                                  # só alguns, no estado em que o banco está
SO=T04,T30 bash testes/bateria/h/r.sh e2e-04a-tarefas-criar.mjs                           # só alguns casos de um roteiro
```

@cuidado `SO=` vale do roteiro 04a em diante. Os três primeiros (01, 02 e 03) rodam sempre inteiros, porque cada caso deles depende do anterior: para repetir um caso deles, rode a cadeia desde o 01.

- **A ordem importa.** Os três primeiros criam a Família Teste Colmeia (Pai Teste, Mãe Teste, Lia criança, Caio adolescente, Vovó Nena "Outro", Bebê Sem Email), a Família Vizinha e o administrador de teste. Os outros usam essas pessoas e o que os anteriores deixaram.
- **Um dia de teste por cadeia.** O relógio de teste começa sempre em quinta, 03/12/2026, 19:30 (Brasília) e só anda enquanto um roteiro roda. Para repetir do começo, use o `cadeia.sh` (ele recria o banco e volta o relógio).
- **Uma bateria por vez.** As portas são fixas.
- O resumo de cada roteiro sai na tela. O detalhe fica em `/var/tmp/beelo-teste/logs/<roteiro>.out`, os casos em `/var/tmp/beelo-teste/out/resultados.jsonl` e as fotos em `/var/tmp/beelo-teste/out/telas/`.
- `node h/ver.mjs <pessoa> <rota>` (com `bash h/r.sh ver.mjs pai /painel`) abre uma tela como uma pessoa de teste e mostra o que há nela.

| Roteiro | Área | Casos em 04/12/2026 (passou de total) |
|---|---|---|
| `e2e-01-cadastro.mjs` | Cadastro e login | 24 de 24 |
| `e2e-02-pessoas.mjs` | Pessoas e convites | 34 de 35 |
| `e2e-03-grupos.mjs` | Grupos e administrador (espera 31 s de propósito) | 26 de 27 |
| `e2e-04a-tarefas-criar.mjs` | Tarefas: criar, editar, excluir | 24 de 25 |
| `e2e-04b-tarefas-fazer.mjs` | Concluir, foto, conferir (cria as fotos de teste) | 22 de 22 |
| `e2e-04c-tarefas-pedidos.mjs` | Adiar, justificar, horário | 21 de 22 |
| `e2e-05a-avisos.mjs` | Avisos no sino | 19 de 19 |
| `e2e-05b-push.mjs` | Avisos no celular (aparelhos simulados) | 16 de 16 |
| `e2e-06-cheguei.mjs` | Cheguei | 13 de 13 |
| `prep` (`prep-desafios.mjs`) | Liga os desafios no grupo de teste (preparo, sem casos) | |
| `e2e-07a-desafios.mjs` | Desafios, moedas, Vitrine, desejos | 17 de 17 |
| `e2e-07b-relatorios-tela.mjs` | Relatórios e tempo de tela | 20 de 21 |
| `e2e-12-toque-letras-esc.mjs` | Área de toque, letras em tela estreita, tecla Esc (só leitura) | 10 de 10 |
| `e2e-09-seguranca.mjs` | Segurança (só na cópia local) | 17 de 17 |
| `e2e-10-offline.mjs` | Sem internet e internet lenta | 6 de 6 |
| `e2e-08-visual.mjs`, `08b`, `08c` | Passada visual: contraste, sobra de largura, toque, letras (só leitura) | medidas |
| `e2e-11-botao-gira.mjs` | Tempo do botão (T4) | medida |

Em 04/12/2026, com a main até o PR 166 (Next.js 16 e os SQL 0049 e 0050): **269 de 274** casos passam. Os 5 que faltam são os da tabela abaixo.

Passada visual: `TEMA=claro|escuro AP=celular|pequeno|pc bash h/r.sh e2e-08-visual.mjs`, depois `node h/analise-visual.mjs tudo`.

### Casos que hoje falham de propósito

São itens do relatório que ainda esperam a prévia e a aprovação do Thomas. Quando a correção entrar, o caso passa a dar certo (ou o roteiro é atualizado, se o combinado mudar).

| Caso | Item | O que falta |
|---|---|---|
| D06 (roteiro 02) e G30 (roteiro 03) | T5 | Tela curta de "acesso desativado". |
| T16 (roteiro 04a) | T12 | Mostrar os Detalhes ao abrir a tarefa. |
| P13 (roteiro 04c) | T14 | Avisar que a justificativa foi aceita ou negada. |
| T08 (roteiro 07b) | T9 | "Pedir mais tempo" dentro da tarefa "Lançar tempo de tela". |

## Depois de mudar o app

- Mudou só código: `bash testes/bateria/reconstruir.sh`.
- Mudou o banco (migração nova): `bash testes/bateria/reconstruir.sh banco` e rode a cadeia do começo.
- Teste só o que mudou. A cadeia inteira leva uns 20 minutos.
- Antes de compilar, rode `bash testes/bateria/conferir-nomes.sh`: ele acha nome usado sem existir (variável esquecida), que a compilação não acusa. Em 04/12 a tela de Relatórios quebrou assim.

@cuidado O `montar-ambiente.sh` e o `reconstruir.sh` compilam o app com o endereço e a chave **de teste** dentro da pasta `.next` do repositório. Um `npm run build` comum desfaz isso: depois dele, rode o `reconstruir.sh` de novo antes de testar. Na VPS isso não tem efeito, porque o `deploy/instalar.sh` compila de novo.

## Cuidados

- **Segredos:** `/var/tmp/beelo-teste/segredos.env` e `/var/tmp/beelo-teste/cert/` são gerados na hora, só para teste. Nunca copie para o repositório, para os documentos ou para o chat.
- **Produção:** nenhum roteiro toca na produção. O roteiro de segurança (09) e tudo que possa derrubar algo roda só na cópia local.
- A migração inicial do repositório cria o grupo "Nossa família" com um e-mail real. Não copie esse e-mail para lugar nenhum (resultados, fotos, relatórios).
- A cópia local difere do repositório em dois pontos, para ficar igual à produção: `h/sql/01_igual_producao.sql` e a coluna `sexo` criada antes da migração 0020 (`h/db-reset.sh`). É o item T39 do relatório.
- O app guarda por 30 segundos quem é administrador e quem está ativo. Depois de mudar isso direto no banco, espere 31 segundos.
- A comemoração (confete) cobre a tela por 2 a 4 segundos depois de concluir. Os roteiros esperam e tocam em "Ok".
- "Conferido" tem 5 segundos para desfazer, de propósito. Não é o botão travado.
- Do ambiente em nuvem não dá para abrir beeloapp.com, a VPS, o Google nem e-mail de verdade. O que depende disso fica para conferir no celular (C1 a C9 do relatório).

## Testes antigos (`testes/*.mjs` e `supabase/testes/`)

Usam um Supabase falso, sem banco. São rápidos e conferem o que cada papel vê, os e-mails e a busca da Ajuda.

```bash
for s in proxy2 proxy app push smtp ponte; do bash testes/bateria/h/srv.sh $s stop; done      # as portas são as mesmas
bash testes/bateria/h/antigo.sh start mock-supabase MOCK_DESAFIOS=1 MOCK_DESEJOS=1
PW_ROOT=/opt/node-tools node testes/rotas.mjs            # e bateria-telas.mjs, acoes-novas.mjs, bateria-comunicacao.mjs, offline.mjs, push.mjs
bash testes/bateria/h/antigo.sh start mock-fluxos && NODE_PATH=/opt/node-tools/node_modules node testes/fluxos.cjs
bash testes/bateria/h/antigo.sh stop
```

Trilhas do banco: `env -u PGHOST -u PGPORT -u PGUSER -u PGDATABASE bash testes/banco-local.sh` (cria outro banco em `/var/tmp/pgra`, porta 5499) e depois cada `supabase/testes/trilha_*.sql` com `psql -h /var/tmp/pgra -p 5499 -U postgres -d ra -f`.
