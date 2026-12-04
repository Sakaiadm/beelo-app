// @arquivo  e2e-04b-tarefas-fazer.mjs: roteiro 04b: tarefas, parte B: concluir, desfazer, foto, conferir e refazer.
// @tipo     teste
// @usa      h/lib/t.mjs e o ambiente local (montar-ambiente.sh)
// @usado-por h/r.sh, h/bateria.sh e h/cadeia.sh
// Tarefas, parte B: fazer as tarefas. Lia (criança) conclui, desfaz, manda foto; Pai confere, pede para refazer.
// Três "celulares" abertos ao mesmo tempo: Pai, Mãe e Lia.
import fs from 'node:fs';
import { execSync } from 'node:child_process';
import * as t from './lib/t.mjs';
const { APP, W, caso, nota, conferir, igual, sql, um, foto, texto, novaTarefa, hojeBR, maisDias, assentar } = t;
t.definirSuite('04b-tarefas-fazer');

const FAM = (await um(`select id from ra_familias where nome='Família Teste Colmeia'`)).id;
const M = Object.fromEntries((await sql(`select nome, id from ra_membros where familia_id=$1`, [FAM])).map((r) => [r.nome, r.id]));
const HOJE = hojeBR(), AMANHA = maisDias(HOJE, 1);
const oc = (titulo, data = HOJE) => um(`select o.*, t.titulo from ra_ocorrencias o join ra_tarefas t on t.id=o.tarefa_id where o.familia_id=$1 and t.titulo=$2 and o.data=$3 and t.ativa order by t.criado_em desc limit 1`, [FAM, titulo, data]);
// avisos (sininho) recebidos por uma pessoa depois de um instante
const avisos = async (nome, desde) => (await sql(`select titulo, link from ra_notificacoes where para_membro=$1 and criado_em > $2 order by criado_em`, [M[nome], desde])).map((r) => `${r.titulo} -> ${r.link}`);
const agoraBanco = async () => (await um(`select now() n`)).n;

const pai = await t.abrir({ estado: t.estadoDe('pai'), etiqueta: 'pai' });
const lia = await t.abrir({ estado: t.estadoDe('lia'), etiqueta: 'lia' });
const SO = process.env.SO ? process.env.SO.split(',') : null;
let telaAtual = lia.page;
const c = async (id, titulo, fn) => { if (SO && !SO.includes(id)) return true; const ok = await caso(id, titulo, fn); if (!ok) await foto(telaAtual, `04b/falha-${id}`, { inteira: false }).catch(() => {}); return ok; };
const cartao = (page, titulo) => page.locator('.tarefa', { has: page.locator('.tt', { hasText: titulo }) }).first();

// fotos de teste: uma "de hoje" e uma com data de ontem
const FOTO_HOJE = `${W}/run/foto-hoje.jpg`, FOTO_ONTEM = `${W}/run/foto-ontem.jpg`;
{
  const p = await pai.ctx.newPage();
  await p.setContent('<body style="margin:0;background:#f5b82e;font:700 60px sans-serif;display:grid;place-items:center;height:100vh">mochila pronta</body>');
  await p.screenshot({ path: FOTO_HOJE, type: 'jpeg', quality: 80 }); await p.close();
  t.tocar(FOTO_HOJE);
  fs.copyFileSync(FOTO_HOJE, FOTO_ONTEM);
  execSync(`touch -d "yesterday 12:00" "${FOTO_ONTEM}"`);
}

// ───────── preparar: o Pai cria as tarefas deste roteiro (pela tela) ─────────
if (!SO || SO.includes('PREP')) {
  telaAtual = pai.page;
  await c('F00', 'Preparação: o Pai cria 3 tarefas de hoje para a Lia (simples, com foto e outra simples)', async () => {
    const antes = await agoraBanco();
    await novaTarefa(pai.page, { titulo: 'Escovar os dentes', para: 'Lia', repetir: 'Uma vez', cat: 'Cuidado' });
    await novaTarefa(pai.page, { titulo: 'Arrumar a mochila', para: 'Lia', repetir: 'Uma vez', foto: true, cat: 'Estudo' });
    await novaTarefa(pai.page, { titulo: 'Dar comida ao gato', para: 'Lia', repetir: 'Diariamente', cat: 'Pet' });
    const av = await avisos('Lia', antes);
    igual(av.length, 3, 'avisos de tarefa nova para a Lia');
    return av.join(' | ');
  });
}

