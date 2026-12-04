// @arquivo  e2e-04a-tarefas-criar.mjs: roteiro 04a: tarefas, parte A: criar, editar e excluir pela tela.
// @tipo     teste
// @usa      h/lib/t.mjs e o ambiente local (montar-ambiente.sh)
// @usado-por h/r.sh, h/bateria.sh e h/cadeia.sh
// Tarefas, parte A: criar, editar e excluir pela tela (como Pai Teste, celular 390x844).
// Cada caso confere a tela E o que ficou gravado no banco.
import * as t from './lib/t.mjs';
const { APP, caso, nota, conferir, igual, sql, um, foto, texto, novaTarefa, hojeBR, maisDias, agoraBR } = t;
t.definirSuite('04a-tarefas-criar');

const FAM = (await um(`select id from ra_familias where nome='Família Teste Colmeia'`)).id;
const M = Object.fromEntries((await sql(`select nome, id from ra_membros where familia_id=$1`, [FAM])).map((r) => [r.nome, r.id]));
const tarefa = (titulo) => um(`select t.*, m.nome as de, c.nome as cat from ra_tarefas t join ra_membros m on m.id=t.responsavel_id left join ra_categorias c on c.id=t.categoria_id where t.familia_id=$1 and t.titulo=$2 order by t.criado_em desc limit 1`, [FAM, titulo]);
const ocs = (id) => sql(`select data, to_char(hora_inicio,'HH24:MI') hi, to_char(hora_fim,'HH24:MI') hf, status, membro_id from ra_ocorrencias where tarefa_id=$1 order by data`, [id]);
const HOJE = hojeBR(), AMANHA = maisDias(HOJE, 1);
const dsHoje = new Date(HOJE + 'T12:00:00Z').getUTCDay();

const { ctx, page } = await t.abrir({ estado: t.estadoDe('pai'), etiqueta: 'pai' });
// Em caso de falha, guarda a tela para eu olhar depois.
const SO = process.env.SO ? process.env.SO.split(',') : null; // rodar só alguns casos: SO=T30,T31
const c = async (id, titulo, fn) => { if (SO && !SO.includes(id)) return true; const ok = await caso(id, titulo, fn); if (!ok) await foto(page, `04a/falha-${id}`, { inteira: false }).catch(() => {}); return ok; };

await c('T01', 'Painel: botão "+ Tarefa" abre "Nova tarefa" e a seta volta ao Painel', async () => {
  await page.goto(`${APP}/painel`); await page.waitForLoadState('networkidle');
  await page.locator('main a[href^="/tarefas/nova"]').first().click();
  await page.waitForURL(/\/tarefas\/nova/);
  await page.waitForSelector('#titulo');
  const u = new URL(page.url());
  const h1 = await texto(page, 'h1');
  conferir(/Nova tarefa/.test(h1), 'título ' + h1);
  return `abre ${u.pathname}${u.search}`;
});

await c('T02', 'Agenda: botão "+ Tarefa" leva o dia aberto e volta para a mesma visão', async () => {
  await page.goto(`${APP}/agenda?v=dia&d=${AMANHA}`); await page.waitForLoadState('networkidle');
  await page.locator('main a[href^="/tarefas/nova"]').first().click();
  await page.waitForSelector('#titulo');
  const u = new URL(page.url());
  igual(u.searchParams.get('d'), AMANHA, 'dia');
  igual(await page.inputValue('#data_inicio'), AMANHA, 'campo Começa em');
  conferir((u.searchParams.get('volta') || '').startsWith('/agenda'), 'volta ' + u.searchParams.get('volta'));
  return u.search;
});

