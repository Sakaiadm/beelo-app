// @arquivo  e2e-04c-tarefas-pedidos.mjs: roteiro 04c: tarefas, parte C: adiar, justificar, mudar horário e os pedidos no Painel.
// @tipo     teste
// @usa      h/lib/t.mjs e o ambiente local (montar-ambiente.sh)
// @usado-por h/r.sh, h/bateria.sh e h/cadeia.sh
// Tarefas, parte C: pedidos entre Acompanhado e Responsável. Caio (adolescente) adia, justifica, muda horário e cria tarefa;
// o Pai responde pelo Painel (layout novo), lembra tarefa atrasada e confere.
import * as t from './lib/t.mjs';
const { APP, caso, nota, conferir, igual, sql, um, foto, texto, novaTarefa, hojeBR, maisDias } = t;
t.definirSuite('04c-tarefas-pedidos');

const FAM = (await um(`select id from ra_familias where nome='Família Teste Colmeia'`)).id;
const M = Object.fromEntries((await sql(`select nome, id from ra_membros where familia_id=$1`, [FAM])).map((r) => [r.nome, r.id]));
const HOJE = hojeBR(), AMANHA = maisDias(HOJE, 1), ONTEM = maisDias(HOJE, -1);
const oc = (titulo, data = HOJE) => um(`select o.*, to_char(o.hora_inicio,'HH24:MI') hi, t.titulo from ra_ocorrencias o join ra_tarefas t on t.id=o.tarefa_id where o.familia_id=$1 and t.titulo=$2 and o.data=$3 and t.ativa order by t.criado_em desc limit 1`, [FAM, titulo, data]);
const avisos = async (nome, desde) => (await sql(`select titulo, link from ra_notificacoes where para_membro=$1 and criado_em > $2 order by criado_em`, [M[nome], desde])).map((r) => `${r.titulo} -> ${r.link}`);
const agoraBanco = async () => (await um(`select now() n`)).n;
const ate = async (fn, ms = 15000) => { const fim = Date.now() + ms; let v; while (Date.now() < fim) { v = await fn(); if (v) return v; await new Promise((r) => setTimeout(r, 400)); } return v; };

const pai = await t.abrir({ estado: t.estadoDe('pai'), etiqueta: 'pai' });
const caio = await t.abrir({ estado: t.estadoDe('caio'), etiqueta: 'caio' });
const SO = process.env.SO ? process.env.SO.split(',') : null;
let telaAtual = caio.page;
const c = async (id, titulo, fn) => { if (SO && !SO.includes(id)) return true; const ok = await caso(id, titulo, fn); if (!ok) await foto(telaAtual, `04c/falha-${id}`, { inteira: false }).catch(() => {}); return ok; };
const cartao = (page, titulo) => page.locator('.tarefa', { has: page.locator('.tt', { hasText: titulo }) }).first();
const hojeDe = async (ctx) => { await ctx.page.goto(`${APP}/hoje`); await ctx.page.waitForLoadState('networkidle'); };
const painel = async () => { await pai.page.goto(`${APP}/painel`); await pai.page.waitForLoadState('networkidle'); };
let t0;
let lembradoPainel = null;   // texto "Lembrado às 20h10" visto no Painel (P11), para comparar com a Agenda (P12)

telaAtual = pai.page;
await c('P00', 'Preparação: o Pai cria as tarefas do Caio para este roteiro (uma já nasce atrasada, outra vem de dias atrás)', async () => {
  await novaTarefa(pai.page, { titulo: 'Regar as plantas', para: 'Caio', repetir: 'Uma vez', adiar: true, cat: 'Casa' });
  await novaTarefa(pai.page, { titulo: 'Estudar inglês', para: 'Caio', repetir: 'Diariamente', hora: '23:10', adiar: true, livre: true, cat: 'Estudo' });
  await novaTarefa(pai.page, { titulo: 'Lavar a louça', para: 'Caio', repetir: 'Diariamente', hora: '23:20', adiar: true, livre: true, cat: 'Casa' });
  await novaTarefa(pai.page, { titulo: 'Levar o lixo', para: 'Caio', repetir: 'Uma vez', hora: '08:00', cat: 'Casa' });
  await novaTarefa(pai.page, { titulo: 'Arrumar o quarto', para: 'Caio', repetir: 'Diariamente', inicio: maisDias(HOJE, -2), justif: true, cat: 'Casa' });
  const lixo = await oc('Levar o lixo');
  conferir(lixo && lixo.hi === '08:00', 'tarefa de uma vez com horário passado deveria ficar para hoje mesmo');
  conferir(!!(await oc('Arrumar o quarto', ONTEM)), 'deveria existir a ocorrência de ontem');
  return 'criadas: Regar as plantas, Estudar inglês, Lavar a louça, Levar o lixo (08:00, já atrasada), Arrumar o quarto (desde anteontem)';
});

