# Banco de dados (Supabase / Postgres) 🟩

Projeto Supabase do beelo. Todas as tabelas e funções têm o prefixo `ra_` (herdado de "Rotina Ativa") para conviver com outros apps no mesmo projeto.
Tudo que muda o banco vive em `supabase/migrations/`, arquivos numerados, **seguros para rodar de novo** (`if not exists`, `create or replace`). Nunca edite uma migração antiga: crie a próxima.

## Segurança em uma frase
Toda tabela tem **RLS** (segurança por linha): cada pessoa só enxerga e mexe nos dados da **própria família**. O app usa a chave pública (anon) com o login da pessoa; por isso o banco, e não o código, é a barreira final. Funções `security definer` (as `ra_*` chamadas por `rpc`) fazem as gravações que exigem regra (ex.: só Pai e Mãe conferem). Fotos ficam em buckets privados (`rotina-fotos`, `rotina-avatares`), acessados por links temporários (`lib/links.js`).

## Tabelas

| Tabela | Para que serve | Quem usa no código |
|---|---|---|
| `ra_familias` | O grupo (família). Nome, cor, ajustes (desafios_beta, justificativa obrigatória…) | `lib/sessao.js`, `app/(app)/config/familias` |
| `ra_membros` | Cada pessoa: `papel` (gestor/filho), `funcao` (pai = Responsável, filho = Acompanhado(a), outro = Outro), parentesco, cor, avatar, permissões, modo criança, jeito de ver, ano aproximado de nascimento. O e-mail só sai pela função `ra_emails_grupo` (Pai/Mãe) | `lib/membros.js`, `lib/papeis.js`, `lib/sessao.js` |
| `ra_categorias` | Categorias de tarefa por família (Casa, Estudo…) | (sem tela: lista fixa, SQL 0043) |
| `ra_tarefas` | O **modelo** da tarefa: título, responsável, repetição, horário, regras (foto, adiar, justificar, prioritária) | `components/TarefaForm.js`, `salvarTarefa` |
| `ra_ocorrencias` | A tarefa **de um dia** (única por tarefa+data). Estados: pendente, cumprida, adiamento_pedido, adiada, cancelada; mais foto, conferência e justificativa | `lib/dados.js`, `components/Tarefa.js` |
| `ra_adiamentos` | Pedidos para mudar a data de uma ocorrência e a resposta de Pai/Mãe | `pedirAdiamento`, `responderAdiamento` |
| `ra_notificacoes` | Avisos dentro do app (sino). Também alimentam o push | `app/(app)/notificacoes`, `lib/despachante.js` |
| `ra_push_inscricoes` | Aparelhos que ligaram o aviso no celular. `falhas` e `tentar_em` marcam o aparelho que está em espera depois de uma falha | `components/AvisosCelular.js`, `lib/aparelho.js` |
| `ra_push_envios` | Qual aviso já chegou em qual aparelho (1 linha por aviso + aparelho). Só o banco mexe; some quando o aviso fecha | `lib/despachante.js` (via rpc) |
| `ra_config` | Chaves internas (segredo do push, etc.). Nunca exposta ao navegador | `lib/despachante.js` (via rpc) |
| `ra_tela_previsto` | Tempo de tela **combinado** por pessoa (por aparelho ou total, por dia da semana, com vigência) | `app/(app)/tela`, `lib/tela.js` |
| `ra_tela_proposta` | Pedido de mudança no previsto, aguardando resposta | `proporTela`, `responderTela` |
| `ra_tela_real` | Tempo de tela que **aconteceu** em cada dia | `salvarTelaReal`, `salvarLancamentoTela` |
| `ra_historico` | Registro do que foi feito (quem, o quê, quando) | função `ra_log` |
| `ra_superadmins` | Quem administra o beelo inteiro (painel `/admin`) | `app/(app)/admin` |
| `ra_desafios` | Desafios ativos (da pessoa ou da família), tipo, meta, recompensa | `lib/desafios.js`, `app/acoes-desafios.js` |
| `ra_desafio_periodos` | Cada semana/mês de um desafio: progresso, status (andamento, cumprido, não cumprido) | `lib/desafiosDados.js` |
| `ra_premios` | Prêmios da família (nome, custo em estrelas ou semanas, faixa de idade) | `app/(app)/desafios/premios` |
| `ra_premio_pedidos` | Prêmio pedido → entregue / cancelado. Também a lista de desejos | `DesejoAprovar.js`, `SugerirDesejo.js` |
| `ra_desafio_dispensas` | Quem teve a sugestão de desafio fechada no X do Painel e quando ela pode voltar (14 dias). SQL 0030 | `components/SugestaoDesafio.js`, `app/(app)/painel/page.js` |
| `ra_desafio_sugestoes` | Sugestões de desafio feitas pela criança, esperando Pai/Mãe (esperando, criado, agora_nao). SQL 0028 | `components/SugerirDesafio.js`, `app/(app)/desafios/page.js` |
| `ra_desafio_sugestoes` | Desafios que a criança sugeriu, aguardando Pai/Mãe (aprovar cria o desafio) | `app/acoes-desafios.js`, `components/SugestaoDesafio.js` |
| `ra_desafio_dispensas` | Sugestões de desafio fechadas no Painel e a data em que podem voltar (14 dias) | `app/acoes-desafios.js` |
| `ra_cofrinho` | Livro-caixa de estrelinhas e semanas (+ entradas, − trocas; nunca vencem) | `app/(app)/desafios/cofrinho` |
| `ra_aceites` | Registro de aceite de termos, privacidade e autorização do responsável (LGPD) | `lib/aceite.js`, `aceitarTermos` |