// ───────── Lia conclui ─────────
telaAtual = lia.page;
await c('F01', 'Lia abre "Hoje": vê as tarefas dela, em visão de criança (estrelas e bolinhas grandes)', async () => {
  await lia.page.goto(`${APP}/hoje`); await lia.page.waitForLoadState('networkidle');
  await foto(lia.page, '04b/F01-hoje-lia');
  const corpo = await texto(lia.page, 'main');
  for (const n of ['Escovar os dentes', 'Arrumar a mochila', 'Dar comida ao gato']) conferir(corpo.includes(n), 'faltou ' + n);
  conferir(!corpo.includes('Guardar a bicicleta'), 'apareceu tarefa do Caio');
  const grande = await lia.page.locator('.tarefa .circulo.grande').count();
  conferir(grande > 0, 'bolinhas grandes do modo criança');
  const e = await t.estouro(lia.page); conferir(e.sobra <= 1, `tela passou da largura: ${e.sobra}px`);
  return `${await lia.page.locator('.tarefa').count()} tarefas na tela`;
});

let t0;
await c('F02', 'Lia toca na bolinha de "Escovar os dentes": a tarefa fica feita na hora', async () => {
  t0 = await agoraBanco();
  const k = cartao(lia.page, 'Escovar os dentes');
  const ini = Date.now();
  await k.locator('button.circulo').click();
  await lia.page.waitForFunction((tit) => [...document.querySelectorAll('.tarefa.feita .tt')].some((e) => e.textContent.includes(tit)), 'Escovar os dentes', { timeout: 15000 });
  const ms = Date.now() - ini;
  await lia.page.waitForTimeout(1500);
  await foto(lia.page, '04b/F02-concluida');
  const o = await oc('Escovar os dentes');
  igual(o.status, 'cumprida', 'situação no banco');
  const selo = await texto(lia.page, '.tarefa.feita .selo-st');
  const ocupado = await lia.page.locator('form[aria-busy=true]').count();
  igual(ocupado, 0, 'botão ainda girando');
  return `feita em ${ms} ms; selo "${selo}"`;
});

await c('F03', 'Pai e Mãe recebem o aviso "Lia concluiu: Escovar os dentes"', async () => {
  const p = await avisos('Pai Teste', t0), m = await avisos('Mãe Teste', t0);
  conferir(p.some((x) => x.startsWith('Lia concluiu: Escovar os dentes')), 'Pai sem aviso: ' + p.join(' | '));
  conferir(m.some((x) => x.startsWith('Lia concluiu: Escovar os dentes')), 'Mãe sem aviso: ' + m.join(' | '));
  return p.join(' | ');
});

await c('F04', 'Lia abre a tarefa feita e toca em "Desfazer": volta a ficar pendente', async () => {
  const k = cartao(lia.page, 'Escovar os dentes');
  await k.locator('button.abre').click();
  await foto(lia.page, '04b/F04-detalhes-feita', { inteira: false });
  const det = await texto(lia.page, '.tarefa .det');
  await k.locator('.acoes button:has-text("Desfazer")').click();
  await lia.page.waitForFunction((tit) => ![...document.querySelectorAll('.tarefa.feita .tt')].some((e) => e.textContent.includes(tit)), 'Escovar os dentes', { timeout: 15000 });
  igual((await oc('Escovar os dentes')).status, 'pendente', 'situação no banco');
  return det.slice(0, 200);
});