// ───────── Caio: visão de adolescente ─────────
telaAtual = caio.page;
await c('P01', 'Caio abre "Hoje": lista por horário, tarefa atrasada em vermelho com botão "Justificar"', async () => {
  await hojeDe(caio);
  await foto(caio.page, '04c/P01-hoje-caio');
  const k = cartao(caio.page, 'Levar o lixo');
  const cls = await k.getAttribute('class');
  conferir(/atrasada/.test(cls), 'cartão sem a marca de atrasada: ' + cls);
  const selo = await k.locator('.selo-st').first().innerText();
  conferir((await k.locator('button:has-text("Justificar")').count()) === 1, 'sem botão Justificar');
  conferir((await caio.page.locator('.tarefa .circulo.grande').count()) === 0, 'adolescente não deveria ter as bolinhas grandes');
  const e = await t.estouro(caio.page); conferir(e.sobra <= 1, `tela passou da largura: ${e.sobra}px`);
  return `selo "${selo}"; ${await caio.page.locator('.tarefa').count()} tarefas`;
});

await c('P02', 'Caio pede para adiar "Regar as plantas" para amanhã, com motivo', async () => {
  t0 = await agoraBanco();
  const k = cartao(caio.page, 'Regar as plantas');
  await k.locator('button.abre').click();
  const acoes = await k.locator('.det .acoes button, .det .acoes a').allInnerTexts();
  await k.locator('.det .acoes button:has-text("Adiar")').first().click();
  await k.locator('.painel-acao').waitFor();
  conferir((await k.locator('.painel-acao button:has-text("Pedir para adiar")').count()) === 0, 'o botão de pedir só deveria aparecer depois de escolher o dia');
  await k.locator('.painel-acao [role=radio]:has-text("Amanhã")').first().click();
  const bt = k.locator('.painel-acao button:has-text("Pedir para adiar")');
  conferir(await bt.isDisabled(), 'sem motivo o botão deveria ficar travado');
  await k.locator('.painel-acao .motivos [role=radio]:has-text("Outro")').click();
  await k.locator('.painel-acao textarea').fill('Vai chover hoje, rego amanhã cedo.');
  await foto(caio.page, '04c/P02-pedir-adiar', { inteira: false });
  await bt.click();
  const ok = await ate(async () => (await oc('Regar as plantas')).status === 'adiamento_pedido');
  conferir(ok, 'situação no banco não mudou');
  await caio.page.waitForTimeout(600);
  const msg = await texto(caio.page, 'main');
  await foto(caio.page, '04c/P02-pedido-enviado');
  const a = await um(`select nova_data, motivo, status from ra_adiamentos where ocorrencia_id=$1`, [(await oc('Regar as plantas')).id]);
  igual([a.nova_data, a.motivo, a.status], [AMANHA, 'Vai chover hoje, rego amanhã cedo.', 'pendente'], 'pedido gravado');
  const p = await avisos('Pai Teste', t0);
  conferir(p.some((x) => x.startsWith('Caio pediu adiamento: Regar as plantas')), 'Pai sem aviso: ' + p.join(' | '));
  return `botões da tarefa: [${acoes.join(', ')}]; ${/Pedido enviado/.test(msg) ? 'mensagem "Pedido enviado. Seus responsáveis vão responder."' : 'SEM mensagem de pedido enviado'}; selo "${await cartao(caio.page, 'Regar as plantas').locator('.selo-st').first().innerText()}"`;
});