## Funções que o app chama (`supabase.rpc`)

Agrupadas pelo assunto (arquivo que chama entre parênteses):

- **Quem sou eu:** `ra_eu`, `ra_meu_id`, `ra_minha_familia`, `ra_sou_gestor`, `ra_sou_super`, `ra_pode`, `ra_acompanha`, `ra_emails_grupo` (`lib/sessao.js`); `ra_sessao` (migração 0048) devolve tudo isso numa ida só, com as mesmas regras
- **Família e pessoas:** `ra_criar_familia`, `ra_editar_familia`, `ra_cor_familia`, `ra_definir_responsavel`, `ra_vincular`, `ra_excluir_membro`, `ra_apagar_familia`, `ra_autorizar`, `ra_aceitar`, `ra_meu_avatar`, `ra_minha_cor`, `ra_meu_jeito` (`app/acoes.js`)
- **Tarefas do dia:** `ra_gerar_ocorrencias`, `ra_concluir` / `ra_concluir2`, `ra_desfazer`, `ra_justificar`, `ra_avaliar_justificativa`, `ra_conferir`, `ra_conferir_auto`, `ra_definir_horario`, `ra_pedir_adiamento`, `ra_adiar_livre`, `ra_responder_adiamento`
- **Tempo de tela:** `ra_tela_previsto_dia`, `ra_propor_tela`, `ra_responder_tela`, `ra_tela_ajustar_tarefa`
- **Avisos:** `ra_notificar`, `ra_notificar_gestores`, `ra_gerar_lembretes`, `ra_lembrar_tarefa`, `ra_lembrar_tela`, `ra_meu_resumo`, `ra_minhas_notif`, `ra_cheguei`, `ra_push_inscrever`, `ra_push_cancelar`, `ra_push_conferir` (de quem é o aparelho), `ra_push_teste`, `ra_push_fila`, `ra_push_concluir2`, `ra_push_segredo_ok`, `ra_push_definir_segredo` (as quatro últimas, o despachante da VPS; `ra_push_pendentes` e `ra_push_concluir` são as antigas, mantidas só para a troca de versão). De apoio, sem acesso pelo app: `ra_push_host_ok` (serviços oficiais de aviso), `ra_notificar_gestores_tipo`, `ra_link_tela` (para onde o aviso de tela leva), `ra_txt_falta` ("Daqui a 20 min")
- **Desafios e prêmios:** `ra_desafios_atualizar`, `ra_desafio_calc`, `ra_desafio_base`, `ra_desafio_encerrar`, `ra_desafio_premiar`, `ra_desafio_visto`, `ra_periodo_inicio`, `ra_periodo_fim`, `ra_premio_pedir`, `ra_premio_entregar`, `ra_cofrinho_meta`, `ra_desejo_sugerir`, `ra_desejo_responder`, `ra_desafio_sugerir`, `ra_desafio_sugestao_fechar`, `ra_desafio_sugestao_dispensar`, `ra_mural_todos`
- **Administração do beelo:** `ra_admin_familias`, `ra_admin_membros`, `ra_admin_criar_familia`, `ra_admin_ativar_familia`, `ra_admin_cores`
- **Gatilhos (automáticos, o app não chama):** `ra_tg_tarefa_nova`, `ra_tg_tela_real`, `ra_tg_tela_conclui`, `ra_tg_desafio_proprio`, `ra_tg_desafio_novo` (avisa quem ganhou um desafio), `ra_tg_tela_combinado_novo` (avisa quem ganhou um combinado de tela), `ra_seed_categorias`, `ra_log`

