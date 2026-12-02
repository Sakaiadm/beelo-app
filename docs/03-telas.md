# Telas (rotas) 🟦

Gerado a partir dos cabeçalhos `@arquivo` de cada tela. Rotas com `(app)` na pasta exigem login (grupo de rotas do Next.js; o `(app)` não aparece no endereço).

Toda tela com login passa por `app/(app)/layout.js` (topo, menu, avisos) e começa chamando `exigirMembro()` ou `exigirGestor()` de `lib/sessao.js`.

| Rota | Arquivo | O que faz | Banco que usa |
|---|---|---|---|
| `/admin` | `app/(app)/admin/page.js` | rota antiga /admin; só leva para Cadastros > Famílias e grupos. | — |
| `/agenda` | `app/(app)/agenda/page.js` | Agenda em três formatos (Dia, Semana, Mês), com abas por pessoa e lápis para editar. Na Semana, o dia escolhido fica no meio da rolagem com contorno bem leve (`components/RolagemSemana.js`); o botão "Hoje" só fica azul cheio quando hoje é o dia do meio. | — |
| `/ajuda` | `app/(app)/ajuda/page.js` | Ajuda com busca, mais procuradas e blocos por assunto. | — |
| `/config/ajustes` | `app/(app)/config/ajustes/page.js` | rota antiga; leva para Segurança e privacidade (/seguranca). | — |
| `/config/relatos` | `app/(app)/config/relatos/page.js` | só administrador geral: relatos dos testadores (problema ou sugestão) com foto, tela, perfil e aparelho; abas Novos/Vistos/Resolvidos. | ra_relatos_lista, ra_relato_status | (cartões com caixinha "Incluir no prompt", lápis na imagem, "+ Pedir algo" e botão único "Gerar e copiar prompt": `components/RelatosPainel.js`, `components/ImagemMarcar.js`)
| `/config/familias/[id]` | `app/(app)/config/familias/[id]/page.js` | editar um grupo/família: nome, avatar, cor, responsável, apagar. | ra_admin_cores, ra_admin_familias, ra_admin_membros, ra_guia_mel_estado |
| `/config/familias/nova` | `app/(app)/config/familias/nova/page.js` | criar um novo grupo/família. | — |
| `/config/familias` | `app/(app)/config/familias/page.js` | lista dos grupos da família, com cor; para super admin, a administração de todos. | ra_admin_cores, ra_admin_familias |
| `/config` | `app/(app)/config/page.js` | menu de Cadastros: pessoas, famílias e grupos (categorias não são cadastradas: vêm prontas para todo grupo, migração 0043). Só o administrador geral vê as chaves "Guia da Mel" e "Desafios, Mural e Vitrine (beta)" (esta é a mesma `desafios_beta` do "Desligar os desafios" dos Ajustes; desligada, somem as telas de Desafios, o item do menu, as moedas, a barra de energia, o cofrinho, os desejos e os avisos; nada é apagado) e o seletor "Layout do app (teste)" Atual | Novo (`components/LayoutChave.js`; fica num cookie `layout` do aparelho, sem banco; o Novo troca o cartão "Precisa da sua atenção" do Painel). | ra_categorias, ra_admin_familias |
| `/config/pessoas/[id]` | `app/(app)/config/pessoas/[id]/page.js` | editar uma pessoa: papel, parentesco, permissões, avisos, convite, tempo de tela. | — |
| `/config/pessoas/nova` | `app/(app)/config/pessoas/nova/page.js` | cadastrar uma pessoa nova na família (com convite por e-mail). | — |
| `/config/pessoas` | `app/(app)/config/pessoas/page.js` | lista das pessoas da família, com status do convite. | — |
| `/desafios/ajustes` | `app/(app)/desafios/ajustes/page.js` | ajustes dos Desafios: quem vê o mural e prêmios até 8 anos. | — |
| `/desafios/cofrinho` | `app/(app)/desafios/cofrinho/page.js` | cofrinho de moedas (moeda única, 0039; o Responsável vê "≈ R$") e troca por prêmios (aba Cofrinho da criança, Cofre do adolescente). O cartão do saldo é `components/CofrinhoMel.js` + `public/cofrinho-mel.js`: Mel na pilha (criança) ou Anel da meta (adolescente); o número conta do saldo visto na última visita (localStorage). Extrato "Ganhei e troquei". | ra_cofrinho |
| `/desafios/mural` | `app/(app)/desafios/mural/page.js` | mural de conquistas: desafios cumpridos, prêmios entregues e medalhas. | ra_desafio_periodos, ra_desafios, ra_premio_pedidos |
| `/desafios/premios` (moedas, 0039) | `app/(app)/desafios/premios/page.js`, `components/MoedaValor.js`, `components/NovoPremio.js` (valor em reais vira moedas), `components/PremioLinha.js` | Vitrine com "moedas · ≈ R$" e a faixa "1 moeda = R$ 0,25 · Ajustar" (só prêmios novos). | ra_premios, ra_familias |
| `/desafios` (dia bom, 0037) | `app/(app)/desafios/page.js`, `components/DesafioCartao.js` (DiaBom), `components/Termo.js`, `components/DecidirSemana.js`, `components/RenovouSozinho.js` (faixa "Renovei o desafio...", 0039), `components/SubirDeNovo.js` (faixa "Subir de novo" na semana depois de pegar mais leve, 0038), `components/CarimboDia.js`, `components/BarraEnergia.js` (barra de energia do dia), `app/acoes-desafios.js` (`decidirSemana`) | só no desafio Semana em dia (c1) por enquanto: dia bom = 80% das tarefas do dia, meta em dias; o resultado do dia sai no dia seguinte (carimbo com animação por perfil); "dia bom" e "dia coringa" sublinhados abrem balãozinho; palavra por perfil (criança "dia de estrela", adolescente "dia conquistado", adulto "dia bom"); meta impossível mostra faixa e pede decisão (Pegar mais leve = 70% da meta e do ganho, Manter, Trocar); dia coringa vem desmarcado. Os outros desafios de % seguem como estavam até o Thomas aprovar. **Barra de energia (30/11, só na tela Desafios; Hoje e Painel não mudam):** um tracinho por tarefa do dia (máx 10, fixado na 1ª vez que o dia é visto), degradê coral/laranja/amarelo/verde; encheu = tudo verde, verde volta da direita para a esquerda, estrela acende e "ding"; tarefa nova antes de encher faz a barra recuar um tracinho; depois de cheia ninguém tira (trava guardada no aparelho, `localStorage`), tarefa nova vira bônus e tarefa feita a mais soma "+N" na pílula de moeda bônus (animação de moedas do PR 129 e "plim"). Sem som ao acender cada tracinho. Texto curto por perfil (estrela / dia conquistado / dia bom). | ra_desafios, ra_desafio_periodos |
| `/desafios/desejos` | `app/(app)/desafios/desejos/page.js` | aba Desejos (criança e adolescente): botão "+ Desejo" no alto, cadastro com botão Sugestões (ideias por categoria, só preenche o nome) e a lista "Meus desejos" com as respostas dos responsáveis. Saiu do Cofrinho (28/11). | ra_premios (desejos) |
| `/desafios/novo` | `app/(app)/desafios/novo/page.js` | criar um desafio: uma pessoa por vez (abas, sem "Para quem"; Família toda por último; quem está criando já vem escolhido); cartão leve "Pensado para…" com o desafio na 1ª linha e a meta na 2ª; tema do mês em faixa estreita amarela com lâmpada acesa; aviso "+N desafios" (contagem real, sem botão); "Escolha pelo assunto" em cartões com quantidade (sem busca). | — |
| `/desafios` | `app/(app)/desafios/page.js` | tela Desafios em abas (opção A, 25/11): Pai/Mãe veem Desafios \| Mural \| Vitrine com "+ Desafio" ao lado do título e sem setinha; Ajustes e "Como funciona" ficam discretos no pé; sem desafio mostra 3 sugestões de um toque. Quem não é responsável também tem o troféu "Desafios" no menu de baixo (28/11): vê Desafios \| Mural \| Cofrinho (criança) ou Cofre (adolescente), sem setinha, e a criança pode sugerir um desafio aos pais. | ra_desafio_sugestoes |
| `/desafios/premios` | `app/(app)/desafios/premios/page.js` | vitrine de prêmios: chave Ativado/Desativado, "Retirar da vitrine" (exclui), "+ Prêmio" com Sugestões por categoria (`components/NovoPremio.js`), preços e desejos aprovados. | ra_premios |
| `/hoje` | `app/(app)/hoje/page.js` | tela Hoje: as tarefas do dia da pessoa, com concluir, foto, adiar e justificar. No dia de outra pessoa ("Dia de Fulano") o título tem a setinha azul de voltar, que volta para a tela de onde veio (Painel). Quadro azul com UMA conta (opção C, 29/11): criança vê uma estrela por tarefa (até 8; mais que isso, uma estrela com "10 de 12"), adolescente e adulto veem "N de M feitas" com a barra; a conta da semana fica na Evolução; e a pílula de mel "+N hoje" com as moedas ganhas no dia (destino das moedas que voam; `components/MoedasGanhas.js`). | ra_tela_real, ra_tela_previsto_dia |
| `/ideias` | `app/(app)/ideias/page.js` | ideias de conduta: abas Responsáveis e Acompanhados (o parâmetro interno segue `p=filhos`); a Ideia da semana e a tela de cada ideia usam o mesmo cartão leve (sem tarja azul); aviso "+N ideias" com a contagem real (sem botão). | — |
| `/notificacoes/abrir` | `app/(app)/notificacoes/abrir/route.js` | rota que marca um aviso como lido e abre o link dele. | ra_notificacoes |
| `/notificacoes` | `app/(app)/notificacoes/page.js` | lista de avisos (sino) e pedidos para responder. | ra_adiamentos, ra_notificacoes, ra_ocorrencias, ra_tela_proposta |
| `/painel` | `app/(app)/painel/page.js` | Painel da família (Pai, Mãe e quem acompanha): atrasos, pedidos, resumo do dia. O cartão "Precisa da sua atenção" mostra os pedidos (adiamento, tela, justificativa; 2 à vista e o resto atrás de "Ver mais precisa de atenção (N)", `components/MaisAtencao.js`) e, abaixo, as **prioritárias** no topo e, **por pessoa**, as faixas **Atrasadas** e **Concluídas** (`components/AtencaoPessoas.js`, dados montados em `lib/atencao.js`). Concluídas: feitas nos últimos 2 dias e ainda não conferidas, com ou sem foto; "Conferir todos" e a caixinha de cada linha gravam a conferência 4 segundos depois (dá para desfazer nesse tempo); ✓ Conferir e ✗ Refazer na linha aberta. Atrasadas: ✓ Aceitar / ✗ Negar só quando há justificativa esperando, e o sininho Lembrar. Prioritárias: só o sininho. Quem só acompanha (sem a chave Conferir) vê as concluídas sem caixinha nem botões. Cada pessoa fica dentro de um quadro de borda leve. **Layout novo (teste, etapa 1, 02/12):** só o administrador geral com "Novo" escolhido em Cadastros vê este cartão em **abas coloridas** (Atrasadas | Para conferir | Pessoas, cabeçalho azul) com **sanfona** (uma pessoa aberta por vez; números de cada pessoa numa coluna à direita, perto da setinha; bandeirinha vermelha nas prioritárias): `components/AtencaoAbas.js`, escolha lida em `lib/layout.js`. As outras contas veem sempre o layout atual. | ra_adiamentos, ra_tarefas, ra_tela_proposta |
| `/perfil/dados` | `app/(app)/perfil/dados/route.js` | rota que entrega ao usuário uma cópia dos próprios dados (LGPD). | ra_membros, ra_emails_grupo, ra_eu |
| `/perfil` | `app/(app)/perfil/page.js` | Meu perfil: foto, cor, jeito de ver, avisos no celular, tempo de tela próprio. | — |
| `/relatorios` | `app/(app)/relatorios/page.js` | relatórios por período, pessoa, categoria e situação, com gráfico e impressão. | ra_adiamentos, ra_categorias |
| `/seguranca` | `app/(app)/seguranca/page.js` | Segurança e privacidade: só informação (abre pela Ajuda). | — |
| `/tarefas/[id]/editar` | `app/(app)/tarefas/[id]/editar/page.js` | editar uma tarefa. | ra_categorias, ra_tarefas |
| `/tarefas/[id]` | `app/(app)/tarefas/[id]/page.js` | rota antiga de detalhes; redireciona para Editar ou Agenda. | ra_tarefas |
| `/desafios` (ciclo, SQL 0031) | `app/(app)/desafios/page.js`, `components/DesafioCartao.js`, `components/FimCicloAcoes.js` | cada desafio tem fim combinado: cartão com "Desafio de 4 semanas · você está na 2ª" e barrinha  cada pessoa mostra "1 de 2 desafios" (ideal 1, máximo 2, família 1). No fim aparece "Ciclo completo! 3 de 4 semanas cumpridas" com Renovar (2, 4 ou 8 semanas), Subir um nível ou Trocar; sem resposta o desafio descansa e não renova sozinho. O Painel avisa quando falta 1 semana e quando um ciclo terminou. Em `/desafios/novo`, sob as abas de pessoa, a linha "Eduardo: 1 de 2 desafios. Desafios duram 4 semanas. Menos é mais." (com 2, vira "Termine ou troque o atual para começar outro") |
| `/painel` (cartão de sugestão) | `components/SugestaoDesafio.js` | quem está sem desafio (Pai/Mãe, até 2 pessoas) vê um cartão com selo "Desafio sugerido", "Que tal um desafio para Fulano?", "Aceitar e criar" (cria o desafio da semana na hora) e "Escolher outro" (abre Novo desafio). O X fecha só aquela pessoa por 14 dias (SQL 0030). Some sozinho quando a pessoa ganha um desafio. | ra_desafio_dispensas |
| `/tarefas/nova` | `app/(app)/tarefas/nova/page.js` | criar tarefa (com sugestões prontas). | ra_categorias |
| `/tarefas` | `app/(app)/tarefas/page.js` | rota antiga /tarefas; leva para a Agenda em Dia. | — |
| `/tela` | `app/(app)/tela/page.js` | Tempo de tela, só o COMBINADO (30/11): título "Tempo combinado de …" e formulário aberto (sem barra que recolhe, com "Lançar de" e "Até" obrigatório e ⓘ), "Combinados em vigor" e, para o Responsável, abas de pessoa. Sem engrenagem (01/12): quem usa tempo de tela liga-se na chave "Tempo de tela" do perfil, em Cadastros; Pode adiar e Exige justificativa ficam dentro do combinado (gravam no Salvar combinado, `gravarRegrasTela` em `app/acoes.js`). Só tem a tela quem é Responsável ou tem "Tempo de tela" e "Lança o tempo combinado" ligados (criança nunca). O realizado é lançado pela tarefa em Hoje e Agenda; gráfico e dia a dia ficam em Relatórios. | ra_tela_previsto, ra_tela_proposta, ra_tarefas, ra_tela_previsto_dia |
| `/aceite` | `app/aceite/page.js` | passo antes de entrar: aceitar termos e privacidade (e autorização do responsável). | — |
| `/auth/callback` | `app/auth/callback/route.js` | rota que recebe o retorno do login (código do Supabase) e cria a sessão. | — |
| `/auth/confirm` | `app/auth/confirm/route.js` | rota que confirma o link de e-mail (convite, entrar sem senha). | — |
| `/auth/sair` | `app/auth/sair/route.js` | rota que encerra a sessão e volta para o login. | — |
| `/consentimento` | `app/consentimento/page.js` | página pública com o texto de consentimento (LGPD). | — |
| `/login` | `app/login/page.js` | tela de login: entrar com Google ou receber um link de entrada por e-mail (sem senha); o convite mostra quem convidou e o grupo. | — |
| `/` | `app/page.js` | raiz "/": decide se vai para Painel, Hoje ou Sem acesso. | — |
| `/privacidade` | `app/privacidade/page.js` | página pública da política de privacidade. | — |
| `/sem-acesso` | `app/sem-acesso/page.js` | tela para quem entrou mas ainda não tem cadastro numa família. | — |
| `/termos` | `app/termos/page.js` | página pública dos termos de uso. | — |