await c('F05', 'Tarefa com foto: sem foto o botão "Concluir com esta foto" fica travado', async () => {
  const k = cartao(lia.page, 'Arrumar a mochila');
  await k.locator('button.circulo').click();
  await k.locator('.painel-acao').waitFor();
  await foto(lia.page, '04b/F05-painel-foto', { inteira: false });
  const travado = await k.locator('button:has-text("Concluir com esta foto")').isDisabled();
  const dica = await texto(lia.page, '.tarefa .painel-acao');
  conferir(travado, 'botão deveria estar travado sem foto');
  return dica.slice(0, 160);
});

await c('F06', 'Foto com data de ontem é recusada com aviso claro', async () => {
  const k = cartao(lia.page, 'Arrumar a mochila');
  await k.locator('.painel-acao input[type=file]').nth(1).setInputFiles(FOTO_ONTEM);
  await lia.page.waitForFunction(() => /Essa foto é de/.test(document.querySelector('.tarefa .painel-acao')?.innerText || ''), null, { timeout: 10000 });
  const msg = (await texto(lia.page, '.tarefa .painel-acao')).match(/Essa foto é de[^.]*\.[^.]*\./)?.[0];
  conferir(await k.locator('button:has-text("Concluir com esta foto")').isDisabled(), 'botão deveria continuar travado');
  await foto(lia.page, '04b/F06-foto-ontem', { inteira: false });
  return msg;
});

await c('F07', 'Foto de hoje: envia, mostra a prévia e libera "Concluir com esta foto"; a tarefa conclui com a foto', async () => {
  t0 = await agoraBanco();
  const k = cartao(lia.page, 'Arrumar a mochila');
  await k.locator('.painel-acao input[type=file]').nth(1).setInputFiles(FOTO_HOJE);
  await k.locator('.painel-acao img[alt="Prévia da foto"]').waitFor({ timeout: 20000 });
  await foto(lia.page, '04b/F07-previa', { inteira: false });
  const bt = k.locator('button:has-text("Concluir com esta foto")');
  conferir(!(await bt.isDisabled()), 'botão deveria liberar com a foto');
  await bt.click();
  await lia.page.waitForFunction((tit) => [...document.querySelectorAll('.tarefa.feita .tt')].some((e) => e.textContent.includes(tit)), 'Arrumar a mochila', { timeout: 20000 });
  await lia.page.waitForTimeout(1200);
  await foto(lia.page, '04b/F07-concluida-foto');
  const o = await oc('Arrumar a mochila');
  igual(o.status, 'cumprida', 'situação');
  conferir(o.foto_path && o.foto_path.startsWith(`${FAM}/${M['Lia']}/`), 'caminho da foto: ' + o.foto_path);
  conferir(!!o.foto_tirada_em, 'hora da foto não gravada');
  const p = await avisos('Pai Teste', t0);
  conferir(p.some((x) => x.includes('Lia concluiu: Arrumar a mochila (com foto)')), 'aviso com foto: ' + p.join(' | '));
  return `foto em ${o.foto_path.split('/').pop()}; aviso ao Pai: ${p.join(' | ')}`;
});

// ───────── Pai confere ─────────
telaAtual = pai.page;
await c('F10', 'Pai tenta marcar a tarefa da Lia: o app explica que quem marca é ela', async () => {
  await pai.page.goto(`${APP}/agenda?v=dia&d=${HOJE}&m=${M['Lia']}`); await pai.page.waitForLoadState('networkidle');
  const k = cartao(pai.page, 'Dar comida ao gato');
  await k.locator('button.circulo').click();
  const av = await texto(pai.page, '.tarefa .aviso.info');
  igual((await oc('Dar comida ao gato')).status, 'pendente', 'situação');
  await foto(pai.page, '04b/F10-quem-marca');
  return av;
});

