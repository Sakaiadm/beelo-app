# beelo: leia primeiro

O **beelo** é um aplicativo (PWA, abre no navegador e instala no celular) para famílias organizarem a rotina:
tarefas, tempo de tela, desafios e prêmios, com papéis (Responsável, Acompanhado(a), Outro).
Endereço: beeloapp.com. Escreva sempre "beelo" em minúsculo. (O nome antigo era "Rotina Ativa": ainda aparece em nomes internos, como a pasta `/opt/rotina-ativa` na VPS e o serviço do Docker.)

## Em uma frase por camada

| Camada | O que é | Onde |
|---|---|---|
| Telas | Next.js 15 + React 19, páginas no servidor | `app/` |
| Peças de tela | botões, formulários, listas (a maioria roda no aparelho) | `components/` |
| Regras | cálculos e decisões, sem desenho | `lib/` e `app/acoes*.js` |
| Banco | Supabase (Postgres) com tabelas `ra_*` e segurança por família | `supabase/migrations/` |
| Avisos | push no celular, e-mail de convite | `lib/despachante.js`, `lib/convite.js` |
| Offline | service worker e fila no aparelho | `public/sw.js`, `lib/fila.js` |
| Publicação | Docker na VPS, HTTPS pelo Caddy | `deploy/`, `Dockerfile` |

## Roteiro de leitura (30 minutos)

1. `docs/01-mapa.md`: o mapa e onde fica cada assunto.
2. `docs/08-padrao-de-codigo.md`: como os arquivos são comentados e como buscar (`@arquivo`, `SEÇÃO:`, `@banco`).
3. `app/(app)/layout.js` (o topo de toda tela) e `lib/sessao.js` (quem está logado e de qual família).
4. `app/(app)/hoje/page.js` e `components/Tarefa.js`: o caminho de uma tarefa, da tela até o banco.
5. `app/acoes.js`: tudo que grava passa por aqui.

## Como rodar no seu computador

```bash
npm install
# crie um arquivo .env.local com:
#   NEXT_PUBLIC_SUPABASE_URL=...    (endereço do projeto Supabase)
#   NEXT_PUBLIC_SUPABASE_ANON_KEY=... (chave pública; a segurança está nas regras RLS do banco)
npm run dev      # abre em http://localhost:3000
npm run build    # confere se compila (rode antes de qualquer PR)
```

A letra (Plus Jakarta Sans) fica em `app/fonts/` (licença OFL junto) e é carregada com `next/font/local`: a build **não** baixa nada do Google. Não volte para `next/font/google`.

Variáveis opcionais (só os nomes; valores ficam no `.env` da VPS, que nunca vai para o GitHub):
`APP_URL`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_DE` (e-mail), `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_ASSUNTO`, `PUSH_SEGREDO` (avisos no celular), `CADASTRO_ABERTO`.

## Testes

São três conjuntos. Nenhum toca na produção. Teste só o que mudou.

**1. Bateria (`testes/bateria/`)**: é a base dos testes desde 04/12/2026 (correções dos testes de 03/12, item T38). Usa o app de verdade em cima de um banco local com todas as migrações.
- `bash testes/bateria/montar-ambiente.sh` monta tudo com 1 comando (precisa de PostgreSQL 16, Node 22, `gcc` e Playwright).
- O guia é o `testes/bateria/LEIA-ME.md`: roteiros (`h/e2e-*.mjs`), ordem, quantos casos passam em cada um e os casos que esperam uma prévia.
- O que é gerado (resultados, fotos, logs e os segredos só de teste) fica fora do repositório, em `/var/tmp/beelo-teste`.
- `bash testes/bateria/conferir-nomes.sh` acha nome usado sem existir no código (a compilação não acusa). Rode antes do `npm run build`.

**2. Testes rápidos (`testes/*.mjs`)**: usam um Supabase falso (`mock-supabase.mjs`), sem banco. Como ligar o ambiente deles: fim do `testes/bateria/LEIA-ME.md`.
- `testes/rotas.mjs` (66 casos): todas as telas abrem para cada papel.
- `testes/bateria-telas.mjs` (131 casos): o que cada papel vê, redirecionamentos, navegação, links e a letra embutida. Rodar com `MOCK_DESAFIOS=1 MOCK_DESEJOS=1`.
- `testes/acoes-novas.mjs` (72 casos): botões e formulários de Desafios, Vitrine, desejos, cofre, tarefas, pessoas, Painel e perfil (`SO="texto"` roda só um caso).
- `testes/bateria-comunicacao.mjs` (115 casos): e-mail de convite e de entrada (usa `testes/smtp-falso.mjs`), logos, links para beeloapp.com, tela de entrada, `/auth/confirm`, `/auth/callback` e reenvio de convite. Não envia e-mail de verdade.
- `testes/offline.mjs` (16 casos), `testes/push.mjs` (18 casos) e `testes/fluxos.cjs` (31 casos; precisa de `mock-fluxos`).
- `testes/ajuda-busca.mjs` (17 casos): a busca da Ajuda (sinônimos, acento, erro de digitação). Rodar com `node testes/ajuda-busca.mjs`.
- Criança no Supabase falso: `MOCK_CRIANCA=1` e `MOCK_JEITO=divertido|calmo`.
- @cuidado alguns casos dependem da hora de verdade do dia (ex.: "Justificar" só aparece depois do horário da tarefa).

**3. Trilhas do banco (`supabase/testes/`)**: `bash testes/banco-local.sh` monta um PostgreSQL local e roda a `trilha_banco.sql`; as outras rodam depois, uma por vez (tabela em `docs/02-banco.md`, seção "Como testar o banco"). Em 04/12/2026: 258 testes nas 7 trilhas.

## Regras que não mudam

- Mudou comportamento? Mexa no banco por **migração numerada nova**, nunca editando as antigas.
- Nunca coloque segredo (senha, chave privada) no código ou nos documentos.
- Telas e textos em português simples, tom positivo, sem culpa ou cobrança.
