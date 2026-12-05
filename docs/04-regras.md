# Regras e ações 🟨

Onde ficam as decisões do app. Regra de ouro: **tela lê, ação grava, banco decide**.

## Como uma gravação acontece
`formulário (components/Form.js)` → **ação** em `app/acoes.js` (ou `acoes-desafios.js`) → `supabase.rpc('ra_...')` → função do banco com RLS → `revalidar()` (limpa o cache de `lib/sessao.js` e manda as telas buscarem de novo) → tela atualizada. As ações que só mudam o estado de uma tarefa do dia (concluir, desfazer, conferir: lista `SO_OCORRENCIA`) refazem a tela sem limpar esse cache, para marcar a caixinha ficar mais rápido.
Sem internet, ações simples ficam na fila do aparelho (`lib/fila.js`) e são reenviadas depois.

## `app/acoes.js`: índice por seção
Busque por `SEÇÃO:` no arquivo para ver o índice. Seções: Tarefas do dia · Cadastro de tarefas · Pessoas e convites · Termos e privacidade · Grupos/famílias · Categorias · Tempo de tela · Avisos dentro do app · Meu perfil · Criar grupo e administração.
Padrões do arquivo: `rpc(nome, args)` (chama, traduz erro, revalida); `uuid()`, `data()`, `hora()`, `caminhoFoto()` validam o que chega do formulário (**nunca confie no formulário**); `txt()` limpa texto.

## Regras importantes (e onde estão)

| Regra | Arquivo |
|---|---|
| Quem pode o quê: Pai e Mãe têm tudo; os demais por **chaves** (criar tarefa para si, conferir, ver relatórios). O painel da família é só do Responsável (SQL 0035). O mesmo está no banco (`ra_pode`): mudou aqui, mude lá. O Responsável também tem a chave "Cria tarefa para si" (ligada de início; desligada, ele não aparece como "Eu mesmo" em Nova tarefa). O tempo de tela liga e desliga no cadastro da pessoa (e na aba Tela); a chave "Lança o tempo combinado" (adulto ligada, adolescente desligada, criança nunca) decide quem tem a tela Tela (SQL 0042). Quem cria tarefa para si exclui e edita a própria tarefa pelas funções `ra_excluir_tarefa` e `ra_ajustar_ocorrencias_tarefa` (SQL 0040). | `lib/papeis.js` → `acesso()` |
| Quem está logado e de qual família, numa ida só ao banco (`ra_sessao`, migração 0048; sem ela, usa as 7 consultas antigas); cache de 30 s por login | `lib/sessao.js` → `sessao()`, `exigirMembro()`, `exigirGestor()` |
| Status exibido de uma tarefa: pendente, cumprida, cumprida com atraso, adiada, atrasada, justificada, não cumprida (depois de 1 dia sem justificativa) | `lib/util.js` → `statusExibido()` |
| Datas sempre no fuso de São Paulo (`hojeISO()`, `addDias()`); nunca `new Date()` puro para "hoje" | `lib/util.js` |
| Ocorrências (tarefa do dia) são geradas sob demanda; o servidor lembra por 10 min quais períodos já gerou. As ocorrências e as tarefas vêm em duas buscas ao mesmo tempo e são juntadas no servidor | `lib/dados.js` |
| Foto vale se for do dia (até 7h do dia seguinte); a data vem do EXIF | `components/Foto.js`, `lib/exif.js`, banco 0003 |
| Não se conclui tarefa de data futura | banco 0008 (`ra_concluir2`) |
| E-mail das pessoas só para Pai e Mãe | `lib/membros.js`, banco 0020 (`ra_emails_grupo`) |
| Jeito de ver (Divertido até 9 anos, Calmo 10–12, adultos 13+); guarda só o ano aproximado | `lib/jeito.js`, banco 0022 |
| No cadastro da pessoa, o jeito de ver é escolhido tocando nas 3 miniaturas (Divertido, Calmo, Como os adultos) | `components/PreviaCrianca.js` (com `onMudar`), `components/PessoaForm.js` |
| Desafios e prêmios: catálogo fixo no código (ids gravados no banco) e cálculo do cofrinho | `lib/desafios.js`, `lib/desafiosDados.js`, banco 0016/0017 |
| Aceite de termos por versão (`VERSAO_TERMOS`); menores precisam de autorização do responsável | `lib/aceite.js`, `lib/contato.js`, banco 0019 |
| Endereço público seguro (evita link para site falso depois do login) | `lib/origem.js` |
| Dicas: no máximo 1 por dia, 14 dias sem repetir, pausa se ignoradas; tudo no aparelho | `lib/dicasMotor.js` |