await c('F11', 'Pai vê a foto da Lia na Agenda e as opções "Conferido" e "Refazer"', async () => {
  const k = cartao(pai.page, 'Arrumar a mochila');
  conferir((await k.locator('img.foto-mini').count()) === 1, 'miniatura da foto');
  const carregou = await k.locator('img.foto-mini').evaluate((i) => i.complete && i.naturalWidth > 0);
  conferir(carregou, 'a miniatura da foto não carregou');
  const selo = await texto(pai.page, '.tarefa.feita .selo-st');
  const botoes = await k.locator('.responder .acoes button').allInnerTexts();
  igual(botoes, ['Conferido', 'Refazer'], 'botões');
  await k.locator('button.abre').click();
  await pai.page.waitForTimeout(300);
  await foto(pai.page, '04b/F11-pai-ve-foto');
  const det = await texto(pai.page, '.tarefa .det');
  return `selo "${selo}"; detalhes: ${det.slice(0, 160)}`;
});

await c('F12', 'Pai toca em "Refazer": dá 5 segundos para desfazer, depois avisa a Lia e a tarefa volta a pendente', async () => {
  t0 = await agoraBanco();
  const k = cartao(pai.page, 'Arrumar a mochila');
  await k.locator('.responder button:has-text("Refazer")').click();
  const faixa = await texto(pai.page, '.responder .desfazer');
  // desfazer dentro dos 5 segundos: nada é enviado
  await k.locator('.responder .desfazer button:has-text("Desfazer")').click();
  await pai.page.waitForTimeout(6000);
  igual((await oc('Arrumar a mochila')).conferido, null, 'depois de desfazer, nada gravado');
  // agora de verdade
  await k.locator('.responder button:has-text("Refazer")').click();
  await pai.page.waitForFunction(async () => true);
  for (let i = 0; i < 30; i++) { if ((await oc('Arrumar a mochila')).conferido === 'refazer') break; await pai.page.waitForTimeout(500); }
  const o = await oc('Arrumar a mochila');
  igual([o.conferido, o.status], ['refazer', 'pendente'], 'banco');
  const l = await avisos('Lia', t0);
  conferir(l.some((x) => x.startsWith('Refazer: Arrumar a mochila')), 'Lia sem aviso: ' + l.join(' | '));
  return `faixa: "${faixa}"; aviso à Lia: ${l.join(' | ')}`;
});

telaAtual = lia.page;
await c('F13', 'Lia vê que precisa refazer e conclui de novo com outra foto', async () => {
  await lia.page.goto(`${APP}/hoje`); await lia.page.waitForLoadState('networkidle');
  const k = cartao(lia.page, 'Arrumar a mochila');
  await k.locator('button.abre').click();
  const det = await texto(lia.page, '.tarefa .det');
  await foto(lia.page, '04b/F13-refazer-lia');
  conferir(/refazer/i.test(det), 'a Lia não vê que é para refazer: ' + det.slice(0, 200));
  await k.locator('button.circulo').click();
  await k.locator('.painel-acao input[type=file]').nth(1).setInputFiles(FOTO_HOJE);
  await k.locator('.painel-acao img[alt="Prévia da foto"]').waitFor({ timeout: 20000 });
  await k.locator('button:has-text("Concluir com esta foto")').click();
  await lia.page.waitForFunction((tit) => [...document.querySelectorAll('.tarefa.feita .tt')].some((e) => e.textContent.includes(tit)), 'Arrumar a mochila', { timeout: 20000 });
  const o = await oc('Arrumar a mochila');
  igual([o.status, o.conferido], ['cumprida', null], 'banco');
  return det.slice(0, 200);
});