**Filtro do cartão Hoje no Painel (regra):** `components/FiltroHoje.js` põe abas por pessoa (Todos, cada pessoa, Eu) e a lista Categoria. A escolha vai no endereço (`/painel?hp=pessoa&hc=categoria`) e só filtra o cartão Hoje; os números do topo seguem contando tudo. Sem escolha, nada muda.

**Atrasos no Painel (regra):** tarefa que se repete expira à meia-noite (vira "não cumprida", `statusExibido` em `lib/util.js`); só segue atrasada se há justificativa esperando resposta. Tarefa de uma vez só segue atrasada até ser feita. A mesma tarefa em mais de um dia aparece numa linha só. O botão Lembrar vira o selo "Lembrado às 15h" (hora de `lembrado_em`) e volta após 2 horas.

## Peças de tela (`components/`) 🟦

74 componentes. Os que começam com `'use client'` rodam no aparelho (têm estado e toque); os outros são desenhados no servidor.
Cada um tem cabeçalho `@arquivo` com o que faz, o que usa e quem usa. Para achar quem usa um componente, busque por `@usado-por` ou pelo nome no VS Code.
Os mais importantes: `Tarefa.js` (cartão de tarefa), `TarefaForm.js`, `Form.js` (formulário padrão com fila offline), `Menu.js`, `Festa.js`/`Comemorar.js` (comemorações), (festa grande do dia no máximo 1x por dia, com o texto "Tudo feito por enquanto"; repetições só comemoração pequena), `LampadaFlutuante.js` (dicas), `Conexao.js` (sem internet).