## Os arquivos de `lib/`
Cada um tem cabeçalho `@arquivo` explicando o que faz e quem usa. Por tipo: **regra** (papeis, util, dados, desafios, jeito, relatorio, sugestoes…), **aviso** (despachante, convite, aquecer), **offline** (fila), **infra** (supabase/client, supabase/server).

## Moedas (28/11, SQL 0039)
- **Moeda única** em todo o beelo (criança, adolescente e adulto). Na conta continua `moeda = 'estrelas'`; `'semanas'` acabou. Textos sempre "moedas".
- **Valor:** 1 moeda = R$ 0,25 por padrão. Só o Responsável vê reais (cofrinho e Vitrine, "≈ R$"); a criança nunca vê. O Responsável pode trocar para R$ 0,50 ou R$ 1,00 (Vitrine › Ajustar, `MoedaValor`), e isso **só vale para prêmios novos** (o prêmio guarda o preço em moedas e, se veio de um valor em reais, `valor_reais`).
- **Ganhos** (`ra_moedas_atualizar`, roda ao abrir as telas de desafios, idempotente, últimos 3 dias): tarefa feita 1 (2 no horário), dia bom +10 (80% das tarefas), dia completo +20, sequência de 3 dias bons +5 e de 7 +20; desafio cumprido na semana +50 (`GANHO_SEMANA`). Meta: cerca de 800 por mês. Constantes e conversões em `lib/desafios.js` (`MOEDA_CENTAVOS`, `reaisDe`, `moedasDe`).
- **Renovação automática** (`ra_desafios_auto_renovar`): 1 dia depois do fim do ciclo sem resposta, o desafio renova sozinho 1 vez e avisa os Responsáveis (faixa `RenovouSozinho`: Manter ou Trocar). Na 2ª vez sem resposta pausa (`pausado_auto`) e avisa de novo; Renovar/Retomar zera a conta.
- **Depois de ganhar, ninguém tira** (@decisao 03/12 Thomas, D3; SQL 0044): o bônus do dia (dia bom, dia completo, sequência) fica mesmo que chegue tarefa nova naquele dia. Só sai se a própria pessoa desfizer a tarefa ou se o Responsável pedir para refazer (aí o dia é contado de novo). As moedas de cada tarefa continuam acompanhando a tarefa.
- **Tarefa criada pelo próprio Acompanhado** (@decisao 03/12 Thomas, T2; SQL 0044): só vale moeda, e só entra na conta do dia, depois que um Responsável marca "Conferido". Ela continua contando para o andamento dos desafios. O banco não deixa trocar quem criou a tarefa (gatilho `ra_tarefa_criador`).
- **Desafio escolhido pela própria pessoa** (adolescente ou adulto que não é Responsável; @decisao 03/12 Thomas, T1; SQL 0044): vale 10 moedas (`GANHO_PROPRIO`; o banco garante no gatilho `ra_tg_desafio_proprio`) e só 1 desafio próprio paga por semana (ou por mês). O segundo fica "cumprido" sem moedas e o cartão explica (`semMoedas`). O que cada período pagou fica em `ra_desafio_periodos.moedas` (`moedasPagas`).
- **Mural:** "Coleção de selos" (um por desafio cumprido, ×N). Vibração leve ao chegar moedas, quieta no Jeito Calmo e em "reduzir movimento".