await c('T03', 'Salvar sem nome: o navegador pede o nome e nada é gravado', async () => {
  const antes = (await um(`select count(*)::int n from ra_tarefas where familia_id=$1`, [FAM])).n;
  await page.goto(`${APP}/tarefas/nova?volta=/painel`); await page.waitForSelector('#titulo');
  await page.click('button:has-text("Salvar tarefa")');
  await page.waitForTimeout(800);
  const invalido = await page.evaluate(() => !document.querySelector('#titulo').checkValidity());
  conferir(invalido, 'campo deveria estar inválido');
  conferir(/\/tarefas\/nova/.test(page.url()), 'saiu da tela');
  igual((await um(`select count(*)::int n from ra_tarefas where familia_id=$1`, [FAM])).n, antes, 'tarefas no banco');
  // só espaços: passa pelo navegador, o servidor recusa
  await page.fill('#titulo', '   ');
  await page.click('button:has-text("Salvar tarefa")');
  const erro = await t.erroForm(page);
  igual((await um(`select count(*)::int n from ra_tarefas where familia_id=$1`, [FAM])).n, antes, 'tarefas no banco (espaços)');
  return `só espaços: "${erro}"`;
});

await c('T04', 'Sugestões: escolher "Arrumar a cama" preenche nome, repetição, horário e categoria', async () => {
  await page.goto(`${APP}/tarefas/nova?volta=/painel`); await page.waitForSelector('#titulo');
  await page.click('.sugestao-btn');
  const f = page.locator('.folha[role=dialog][aria-label="Sugestões"]'); await f.waitFor();
  await foto(page, '04a/T04-sugestoes', { inteira: false });
  const cats = await f.locator('.grade-cat button').count();
  await f.locator('.seg.ajusta button', { hasText: 'Criança' }).click();
  const nCrianca = await f.locator('.folha-lista button').count();
  await f.locator('.seg.ajusta button', { hasText: 'Todas' }).click();
  await f.locator('.folha-lista button', { hasText: 'Arrumar a cama' }).first().click();
  await f.waitFor({ state: 'detached' });
  igual(await page.inputValue('#titulo'), 'Arrumar a cama', 'nome');
  const rep = await texto(page, '#repetir'); const hor = await texto(page, '#horario'); const cat = await texto(page, '#categoria');
  conferir(/Diariamente/.test(rep), 'repetir ' + rep); conferir(/07:30/.test(hor), 'horário ' + hor); conferir(/Casa/.test(cat), 'categoria ' + cat);
  await page.selectOption('#responsavel', { label: 'Lia' });
  await foto(page, '04a/T04-preenchido');
  await page.click('button:has-text("Salvar tarefa")');
  await page.waitForURL((u) => !u.pathname.startsWith('/tarefas/nova'), { timeout: 20000 });
  const x = await tarefa('Arrumar a cama');
  igual([x.de, x.tipo, x.recorrencia, x.hora_inicio, x.cat], ['Lia', 'recorrente', 'diaria', '07:30:00', 'Casa'], 'gravado');
  // 07:30 de hoje já passou: começa amanhã e a tela avisa
  igual(x.data_inicio, AMANHA, 'começa amanhã');
  const u = new URL(page.url());
  conferir(u.pathname === '/agenda' && u.searchParams.get('aviso') === 'amanha', 'destino ' + u.pathname + u.search);
  const aviso = await t.okForm(page);
  await foto(page, '04a/T04-aviso-amanha', { inteira: false });
  return `${cats} categorias; ${nCrianca} sugestões de Casa para criança; aviso: "${aviso}"`;
});

await c('T05', 'Tarefa de uma vez, hoje, sem horário, com foto obrigatória (para o Caio)', async () => {
  const url = await novaTarefa(page, { titulo: 'Guardar a bicicleta', para: 'Caio', repetir: 'Uma vez', foto: true, cat: 'Casa' });
  const x = await tarefa('Guardar a bicicleta');
  igual([x.de, x.tipo, x.recorrencia, x.data_inicio, x.hora_inicio, x.exige_foto, x.data_fim], ['Caio', 'pontual', null, HOJE, null, true, null], 'gravado');
  const o = await ocs(x.id); igual(o.length, 1, 'ocorrências'); igual(o[0].data, HOJE, 'dia');
  conferir(new URL(url).pathname === '/painel', 'voltou para ' + url);
  return 'gravada e 1 ocorrência hoje';
});