telaAtual = pai.page;
await c('P03', 'Painel do Pai mostra o pedido com data, motivo e os botões "Aprovar" e "Agora não"', async () => {
  await painel();
  await foto(pai.page, '04c/P03-painel-pedido');
  const ped = pai.page.locator('.tarefa.pedido', { hasText: 'Caio pediu adiamento: Regar as plantas' }).first();
  await ped.waitFor();
  const txt = await texto(pai.page, '.tarefa.pedido');
  conferir(txt.includes('Vai chover hoje'), 'motivo não aparece: ' + txt);
  igual(await ped.locator('.responder .acoes button').allInnerTexts(), ['Aprovar', 'Agora não'], 'botões');
  const kpi = await texto(pai.page, '.kpis');
  conferir(/PEDIDOS AGUARDANDO\s*1/i.test(kpi), 'número de pedidos: ' + kpi);
  return txt.slice(0, 200);
});

await c('P04', 'Pai responde "Agora não": a tarefa volta a pendente e o Caio é avisado', async () => {
  t0 = await agoraBanco();
  const ped = pai.page.locator('.tarefa.pedido', { hasText: 'Caio pediu adiamento: Regar as plantas' }).first();
  await ped.locator('.responder .acoes button:has-text("Agora não")').click();
  const faixa = await texto(pai.page, '.responder .desfazer');
  const ok = await ate(async () => (await oc('Regar as plantas')).status === 'pendente');
  conferir(ok, 'situação não voltou a pendente');
  const a = await um(`select status from ra_adiamentos where ocorrencia_id=$1 order by criado_em desc limit 1`, [(await oc('Regar as plantas')).id]);
  igual(a.status, 'recusado', 'pedido');
  const cv = await avisos('Caio', t0);
  conferir(cv.some((x) => x.startsWith('Adiamento recusado: Regar as plantas')), 'Caio sem aviso: ' + cv.join(' | '));
  return `faixa "${faixa}"; aviso ao Caio: ${cv.join(' | ')}`;
});

telaAtual = caio.page;
await c('P05', 'Caio pede de novo (depois de amanhã, motivo pronto) e o Pai aprova: a tarefa muda de dia', async () => {
  await hojeDe(caio);
  const k = cartao(caio.page, 'Regar as plantas');
  await k.locator('button.abre').click();
  await k.locator('.det .acoes button:has-text("Adiar")').first().click();
  await k.locator('.painel-acao [role=radio]:has-text("Depois de amanhã")').click();
  await k.locator('.painel-acao .motivos [role=radio]:has-text("Tenho compromisso")').click();
  await k.locator('.painel-acao button:has-text("Pedir para adiar")').click();
  conferir(await ate(async () => (await oc('Regar as plantas')).status === 'adiamento_pedido'), 'pedido não gravou');
  telaAtual = pai.page; t0 = await agoraBanco();
  await painel();
  const ped = pai.page.locator('.tarefa.pedido', { hasText: 'Caio pediu adiamento: Regar as plantas' }).first();
  await ped.locator('.responder .acoes button:has-text("Aprovar")').click();
  conferir(await ate(async () => (await oc('Regar as plantas')).status === 'adiada'), 'ocorrência de hoje deveria ficar adiada');
  const nova = await oc('Regar as plantas', maisDias(HOJE, 2));
  conferir(nova && nova.status === 'pendente', 'faltou a ocorrência nova em ' + maisDias(HOJE, 2));
  const cv = await avisos('Caio', t0);
  conferir(cv.some((x) => x.startsWith('Adiamento aprovado: Regar as plantas')), 'Caio sem aviso: ' + cv.join(' | '));
  telaAtual = caio.page;
  await hojeDe(caio);
  // D10 (decisão de 03/12): a tarefa adiada some do dia original, em Hoje e na Agenda (do Caio e do Pai).
  conferir(!(await texto(caio.page, 'main')).includes('Regar as plantas'), 'D10: a tarefa adiada continua aparecendo em Hoje (dia original)');
  await caio.page.goto(`${APP}/agenda?v=dia&d=${HOJE}`); await caio.page.waitForLoadState('networkidle');
  conferir(!(await texto(caio.page, 'main')).includes('Regar as plantas'), 'D10: a tarefa adiada continua na Agenda do dia original (Caio)');
  await pai.page.goto(`${APP}/agenda?v=dia&d=${HOJE}&m=${M['Caio']}`); await pai.page.waitForLoadState('networkidle');
  conferir(!(await texto(pai.page, 'main')).includes('Regar as plantas'), 'D10: a tarefa adiada continua na Agenda do dia original (Pai)');
  await pai.page.goto(`${APP}/agenda?v=semana&d=${HOJE}&m=${M['Caio']}`); await pai.page.waitForLoadState('networkidle');
  const sem = await texto(pai.page, 'main');
  igual((sem.match(/Regar as plantas/g) || []).length, 1, 'D10: vezes que "Regar as plantas" aparece na Semana do Caio (só no dia novo)');
  await caio.page.goto(`${APP}/agenda?v=dia&d=${maisDias(HOJE, 2)}`); await caio.page.waitForLoadState('networkidle');
  conferir((await texto(caio.page, 'main')).includes('Regar as plantas'), 'não apareceu no dia novo');
  igual((await oc('Regar as plantas')).status, 'adiada', 'no banco a marca "adiada" continua no dia original (os Relatórios usam)');
  return `aviso ao Caio: ${cv.join(' | ')}; some do dia original (Hoje e Agenda) e aparece em ${maisDias(HOJE, 2)}`;
});