## Como uma tela funciona (receita)
1. `const { supabase, eu, familia, gestor } = await exigirMembro();`: confere o login e traz quem é a pessoa e a família (cache de 30 s).
2. Lê dados com `supabase.from('ra_...')` ou `lib/dados.js` (o banco filtra pela família por RLS).
3. Desenha com componentes; formulários usam `components/Form.js` e uma ação de `app/acoes.js`.
4. A ação grava por `rpc`, chama `esquecerSessoes()` e `revalidatePath()`; a tela refaz a leitura.

## Aviso de chegada ("Cheguei" / "Tudo certo")

- Pai e Mãe criam em Nova tarefa, escolhendo **O que é: Chegada** (`components/TarefaForm.js`): título livre ("Chegar na escola"), horário esperado opcional e duas chaves (lembrar a pessoa; avisar os pais se ainda não chegou).
- Na tela Hoje, o cartão da tarefa (`components/Tarefa.js`) mostra um botão grande: **Cheguei** para quem usa o modo criança (Divertido ou Calmo) e **Tudo certo** para adolescente e adultos. A mecânica é a mesma; muda só a escrita. Tocar comemora conforme o jeito de ver e avisa os responsáveis.
- Lembrete: o sino e o push (como os outros avisos) e, em Hoje, um cartão suave "Já chegou?" (`components/ChegadaLembrete.js`) com **Cheguei** e **Ainda não**.
- Chegada nunca aparece como "Atrasada" (`lib/util.js`, `statusExibido`). Cada responsável liga ou desliga o aviso em Meu perfil ("Quando alguém avisar que chegou").
- Fora do escopo por decisão: botão "Preciso de ajuda" e localização.