await c('T06', 'Seg. a Sex. com intervalo 23:00 a 23:30, pode adiar e adiar 1 dia sem pedir (Lia)', async () => {
  await novaTarefa(page, { titulo: 'Ler 20 minutos', para: 'Lia', repetir: 'Seg. a Sex.', hora: '23:00', fim: '23:30', adiar: true, livre: true, cat: 'Estudo' });
  const x = await tarefa('Ler 20 minutos');
  igual([x.recorrencia, x.dias_semana, x.hora_inicio, x.hora_fim, x.permite_adiar, x.adiar_livre, x.cat], ['dias_semana', [1, 2, 3, 4, 5], '23:00:00', '23:30:00', true, true, 'Estudo'], 'gravado');
  const o = await ocs(x.id);
  const fds = o.filter((r) => [0, 6].includes(new Date(r.data + 'T12:00:00Z').getUTCDay()));
  igual(fds.length, 0, 'ocorrências em fim de semana');
  conferir(o.length >= 30, 'poucas ocorrências: ' + o.length);
  return `${o.length} ocorrências, nenhuma em sábado ou domingo; primeira ${o[0].data}`;
});

await c('T07', 'Personalizar (terça e quinta), exige justificativa, prioritária com lembrete de 30 min (Caio)', async () => {
  await novaTarefa(page, { titulo: 'Treino de futebol', para: 'Caio', repetir: 'Personalizar', dias: [2, 4], hora: '23:40', justif: true, prio: true, lembrete: '30 min', cat: 'Esporte' });
  const x = await tarefa('Treino de futebol');
  igual([x.recorrencia, [...x.dias_semana].sort(), x.hora_inicio, x.exige_justificativa, x.prioritaria, x.lembrete_min], ['dias_semana', [2, 4], '23:40:00', true, true, 30], 'gravado');
  const o = await ocs(x.id);
  const fora = o.filter((r) => ![2, 4].includes(new Date(r.data + 'T12:00:00Z').getUTCDay()));
  igual(fora.length, 0, 'ocorrências fora de terça/quinta');
  return `${o.length} ocorrências só em terças e quintas; categoria ${x.cat}`;
});

await c('T08', 'Personalizar: o último dia marcado não desmarca e a tela explica', async () => {
  await page.goto(`${APP}/tarefas/nova?volta=/painel`); await page.waitForSelector('#titulo');
  await page.click('#repetir');
  const f = page.locator('.folha[role=dialog]'); await f.waitFor();
  await f.locator('.folha-lista button', { hasText: 'Personalizar' }).click();
  await page.locator('.folha[aria-label=Personalizar]').waitFor();
  for (let k = 0; k < 8; k++) { const on = f.locator('button[role=checkbox][aria-checked=true]'); if ((await on.count()) <= 1) break; await on.first().click(); }
  await f.locator('button[role=checkbox][aria-checked=true]').first().click();
  const msg = await texto(page, '.folha [role=status]');
  igual(await f.locator('button[role=checkbox][aria-checked=true]').count(), 1, 'dias marcados');
  await foto(page, '04a/T08-um-dia', { inteira: false });
  return msg;
});

await c('T09', 'Horário com fim antes do início: a tela avisa e o botão "Pronto" fica travado', async () => {
  await page.goto(`${APP}/tarefas/nova?volta=/painel`); await page.waitForSelector('#titulo');
  await page.click('#horario');
  const f = page.locator('.folha[role=dialog]'); await f.waitFor();
  await foto(page, '04a/T09-horario-folha', { inteira: false });
  await f.locator('.hs-lista button', { hasText: '10:00' }).click();
  await f.locator('button:has-text("Com intervalo")').click();
  await f.locator('.hs-abas button').nth(1).click(); await page.waitForTimeout(200);
  igual(await f.locator('.hs-abas button').nth(1).innerText().then((s) => s.replace(/\s+/g, ' ')), 'Termina 11:00', 'fim sugerido (1 hora depois)');
  await f.locator('input[aria-label="Hora"]').click(); await page.keyboard.type('09', { delay: 60 }); await page.waitForTimeout(250);
  const aviso = await texto(page, '.folha .erro-campo');
  const travado = await f.locator('button', { hasText: /^Pronto$/ }).isDisabled();
  await foto(page, '04a/T09-fim-antes', { inteira: false });
  conferir(/fim deve ser depois/i.test(aviso) && travado, `aviso "${aviso}", Pronto travado: ${travado}`);
  // corrigir para 12:15 destrava
  await t.digitarHora(page, f, '12:15');
  await f.locator('button', { hasText: /^Pronto$/ }).click();
  await f.waitFor({ state: 'detached' });
  igual(await texto(page, '#horario'), '10:00–12:15', 'campo depois de corrigir');
  return `aviso "${aviso}"; depois de corrigir: 10:00–12:15`;
});