## Desafios: ciclos e limite (26/11, SQL 0031)
@decisao 26/11 Thomas (opção 1). Regras:
- **Ciclo de 4 semanas** por padrão (2 ou 8 também valem, escolhidos ao Renovar). A semana ainda recomeça toda segunda; o que acaba é o desafio.
- **Limite:** ideal 1 desafio por pessoa, máximo 2; a família tem 1. Conferido no app (`MAX_POR_PESSOA`) **e no banco** (gatilho `ra_desafios_limite`). Desafio que descansa não conta.
- **Fim:** o banco para de gerar períodos no fim do ciclo (`ra_desafios_atualizar`), guarda o balanço (`ciclo_feitas`), marca `descansando_em` e avisa Pai e Mãe uma vez. Pai/Mãe escolhem Renovar, Subir um nível (meta um passo acima, só se foi bem) ou Trocar. **Nunca renova sozinho.**
- **Troca:** encerrar no meio do ciclo vale 1 vez por semana por pessoa (desfazer um desafio criado há menos de 1 dia não conta; terminar o ciclo também não).
- Desafios que já existiam ganham um ciclo novo de 4 semanas a partir da semana em que o SQL 0031 rodar.
- **Só conta depois de criado** (@decisao 03/12 Thomas, T1; SQL 0044): os dias antes da criação aparecem como "não conta", e no dia da criação não vale o que já estava feito. Por isso a 1ª semana pode ter a meta menor; o cartão mostra a meta de verdade daquela semana ("2 dias nesta semana", `textoMetaPeriodo`).
- **Meta e ciclo são dos Responsáveis** (T11; SQL 0044, gatilho `ra_desafio_travas`): quem não é Responsável pode subir a meta do próprio desafio, "Pegar mais leve" um passo na semana que ficou impossível e "Subir de novo". Baixar a meta por fora disso, mexer no ciclo, no título ou no descanso direto no banco não tem efeito.
- Tom: positivo, sem culpa ("Sem pressa", "Menos é mais"). Textos na Ajuda, nos manuais e no balãozinho "Como funciona".

## Categorias padrão e sugestões de Chegada (26/11, SQL 0032)

- Categorias padrão: Casa, Estudo, **Esporte e lazer** (Esporte + Lazer juntas), **Pet** (cor teal, ícone patinha `cPet`), Social, Saúde, Cuidado pessoal, Espiritual, Financeiro, Trabalho, Outros. "Música/Cursos" virou "Cursos".
- **01/12 (SQL 0043): categorias não são mais cadastradas.** O conjunto fixo agora é Casa, Estudo, Esporte e lazer, Pet, Social, Saúde, Cuidado pessoal, Espiritual, Financeiro, Trabalho, **Música**, Cursos e Outros; "Recados/Rua" saiu (as tarefas foram para Outros). A tela Cadastros > Categorias e as ações de criar/editar/excluir foram removidas.
- Na Nova tarefa a categoria abre para baixo, na mesma tela, em grade de ícones (`.cat-painel`): "Outros" (último) só aparece aí, nunca nas Sugestões. 04/12 (Thomas): a categoria é obrigatória. 05/12 (Thomas, caminho 1 da prévia "Categoria: aviso discreto"): sem aviso de texto e sem Salvar desligado; o Salvar fica sempre azul e, sem categoria, o toque não envia: sobe a tela até o campo, abre a grade, o campo ganha contorno mel com um brilho de 1 s (`.cat-campo.falta`) e o celular vibra de leve. Não existe mais "Sem categoria". Cada quadradinho usa a cor da categoria (`CORES_CAT`), também nas Sugestões.
- Sugestões (`lib/sugestoes.js`): listas revisadas pelo Thomas em 01/12, por categoria e idade (c/a/j), em ordem do mais provável para o menos. Mais usadas sobem sozinhas: a Nova tarefa conta as tarefas do grupo com o mesmo nome (`usos`) e, com 2 usos ou mais, a sugestão vai ao topo da categoria; sem botão nem marca. Vale também para as Sugestões de chegada (inclusive a última gravação). A sugestão vem com a ÚLTIMA gravação do grupo (`ultimas`: horário, frequência e dias da tarefa mais recente com o mesmo nome; se a última ficou sem horário, vem sem horário); sem histórico, vale o horário sugerido do arquivo.
- As sugestões de tarefa ficam em `lib/sugestoes.js`; Pet tem 12 tarefas e "Passear com o cachorro"/"Dar comida aos animais" saíram de Casa.
- Os desafios (`lib/desafios.js`) usam o nome "Esporte e lazer"; o nome tem de bater com a categoria da família.
- Tarefa tipo **Chegada**: botão "Sugestões" abre `CHEGADAS` (`lib/sugestoes.js`), na ordem escolhida pelo Thomas: escola, casa, curso, treino, casa do amigo, casa da mãe, casa do pai, igreja, shopping, trabalho, faculdade. Um toque preenche o título; dá para digitar outro destino.