## Linha do tempo das migrações

(Atualizado em 26/11/2026, até a 0033. Migrações novas já trazem no cabeçalho `-- @migracao` e `-- @altera`/`-- @banco`.)

| Nº | O que trouxe |
|---|---|
| 0001 | Esquema base: famílias, pessoas, categorias, tarefas, ocorrências, adiamentos, avisos, tempo de tela, histórico, RLS |
| 0002 | Famílias com avatar, super admin, preferências de aviso, foto da tarefa |
| 0003 | Foto vale se for do dia, justificativa configurável |
| 0004 | Regras por tarefa (adiar, foto, justificativa) |
| 0005 | Avisos no celular (push) e fila para o despachante |
| 0006 | Funções das pessoas, responsável da família, excluir pessoas |
| 0007 | Registro do envio do convite por e-mail |
| 0008 | Não deixa concluir tarefa de data futura |
| 0009 | Tarefa prioritária e modo criança |
| 0010 | Avatares de criança |
| 0011 | Tempo de tela como tarefa com hora |
| 0012 | Supervisor acompanha (leitura) |
| 0013 | Sem aviso de tarefa criada para si |
| 0014 | Cor do grupo e da pessoa |
| 0015 | Aviso na hora de lançar o tempo de tela |
| 0016 | Desafios, prêmios e cofrinho (beta) |
| 0017 | Lista de desejos |
| 0018 | Raio-X do tempo de tela |
| 0019 | Varredura de segurança e LGPD, registro de aceites |
| 0020 | E-mails só para Pai e Mãe (rodar só depois do app novo no ar) |
| 0021 A e B | Automações: resumo do dia, conferir sozinho, convite parado, prêmio esperando. **Há duas 0021: rode A, depois B** |
| 0022 | Jeito de ver o beelo e ano aproximado de nascimento |
| 0023 | Separa papel de parentesco (Pai, Mãe, Adulto que ajuda, Filho(a)) |
| 0024 | Libera a coluna `parentesco` para Pai e Mãe (ra_membros tem permissão por coluna desde a 0020) |
| 0024 | Guia da Mel (beta): uma chave por grupo, só o administrador geral liga e desliga (`ra_familias.guia_mel`) |
| 0025 | A chave de ligar/desligar os desafios (beta) passa a ser só do administrador geral |
| 0026 | Desejos e pedidos de prêmio só da própria pessoa e dos responsáveis (regras RLS de `ra_premios` e `ra_premio_pedidos`) |
| 0027 | Aviso de chegada ("Cheguei" / "Tudo certo"): colunas novas em `ra_tarefas` e `ra_ocorrencias`, lembretes |
| 0028 | A criança sugere um desafio; Pai e Mãe aprovam ou dizem "agora não" (tabela `ra_desafio_sugestoes`) |
| 0029 | Trocar a foto de uma tarefa já concluída e apagar fotos que sobram (`ra_ocorrencias.foto_trocada_em`, política do Storage) |
| 0031 | Desafios em ciclos de 4 semanas (colunas `ciclo_*`, `descansando_em`), limite de 2 por pessoa e 1 da família no banco (gatilho `ra_desafios_limite`), `ra_desafio_renovar`, 1 troca por semana em `ra_desafio_encerrar` |
| 0033 | Relatos dos testadores: tabela `ra_relatos` (sem política; só pelas funções), `ra_relatar` (grava e avisa o administrador geral no sino), `ra_relatos_lista` e `ra_relato_status` (só `ra_sou_super`), política `ra_foto_sel_super` (administrador geral lê as imagens dos relatos em `rotina-fotos`). |
| 0032 | Categorias: Lazer entra em "Esporte e lazer" (tarefas e desafios movidos), nova categoria Pet, "Música/Cursos" vira "Cursos"; `ra_seed_categorias` atualizada. |
| 0030 | Pai e Mãe fecham (X) a sugestão de desafio do Painel; volta em 14 dias (tabela `ra_desafio_dispensas`) |
| 0028 | Criança sugere um desafio e Pai/Mãe respondem (tabela ra_desafio_sugestoes). Sem ela, o app funciona e só esconde a sugestão |
| 0030 | X no cartão de sugestão de desafio do Painel: some por 14 dias para aquela pessoa (tabela ra_desafio_dispensas). Sem ela, o app funciona e o cartão só não fecha |
| 0034 | Responsável, Acompanhado(a) e Outro: marca o parentesco Pai ou Mãe de quem já era Responsável |
| 0035 | Só Responsável vê o painel da família: tira a chave ver_painel de Acompanhado(a) e Outro |
| 0036 | Desafios: o dia de hoje só conta como "dia bom" depois das 19h (Brasília); antes fica "em andamento" |
| 0037 | "Dia bom" (só no desafio Semana em dia, c1, como exemplo): colunas dia_bom_pct, semana_decidida, decisao, impossivel_avisado em ra_desafios; ra_desafio_calc usa dia bom com X% e devolve "impossivel"; ra_desafios_atualizar avisa os Responsáveis |
| 0038 | "Subir de novo": colunas meta_normal e estrelas_normal em ra_desafios (guardam a meta e o ganho de antes do "pegar mais leve"). Pode rodar mais de uma vez. |
| 0039 | Moeda única do beelo: converte estrelinhas (x10) e semanas (x50) para a conta `estrelas` (agora "moedas"), cria `ra_marcas` (conversão roda uma vez), `moeda_centavos` em ra_familias (25, 50 ou 100), `valor_reais` em ra_premios, colunas `dia`/`tipo` em ra_cofrinho (ganhos do dia), `renovou_auto`/`pausado_auto` em ra_desafios; funções `ra_moedas_atualizar` (tarefa 1 ou 2 no horário, dia bom +10, dia completo +20, sequência +5 e +20), `ra_desafios_auto_renovar`, `ra_desafio_confirmar_auto`, `ra_moeda_valor`. Seguro rodar de novo. |
| 0040 | Quem cria tarefa para si pode excluir e editar o horário da própria tarefa (`ra_excluir_tarefa`, `ra_ajustar_ocorrencias_tarefa`) |
| 0041 | O lembrete "fulano está esperando o prêmio" (`ra_gerar_lembretes`) só sai com a chave dos desafios (`desafios_beta`) ligada. Edita a função por troca de texto. Seguro rodar de novo. |
| 0042 | Quem tem a chave "Lança o tempo combinado" (`ra_membros.permissoes->>'lancar_previsto'`; adulto "Outro" vale ligada se não houver chave) pode gravar o PRÓPRIO combinado em `ra_tela_previsto` (policy `ra_tp_adulto`). Seguro rodar de novo. |
| 0043 | Categorias fixas para todas as famílias (sem cadastro): cria Música, garante Cursos e Outros, tira Recados/Rua (passam para Outros) e atualiza `ra_seed_categorias`. Seguro rodar de novo. |
| 0044 | Moedas e desafios mais justos (testes de 03/12). Desafio só conta o que foi feito depois que ele existe (`ra_desafio_calc`, `ra_desafio_base`). Desafio escolhido pela própria pessoa paga moedas 1 vez por semana (índice `ra_cofrinho_proprio`; coluna `ra_desafio_periodos.moedas` guarda o que o período pagou). Bônus do dia não some quando chega tarefa nova (`ra_moedas_dia`); sai ao desfazer ou mandar refazer (`ra_desfazer`, `ra_conferir`). Tarefa criada pelo próprio Acompanhado só vale moeda depois de conferida (`ra_moedas_atualizar`; gatilho `ra_tarefa_criador` impede trocar quem criou). Gatilho `ra_desafio_travas`: quem não é Responsável não muda meta para baixo, ciclo, título nem descanso direto no banco. Texto "não dá mais para cumprir". Seguro rodar de novo. |
| 0045 | Avisos no celular por aparelho e avisos mais certos (testes de 03/12). Tabela `ra_push_envios` e fila nova (`ra_push_fila`, `ra_push_concluir2`): cada aparelho recebe 1 vez, o que falha espera sem segurar os outros (`falhas`, `tentar_em`). Só aparelhos dos serviços oficiais (`ra_push_host_ok`), no máximo 10 por pessoa. `ra_push_conferir` diz de quem é o aparelho. Quem fez a ação não recebe o próprio aviso e quem tem a chave "Confere tarefas" recebe "concluiu" (`ra_notificar_gestores_tipo`). Aviso novo quando nasce um desafio ou um combinado de tela para a pessoa (gatilhos). Lembrete diz o tempo que falta de verdade (`ra_txt_falta`), avisos de tela com o texto de hoje e o destino certo (`ra_link_tela`), conferência automática não vale para tarefa que o próprio Acompanhado criou. Em `ra_notificacoes`, quem usa o app só muda a coluna `lida`. **Rode antes do comando da VPS.** Os 10 blocos podem ser colados um por vez, na ordem. Seguro rodar de novo. |
| 0046 | A tarefa de chegada e a de tempo de tela não são mais concluídas como tarefa comum (testes de 03/12, T27): `ra_concluir2` recusa as duas (a antiga `ra_concluir` chama essa e fica coberta). Chegada só por `ra_cheguei`; tempo de tela só pelo lançamento. Edita a função por troca de texto. Seguro rodar de novo. |
| 0047 | Regras de lançar o tempo de tela também no banco (testes de 03/12, T10 e D2): o gatilho `ra_tg_tela_real` passa a recusar, para o Acompanhado, dia que não seja ontem (dia mais antigo só com justificativa esperando resposta), ontem antes da hora combinada e lançamento sem a foto de cada aparelho. Responsável e "Outro" como antes. Não muda dado nenhum. Seguro rodar de novo. |
| 0048 | Sessão numa ida só (desempenho, 04/12): a função `ra_sessao()` devolve de uma vez o que o topo de toda tela precisa (a pessoa, o grupo, as pessoas, avisos não lidos, administrador geral e e-mails), com as mesmas regras do RLS. Não muda tabelas nem dados; sem ela o app usa as 7 consultas de antes. Independente das 0044 a 0047: pode rodar antes ou depois. |
| 0049 | Segurança (auditoria de 03/12): funções `ra_*` só para quem entrou, token do Painel de Preços só por e-mail, travas do grupo (`ra_familia_travas`), dono do lançamento de tempo de tela, e-mail único sem diferenciar maiúscula, limite de relatos e hora da foto (`ra_foto_hora`). Detalhes na seção "Segurança do banco". @cuidado O bloco 1 dela abriu as funções internas para quem está logado: a 0050 fecha. Se esta rodar de novo, rodar a 0050 de novo logo depois. |
| 0050 | Fecha de novo as funções internas que a 0049 abriu para quem está logado (`ra_moedas_dia`, `ra_desafio_premiar`, `ra_notificar`, `ra_push_definir_segredo` e as outras da lista no arquivo) e todas as funções de gatilho; deixa a fila de avisos aberta para a VPS, incluindo `ra_push_fila` e `ra_push_concluir2` da 0045. Só permissões: nenhuma função ou tabela muda. Rodar DEPOIS da 0049; antes ou depois das 0044 a 0047 dá o mesmo resultado. Seguro rodar de novo. |
| 0051 | T14 e D5 (prévia de 04/12). Quem justificou recebe o aviso "Justificativa aceita: …" ou "Justificativa não aceita: …" (`ra_avaliar_justificativa`, leva para Hoje). O lembrete de tarefa com horário vale para toda tarefa (sem o filtro de Prioritária) e aceita "Na hora" (`lembrete_min = 0`, na constraint `ra_tarefas_lembrete_min_chk`; `ra_gerar_lembretes`). Não apaga nem muda dado de família. Rodar antes do comando da VPS. Seguro rodar de novo. |
| 0052 | Registra o que já existia em produção e não estava nas migrações (T39, 04/12): coluna `ra_membros.sexo` com a regra `ra_membros_sexo_check`, e a retirada das permissões do visitante (anon) nas tabelas de dados. Em produção não muda nada (conferido só de leitura em 05/12), então não precisa rodar lá. Seguro rodar de novo. |