telaAtual = pai.page;
await c('F14', 'Pai toca em "Conferido": a tarefa fica conferida e a Lia não pode mais desfazer', async () => {
  await pai.page.goto(`${APP}/agenda?v=dia&d=${HOJE}&m=${M['Lia']}`); await pai.page.waitForLoadState('networkidle');
  const k = cartao(pai.page, 'Arrumar a mochila');
  await k.locator('.responder button:has-text("Conferido")').click();
  for (let i = 0; i < 30; i++) { if ((await oc('Arrumar a mochila')).conferido === 'conferido') break; await pai.page.waitForTimeout(500); }
  igual((await oc('Arrumar a mochila')).conferido, 'conferido', 'banco');
  await pai.page.waitForTimeout(800);
  await foto(pai.page, '04b/F14-conferido-pai');
  telaAtual = lia.page;
  await lia.page.goto(`${APP}/hoje`); await lia.page.waitForLoadState('networkidle');
  const kl = cartao(lia.page, 'Arrumar a mochila');
  const selo = await texto(kl, '.selo-st').catch(async () => (await kl.locator('.selo-st').first().innerText()));
  await kl.locator('button.abre').click();
  await lia.page.waitForTimeout(300);
  const temDesfazer = await kl.locator('button:has-text("Desfazer")').count();
  await foto(lia.page, '04b/F14-conferido-lia');
  igual(temDesfazer, 0, 'botão Desfazer depois de conferido');
  return `Lia vê o selo "${selo}"`;
});

telaAtual = lia.page;
await c('F15', 'Lia toca numa tarefa de amanhã na Agenda: o app explica que só marca no próprio dia', async () => {
  await lia.page.goto(`${APP}/agenda?v=dia&d=${AMANHA}`); await lia.page.waitForLoadState('networkidle');
  const k = cartao(lia.page, 'Dar comida ao gato');
  await k.locator('button.circulo').click();
  const av = await texto(lia.page, '.tarefa .aviso.info');
  await foto(lia.page, '04b/F15-futura');
  igual((await oc('Dar comida ao gato', AMANHA)).status, 'pendente', 'situação');
  return av;
});

await c('F16', 'Lia sem internet: conclui mesmo assim, fica "Aguardando internet" e envia sozinho quando a conexão volta', async () => {
  await lia.page.goto(`${APP}/hoje`); await lia.page.waitForLoadState('networkidle');
  await lia.ctx.setOffline(true);
  const k = cartao(lia.page, 'Dar comida ao gato');
  await k.locator('button.circulo').click();
  await lia.page.waitForFunction(() => /Aguardando internet/.test(document.body.innerText), null, { timeout: 10000 });
  await foto(lia.page, '04b/F16-sem-internet');
  const corpo = await texto(lia.page, 'body');
  igual((await oc('Dar comida ao gato')).status, 'pendente', 'banco enquanto está sem internet');
  await lia.ctx.setOffline(false);
  let o; for (let i = 0; i < 40; i++) { o = await oc('Dar comida ao gato'); if (o.status === 'cumprida') break; await lia.page.waitForTimeout(500); }
  igual(o.status, 'cumprida', 'banco depois que a internet voltou');
  await lia.page.waitForTimeout(1500);
  await foto(lia.page, '04b/F16-internet-voltou');
  const faixa = corpo.match(/[^.]*sem internet[^.]*\./i)?.[0] || '';
  return `aviso na tela: "${faixa.trim()}"; enviado sozinho quando a internet voltou`;
});