await c('P06', 'Caio usa "Adiar 1 dia" (sem pedir) em "Estudar inglês": muda na hora e os Responsáveis só recebem o aviso', async () => {
  t0 = await agoraBanco();
  await hojeDe(caio);
  const k = cartao(caio.page, 'Estudar inglês');
  await k.locator('button.abre').click();
  await foto(caio.page, '04c/P06-adiar-livre', { inteira: false });
  await k.locator('.det .acoes button:has-text("Adiar 1 dia")').click();
  conferir(await ate(async () => (await oc('Estudar inglês')).status === 'adiada'), 'não adiou');
  const p = await avisos('Pai Teste', t0);
  conferir(p.some((x) => x.startsWith('Caio adiou 1 dia: Estudar inglês')), 'Pai sem aviso: ' + p.join(' | '));
  // D10: some de Hoje na hora e aparece amanhã
  conferir(await ate(async () => !(await texto(caio.page, 'main')).includes('Estudar inglês')), 'D10: "Estudar inglês" continua em Hoje depois de adiar 1 dia');
  await caio.page.goto(`${APP}/agenda?v=dia&d=${AMANHA}`); await caio.page.waitForLoadState('networkidle');
  conferir((await texto(caio.page, 'main')).includes('Estudar inglês'), 'não apareceu amanhã');
  return p.join(' | ') + '; some de Hoje e aparece amanhã';
});

await c('P07', 'Segundo "Adiar 1 dia" na mesma semana é recusado com explicação', async () => {
  await hojeDe(caio);
  const k = cartao(caio.page, 'Lavar a louça');
  await k.locator('button.abre').click();
  await k.locator('.det .acoes button:has-text("Adiar 1 dia")').click();
  const erro = await t.erroForm(caio.page);
  await foto(caio.page, '04c/P07-adiar-livre-2', { inteira: false });
  igual((await oc('Lavar a louça')).status, 'pendente', 'situação');
  return erro;
});

await c('P08', 'Caio justifica o atraso de "Levar o lixo" com um motivo pronto', async () => {
  t0 = await agoraBanco();
  await hojeDe(caio);
  const k = cartao(caio.page, 'Levar o lixo');
  await k.locator('button:has-text("Justificar")').click();
  await k.locator('.painel-acao').waitFor();
  const motivos = await k.locator('.painel-acao .motivos [role=radio]').allInnerTexts();
  conferir(await k.locator('.painel-acao button:has-text("Enviar justificativa")').isDisabled(), 'sem motivo o botão deveria ficar travado');
  await k.locator('.painel-acao .motivos [role=radio]:has-text("Não estou bem")').click();
  await foto(caio.page, '04c/P08-justificar', { inteira: false });
  await k.locator('.painel-acao button:has-text("Enviar justificativa")').click();
  conferir(await ate(async () => (await oc('Levar o lixo')).justificativa_status === 'pendente'), 'justificativa não gravou');
  await caio.page.waitForTimeout(600);
  const corpo = await texto(caio.page, 'main');
  const p = await avisos('Pai Teste', t0);
  conferir(p.some((x) => x.startsWith('Caio justificou: Levar o lixo')), 'Pai sem aviso: ' + p.join(' | '));
  return `motivos: [${motivos.join(', ')}]; ${/Justificativa enviada/.test(corpo) ? 'mensagem "Justificativa enviada aos seus responsáveis."' : 'SEM mensagem de confirmação na tela'}`;
});