## Tempo de tela: Combinado, Realizado e quem lança (30/11, SQL 0042)

- **A tela `/tela` é só do COMBINADO** (antes "previsto"; o nome "Combinado" vale em todo o app). **O realizado de todos** (Responsável, adulto, adolescente e criança) é lançado pela tarefa "Lançar tempo de tela" em **Hoje** e na **Agenda** (o formulário abre ali mesmo). O gráfico dos 7 dias e o dia a dia ficam em **Relatórios › Tempo de tela**.
- **Quem tem o ícone/tela Tela** (`telaVisivel` em `lib/papeis.js`): Responsável sempre; os demais só com "Tempo de tela" ligado **e** "Lança o tempo combinado" ligado (`lancaCombinado`). Adulto ("Outro"): os dois ligados de início. Adolescente: só "Tempo de tela" ligado de início. Criança (modo criança): nunca tem a tela; a chave nem aparece. Pessoa nova já vem com "Tempo de tela" ligado.
- **Responsável em outra pessoa** vê só o Combinado dela. **Em si mesmo** vê só o Combinado também (o realizado é pela tarefa).
- **Horário de lançar (Tempo de tela)** = intervalo **"Lançar de" e "Até"**, os dois obrigatórios: `hora_inicio` e `hora_fim` da tarefa "Lançar tempo de tela" (gravados por `gravarHorariosTela`; fim depois do início; padrão 08:00 até 09:00). Sem janela de 30 min e sem "Sem limite". **Só Acompanhado** (`salvarTelaReal`): antes de `hora_inicio` o app responde "Ainda não é a hora de lançar. Volte a partir das HHhMM, combinado?"; depois de `hora_fim` ainda lança, mas a tarefa fica **atrasada** (Justificar, Pode adiar). A foto vale se feita com até 1 hora de antecedência. O ⓘ do campo diz: "Lance dentro do horário. Vale foto tirada com até 1 hora de antecedência." Sem SQL; tarefas já gravadas com horário + 30 min viram "de 08:00 até 08:30" e o Responsável ajusta no Combinado.
- **Foto/print só vale se foi feito até 1 hora antes** (só Acompanhado): `components/Foto.js` (`idadeMax`) lê a hora do EXIF ou a data do arquivo e `salvarTelaReal` confere de novo ("Essa foto foi feita às 10h31. Faça uma nova agora, é rapidinho!", em vermelho). A câmera ao vivo sempre passa. @cuidado a hora vem do aparelho: desencoraja, não é à prova de fraude.
- **Engrenagem**: só liga/desliga pessoas e as regras "Pode adiar" e "Exige justificativa" (`salvarLancamentoTela`). Pedidos de adiar/justificar/liberar tela saem da tela e viram notificação (outra thread).
- "Mais opções" (Começa em / Termina em) e "Usar o mesmo de…" saíram do formulário do combinado: começa hoje e não termina; para parar, Excluir.
- **Cadastro**: cada interruptor tem a bolinha ⓘ (azul com contorno azul, `components/InfoI.js`) que abre o balão padrão com a explicação.
- Foto/galeria: `components/Foto.js` com `redondo`; no lançamento da criança, 3h 4h 5h e os dois ícones ficam na mesma linha.
- **Lançar ontem** aceita só celular, só computador ou os dois (`salvarTelaReal`).
- **03/12**: aviso antes de preencher, foto obrigatória, regras também no banco e "45" valendo 45 minutos: veja "Tempo de tela e relatórios (03/12)" mais abaixo.