await c('F17', 'D4: Lia (modo criança) tem "Adiar" na tarefa com "Pode adiar" ligado, e não tem em tarefa sem "Pode adiar"', async () => {
  await lia.page.goto(`${APP}/hoje`); await lia.page.waitForLoadState('networkidle');
  const k = cartao(lia.page, 'Ler 20 minutos');
  await k.locator('button.abre').click();
  await lia.page.waitForTimeout(300);
  const acoes = (await k.locator('.det .acoes button, .det .acoes a').allInnerTexts()).map((a) => a.trim());
  await foto(lia.page, '04b/F17-crianca-com-adiar');
  conferir(acoes.includes('Adiar') && acoes.includes('Adiar 1 dia'), 'com "Pode adiar" e "adiar 1 dia sem pedir" ligados, faltou botão: [' + acoes.join(', ') + ']');
  conferir(!acoes.includes('Horário'), 'horário definido pelo Pai (travado) não deveria ter o botão Horário: [' + acoes.join(', ') + ']');
  await k.locator('button.abre').click();
  // tarefa de hoje, pendente, sem "Pode adiar": a criança continua sem Adiar e sem Horário
  const sem = await um(`select t.titulo from ra_ocorrencias o join ra_tarefas t on t.id=o.tarefa_id where o.membro_id=$1 and o.data=$2 and o.status='pendente' and not t.permite_adiar and t.especial is null and t.ativa order by t.criado_em limit 1`, [M['Lia'], HOJE]);
  conferir(!!sem, 'não achei tarefa pendente da Lia sem "Pode adiar" para comparar');
  const k2 = cartao(lia.page, sem.titulo);
  await k2.locator('button.abre').click();
  await lia.page.waitForTimeout(300);
  const acoes2 = (await k2.locator('.det .acoes button, .det .acoes a').allInnerTexts()).map((a) => a.trim());
  conferir(!acoes2.includes('Adiar') && !acoes2.includes('Horário') && !acoes2.includes('Adiar 1 dia'), `"${sem.titulo}" (sem "Pode adiar") mostrou [${acoes2.join(', ')}]`);
  await k2.locator('button.abre').click();
  return `com "Pode adiar": [${acoes.join(', ')}]; sem ("${sem.titulo}"): [${acoes2.join(', ')}]`;
});

await c('F17b', 'D4: Lia (modo criança) usa "Horário" e "Adiar" numa tarefa com "Pode adiar" e sem horário fixo; o pedido chega ao Pai', async () => {
  telaAtual = pai.page;
  await novaTarefa(pai.page, { titulo: 'Guardar os brinquedos', para: 'Lia', repetir: 'Uma vez', adiar: true, cat: 'Casa' });
  telaAtual = lia.page;
  const t0 = await agoraBanco();
  await lia.page.goto(`${APP}/hoje`); await lia.page.waitForLoadState('networkidle');
  const k = cartao(lia.page, 'Guardar os brinquedos');
  await k.locator('button.abre').click();
  const acoes = (await k.locator('.det .acoes button, .det .acoes a').allInnerTexts()).map((a) => a.trim());
  conferir(acoes.includes('Adiar') && acoes.includes('Horário'), 'faltou Adiar ou Horário: [' + acoes.join(', ') + ']');
  // Horário: a criança escolhe 18:30 e salva
  await k.locator('.det .acoes button:has-text("Horário")').click();
  await k.locator('.painel-acao').waitFor();
  await t.porHorario(lia.page, `#i-${(await oc('Guardar os brinquedos')).id}`, '18:30');
  await foto(lia.page, '04b/F17b-crianca-horario', { inteira: false });
  await k.locator('.painel-acao button:has-text("Salvar horário")').click();
  await lia.page.waitForFunction(() => /Horário salvo/.test(document.body.innerText), null, { timeout: 15000 });
  igual(String((await oc('Guardar os brinquedos')).hora_inicio).slice(0, 5), '18:30', 'horário gravado');
  // Adiar: pede para amanhã com um motivo
  await lia.page.goto(`${APP}/hoje`); await lia.page.waitForLoadState('networkidle');
  const k2 = cartao(lia.page, 'Guardar os brinquedos');
  await k2.locator('button.abre').click();
  await k2.locator('.det .acoes button:has-text("Adiar")').first().click();
  await k2.locator('.painel-acao').waitFor();
  await k2.locator('.painel-acao [role=radio]:has-text("Amanhã")').first().click();
  await k2.locator('.painel-acao .motivos [role=radio]:has-text("Outro")').click();
  await k2.locator('.painel-acao textarea').fill('Ainda estou brincando, guardo amanhã.');
  await foto(lia.page, '04b/F17b-crianca-adiar', { inteira: false });
  await k2.locator('.painel-acao button:has-text("Pedir para adiar")').click();
  await lia.page.waitForFunction(() => /Pedido enviado/.test(document.body.innerText), null, { timeout: 15000 });
  const o = await oc('Guardar os brinquedos');
  igual(o.status, 'adiamento_pedido', 'situação no banco');
  const p = await avisos('Pai Teste', t0);
  conferir(p.some((x) => x.startsWith('Lia pediu adiamento: Guardar os brinquedos')), 'Pai sem aviso do pedido: ' + p.join(' | '));
  await foto(lia.page, '04b/F17b-crianca-pedido-enviado');
  // some da cópia local para não mexer nos próximos casos e roteiros (pedido pendente no Painel do Pai)
  await sql(`delete from ra_adiamentos where ocorrencia_id=$1`, [o.id]);
  await sql(`delete from ra_notificacoes where familia_id=$1 and titulo like '%Guardar os brinquedos%'`, [FAM]);
  await sql(`delete from ra_ocorrencias where tarefa_id=$1`, [o.tarefa_id]);
  await sql(`update ra_tarefas set ativa=false where id=$1`, [o.tarefa_id]);
  return `botões: [${acoes.join(', ')}]; horário 18:30 salvo; pedido de adiamento enviado e o Pai foi avisado`;
});