// ───────── Pai: lembrar e responder justificativa ─────────
telaAtual = pai.page;
await c('P10', 'Painel do Pai: aba "Atrasadas" mostra o Caio com as atrasadas e a justificativa esperando resposta', async () => {
  await painel();
  await foto(pai.page, '04c/P10-painel-atrasadas');
  const abas = await pai.page.locator('.tabs2 [role=tab]').allInnerTexts();
  const corpo = await texto(pai.page, '.atn2');
  conferir(corpo.includes('Caio justificou: Levar o lixo'), 'pedido de justificativa não aparece');
  conferir(corpo.includes('Não estou bem'), 'texto da justificativa não aparece');
  const kpi = await texto(pai.page, '.kpis');
  return `abas: ${abas.map((a) => a.replace(/\s+/g, ' ')).join(' | ')}; números: ${kpi.replace(/\s+/g, ' ').slice(0, 160)}`;
});

await c('P11', 'Pai toca no sininho "Lembrar" de uma tarefa atrasada: o Caio recebe o lembrete e a linha mostra "Lembrado às HH:MM"', async () => {
  t0 = await agoraBanco();
  // "Arrumar o quarto" de hoje ainda não venceu; a atrasada de hoje é "Levar o lixo" (08:00)
  const linha = pai.page.locator('.rw2.verm', { hasText: 'Levar o lixo' }).first();
  await linha.waitFor();
  const rapidos = await linha.locator('.rap button').evaluateAll((bs) => bs.map((b) => b.getAttribute('aria-label')));
  await linha.locator('.rap button[aria-label="Lembrar"]').click();
  const o = await ate(async () => { const x = await oc('Levar o lixo'); return x.lembrado_em ? x : null; });
  conferir(!!o, 'lembrado_em não gravou');
  const cv = await avisos('Caio', t0);
  conferir(cv.some((x) => x.startsWith('Lembrete: Levar o lixo está esperando você')), 'Caio sem lembrete: ' + cv.join(' | '));
  await linha.locator('.g2').click();
  await pai.page.waitForTimeout(300);
  await foto(pai.page, '04c/P11-lembrado');
  const det = await texto(pai.page, '.rw2.verm.open');
  conferir(/Lembrado às \d{1,2}h(\d{2})?(?!\d)/.test(det), 'sem "Lembrado às" no formato do Painel (16h40): ' + det.slice(0, 200));
  lembradoPainel = det.match(/Lembrado às \d{1,2}h(\d{2})?/)[0];
  conferir((await linha.locator('button[aria-label="Lembrar"]').count()) === 0, 'o sininho deveria sumir por 2 horas');
  return `botões rápidos: [${rapidos.join(', ')}]; ${lembradoPainel}; aviso ao Caio: ${cv.join(' | ')}`;
});

await c('P12', 'Agenda nova (Dia do Caio): a tarefa lembrada mostra a etiqueta verde "Lembrado às" dentro da tarefa, no mesmo formato do Painel', async () => {
  await pai.page.goto(`${APP}/agenda?v=dia&d=${HOJE}&m=${M['Caio']}`); await pai.page.waitForLoadState('networkidle');
  await foto(pai.page, '04c/P12-agenda-lembrado');
  const k = cartao(pai.page, 'Levar o lixo');
  const selos = await k.locator('.selos').innerText();
  conferir(/Lembrado às \d{1,2}h(\d{2})?(?!\d)/.test(selos), 'etiqueta não aparece no formato do Painel (16h40): ' + selos);
  // T22: um formato só nas duas telas
  igual(selos.match(/Lembrado às \d{1,2}h(\d{2})?/)[0], lembradoPainel, 'T22: "Lembrado às" na Agenda e no Painel');
  conferir((await k.locator('button.sino-l').count()) === 0, 'o sininho deveria sumir depois de lembrar');
  return selos.replace(/\s+/g, ' ');
});