## Tudo feito antes das 19h (28/11)
Na tela Hoje, com todas as tarefas feitas antes das 19h (Brasília), a faixa diz "X de X feitas por enquanto" (vale para todos os perfis; o dia ainda pode ganhar tarefas). O resumo da semana diz "Semana: 4 de 6 tarefas".

- @regra 30/11: o campo "Lançar de" e "Até" do Combinado aparece sempre para o Responsável (padrão 08:00 até 09:00). Se a tarefa "Lançar tempo de tela" não existir (ex.: tarefas limpas) e o tempo de tela da pessoa estiver ligado, ela é recriada ao salvar o Combinado.


## Seletor de horário (30/11)
- @decisao 30/11 Thomas: **todo horário do app usa o mesmo seletor**, `components/HoraSeletor.js` (padrão F). O relógio circular (RelogioHora) foi removido. Atalhos de horários comuns em 2 colunas crescentes; tocar num atalho joga o horário para a linha de cima (hora e minutos), que fica marcada em azul e aceita digitar; "Outro horário" foca essa linha.
- Quem usa: `HorarioCampo.js` (horário das tarefas, Chegada, Adiar "Novo horário", Hora do resumo do dia em Meu perfil; com "Só horário" / "Com intervalo" quando há fim opcional) e `HoraIntervalo.js` (Tempo de tela, "Lançar de" e "Até", obrigatório). Para um novo lugar com horário, use `HorarioCampo`, nunca um `<input type="time">` nem um `<select>` de horas.
- Títulos da folha do seletor (30/11): Tarefa e editar = "Horário" (com intervalo vira "Início e término"); Chegada = "Horário esperado"; Adiar = "Novo horário"; Resumo do dia = "Hora do resumo do dia"; Tempo de tela = "Horário de lançamento" (campos "Lançar de" e "Até"). Sem reticências nos títulos.

- @regra 30/11: o ícone Tela saiu da barra de baixo para todos; o acesso à tela do Combinado é por Nova tarefa > Tela (veja docs/03-telas.md).