await c('T10', 'Horário digitado errado (25:99): a tela avisa e o botão "Pronto" fica travado até corrigir', async () => {
  await page.goto(`${APP}/tarefas/nova?volta=/painel`); await page.waitForSelector('#titulo');
  igual(await texto(page, '#horario'), 'Sem horário', 'campo antes');
  await page.click('#horario');
  const f = page.locator('.folha[role=dialog]'); await f.waitFor();
  await f.locator('input[aria-label="Hora"]').click(); await page.keyboard.type('25', { delay: 60 }); await page.waitForTimeout(250);
  const aviso = await texto(page, '.folha .erro-campo');
  await f.locator('input[aria-label="Minutos"]').click(); await page.keyboard.type('99', { delay: 60 }); await page.waitForTimeout(250);
  const visto = `${await f.locator('input[aria-label="Hora"]').inputValue()}:${await f.locator('input[aria-label="Minutos"]').inputValue()}`;
  const travado = await f.locator('button', { hasText: /^Pronto$/ }).isDisabled();
  await foto(page, '04a/T10-25-99', { inteira: false });
  conferir(/00:00 até 23:59/.test(aviso), 'sem aviso: ' + aviso);
  conferir(travado, `com ${visto} na tela e o aviso aparecendo, o botão Pronto continuou ativo (T21: tem de travar enquanto o horário estiver errado)`);
  // corrigir para 07:15 destrava e grava o horário certo
  await t.digitarHora(page, f, '07:15');
  conferir(!(await f.locator('button', { hasText: /^Pronto$/ }).isDisabled()), 'Pronto continuou travado depois de corrigir o horário');
  await f.locator('button', { hasText: /^Pronto$/ }).click();
  await f.waitFor({ state: 'detached' });
  igual(await texto(page, '#horario'), '07:15', 'campo depois de corrigir');
  return `aviso "${aviso}"; Pronto travado com ${visto}; depois de corrigir: 07:15`;
});

await c('T11', 'Tarefa para mim mesmo ("Eu mesmo"): salva sem adiar nem justificativa', async () => {
  await novaTarefa(page, { titulo: 'Pagar a conta de luz', para: 'Eu mesmo (Pai Teste)', repetir: 'Uma vez', adiar: true, justif: true, cat: 'Financeiro' });
  const x = await tarefa('Pagar a conta de luz');
  igual([x.de, x.permite_adiar, x.exige_justificativa, x.adiar_livre], ['Pai Teste', false, false, false], 'gravado');
  return 'as chaves "Pode adiar" e "Exige justificativa" são ignoradas para a própria pessoa (regra do app)';
});