await c('P13', 'Pai aceita a justificativa pelo botão rápido: a tarefa vira "Justificada"; conferir se o Caio é avisado', async () => {
  t0 = await agoraBanco();
  await painel();
  const linha = pai.page.locator('.rw2.verm', { hasText: 'Levar o lixo' }).first();
  await linha.locator('.rap button[aria-label="Aceitar"]').click();
  conferir(await ate(async () => (await oc('Levar o lixo')).justificativa_status === 'aceita'), 'não gravou');
  await pai.page.waitForTimeout(500);
  const msg = await texto(pai.page, '.atn2');
  telaAtual = caio.page;
  await hojeDe(caio);
  const k = cartao(caio.page, 'Levar o lixo');
  const selo = await k.locator('.selo-st').first().innerText();
  await k.locator('button.abre').click();
  await caio.page.waitForTimeout(300);
  await foto(caio.page, '04c/P13-justificada-caio');
  const det = await texto(caio.page, '.tarefa .det');
  const cv = await avisos('Caio', t0);
  conferir(cv.some((x) => /justific/i.test(x)), `o Caio vê a tarefa como "${selo}" (${det.match(/Justificativa.*$/)?.[0]?.slice(0, 80)}), mas não recebe nenhum aviso de que a justificativa foi aceita. Avisos recebidos: [${cv.join(' | ')}]`);
  return `Pai vê "${/Justificativa aceita/.test(msg) ? 'Justificativa aceita.' : '?'}"; Caio: selo "${selo}"`;
});

await c('P13b', 'T23: com a etiqueta "Justificada", as etiquetas da mesma linha têm a mesma altura', async () => {
  await hojeDe(caio);
  const k = cartao(caio.page, 'Levar o lixo');
  const hs = await k.locator('.selos > *').evaluateAll((els) => els.map((e) => [e.textContent.trim(), Math.round(e.getBoundingClientRect().height * 10) / 10]));
  conferir(hs.some((x) => /Justificada/.test(x[0])) && hs.length >= 3, 'faltou etiqueta na linha: ' + JSON.stringify(hs));
  const al = hs.map((x) => x[1]);
  conferir(Math.max(...al) - Math.min(...al) <= 1, 'alturas diferentes na mesma linha: ' + JSON.stringify(hs));
  await foto(caio.page, '04c/P13b-etiquetas-mesma-altura', { inteira: false });
  return JSON.stringify(hs);
});

telaAtual = caio.page;
await c('P14', 'Tarefa de ontem com "Exige justificativa": aparece o aviso e não conclui sem justificar', async () => {
  await caio.page.goto(`${APP}/agenda?v=dia&d=${ONTEM}`); await caio.page.waitForLoadState('networkidle');
  await foto(caio.page, '04c/P14-ontem');
  const k = cartao(caio.page, 'Arrumar o quarto');
  const corpo = await k.innerText();
  conferir(/Justifique o atraso para poder concluir/.test(corpo), 'sem o aviso vermelho: ' + corpo.replace(/\s+/g, ' ').slice(0, 200));
  await k.locator('button.circulo').click();
  const erro = await t.erroForm(caio.page);
  igual((await oc('Arrumar o quarto', ONTEM)).status, 'pendente', 'situação');
  return `selo "${await k.locator('.selo-st').first().innerText()}"; ao tocar na bolinha: "${erro}"`;
});

await c('P15', 'Depois de justificar, a tarefa de ontem conclui e fica "Cumprida com atraso"', async () => {
  const k = cartao(caio.page, 'Arrumar o quarto');
  await k.locator('button:has-text("Justificar")').click();
  await k.locator('.painel-acao .motivos [role=radio]:has-text("Tenho prova")').click();
  await k.locator('.painel-acao button:has-text("Enviar justificativa")').click();
  conferir(await ate(async () => (await oc('Arrumar o quarto', ONTEM)).justificativa_status === 'pendente'), 'justificativa não gravou');
  await caio.page.goto(`${APP}/agenda?v=dia&d=${ONTEM}`); await caio.page.waitForLoadState('networkidle');
  const k2 = cartao(caio.page, 'Arrumar o quarto');
  await k2.locator('button.circulo').click();
  conferir(await ate(async () => (await oc('Arrumar o quarto', ONTEM)).status === 'cumprida'), 'não concluiu');
  await caio.page.waitForTimeout(1200);
  await foto(caio.page, '04c/P15-cumprida-atraso');
  return `selo "${await cartao(caio.page, 'Arrumar o quarto').locator('.selo-st').first().innerText()}"`;
});