⚠️ Ordem importa: algumas migrações dizem no cabeçalho "rode ANTES do app novo" (0021 A, 0022) ou "SÓ DEPOIS" (0020). Leia a primeira linha de cada arquivo antes de rodar.

## Como testar o banco
`bash testes/banco-local.sh` sobe um PostgreSQL local descartável (não toca no Supabase real), aplica todas as migrações e roda a `trilha_banco.sql`. As outras trilhas de `supabase/testes/` rodam depois dela, uma por vez: `psql -h /var/tmp/pgra -p 5499 -U postgres -d ra -v ON_ERROR_STOP=1 -q -f supabase/testes/<trilha>.sql`. Cada trilha termina com um relatório e desfaz o que criou.

| Trilha | O que confere | Testes em 04/12/2026 |
|---|---|---|
| `trilha_banco.sql` | Permissões por papel, tarefas, adiamento, justificativa, tempo de tela (com as regras do SQL 0047) | 114 |
| `trilha_chegada.sql` | Aviso de chegada | 7 |
| `trilha_desafios.sql` | Desafios e moedas | 25 |
| `trilha_desafios_ciclo.sql` | Ciclo de 4 semanas | 14 |
| `trilha_desejos.sql` | Desejos e Vitrine | 22 |
| `trilha_sugestao_desafio.sql` | Sugestão de desafio | 9 |
| `trilha_correcoes_0312.sql` | Correções dos testes de 03/12 (SQL 0044 a 0047) | 67 |
| `trilha_permissoes.sql` | Quem pode chamar cada função (SQL 0049 e 0050): internas fechadas para quem está logado, fila de avisos aberta só para a VPS | 13 |