## Avisos: quem recebe e para onde levam (03/12, SQL 0045)
@decisao 03/12 Thomas (testes do layout novo: T20, T24, T25, T26, T29, D6, D7, D12).
- **Quem fez a ação não recebe o próprio aviso** (T20): o Responsável que conclui a própria tarefa não recebe "Fulano concluiu". Os outros Responsáveis recebem. Aviso automático, sem ninguém logado, continua indo para todos os Responsáveis (`ra_notificar_gestores_tipo`).
- **Quem confere também é avisado** (D6): a pessoa que não é Responsável mas tem a chave "Confere tarefas" recebe "Fulano concluiu: …" e o aviso abre na Agenda. Em Meu perfil ela vê só as duas chaves desse aviso ("Quando alguém concluir uma tarefa" e "Também quando concluir sem foto"), para poder desligar (`components/AvisosGestor.js`, prop `so`).
- **Desafio novo e combinado de tela novo avisam a pessoa** (D7; gatilhos `ra_tg_desafio_novo` e `ra_tg_tela_combinado_novo`): "Você tem um desafio novo: …"; no desafio da família, "A família tem um desafio novo: …" para todos, menos quem criou; "Tempo de tela: tem combinado novo para você." (1 aviso por vez que o Responsável salva). Não sai aviso quando a própria pessoa escolhe o desafio ou define o combinado dela, nem quando o combinado nasce de um pedido aprovado (esse já tem o aviso "Pedido … aprovado").
- **Lembrete diz o tempo que falta de verdade** (T26): lembrete de 30 min criado faltando 20 diz "Daqui a 20 min" (`ra_txt_falta`: de 5 em 5 minutos; abaixo de 10 minutos, o número exato; menos de 2 minutos vira "Daqui a pouco").
- **Avisos do tempo de tela** (T29): "Fulano propôs outro tempo de tela para DD/MM" abre o Painel, onde se responde. "Pedido de tempo de tela para DD/MM aprovado" (ou "recusado") e o aviso de combinado novo abrem a tela do Combinado só para quem tem essa tela; para os outros, abrem Hoje (`ra_link_tela`, que repete a regra de `telaVisivel`: mudou lá, mude aqui). "Hora de lançar o tempo de tela" abre Hoje, onde está a tarefa.
- **Conferência automática** (depois de 2 dias) não vale para a tarefa que o próprio Acompanhado criou (T2): essa espera um Responsável.
- **"Avisar tudo"** em Meu perfil (D12): com só alguns avisos desligados, a linha diz "5 de 7 avisos ligados. Toque para ligar todos."
- Sino: "1 nova" ou "N novas" (T24). Teste do aviso no celular: "Teste enviado. Chega em até 1 minuto, mesmo com o app fechado." (T25).
- Aparelhos, fila e envio no celular: `docs/05-avisos-offline.md`.

## Pessoas, grupos e entrada (03/12)
@decisao 03/12 Thomas (testes do layout novo: T17, T18, T19, T32).
- **Grupo criado pelo administrador geral já manda o convite** (T17): `adminCriarFamilia` cria o grupo e envia o e-mail de convite ao Responsável (`enviarConvite`, o mesmo e-mail do convite de pessoa). Se o e-mail falhar, o grupo fica criado e a lista avisa. Na tela do grupo, o administrador tem "Enviar convite" para o Responsável que ainda não entrou (`conviteDoAdmin`; só passa quem passa em `ra_admin_membros`, ou seja, o administrador geral). Sem mudança no banco.
- **Meu grupo: salvar o nome mostra "Salvo."** (T19): a tela não recria mais o editor quando o nome muda; o editor se atualiza sozinho (`components/FamiliaEditor.js`).
- **Lista de pessoas** (T18): o texto "Convite enviado · ainda não entrou" quebra em duas linhas em vez de ser cortado (`.cartao-l .corpo small.st-conv` em `app/globals.css`).
- Limpeza (T32): saiu a linha repetida do aviso de convite em `app/login/page.js`.