await c('F18', 'Lia toca em "+ Tarefa" em Hoje e cria uma tarefa para ela mesma; os Responsáveis são avisados', async () => {
  t0 = await agoraBanco();
  await lia.page.goto(`${APP}/hoje`); await lia.page.waitForLoadState('networkidle');
  await lia.page.locator('main a[href^="/tarefas/nova"]').first().click();
  await lia.page.waitForSelector('#titulo');
  await foto(lia.page, '04b/F18-form-crianca');
  const campos = await lia.page.evaluate(() => ({ paraQuem: !!document.querySelector('#responsavel'), tipo: [...document.querySelectorAll('[role=radiogroup][aria-label=Tipo] button, [role=radiogroup][aria-label=Tipo] a')].map((b) => b.innerText), chaves: [...document.querySelectorAll('.chaves-form input[type=checkbox]')].map((i) => i.name) }));
  await lia.page.fill('#titulo', 'Desenhar para a vovó');
  await t.escolherRepetir(lia.page, 'Uma vez');
  await lia.page.click('button:has-text("Salvar tarefa")');
  await lia.page.waitForURL((u) => !u.pathname.startsWith('/tarefas/nova'), { timeout: 20000 });
  const x = await um(`select t.*, m.nome de from ra_tarefas t join ra_membros m on m.id=t.responsavel_id where t.familia_id=$1 and t.titulo='Desenhar para a vovó'`, [FAM]);
  igual([x.de, x.criada_por === M['Lia'], x.permite_adiar], ['Lia', true, true], 'gravado');
  const p = await avisos('Pai Teste', t0);
  conferir(p.some((s) => s.startsWith('Lia criou a tarefa: Desenhar para a vovó')), 'Pai sem aviso: ' + p.join(' | '));
  return `formulário da criança: para quem=${campos.paraQuem}, tipo=[${campos.tipo.join('/')}], chaves=[${campos.chaves.join(',')}]; aviso: ${p.join(' | ')}`;
});