await c('T12', 'Chegada: "Chegar na escola" pelas Sugestões de chegada, com aviso aos pais (Lia)', async () => {
  await page.goto(`${APP}/tarefas/nova?volta=/painel`); await page.waitForSelector('#titulo');
  await page.click('[role=radiogroup][aria-label=Tipo] button:has-text("Chegada")');
  const ajuda = await texto(page, 'form.card');
  conferir(/Sem rastrear o celular/.test(ajuda), 'texto de ajuda da chegada');
  conferir((await page.locator('input[name=exige_foto]').count()) === 0, 'chaves de tarefa comum deveriam sumir');
  await page.click('.sugestao-btn');
  const f = page.locator('.folha[aria-label="Sugestões de chegada"]'); await f.waitFor();
  const lista = (await f.locator('.folha-lista button').allInnerTexts()).map((s) => s.replace(/\s*›\s*/, '').trim());
  await f.locator('.folha-lista button', { hasText: 'escola' }).first().click();
  const nome = await page.inputValue('#titulo');
  await page.selectOption('#responsavel', { label: 'Lia' });
  await t.escolherRepetir(page, 'Seg. a Sex.');
  await t.porHorario(page, '#horario', '23:45');
  await page.locator('input[name=chegada_avisar_pais]').check();
  await foto(page, '04a/T12-chegada');
  await page.click('button:has-text("Salvar tarefa")');
  await page.waitForURL((u) => !u.pathname.startsWith('/tarefas/nova'), { timeout: 20000 });
  const x = await tarefa(nome);
  igual([x.especial, x.chegada_lembrar, x.chegada_avisar_pais, x.hora_inicio, x.permite_adiar, x.exige_foto], ['chegada', true, true, '23:45:00', false, false], 'gravado');
  return `sugestões: ${lista.join(', ')}; gravada "${nome}"`;
});

await c('T13', 'Tarefa que termina em uma data ("Termina em")', async () => {
  const fim = maisDias(HOJE, 10);
  await novaTarefa(page, { titulo: 'Tomar o remédio', para: 'Lia', repetir: 'Diariamente', termina: fim, cat: 'Saúde' });
  const x = await tarefa('Tomar o remédio');
  igual([x.data_inicio, x.data_fim], [HOJE, fim], 'datas');
  const o = await ocs(x.id);
  igual(o.length, 11, 'ocorrências (hoje + 10 dias)');
  igual(o[o.length - 1].data, fim, 'última ocorrência');
  return `11 ocorrências, de ${HOJE} a ${fim}`;
});

await c('T14', 'Nome com acento, emoji e sinais (<b>, aspas): aparece como texto, sem quebrar a tela', async () => {
  const nome = 'Lição: "Ciências" <b>cap. 3</b> & revisão 📚';
  await novaTarefa(page, { titulo: nome, para: 'Lia', repetir: 'Uma vez', detalhes: 'Páginas 40 a 45.\n<script>alert(1)</script>\nLevar o caderno.' });
  const x = await tarefa(nome);
  igual(x.titulo, nome, 'nome gravado');
  await page.goto(`${APP}/agenda?v=dia&d=${HOJE}&m=${M['Lia']}`); await page.waitForLoadState('networkidle');
  const corpo = await texto(page, 'main');
  conferir(corpo.includes(nome), 'nome não apareceu na Agenda do dia');
  const tags = await page.evaluate(() => ({ b: document.querySelectorAll('main .tarefa b').length, script: [...document.querySelectorAll('main script')].filter((s) => /alert\(1\)/.test(s.textContent)).length }));
  igual(tags.script, 0, 'script injetado');
  await foto(page, '04a/T14-nome-especial', { inteira: false });
  return 'mostrado como texto simples';
});

await c('T15', 'Nome com mais de 100 letras: o campo para em 100', async () => {
  const longo = 'Organizar ' + 'muito '.repeat(20) + 'bem o armário'; // 143 letras
  await page.goto(`${APP}/tarefas/nova?volta=/painel`); await page.waitForSelector('#titulo');
  await page.fill('#titulo', longo);
  const v = await page.inputValue('#titulo');
  igual(v.length, 100, 'tamanho no campo');
  await page.selectOption('#responsavel', { label: 'Vovó Nena' });
  await t.escolherRepetir(page, 'Uma vez');
  await page.click('button:has-text("Salvar tarefa")');
  await page.waitForURL((u) => !u.pathname.startsWith('/tarefas/nova'), { timeout: 20000 });
  const x = await um(`select titulo from ra_tarefas where familia_id=$1 and titulo like 'Organizar muito%'`, [FAM]);
  igual(x.titulo, v.trim(), 'nome gravado (sem o espaço do fim)');
  await page.goto(`${APP}/agenda?v=dia&d=${HOJE}&m=${M['Vovó Nena']}`); await page.waitForLoadState('networkidle');
  const e = await t.estouro(page);
  await foto(page, '04a/T15-nome-longo', { inteira: false });
  conferir(e.sobra <= 1, `a tela passou da largura: sobra ${e.sobra}px`);
  return 'gravou 100 letras e a Agenda não rola para o lado';
});