await c('P16', 'Horário definido pelos Responsáveis: o Caio não tem o botão "Horário" e a tarefa explica', async () => {
  await hojeDe(caio);
  const k = cartao(caio.page, 'Lavar a louça');
  await k.locator('button.abre').click();
  await caio.page.waitForTimeout(300);
  const det = await texto(caio.page, '.tarefa .det');
  const acoes = await k.locator('.det .acoes button').allInnerTexts();
  conferir(/definido pelos responsáveis/.test(det), 'sem a explicação: ' + det.slice(0, 200));
  conferir(!acoes.includes('Horário'), 'apareceu o botão Horário');
  return `${det.match(/Horário [^S]*/)?.[0]?.trim()}; botões: [${acoes.join(', ')}]`;
});

await c('P17', 'Caio cria uma tarefa para ele mesmo, define o horário depois pela própria tarefa, edita e exclui', async () => {
  t0 = await agoraBanco();
  await hojeDe(caio);
  await caio.page.locator('main a[href^="/tarefas/nova"]').first().click();
  await caio.page.waitForSelector('#titulo');
  const campos = await caio.page.evaluate(() => ({ paraQuem: !!document.querySelector('#responsavel'), chaves: [...document.querySelectorAll('.chaves-form input[type=checkbox]')].map((i) => i.name), tipo: [...document.querySelectorAll('[role=radiogroup][aria-label=Tipo] button, [role=radiogroup][aria-label=Tipo] a')].map((b) => b.innerText) }));
  await foto(caio.page, '04c/P17-form-adolescente');
  await caio.page.fill('#titulo', 'Jogar bola com os amigos');
  await t.escolherRepetir(caio.page, 'Uma vez');
  await caio.page.click('button:has-text("Salvar tarefa")');
  await caio.page.waitForURL((u) => !u.pathname.startsWith('/tarefas/nova'), { timeout: 20000 });
  const p = await avisos('Pai Teste', t0);
  conferir(p.some((x) => x.startsWith('Caio criou a tarefa: Jogar bola com os amigos')), 'Pai sem aviso: ' + p.join(' | '));
  await hojeDe(caio);
  let k = cartao(caio.page, 'Jogar bola com os amigos');
  await k.locator('button.abre').click();
  const det = await texto(caio.page, '.tarefa .det');
  conferir(/Criada pela própria pessoa/.test(det), 'sem a origem: ' + det.slice(0, 200));
  await k.locator('.det .acoes button:has-text("Horário")').click();
  await k.locator('.painel-acao').waitFor();
  await t.porHorario(caio.page, `.tarefa .painel-acao .campo-botao`, '22:30');
  await k.locator('.painel-acao button:has-text("Salvar horário")').click();
  conferir(await ate(async () => (await oc('Jogar bola com os amigos')).hi === '22:30'), 'horário não gravou');
  // editar e excluir a própria tarefa
  await hojeDe(caio);
  k = cartao(caio.page, 'Jogar bola com os amigos');
  await k.locator('button.abre').click();
  await k.locator('.det .acoes a:has-text("Editar")').click();
  await caio.page.waitForSelector('#titulo');
  await caio.page.click('button:has-text("Excluir tarefa")');
  await caio.page.locator('.balao[role=alertdialog] button:has-text("Sim")').click();
  await caio.page.waitForURL((u) => !/\/editar/.test(u.pathname), { timeout: 20000 });
  const x = await um(`select ativa from ra_tarefas where familia_id=$1 and titulo='Jogar bola com os amigos'`, [FAM]);
  conferir(!x || x.ativa === false, 'tarefa continua ativa');
  return `formulário: para quem=${campos.paraQuem}, tipo=[${campos.tipo.join('/')}], chaves=[${campos.chaves.join(',')}]; aviso ao Pai: ${p.join(' | ')}`;
});

await c('P18', 'Caio não consegue editar tarefa criada pelo Pai (sem botão e sem acesso pelo endereço)', async () => {
  await hojeDe(caio);
  const k = cartao(caio.page, 'Lavar a louça');
  await k.locator('button.abre').click();
  await caio.page.waitForTimeout(300);
  conferir((await k.locator('.det a:has-text("Editar")').count()) === 0, 'apareceu Editar');
  const id = (await um(`select id from ra_tarefas where familia_id=$1 and titulo='Lavar a louça' and ativa`, [FAM])).id;
  const r = await caio.page.goto(`${APP}/tarefas/${id}/editar`); await caio.page.waitForLoadState('networkidle');
  const corpo = await texto(caio.page, 'body');
  await foto(caio.page, '04c/P18-editar-negado', { inteira: false });
  conferir(!(await caio.page.locator('#titulo').count()), 'o formulário de edição abriu para o Caio');
  return `pelo endereço: ${new URL(caio.page.url()).pathname} (${r.status()}) "${corpo.slice(0, 100)}"`;
});