## Tarefas e Agenda (03/12, SQL 0046)
@decisao 03/12 Thomas (testes do layout novo: T13, T21, T22, T23, T27, D1, D4, D8, D10).
- **A semana começa na segunda em tudo** (D1): `inicioSemana` e `ORDEM_SEMANA` em `lib/util.js`. Valem para o período "Semana" e os gráficos por dia da semana dos Relatórios, a conta "Semana" do Painel e o resumo dos dias de uma tarefa ("Seg., Qua. e Dom.", em `RepetirCampo.js` e `TarefaForm.js`). A Agenda já era assim. Precisa da semana? Use `inicioSemana`, nunca conte a partir do domingo.
- **Tarefa adiada some do dia original** (D10): em Hoje e na Agenda ela aparece só no dia novo. No banco a marca `adiada` continua (os Relatórios contam os adiamentos).
- **Criança e "Pode adiar"** (D4): no modo criança, "Adiar" e "Adiar 1 dia" aparecem quando os responsáveis ligaram "Pode adiar" na tarefa; "Horário" aparece nesse mesmo caso e só se o horário não foi definido pelos responsáveis (`podeMexer`, `mostraAdiar`, `mostraHorario` em `components/Tarefa.js`). Os outros perfis seguem como antes.
- **Desfazer a própria tarefa** (T13): quem marcou a própria tarefa por engano tem o botão "Desfazer" nos detalhes, seja Acompanhado ou Responsável, enquanto ninguém conferiu (`mostraDesfazer`). O banco já aceitava; faltava o botão para o Responsável.
- **Cartão "Já chegou?"** (D8): aparece de 15 minutos até 2 horas depois do horário esperado e depois some (`app/(app)/hoje/page.js`, `components/ChegadaLembrete.js`). A tarefa de chegada continua na lista do dia.
- **Chegada e tempo de tela não são concluídos como tarefa comum** (T27, SQL 0046): `ra_concluir2` recusa as duas. A chegada só fica pronta por `ra_cheguei` (botão "Cheguei" ou "Tudo certo") e a de tempo de tela quando o tempo é lançado. As telas nunca usaram esse caminho: nada muda para quem usa o app.
- **Horário digitado errado** (T21): com um horário impossível (25:99), o seletor avisa e o botão "Pronto" fica travado até corrigir (`HoraSeletor.js`, `HorarioCampo.js`, `HoraIntervalo.js`).
- **"Lembrado às 16h40"** (T22): a hora do lembrete é escrita do mesmo jeito na Agenda e no Painel (`horaCurtaDe` em `lib/util.js`).
- **Etiquetas da tarefa com a mesma altura** (T23): a etiqueta amarela ("Adiada", "Justificada") herdava a margem da caixa de aviso e esticava as vizinhas. Corrigido em `.selo-st` (`app/globals.css`); o desenho não muda.

## Tempo de tela e relatórios (03/12, SQL 0047)
@decisao 03/12 Thomas (testes do layout novo: T8, T10, D2, D11, D13).
- **Número sozinho no campo de tempo** (T8, `parseMin` em `lib/util.js`): até 12 vale como horas ("2" = 2h); maior que 12 vale como minutos ("45" = 45 minutos, "90" = 1h30). O campo mostra ao lado como entendeu ("= 0h45", `components/TempoCampo.js`). Acima de 24h a resposta é "O máximo é 24h. Escreva, por exemplo, 45min." (`MSG_TEMPO_MAX`), no campo e ao salvar (`lerMinutos` em `app/acoes.js`).
- **Foto obrigatória para o Acompanhado** (D2): cada aparelho lançado precisa da sua foto ("Falta a foto do celular. Toque na câmera ou na galeria."); no formato "Total", uma foto. Vale em `salvarTelaReal` e no banco. Responsável e "Outro" continuam sem essa exigência.
- **Aviso antes de preencher** (D11): antes da hora combinada, tocar na tarefa "Lançar tempo de tela" mostra "Ainda não é a hora de lançar. Volte a partir das HHhMM, combinado?" no lugar do formulário (`telaCedo` em `components/Tarefa.js`).
- **As regras valem também no banco** (T10, gatilho `ra_tg_tela_real`), só para o Acompanhado: lança só o dia de ontem, e só a partir da hora combinada; hoje e dias que vêm, nunca. Dia mais antigo só enquanto a tarefa daquele dia espera a resposta de uma justificativa (é o que o Hoje mostra em "Ficou de outro dia"). Fora disso, a tarefa de um dia que já passou mostra "Esse dia já passou. Justifique o atraso para poder lançar." no lugar do formulário (`telaPassou` em `components/Tarefa.js`). Antes dava para lançar qualquer dia antigo pela Agenda.
- @cuidado a regra está em três lugares e precisa andar junto: `components/Tarefa.js` (avisa antes), `app/acoes.js` `salvarTelaReal` (responde com a frase certa) e o SQL 0047 (garante). A hora da foto (até 1 hora antes) continua só na tela: o banco não guarda essa hora.
- **Relatórios, período "Outro" com fim no futuro** (D13): a conta vai só até hoje e o título diz "De 02/12/2026 até hoje" (`app/(app)/relatorios/page.js`).