await c('T16', 'Detalhes escritos na tarefa aparecem para quem abre a tarefa (Agenda do dia)', async () => {
  await page.goto(`${APP}/agenda?v=dia&d=${HOJE}&m=${M['Lia']}`); await page.waitForLoadState('networkidle');
  const cartao = page.locator('.tarefa', { hasText: 'Lição:' }).first();
  await cartao.locator('button.abre').click();
  await page.waitForTimeout(300);
  const det = await texto(page, '.tarefa .det');
  await foto(page, '04a/T16-detalhes', { inteira: false });
  conferir(/Páginas 40 a 45/.test(det), 'os Detalhes ("Páginas 40 a 45...") não aparecem ao abrir a tarefa. Aparece só: ' + det.slice(0, 200));
  return det.slice(0, 160);
});

// ───────── editar ─────────
await c('T20', 'Editar: trocar nome, horário e pessoa (Lia para Caio) atualiza as próximas ocorrências', async () => {
  const x = await tarefa('Tomar o remédio');
  await page.goto(`${APP}/tarefas/${x.id}/editar?volta=/painel`); await page.waitForSelector('#titulo');
  igual(await page.inputValue('#titulo'), 'Tomar o remédio', 'nome carregado');
  igual(await page.locator('#responsavel').evaluate((s) => s.selectedOptions[0].textContent), 'Lia', 'pessoa carregada');
  await foto(page, '04a/T20-editar');
  await page.fill('#titulo', 'Tomar a vitamina');
  await page.selectOption('#responsavel', { label: 'Caio' });
  await t.porHorario(page, '#horario', '23:50');
  await page.click('button:has-text("Salvar tarefa")');
  await page.waitForURL((u) => !/\/editar/.test(u.pathname), { timeout: 20000 });
  const y = await um(`select t.*, m.nome de from ra_tarefas t join ra_membros m on m.id=t.responsavel_id where t.id=$1`, [x.id]);
  igual([y.titulo, y.de, y.hora_inicio], ['Tomar a vitamina', 'Caio', '23:50:00'], 'gravado');
  const o = await ocs(x.id);
  const errados = o.filter((r) => r.data >= HOJE && r.status === 'pendente' && (r.hi !== '23:50' || r.membro_id !== M['Caio']));
  igual(errados.length, 0, 'ocorrências futuras sem o horário/pessoa novos');
  return `${o.length} ocorrências, todas com 23:50 e do Caio`;
});

await c('T21', 'Editar: transformar Chegada em tarefa comum e voltar', async () => {
  const x = await um(`select id, titulo from ra_tarefas where familia_id=$1 and especial='chegada' order by criado_em desc limit 1`, [FAM]);
  await page.goto(`${APP}/tarefas/${x.id}/editar?volta=/painel`); await page.waitForSelector('#titulo');
  igual(await page.locator('[role=radiogroup][aria-label=Tipo] button[aria-checked=true]').innerText(), 'Chegada', 'tipo carregado');
  conferir((await page.locator('[role=radiogroup][aria-label=Tipo] a').count()) === 0, 'o atalho "Tela" não deveria aparecer ao editar');
  await page.click('[role=radiogroup][aria-label=Tipo] button:has-text("Tarefa")');
  await page.click('button:has-text("Salvar tarefa")');
  await page.waitForURL((u) => !/\/editar/.test(u.pathname), { timeout: 20000 });
  let y = await um(`select especial, chegada_avisar_pais from ra_tarefas where id=$1`, [x.id]);
  igual([y.especial, y.chegada_avisar_pais], [null, false], 'virou tarefa comum');
  await page.goto(`${APP}/tarefas/${x.id}/editar?volta=/painel`); await page.waitForSelector('#titulo');
  await page.click('[role=radiogroup][aria-label=Tipo] button:has-text("Chegada")');
  await page.locator('input[name=chegada_avisar_pais]').check();
  await page.click('button:has-text("Salvar tarefa")');
  await page.waitForURL((u) => !/\/editar/.test(u.pathname), { timeout: 20000 });
  y = await um(`select especial, chegada_avisar_pais, chegada_lembrar from ra_tarefas where id=$1`, [x.id]);
  igual([y.especial, y.chegada_avisar_pais, y.chegada_lembrar], ['chegada', true, true], 'voltou a ser chegada');
  return `"${x.titulo}" foi e voltou`;
});