@cuidado Menu "Trocar de conta": cada conta guardada no celular só atualiza nome e papel quando essa conta é aberta (components/ContasGancho.js chama renovarAtual(eu)).

- Nova tarefa e Chegada (`components/TarefaForm.js`): sem "Mais opções"; todos os campos ficam à mostra e a tela rola (30/11). Tocar em Horário e sair pela setinha sem escolher mantém "Sem horário".

- 30/11: em Nova tarefa o seletor é Tarefa | Chegada | Tela (sem o rótulo "O que é"); "Tela" abre /tela?de=nova, com o mesmo seletor no alto. Em /tela, "Combinados em vigor" tem um ⓘ com balão explicando o combinado.

- 30/11 (Thomas): a barra de baixo não tem mais o ícone Tela. A tela do Combinado (/tela) abre por Nova tarefa > Tela. Quem não é Responsável e tem "Lança o tempo combinado" vê Tarefa | Tela na Nova tarefa; sem a chave de criar tarefa para si, a Nova tarefa abre direto em /tela?de=nova. Sem a chave de lançar, só tarefa, sem seletor. A faixa de nomes de /tela usa components/SegRola.js (setinhas redondas nas pontas). Título do seletor de horário: "Horário para lançar".

## Botões em abas e faixas que rolam (01/12)
- Todo seletor em abas (`.seg`, em `app/globals.css`, seção "Contornos dos botões") tem contorno e sombrinha suave; o marcado fica azul cheio. Vale no claro e no escuro (variáveis `--bt-*`).
- Faixas de nomes que podem rolar de lado usam `components/SegRola.js` (bolinha azul com setinha nas pontas): Tempo de tela, Agenda, Hoje, Relatórios, Mural, Novo desafio e abas de pessoa.
- Nova tarefa, "Termina em": começa como "Nunca ›" dentro da caixa; ao tocar vira a data, com um ✕ pequeno dentro do campo, no lugar do ⌄, para voltar a "Nunca"; a data aparece inteira (dd/mm/aaaa) e nada é empurrado para o lado.
- Sugestões: abas de idade usam `.seg.ajusta` para o nome "Adolescente" caber inteiro.
- Tempo de tela (01/12): título com setinha de voltar para a Agenda (`components/Voltar.js`) e ⓘ com o resumo do que é o tempo de tela, incluindo o print/foto do celular e do computador (até 1 hora antes). A foto continua opcional no servidor; só o texto explica.
