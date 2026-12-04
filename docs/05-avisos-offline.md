# Avisos, e-mail e funcionamento offline 🟪

## Avisos no celular (push)
```
Banco (ra_notificacoes + ra_push_inscricoes + ra_push_envios)
   ▲ grava aviso (gatilhos e ra_gerar_lembretes)
   │
lib/despachante.js  ── a cada 60 s ──►  rpc ra_push_fila  (pede o que falta enviar: 1 linha = 1 aviso para 1 aparelho)
   │  envia com web-push (chaves VAPID)    ──►  celular (public/sw.js mostra o aviso)
   └──────────────►  rpc ra_push_concluir2  (conta o que chegou em cada aparelho, quem falhou e quem não existe mais)
```
- Roda **dentro do app na VPS**: `instrumentation.js` chama `iniciarDespachante()` ao subir o servidor. Sem as chaves, fica desligado e avisa no log (`[push] envio desligado, falta: …`).
- Variáveis (`.env` da VPS, criadas por `deploy/instalar.sh` na primeira vez): `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_ASSUNTO`, `PUSH_SEGREDO`. O segredo também precisa estar no banco (`select public.ra_push_definir_segredo('…')`, mostrado no fim da instalação).
- Intervalo: 60 s (`PUSH_INTERVALO_S` no `.env`, mínimo 10). O aviso chega até 1 minuto depois do fato.
- **O controle é por aparelho** (SQL 0045, tabela `ra_push_envios`): quem tem dois aparelhos recebe nos dois, e o aviso que já chegou num aparelho não é mandado de novo para ele.
- Falha passageira (sem rede, 429, 5xx): só aquele aparelho espera (2, 4, 8 e depois 15 minutos) e os avisos dele ficam guardados por até 1 dia. Os outros aparelhos recebem na hora, e na fila quem está bom é atendido primeiro. Aparelho que não existe mais (404/410): é removido. Recusa definitiva de um aviso (400, 403, 413): não repete.
- Cada aparelho leva no máximo 10 avisos por volta, e cada envio tem limite de 10 s.
- Só entram aparelhos dos **serviços oficiais de aviso**: Google (`fcm.googleapis.com`, `android.googleapis.com`, `jmt17.google.com`), Apple (`*.push.apple.com`), Mozilla (`*.push.services.mozilla.com`) e Microsoft (`*.notify.windows.com`). Regra em `ra_push_host_ok`. Outro endereço é recusado com "Este navegador ainda não recebe os avisos do beelo." No máximo 10 aparelhos por pessoa.
- No aparelho: `components/AvisosCelular.js` liga/desliga e guarda a inscrição (`ra_push_inscrever`); `public/sw.js` recebe (`push`) e abre o assunto ao tocar (`notificationclick` → `/notificacoes/abrir`). iPhone só recebe push com o app instalado na tela inicial (PWA).
- **De quem é o aparelho** (`lib/aparelho.js`, `components/AvisosDono.js`, `ra_push_conferir`): o aparelho recebe os avisos de quem está com a conta aberta nele. Ao **Sair**, o aparelho sai do cadastro (`app/auth/sair/route.js`). Ao entrar, o app confere no banco de quem é o aparelho (1 vez por dia): se era de outra pessoa, tira; se quem entrou é a mesma pessoa que tinha ligado os avisos ali, liga de novo sozinho.
- Aparelho que acabou de ligar os avisos começa do próximo aviso: não recebe os antigos de uma vez.
- "Enviar um teste": no máximo 1 por minuto.
- `/notificacoes/abrir` só leva para endereços de dentro do app, e quem usa o app só consegue marcar o aviso como lido (o link não muda).
- Número no ícone: `components/Selo.js`.
- Teste: `SO=A node testes/push.mjs` (fila e envio), `supabase/testes/trilha_correcoes_0312.sql` (regras do banco) e `supabase/testes/trilha_permissoes.sql` (a VPS consegue chamar a fila sem login; quem está logado não troca o segredo).
- ⚠️ Ordem na hora de publicar: o SQL 0045 antes do comando da VPS. Se a VPS for atualizada antes, o app continua enviando pelo caminho antigo (`ra_push_pendentes` / `ra_push_concluir`, que continuam no banco) até o SQL rodar. A fila nova só anda se a chave pública puder chamá-la: a 0045 dá essa permissão e a 0050 garante de novo depois da 0049 (que tira). Se o log da VPS mostrar `ra_push_fila: 401`, falta rodar a 0050.

## E-mail de convite
`lib/convite.js` (nodemailer) envia o convite com o botão que abre o app. Precisa de `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_DE` no `.env` (configure com `bash deploy/config-email.sh`; a senha nunca vai para o GitHub). Sem SMTP, o convite mostra "O e-mail de envio ainda não foi configurado no servidor." (`app/acoes.js`, `reenviarConvite`). `lib/email.js` confere o endereço digitado e sugere correção de erro comum.

## Manter o banco acordado
`lib/aquecer.js`: **desligado por padrão desde 04/12/2026** (religa com `AQUECER_BANCO=1` no `.env`). Fazia 5 consultas leves a cada 10 minutos para o banco não "esfriar", mas os registros do Supabase mostraram que as conexões esfriam em 30 segundos e que as consultas eram recusadas; o ganho veio de pedir menos coisas por tela (`lib/sessao.js`, `lib/dados.js`).

## Offline
| Peça | O que faz |
|---|---|
| `public/sw.js` | guarda a última cópia das telas iniciais (Painel/Hoje) e abre na hora pelo ícone; mostra a cópia (com faixa "Sem internet") ou `public/offline.html`; guarda arquivos do app e os manuais públicos. Cópia vale até 7 dias. |
| `components/LembrarInicio.js` | guarda no aparelho qual é a tela inicial e quem usa, para abrir direto nela |
| `components/Conexao.js` | faixa "Sem internet" e dispara o envio da fila quando volta |
| `lib/fila.js` | fila no aparelho: concluir sem foto, desfazer, justificar, adiar, horário, conferir e respostas dos pais. Tenta 3 vezes; para no primeiro sinal de falta de rede. **Fotos, convites e cadastros não entram.** |
| `components/Form.js` | decide se a ação vai direto ou para a fila |
| `lib/rede.js` | mensagens em português para cada falha |

⚠️ Mudou algo que o service worker guarda? Troque a versão do cache em `public/sw.js` (`TELAS`, `OFFLINE`, `MANUAL`), senão os aparelhos continuam com a cópia velha.
Teste: `testes/offline.mjs`.