await c('T22', 'Editar pela Agenda: o botão "Editar" dentro da tarefa abre o formulário e volta ao mesmo lugar', async () => {
  await page.goto(`${APP}/agenda?v=dia&d=${HOJE}&m=${M['Caio']}`); await page.waitForLoadState('networkidle');
  const cartao = page.locator('.tarefa', { hasText: 'Guardar a bicicleta' }).first();
  await cartao.locator('button.abre').click();
  await cartao.locator('.acoes a:has-text("Editar"), .acoes button:has-text("Editar")').first().click();
  await page.waitForURL(/\/tarefas\/.+\/editar/);
  await page.waitForSelector('#titulo');
  const volta = new URL(page.url()).searchParams.get('volta');
  await page.fill('#descricao', 'Deixar na garagem.');
  await page.click('button:has-text("Salvar tarefa")');
  await page.waitForURL((u) => !/\/editar/.test(u.pathname), { timeout: 20000 });
  const u = new URL(page.url());
  conferir(u.pathname === '/agenda', 'voltou para ' + u.pathname + u.search);
  const x = await tarefa('Guardar a bicicleta');
  igual(x.descricao, 'Deixar na garagem.', 'detalhes');
  return `volta=${volta}; ficou em ${u.pathname}${u.search}`;
});

// ───────── excluir ─────────
await c('T25', 'Excluir tarefa: "Cancelar" mantém; "Sim, excluir" apaga a tarefa e as ocorrências', async () => {
  await novaTarefa(page, { titulo: 'Tarefa para apagar', para: 'Lia', repetir: 'Diariamente' });
  const x = await tarefa('Tarefa para apagar');
  const nOc = (await ocs(x.id)).length;
  await page.goto(`${APP}/tarefas/${x.id}/editar?volta=/painel`); await page.waitForSelector('#titulo');
  await page.click('button:has-text("Excluir tarefa")');
  const b = page.locator('.balao[role=alertdialog]'); await b.waitFor();
  const pergunta = await texto(page, '.balao');
  await foto(page, '04a/T25-confirmar', { inteira: false });
  await b.locator('button:has-text("Cancelar")').click();
  await page.waitForTimeout(300);
  conferir(!!(await um(`select 1 ok from ra_tarefas where id=$1`, [x.id])), 'apagou ao cancelar');
  await page.click('button:has-text("Excluir tarefa")');
  await page.locator('.balao[role=alertdialog] button:has-text("Sim")').click();
  await page.waitForURL((u) => !/\/editar/.test(u.pathname), { timeout: 20000 });
  const depois = await um(`select ativa from ra_tarefas where id=$1`, [x.id]);
  const oc = await sql(`select status, count(*)::int n from ra_ocorrencias where tarefa_id=$1 group by 1`, [x.id]);
  await page.goto(`${APP}/agenda?v=dia&d=${HOJE}&m=${M['Lia']}`); await page.waitForLoadState('networkidle');
  conferir(!(await texto(page, 'main')).includes('Tarefa para apagar'), 'ainda aparece na Agenda');
  return `pergunta: "${pergunta.slice(0, 120)}"; tinha ${nOc} ocorrências; depois: tarefa ${depois ? (depois.ativa ? 'ATIVA' : 'desativada') : 'apagada'}, ocorrências ${JSON.stringify(oc)}`;
});

await c('T26', 'Seletor "Tela" no formulário leva ao combinado de tempo de tela', async () => {
  await page.goto(`${APP}/tarefas/nova?volta=/painel`); await page.waitForSelector('#titulo');
  await page.click('[role=radiogroup][aria-label=Tipo] a:has-text("Tela")');
  await page.waitForURL(/\/tela/);
  await page.waitForLoadState('networkidle');
  await foto(page, '04a/T26-tela');
  return new URL(page.url()).pathname + new URL(page.url()).search.slice(0, 60) + ' :: ' + (await texto(page, 'h1'));
});