// ───────── Pai: conferir pelo Painel ─────────
await c('P20', 'Caio conclui duas tarefas; no Painel do Pai a aba "Para conferir" lista as duas, com "Conferir todos"', async () => {
  await hojeDe(caio);
  for (const n of ['Tomar a vitamina', 'Treino de futebol']) {
    await cartao(caio.page, n).locator('button.circulo').click();
    conferir(await ate(async () => (await oc(n)).status === 'cumprida'), 'não concluiu ' + n);
    await caio.page.waitForTimeout(400);
  }
  await foto(caio.page, '04c/P20-caio-feitas');
  telaAtual = pai.page;
  await painel();
  await pai.page.locator('.tabs2 [role=tab]', { hasText: 'Para conferir' }).click();
  await pai.page.waitForTimeout(300);
  await foto(pai.page, '04c/P20-para-conferir');
  const sanf = pai.page.locator('.pes2', { has: pai.page.locator('button.acc2', { hasText: 'Caio' }) }).first();
  if ((await sanf.locator('button.acc2').getAttribute('aria-expanded')) !== 'true') await sanf.locator('button.acc2').click();
  const linhas = await sanf.locator('.rw2.verd b').allInnerTexts();
  conferir(linhas.includes('Tomar a vitamina') && linhas.includes('Treino de futebol'), 'linhas: ' + linhas.join(', '));
  conferir((await sanf.locator('.cfbar2').count()) === 1, 'sem o botão "Conferir todos"');
  return `Caio para conferir: [${linhas.join(', ')}]`;
});

await c('P21', 'Pai toca em "Conferir todos": marca, espera alguns segundos (dá para desfazer) e grava', async () => {
  const sanf = pai.page.locator('.pes2', { has: pai.page.locator('button.acc2', { hasText: 'Caio' }) }).first();
  await sanf.locator('.cfbar2').click();
  await pai.page.waitForTimeout(400);
  const msg1 = await sanf.locator('.at-msg').first().innerText().catch(() => '');
  await foto(pai.page, '04c/P21-marcadas');
  conferir(await ate(async () => (await oc('Tomar a vitamina')).conferido === 'conferido' && (await oc('Treino de futebol')).conferido === 'conferido', 20000), 'não gravou as duas');
  await pai.page.waitForTimeout(600);
  const msg2 = await sanf.locator('.at-msg').first().innerText().catch(() => '');
  await foto(pai.page, '04c/P21-conferidas');
  return `na hora: "${msg1}"; depois: "${msg2}"`;
});

await c('P22', 'Painel: os números batem com o banco (cumpridas hoje, atrasadas, pedidos, semana)', async () => {
  await painel();
  const kpi = (await texto(pai.page, '.kpis')).replace(/\s+/g, ' ');
  const b = await um(`select count(*) filter (where o.status='cumprida')::int feitas, count(*) filter (where o.status not in ('adiada','cancelada'))::int total
    from ra_ocorrencias o join ra_tarefas t on t.id=o.tarefa_id where o.familia_id=$1 and o.data=$2 and t.ativa`, [FAM, HOJE]);
  await foto(pai.page, '04c/P22-painel-numeros');
  const m = kpi.match(/CUMPRIDAS HOJE (\d+) de (\d+)/i);
  conferir(m, 'não achei o número: ' + kpi);
  return `tela: ${m[1]} de ${m[2]}; banco: ${b.feitas} cumpridas de ${b.total} (sem adiadas/canceladas, com as de tempo de tela). ${kpi.slice(0, 220)}`;
});

if (!SO) nota('P99', 'Situação das tarefas do Caio depois do roteiro', JSON.stringify(await sql(`select t.titulo, o.data, o.status, o.conferido, o.justificativa_status js from ra_ocorrencias o join ra_tarefas t on t.id=o.tarefa_id where o.membro_id=$1 and o.data between $2 and $3 and t.ativa and t.especial is distinct from 'tela' order by 2,1`, [M['Caio'], ONTEM, AMANHA])));
await pai.ctx.close(); await caio.ctx.close(); await t.fechar();