// ───────── Pai: tarefa própria ─────────
telaAtual = pai.page;
await c('F20', 'Pai conclui a própria tarefa ("Pagar a conta de luz") pela Agenda', async () => {
  t0 = await agoraBanco();
  await pai.page.goto(`${APP}/agenda?v=dia&d=${HOJE}&m=${M['Pai Teste']}`); await pai.page.waitForLoadState('networkidle');
  const k = cartao(pai.page, 'Pagar a conta de luz');
  await k.locator('button.circulo').click();
  await pai.page.waitForFunction((tit) => [...document.querySelectorAll('.tarefa.feita .tt')].some((e) => e.textContent.includes(tit)), 'Pagar a conta de luz', { timeout: 15000 });
  igual((await oc('Pagar a conta de luz')).status, 'cumprida', 'banco');
  await pai.page.waitForTimeout(1200);
  await foto(pai.page, '04b/F20-pai-concluiu');
  return 'concluída';
});
await c('F21', 'T13: Pai marcou a própria tarefa por engano: tem "Desfazer", que volta a tarefa para pendente; depois ele conclui de novo', async () => {
  const k = cartao(pai.page, 'Pagar a conta de luz');
  await k.locator('button.abre').click();
  await pai.page.waitForTimeout(300);
  const acoes = (await k.locator('.det .acoes button, .det .acoes a').allInnerTexts()).map((a) => a.trim());
  await foto(pai.page, '04b/F21-pai-desfazer');
  conferir(acoes.includes('Desfazer'), `na tarefa feita do próprio Responsável só aparece [${acoes.join(', ')}]: não há "Desfazer"`);
  await k.locator('.det .acoes button:has-text("Desfazer")').click();
  await pai.page.waitForFunction((tit) => ![...document.querySelectorAll('.tarefa.feita .tt')].some((e) => e.textContent.includes(tit)), 'Pagar a conta de luz', { timeout: 15000 });
  igual((await oc('Pagar a conta de luz')).status, 'pendente', 'banco depois de desfazer');
  // conclui de novo, para o resto do roteiro seguir como antes
  await pai.page.waitForTimeout(800);
  await cartao(pai.page, 'Pagar a conta de luz').locator('button.circulo').click();
  await pai.page.waitForFunction((tit) => [...document.querySelectorAll('.tarefa.feita .tt')].some((e) => e.textContent.includes(tit)), 'Pagar a conta de luz', { timeout: 15000 });
  igual((await oc('Pagar a conta de luz')).status, 'cumprida', 'banco depois de concluir de novo');
  return acoes.join(', ');
});
await c('F21b', 'T13: na tarefa da Lia já conferida, e na tarefa de outra pessoa, o Pai continua sem "Desfazer"', async () => {
  await pai.page.goto(`${APP}/agenda?v=dia&d=${HOJE}&m=${M['Lia']}`); await pai.page.waitForLoadState('networkidle');
  const feitas = await pai.page.locator('.tarefa.feita').count();
  conferir(feitas > 0, 'a Lia não tem tarefa feita para comparar');
  let vistos = [];
  for (let i = 0; i < feitas; i++) {
    const k = pai.page.locator('.tarefa.feita').nth(i);
    await k.locator('button.abre').click(); await pai.page.waitForTimeout(250);
    const acoes = (await k.locator('.det .acoes button, .det .acoes a').allInnerTexts()).map((a) => a.trim());
    vistos.push(`[${acoes.join(', ')}]`);
    conferir(!acoes.includes('Desfazer'), 'o Pai ganhou "Desfazer" na tarefa da Lia: ' + acoes.join(', '));
    await k.locator('button.abre').click();
  }
  return `tarefas feitas da Lia vistas pelo Pai: ${vistos.join(' ')}`;
});
await c('F22', 'Pai não deveria receber aviso da própria ação ("Pai Teste concluiu: ...")', async () => {
  const p = await avisos('Pai Teste', t0), m = await avisos('Mãe Teste', t0);
  conferir(!p.some((x) => x.startsWith('Pai Teste concluiu')), `o Pai recebeu aviso da própria ação: ${p.join(' | ')}`);
  return `Mãe recebeu: ${m.join(' | ')}`;
});

if (!SO) nota('F99', 'Situação das tarefas de hoje depois do roteiro', JSON.stringify(await sql(`select m.nome, t.titulo, o.status, o.conferido, o.foto_path is not null foto from ra_ocorrencias o join ra_tarefas t on t.id=o.tarefa_id join ra_membros m on m.id=o.membro_id where o.familia_id=$1 and o.data=$2 and t.ativa and t.especial is distinct from 'tela' order by 1,2`, [FAM, HOJE])));
await pai.ctx.close(); await lia.ctx.close(); await t.fechar();