// ───────── onde as tarefas aparecem ─────────
await c('T30', 'Agenda Dia (todos): cada pessoa aparece numa sanfona com suas tarefas de hoje', async () => {
  await page.goto(`${APP}/agenda?v=dia&d=${HOJE}`); await page.waitForLoadState('networkidle');
  await foto(page, '04a/T30-agenda-dia');
  const cab = await page.evaluate(() => [...document.querySelectorAll('main button[aria-expanded]')].map((b) => `${b.innerText.replace(/\s+/g, ' ').trim()} [${b.getAttribute('aria-expanded') === 'true' ? 'aberta' : 'fechada'}]`));
  // abre uma pessoa por vez (a sanfona mostra só uma aberta) e junta o que aparece
  let corpo = '';
  const n = await page.locator('main button.acc2').count();
  for (let k = 0; k < n; k++) {
    const bt = page.locator('main button.acc2').nth(k);
    if ((await bt.getAttribute('aria-expanded')) !== 'true') { await bt.click(); await page.waitForTimeout(200); }
    igual(await page.locator('main button.acc2[aria-expanded=true]').count(), 1, 'sanfonas abertas ao mesmo tempo');
    corpo += ' ' + await texto(page, 'main .pes2.on');
    if (k === 1) await foto(page, '04a/T30-agenda-dia-caio');
  }
  for (const n of ['Guardar a bicicleta', 'Ler 20 minutos', 'Pagar a conta de luz', 'Tomar a vitamina', 'Treino de futebol', 'Chegar na escola']) conferir(corpo.includes(n), 'faltou ' + n);
  const e = await t.estouro(page); conferir(e.sobra <= 1, `tela passou da largura: ${e.sobra}px`);
  return cab.join(' | ');
});
await c('T31', 'Agenda Semana: tarefas distribuídas nos dias certos', async () => {
  await page.goto(`${APP}/agenda?v=semana&d=${HOJE}`); await page.waitForLoadState('networkidle');
  await foto(page, '04a/T31-agenda-semana');
  const dias = await page.evaluate(() => [...document.querySelectorAll('main a[href*="v=dia"]')].map((a) => a.innerText.replace(/\s+/g, ' ').trim()).filter((s) => /^(Seg|Ter|Qua|Qui|Sex|Sáb|Dom)/.test(s)));
  conferir(dias.length === 7, 'dias da semana: ' + dias.length);
  return dias.join(' | ').slice(0, 600);
});
await c('T32', 'Agenda Mês: dias com tarefa ficam marcados e o toque abre o dia', async () => {
  await page.goto(`${APP}/agenda?v=mes&d=${HOJE}`); await page.waitForLoadState('networkidle');
  await foto(page, '04a/T32-agenda-mes');
  const corpo = await texto(page, 'main');
  await page.locator(`main a[href*="d=${AMANHA}"]`).first().click();
  await page.waitForURL(new RegExp(`d=${AMANHA}`));
  return corpo.slice(0, 200) + ' ... toque no dia abre ' + new URL(page.url()).search;
});
await c('T33', 'Painel: os números e as pessoas refletem as tarefas criadas', async () => {
  await page.goto(`${APP}/painel`); await page.waitForLoadState('networkidle');
  await foto(page, '04a/T33-painel');
  const corpo = await texto(page, 'main');
  const e = await t.estouro(page); conferir(e.sobra <= 1, `tela passou da largura: ${e.sobra}px`);
  return corpo.slice(0, 700);
});

if (!SO) nota('T99', 'Resumo das tarefas da família de teste', JSON.stringify(await sql(`select t.titulo, m.nome de, t.tipo, t.recorrencia, to_char(t.hora_inicio,'HH24:MI') h, t.especial from ra_tarefas t join ra_membros m on m.id=t.responsavel_id where t.familia_id=$1 and t.ativa order by t.criado_em`, [FAM])));
await ctx.close(); await t.fechar();