Os testes de tela (a bateria em `testes/bateria/`, com o app de verdade em cima de um banco local) estão descritos no `testes/bateria/LEIA-ME.md`.

## Aviso de chegada (migração 0027)

- **Tarefa de chegada:** `ra_tarefas.especial = 'chegada'` (mesma ideia do tempo de tela). Colunas novas: `chegada_lembrar` (lembrete suave só para a pessoa, padrão ligado) e `chegada_avisar_pais` (padrão desligado). Em `ra_ocorrencias`: `chegada_pais_em` (guarda que o "ainda sem confirmação" já foi avisado).
- **`ra_cheguei(p_oc)`:** só a própria pessoa, só no dia; marca como feita e já conferida, grava a hora (`concluida_em`) e avisa os responsáveis ("Alice chegou na escola, 7h28"). Tocar de novo não repete o aviso.
- **`ra_gerar_lembretes`** (roda a cada minuto pelo despachante): 15 min depois do horário, lembrete só para a pessoa; 30 min depois, se ligado na tarefa, "ainda sem confirmação" aos responsáveis; chegada de dia passado sem toque vira `cancelada` em silêncio (não aparece atrasada nem conta em desafios).
- **Avisos:** a chave `chegada` em `ra_membros.notif` (padrão ligada) vale para os dois avisos aos responsáveis. Sem localização de nenhum tipo.
- Teste do banco: `supabase/testes/trilha_chegada.sql`.