## Toque, letras e teclado (03/12)
@decisao 03/12 Thomas (testes do layout novo: T35, T36, T37).
- **Área de toque de 44, desenho igual** (T35): o bom para o dedo é 44 por 44. O que é pequeno no desenho ganha uma área invisível por cima (`::after`), centralizada, de 44 no mínimo. Vale para a palavra explicada dos desafios ("dia de estrela", "Dia coringa": `.termo`), "Ver o dia de Fulano" no Painel (`.dia2`), os links do rodapé da tela de entrada e as opções de marcar pequenas (classe `.toque44`; quando ficam uma embaixo da outra, dentro de um bloco `.toque-grupo`). Tudo na seção "Área de toque maior" do `app/globals.css`. É a mesma ideia dos selos de foto (`.x-badge::before`).
- @cuidado em grupo, a área invisível fica atrás dos vizinhos: tocar em cima de um texto abre sempre aquele texto, nunca o do lado. No rodapé da entrada, quando os links quebram em duas linhas (celular), as linhas ficam a 4 de distância uma da outra e a área de toque de cada link fica menor que 44 na altura; para chegar a 44 ali seria preciso afastar as linhas, e isso muda o desenho (precisa de prévia).
- Alvo pequeno novo? Use `.toque44` (e `.toque-grupo` em volta, se houver vizinho colado) em vez de aumentar o desenho.
- **Letra mínima também em tela estreita** (T36): a menor letra do app é a etiqueta (12,5). Em tela de 320 de largura o menu de baixo não desce mais para 10 (as colunas se ajustam ao tamanho de cada palavra) e a Agenda Semana usa 12,5 na hora, no nome da pessoa, no contador do dia e na legenda.
- **Nome da pessoa não é cortado** (T36): nas faixas de pessoa do Painel, da Agenda Dia e de Tarefas (`.atn2 .acc2 b`) o nome quebra de linha em vez de terminar em reticências ("Vovó ...").
- **Esc fecha as folhas** (T37, `components/EscFecha.js`, ligado em `app/(app)/layout.js`): no computador, Esc faz o mesmo que o botão "Voltar" da folha que está por cima (Sugestões, Repetir, Personalizar, Horário e as demais). Um balão de explicação ou de confirmação por cima cuida do próprio Esc, e a folha continua aberta. Folha nova no padrão `.folha` com `.folha-cab > button.folha-volta[aria-label="Voltar"]` já ganha o Esc sem mais nada.

## Correções da prévia (04/12, SQL 0051)
@decisao 04/12 Thomas (prévia das correções).
- **Acesso desativado** (T5): quem está sem acesso ativo não entra em nenhuma tela e vê o cartão certo em `/sem-acesso`. Nada é apagado. Para voltar, fala com quem organiza o grupo; um grupo desativado só o administrador geral reativa (`lib/sessao.js`, RPC `ra_eu`).
- **Quem justificou fica sabendo** (T14): ao aceitar ou não aceitar, a pessoa que justificou recebe "Justificativa aceita: …" ou "Justificativa não aceita: …", que abre Hoje (SQL 0051).
- **Lembrete para toda tarefa com horário** (D5): Nenhum, Na hora, 15 min, 30 min ou 1 h. "Na hora" avisa no horário, ou até 30 min depois se o envio atrasar; os outros avisam antes do horário. Vale para toda tarefa, não só a Prioritária.
- **Pedir mais tempo** (T9): só a criança (quem tem a tela restrita) pede mais tempo de tela, dentro da própria tarefa "Lançar tempo de tela". Os responsáveis respondem no Painel.