## Trocar a foto da tarefa (migração 0029)

- **`ra_trocar_foto(p_oc, p_foto, p_foto_em)`:** só a própria pessoa, só em tarefa já concluída com foto e **antes do responsável conferir**. A foto nova segue a regra de concluir (precisa ser de hoje). Grava `foto_trocada_em`, não mexe em `concluida_em` e devolve o caminho da foto antiga, que o app apaga do armazenamento. Avisa os responsáveis como o aviso de conclusão ("Alice trocou a foto: …").
- **Política `ra_foto_del`:** deixa apagar só foto da própria pessoa que não está em nenhuma tarefa. Também apaga a foto trocada antes de concluir (feito por `components/Foto.js`).

@cuidado Coluna nova em `ra_membros` precisa de `grant select/insert/update (coluna)` na mesma migração; sem isso o app dá "Você não tem permissão para fazer isso" ao salvar (foi o caso do `parentesco`, corrigido na 0024).

## Segurança do banco (auditoria de 03/12/2026, migrações 0049 e 0050)

- @regra **Quem pode chamar as funções:** nenhuma `ra_*` aceita quem não entrou, fora a fila de avisos do celular: `ra_push_pendentes`, `ra_push_concluir`, `ra_push_fila` e `ra_push_concluir2` ficam abertas ao público, porque a VPS chama com a chave pública e a função confere um segredo por dentro. Função nova `ra_*` que as telas chamam: `revoke execute ... from public, anon` e `grant ... to authenticated`.
- @regra **Funções internas** (só outra função do banco, o agendador ou o editor SQL chama): fechadas também para quem está logado, porque não conferem quem pede. São `ra_moedas_dia`, `ra_desafio_base`, `ra_desafio_calc`, `ra_desafio_premiar`, `ra_notificar`, `ra_notificar_gestores`, `ra_notificar_gestores_tipo`, `ra_log`, `ra_seed_categorias`, `ra_gerar_lembretes`, `ra_push_definir_segredo`, `ra_push_segredo_ok`, `ra_push_host_ok`, `ra_link_tela`, `ra_txt_falta` e todas as funções de gatilho. Função interna nova: `revoke execute ... from public, anon, authenticated` na migração dela, e o nome entra na lista da `supabase/testes/trilha_permissoes.sql`.
- @cuidado Nunca dar `grant ... to authenticated` em laço para todas as `ra_*`. O bloco 1 da 0049 fez isso e reabriu as internas (um Acompanhado logado conseguia se dar moedas chamando o banco direto); num banco montado na ordem dos números, ele também tirava a fila nova da VPS. A 0050 conserta os dois e a `trilha_permissoes.sql` confere.
- @regra `ra_familias.guia_mel` e `ra_familias.ativa` só o administrador geral muda (gatilho `ra_familia_travas`); Pai e Mãe não mudam por fora da tela.
- @regra `ra_tela_real`: o lançamento fica com o dono (`ra_tr_upd` confere `membro_id` também ao gravar).
- @regra E-mail de pessoa é único sem diferenciar maiúscula (`ra_membros_email_lower_key`). `ra_relatar`: no máximo 10 relatos por pessoa por hora.
- @regra `foto_tirada_em` nunca passa da hora em que o arquivo chegou ao armazenamento (gatilho `ra_foto_hora`). A hora em si vem do celular e não dá para provar.
- @regra Painel de Preços (outro app no mesmo banco): `obter_token_painel_por_email` não devolve mais o token, só envia por e-mail (1 envio a cada 10 min, tabela `painel_token_envios`); `assinar_boletim_token` só devolve o token na primeira inscrição.
- @regra `lib/contas.js` (troca de conta, só administrador geral): a conta guardada no aparelho some depois de 7 dias sem uso.
- Os itens A1 e M2 (moedas de tarefa própria, meta do desafio próprio) estão na migração 0044.

## Lembrete e justificativa (SQL 0051, 04/12)
@decisao 04/12 Thomas (prévia das correções: T14 "aceita" e "não aceita"; D5 "Lembrete" com 5 opções).
- **Aviso da justificativa** (T14): `ra_avaliar_justificativa` guarda a resposta e manda o aviso para quem justificou (`para_membro` = `ra_ocorrencias.membro_id`), com link para `/hoje`. Só Pai e Mãe da mesma família decidem.
- **Lembrete de tarefa com horário** (D5): vale para toda tarefa, não só a Prioritária. `lembrete_min` nulo = sem lembrete; `0` = "Na hora"; 15, 30 ou 60 = minutos antes do horário.
- **Janelas de `ra_gerar_lembretes`**: "Na hora" avisa de 0 a 30 min depois do horário, com "Está na hora: …" (sem "(às HH:MM)"). Os outros avisam de `min` antes até o horário, com "Daqui a …: … (às HH:MM)". Cada ocorrência avisa uma vez (`lembrete_em`).
- @cuidado a constraint `ra_tarefas_lembrete_min_chk` precisa aceitar o 0 antes de o app novo gravar "Na hora": rode a 0051 antes do comando da VPS.
- Conferido numa cópia do banco (05/12), em transação desfeita: "Na hora" avisou 1 min depois do horário, o de 15 min avisou 5 min antes, e nada avisou fora da janela.
