// @arquivo  e2e-05a-avisos.mjs: roteiro 05a: avisos, parte A: sininho, lista, preferências, resumo do dia e lembretes.
// @tipo     teste
// @usa      h/lib/t.mjs e o ambiente local (montar-ambiente.sh)
// @usado-por h/r.sh, h/bateria.sh e h/cadeia.sh
// Avisos, parte A: sininho, lista de notificações, pedido respondido pela lista, preferências em "Meu perfil",
// resumo do dia e lembretes automáticos. Responsáveis (Pai, Mãe) e Acompanhados (Lia criança, Caio adolescente, Vovó).
import * as t from './lib/t.mjs';
const { APP, W, caso, nota, conferir, igual, sql, um, foto, texto, novaTarefa, hojeBR, maisDias } = t;
t.definirSuite('05a-avisos');

const FAM = (await um(`select id from ra_familias where nome='Família Teste Colmeia'`)).id;
const M = Object.fromEntries((await sql(`select nome, id from ra_membros where familia_id=$1`, [FAM])).map((r) => [r.nome, r.id]));
const HOJE = hojeBR(), AMANHA = maisDias(HOJE, 1);
const oc = (titulo, data = HOJE) => um(`select o.*, to_char(o.hora_inicio,'HH24:MI') hi, t.titulo from ra_ocorrencias o join ra_tarefas t on t.id=o.tarefa_id where o.familia_id=$1 and t.titulo=$2 and o.data=$3 and t.ativa order by t.criado_em desc limit 1`, [FAM, titulo, data]);
const avisos = async (nome, desde) => (await sql(`select titulo, link from ra_notificacoes where para_membro=$1 and criado_em > $2 order by criado_em`, [M[nome], desde])).map((r) => `${r.titulo} -> ${r.link}`);
const agoraBanco = async () => (await um(`select now() n`)).n;
const ate = async (fn, ms = 15000) => { const fim = Date.now() + ms; let v; while (Date.now() < fim) { v = await fn(); if (v) return v; await new Promise((r) => setTimeout(r, 400)); } return v; };
const maisMin = (n) => new Date(Date.now() + n * 60000).toLocaleTimeString('en-GB', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' });
const naoLidas = async (nome) => (await um(`select count(*) n from ra_notificacoes where para_membro=$1 and not lida`, [M[nome]])).n;
const notifDe = async (nome) => (await um(`select notif from ra_membros where id=$1`, [M[nome]])).notif || {};
const sino = (page) => page.evaluate(() => { const a = document.querySelector('a.icone-btn.sino'); return { rotulo: a?.getAttribute('aria-label') || null, selo: a?.querySelector('.selo')?.textContent || null }; });
const FOTO_HOJE = `${W}/run/foto-hoje.jpg`;
try { t.tocar(FOTO_HOJE); } catch {}   // a foto foi criada pelo roteiro 04b: a data dela passa a ser a hora de teste de agora

const pai = await t.abrirComo('pai');
const mae = await t.abrirComo('mae');
const lia = await t.abrirComo('lia');
const caio = await t.abrirComo('caio');
const vovo = await t.abrirComo('vovo');
const SO = process.env.SO ? process.env.SO.split(',') : null;
let telaAtual = pai.page;
const c = async (id, titulo, fn) => { if (SO && !SO.includes(id)) return true; const ok = await caso(id, titulo, fn); if (!ok) await foto(telaAtual, `05a/falha-${id}`, { inteira: false }).catch(() => {}); return ok; };
const cartao = (page, titulo) => page.locator('.tarefa', { has: page.locator('.tt', { hasText: titulo }) }).first();
const ir = async (ctx, caminho) => { await ctx.page.goto(`${APP}${caminho}`); await ctx.page.waitForLoadState('networkidle').catch(() => {}); };
// A criança conclui pela tela "Hoje" (com foto, se pedir).
async function liaConclui(titulo, comFoto = false) {
  await ir(lia, '/hoje');
  const k = cartao(lia.page, titulo);
  await k.locator('button.circulo').click();
  if (comFoto) {
    await k.locator('.painel-acao input[type=file]').nth(1).setInputFiles(FOTO_HOJE);
    await k.locator('.painel-acao img[alt="Prévia da foto"]').waitFor({ timeout: 20000 });
    await k.locator('button:has-text("Concluir com esta foto")').click();
  }
  const ok = await ate(async () => (await oc(titulo)).status === 'cumprida', 20000);
  conferir(ok, `"${titulo}" não ficou concluída no banco`);
  await lia.page.waitForTimeout(700);
}
let t0, HORA_COMUM, T_COMUM;

// ───────── preparação ─────────
await c('N00', 'Preparação: o Pai cria as tarefas deste roteiro e alguns avisos antigos ficam com data de ontem e da semana passada', async () => {
  for (const tt of ['Pentear o cabelo', 'Beber água', 'Dar bom dia', 'Calçar o tênis']) await novaTarefa(pai.page, { titulo: tt, para: 'Lia', repetir: 'Uma vez' });
  await novaTarefa(pai.page, { titulo: 'Guardar os brinquedos', para: 'Lia', repetir: 'Uma vez', foto: true });
  await novaTarefa(pai.page, { titulo: 'Passear com o cachorro', para: 'Caio', repetir: 'Uma vez', adiar: true });
  HORA_COMUM = maisMin(3);
  await novaTarefa(pai.page, { titulo: 'Tomar água', para: 'Caio', repetir: 'Uma vez', hora: HORA_COMUM });
  T_COMUM = await agoraBanco();
  const ids = (await sql(`select id from ra_notificacoes where para_membro=$1 order by criado_em limit 6`, [M['Pai Teste']])).map((r) => r.id);
  await sql(`update ra_notificacoes set criado_em = criado_em - interval '6 days' where id = any($1)`, [ids.slice(0, 3)]);
  await sql(`update ra_notificacoes set criado_em = criado_em - interval '1 day' where id = any($1)`, [ids.slice(3, 6)]);
  await sql(`delete from ra_push_inscricoes`);
  return `tarefa comum "Tomar água" marcada para ${HORA_COMUM} (conferida no fim: avisa na hora?)`;
});

// ───────── sininho e lista (Responsável) ─────────
await c('N01', 'Sininho do Responsável: o número no sino é igual ao de avisos não lidos', async () => {
  await ir(pai, '/painel');
  const s = await sino(pai.page); const n = await naoLidas('Pai Teste');
  await foto(pai.page, '05a/N01-sino', { inteira: false });
  igual(s.selo, n > 99 ? '99+' : String(n), 'número no sino');
  igual(s.rotulo, `Notificações, ${n} novas`, 'texto lido pelo leitor de tela');
  return `${n} não lidos; o sino mostra "${s.selo}"`;
});

await c('N02', 'Lista de avisos: separada em Hoje, Ontem e Antes, com a hora e a marca "nova"', async () => {
  await ir(pai, '/notificacoes');
  const d = await pai.page.evaluate(() => ({
    grupos: [...document.querySelectorAll('.not-grupo')].map((g) => ({ titulo: g.querySelector('.grupo-titulo')?.textContent, itens: g.querySelectorAll('.not-item').length, horas: [...g.querySelectorAll('.not-item small')].slice(0, 3).map((s) => s.textContent) })),
    total: document.querySelectorAll('.not-item').length, novas: document.querySelectorAll('.not-item.nova').length,
    botao: [...document.querySelectorAll('.cab button')].map((b) => b.textContent.trim()),
    maiorLinha: Math.max(...[...document.querySelectorAll('.not-item b')].map((b) => b.getBoundingClientRect().right)),
  }));
  await foto(pai.page, '05a/N02-lista-pai');
  const b = await um(`select count(*) tot, count(*) filter (where not lida) nl from (select lida from ra_notificacoes where para_membro=$1 order by criado_em desc limit 60) x`, [M['Pai Teste']]);
  igual(d.total, b.tot, 'quantidade de avisos na lista'); igual(d.novas, b.nl, 'quantos aparecem como novos');
  igual(d.grupos.map((g) => g.titulo), ['Hoje', 'Ontem', 'Antes'], 'grupos');
  conferir(d.grupos[0].horas.every((h) => /^\d{2}:\d{2}( · nova)?$/.test(h)), 'hora de hoje fora do padrão: ' + d.grupos[0].horas.join(' | '));
  conferir(d.grupos[2].horas.every((h) => /^\d{2}\/\d{2},? \d{2}:\d{2}/.test(h)), 'data antiga fora do padrão: ' + d.grupos[2].horas.join(' | '));
  conferir(d.botao.includes('Marcar todas como lidas'), 'sem o botão "Marcar todas como lidas"');
  const e = await t.estouro(pai.page); conferir(e.sobra <= 1 && d.maiorLinha <= 390, `texto passou da largura da tela (${e.sobra}px; linha até ${Math.round(d.maiorLinha)}px)`);
  return `${d.total} avisos (${d.novas} novos): ${d.grupos.map((g) => `${g.titulo} ${g.itens}`).join(', ')}; exemplos de hora: "${d.grupos[0].horas[0]}", "${d.grupos[2].horas[0]}"`;
});

await c('N03', 'Tocar num aviso: abre o assunto (Painel) e só aquele aviso deixa de ser novo', async () => {
  const antes = await naoLidas('Pai Teste');
  const item = pai.page.locator('.not-item.nova a', { hasText: 'concluiu:' }).first();
  const id = new URL(await item.getAttribute('href'), APP).searchParams.get('id');
  const tit = await item.locator('b').innerText();
  await item.click();
  await pai.page.waitForURL((u) => u.pathname === '/painel', { timeout: 15000 });
  await pai.page.waitForLoadState('networkidle').catch(() => {});
  const n = await um(`select lida, link from ra_notificacoes where id=$1`, [id]);
  conferir(n.lida === true, 'o aviso continuou como novo no banco');
  igual(await naoLidas('Pai Teste'), antes - 1, 'não lidos depois de abrir um');
  const s = await sino(pai.page);
  igual(s.selo, String(antes - 1), 'número no sino depois de abrir um aviso');
  return `"${tit}" levou para ${n.link}; sino foi de ${antes} para ${s.selo}`;
});

// ───────── pedido que chega pelo aviso ─────────
telaAtual = caio.page;
let ADI;
await c('N04', 'Caio pede para adiar "Passear com o cachorro": o aviso chega para o Pai e para a Mãe', async () => {
  t0 = await agoraBanco();
  await ir(caio, '/hoje');
  const k = cartao(caio.page, 'Passear com o cachorro');
  await k.locator('button.abre').click();
  await k.locator('.det .acoes button:has-text("Adiar")').first().click();
  await k.locator('.painel-acao').waitFor();
  await k.locator('.painel-acao [role=radio]:has-text("Amanhã")').first().click();
  await k.locator('.painel-acao .motivos [role=radio]:has-text("Outro")').click();
  await k.locator('.painel-acao textarea').fill('Está chovendo muito agora.');
  await k.locator('.painel-acao button:has-text("Pedir para adiar")').click();
  conferir(await ate(async () => (await oc('Passear com o cachorro')).status === 'adiamento_pedido'), 'o pedido não chegou ao banco');
  ADI = await um(`select id from ra_adiamentos where ocorrencia_id=$1 and status='pendente'`, [(await oc('Passear com o cachorro')).id]);
  const p = await avisos('Pai Teste', t0), m = await avisos('Mãe Teste', t0);
  conferir(p.includes('Caio pediu adiamento: Passear com o cachorro -> /painel'), 'Pai sem o aviso: ' + p.join(' | '));
  conferir(m.includes('Caio pediu adiamento: Passear com o cachorro -> /painel'), 'Mãe sem o aviso: ' + m.join(' | '));
  return `Pai: [${p.join(' | ')}]`;
});

telaAtual = pai.page;
await c('N05', 'Na lista do Pai o pedido já vem com "Aprovar" e "Agora não"; tocar no aviso abre o Painel no cartão do pedido, em destaque', async () => {
  await ir(pai, '/notificacoes');
  const item = pai.page.locator('.not-item', { hasText: 'Caio pediu adiamento: Passear com o cachorro' }).first();
  const bts = await item.locator('.not-resp .responder .acoes button').allInnerTexts();
  await foto(pai.page, '05a/N05-pedido-na-lista', { inteira: false });
  igual(bts, ['Aprovar', 'Agora não'], 'botões de resposta no aviso');
  const href = await item.locator('a').getAttribute('href');
  conferir(href.includes(`foco=a-${ADI.id}`), 'o aviso não aponta para o pedido: ' + href);
  await item.locator('a').click();
  await pai.page.waitForURL((u) => u.pathname === '/painel', { timeout: 15000 });
  await pai.page.waitForLoadState('networkidle').catch(() => {});
  await pai.page.waitForTimeout(900);
  const d = await pai.page.evaluate((id) => {
    const el = document.getElementById(id); if (!el) return { existe: false, hash: location.hash };
    const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
    return { existe: true, hash: location.hash, visivel: r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none', topo: Math.round(r.top), base: Math.round(r.bottom), altTela: innerHeight, sombra: cs.boxShadow,
      aba: document.querySelector('.tabs2 [role=tab][aria-selected=true]')?.textContent || null };
  }, `a-${ADI.id}`);
  await foto(pai.page, '05a/N05-painel-foco', { inteira: false });
  igual(d.hash, `#a-${ADI.id}`, 'endereço do Painel');
  conferir(d.existe && d.visivel, `o cartão do pedido não está na tela (${JSON.stringify(d)})`);
  conferir(d.topo >= 0 && d.topo < d.altTela - 80, `o cartão do pedido ficou fora da parte visível (topo ${d.topo}px numa tela de ${d.altTela}px)`);
  conferir(/rgb/.test(d.sombra) && d.sombra !== 'none', 'o cartão do pedido não ficou destacado');
  return `aba "${d.aba}", cartão a ${d.topo}px do topo, destaque ${d.sombra.slice(0, 40)}`;
});

await c('N06', 'O Pai aprova pelo próprio aviso: 5 s para desfazer, depois o pedido é aprovado e o Caio é avisado', async () => {
  t0 = await agoraBanco();
  await ir(pai, '/notificacoes');
  const item = pai.page.locator('.not-item', { hasText: 'Caio pediu adiamento: Passear com o cachorro' }).first();
  await item.locator('.not-resp .responder .acoes button:has-text("Aprovar")').click();
  const desf = await item.locator('.responder .desfazer').innerText();
  await foto(pai.page, '05a/N06-desfazer', { inteira: false });
  conferir(/Aprovado/.test(desf) && /Desfazer/.test(desf), 'sem a faixa "Aprovado. Desfazer": ' + desf);
  igual((await um(`select status from ra_adiamentos where id=$1`, [ADI.id])).status, 'pendente', 'durante os 5 s nada deve ir ao servidor: situação');
  conferir(await ate(async () => (await um(`select status from ra_adiamentos where id=$1`, [ADI.id])).status === 'aprovado', 12000), 'o pedido não foi aprovado no banco');
  await pai.page.waitForTimeout(1200);
  await ir(pai, '/notificacoes');
  const resta = await pai.page.locator('.not-item', { hasText: 'Caio pediu adiamento: Passear com o cachorro' }).first().locator('.not-resp').count();
  igual(resta, 0, 'botões de resposta no aviso depois de respondido');
  const cv = await avisos('Caio', t0);
  conferir(cv.includes('Adiamento aprovado: Passear com o cachorro -> /hoje'), 'Caio sem o aviso da resposta: ' + cv.join(' | '));
  igual((await oc('Passear com o cachorro', AMANHA))?.status, 'pendente', 'a tarefa deveria estar em amanhã');
  return `faixa "${desf.replace(/\s+/g, ' ')}"; Caio recebeu: ${cv.join(' | ')}`;
});

await c('N07', '"Marcar todas como lidas": zera o sino, tira a marca "nova" e o botão some', async () => {
  const antes = await naoLidas('Pai Teste');
  conferir(antes > 0, 'não havia aviso novo para o teste');
  await pai.page.locator('.cab button:has-text("Marcar todas como lidas")').click();
  conferir(await ate(async () => (await naoLidas('Pai Teste')) === 0), 'ainda há avisos não lidos no banco');
  await t.assentar(pai.page);
  const d = await pai.page.evaluate(() => ({ novas: document.querySelectorAll('.not-item.nova').length, botao: !!document.querySelector('.cab button'), txtNova: /· nova/.test(document.querySelector('main').textContent) }));
  const s = await sino(pai.page);
  await foto(pai.page, '05a/N07-todas-lidas', { inteira: false });
  igual([d.novas, d.botao, d.txtNova, s.selo], [0, false, false, null], 'tela depois de marcar todas (novas, botão, texto "nova", número no sino)');
  igual(s.rotulo, 'Notificações, 0 novas', 'texto do sino');
  return `${antes} avisos marcados como lidos`;
});

// ───────── Acompanhados ─────────
telaAtual = lia.page;
await c('N08', 'Lia (criança): sino com número, lista sem botões de resposta e o aviso "Nova tarefa" leva para Hoje', async () => {
  await ir(lia, '/hoje');
  const s = await sino(lia.page); const n = await naoLidas('Lia');
  igual(s.selo, n > 99 ? '99+' : String(n), 'número no sino da Lia');
  await lia.page.locator('a.icone-btn.sino').click();
  await lia.page.waitForURL((u) => u.pathname === '/notificacoes');
  await lia.page.locator('main .not-item').first().waitFor({ timeout: 15000 });
  await lia.page.waitForLoadState('networkidle').catch(() => {});
  await foto(lia.page, '05a/N08-lista-lia');
  const d = await lia.page.evaluate(() => ({ itens: document.querySelectorAll('.not-item').length, resp: document.querySelectorAll('.not-resp').length, tipos: [...new Set([...document.querySelectorAll('.not-item b')].map((b) => b.textContent.replace(/: .*$/, ': …')))], volta: document.querySelector('.cab a, .cab button')?.getAttribute('aria-label') || document.querySelector('.cab a')?.getAttribute('href') }));
  conferir(d.itens > 0, 'a lista da criança veio vazia');
  igual(d.resp, 0, 'botões de resposta na lista da criança');
  const e = await t.estouro(lia.page); conferir(e.sobra <= 1, `tela passou da largura: ${e.sobra}px`);
  const item = lia.page.locator('.not-item.nova a', { hasText: 'Nova tarefa:' }).first();
  await item.click();
  await lia.page.waitForURL((u) => u.pathname === '/hoje', { timeout: 15000 });
  igual(await naoLidas('Lia'), n - 1, 'não lidos da Lia depois de abrir um');
  return `${n} novos; tipos de aviso: ${d.tipos.join(' / ')}; voltar leva para ${d.volta}`;
});

telaAtual = caio.page;
await c('N09', 'Caio (adolescente): vê a resposta "Adiamento aprovado" e o toque leva para Hoje', async () => {
  await ir(caio, '/notificacoes');
  await foto(caio.page, '05a/N09-lista-caio');
  const item = caio.page.locator('.not-item.nova a', { hasText: 'Adiamento aprovado: Passear com o cachorro' }).first();
  conferir((await item.count()) === 1, 'aviso da resposta não aparece na lista do Caio');
  igual(await caio.page.locator('.not-resp').count(), 0, 'botões de resposta na lista do adolescente');
  await item.click();
  await caio.page.waitForURL((u) => u.pathname === '/hoje', { timeout: 15000 });
  return 'ok';
});

// ───────── preferências do Responsável (Meu perfil > Avisos) ─────────
telaAtual = pai.page;
const abrirAvisos = async () => { await ir(pai, '/perfil'); const det = pai.page.locator('details.av-tipos'); await det.waitFor(); if (!(await det.evaluate((d) => d.open))) await det.locator('summary').click(); };
const trocar = async (rotulo, ligar) => { await t.chave(pai.page, rotulo, ligar); await pai.page.waitForTimeout(250); };

await c('N10', 'Meu perfil > Avisos: o Pai desliga "Quando alguém concluir uma tarefa"; Lia conclui e só a Mãe é avisada', async () => {
  await abrirAvisos();
  const rot = await pai.page.evaluate(() => [...document.querySelectorAll('.av-gestor [role=switch]')].map((b) => `${b.getAttribute('aria-label')}=${b.getAttribute('aria-checked')}`));
  await foto(pai.page, '05a/N10-perfil-avisos');
  await trocar('Quando alguém concluir uma tarefa', false);
  conferir(await ate(async () => (await notifDe('Pai Teste')).concluida === 'nenhuma'), 'a escolha não foi gravada: ' + JSON.stringify(await notifDe('Pai Teste')));
  const salvo = await pai.page.locator('.av-gestor .salvo-msg').first().innerText();
  const semFotoTravada = await pai.page.locator('[role=switch][aria-label="Também quando concluir sem foto"]').isDisabled();
  t0 = await agoraBanco();
  await liaConclui('Pentear o cabelo');
  const p = await avisos('Pai Teste', t0), m = await avisos('Mãe Teste', t0), v = await avisos('Vovó Nena', t0);
  conferir(!p.some((x) => x.startsWith('Lia concluiu')), 'o Pai foi avisado mesmo com o aviso desligado: ' + p.join(' | '));
  conferir(m.includes('Lia concluiu: Pentear o cabelo -> /painel'), 'a Mãe deveria ser avisada: ' + m.join(' | '));
  return `chaves ao abrir: ${rot.length}; mensagem "${salvo}"; "sem foto" travada: ${semFotoTravada}; Mãe: [${m.join(' | ')}]; Vovó (pode conferir): [${v.join(' | ') || 'nada'}]`;
});

await c('N11', 'Opção "só com foto": concluir sem foto não avisa o Pai; concluir com foto avisa', async () => {
  await abrirAvisos();
  await trocar('Quando alguém concluir uma tarefa', true);
  await ate(async () => (await notifDe('Pai Teste')).concluida === 'todas');
  await trocar('Também quando concluir sem foto', false);
  conferir(await ate(async () => (await notifDe('Pai Teste')).concluida === 'com_foto'), 'a escolha não foi gravada: ' + JSON.stringify(await notifDe('Pai Teste')));
  await foto(pai.page, '05a/N11-so-com-foto', { inteira: false });
  t0 = await agoraBanco();
  await liaConclui('Beber água');
  const p1 = await avisos('Pai Teste', t0);
  conferir(!p1.some((x) => x.startsWith('Lia concluiu')), 'avisou o Pai de tarefa sem foto: ' + p1.join(' | '));
  await liaConclui('Guardar os brinquedos', true);
  const p2 = await avisos('Pai Teste', t0);
  conferir(p2.some((x) => x.startsWith('Lia concluiu: Guardar os brinquedos')), 'não avisou o Pai da tarefa com foto: ' + p2.join(' | '));
  return `sem foto: nada; com foto: ${p2.join(' | ')}`;
});

await c('N12', '"Avisar tudo" desligado: nenhum aviso para o Pai (a Mãe continua recebendo); ligado de novo, tudo volta', async () => {
  await abrirAvisos();
  const comUmDesligado = await pai.page.locator('[role=switch][aria-label="Avisar tudo"]').getAttribute('aria-checked');
  await pai.page.locator('[role=switch][aria-label="Avisar tudo"]').click();
  conferir(await ate(async () => (await notifDe('Pai Teste')).concluida === 'todas'), 'o primeiro toque em "Avisar tudo" deveria ligar todos: ' + JSON.stringify(await notifDe('Pai Teste')));
  await pai.page.waitForTimeout(400);
  await trocar('Avisar tudo', false);
  conferir(await ate(async () => { const n = await notifDe('Pai Teste'); return n.concluida === 'nenhuma' && n.adiamento === false && n.justificativa === false && n.tela === false && n.tarefa_filho === false && n.chegada === false; }), 'nem tudo foi desligado: ' + JSON.stringify(await notifDe('Pai Teste')));
  await foto(pai.page, '05a/N12-avisar-tudo-desligado', { inteira: false });
  t0 = await agoraBanco();
  telaAtual = caio.page;
  await ir(caio, '/hoje');
  await caio.page.locator('main a[href^="/tarefas/nova"]').first().click();
  await caio.page.waitForSelector('#titulo');
  await caio.page.fill('#titulo', 'Estudar para a prova');
  await t.escolherRepetir(caio.page, 'Uma vez');
  await caio.page.click('button:has-text("Salvar tarefa")');
  await caio.page.waitForURL((u) => !u.pathname.startsWith('/tarefas/nova'), { timeout: 20000 });
  await liaConclui(process.env.LIA_N12 || 'Dar bom dia');
  telaAtual = pai.page;
  const p = await avisos('Pai Teste', t0), m = await avisos('Mãe Teste', t0);
  igual(p, [], 'avisos do Pai com tudo desligado');
  conferir(m.includes('Caio criou a tarefa: Estudar para a prova -> /tarefas') && m.some((x) => x.startsWith('Lia concluiu: ')), 'a Mãe deveria receber os dois: ' + m.join(' | '));
  await trocar('Avisar tudo', true);
  conferir(await ate(async () => { const n = await notifDe('Pai Teste'); return n.concluida === 'todas' && n.adiamento === true && n.justificativa === true && n.tela === true && n.tarefa_filho === true && n.chegada === true; }), 'nem tudo voltou: ' + JSON.stringify(await notifDe('Pai Teste')));
  await ir(pai, '/perfil');
  const tudo = await pai.page.locator('[role=switch][aria-label="Avisar tudo"]').getAttribute('aria-checked');
  igual(tudo, 'true', 'chave "Avisar tudo" depois de recarregar a tela');
  return `com um aviso desligado a chave "Avisar tudo" aparece ${comUmDesligado === 'true' ? 'ligada' : 'desligada'}; Mãe: [${m.join(' | ')}]`;
});

await c('N13', 'Resumo do dia: escolhida a hora, chega um aviso só, com os números certos de cada pessoa e dos pedidos', async () => {
  const hora = maisMin(-1);
  await ir(pai, '/perfil');
  const antes = await pai.page.locator('#resumo-hora').innerText();
  t0 = await agoraBanco();
  await t.porHorario(pai.page, '#resumo-hora', hora);
  conferir(await ate(async () => (await notifDe('Pai Teste')).resumo_hora === hora), 'hora do resumo não gravada: ' + JSON.stringify(await notifDe('Pai Teste')));
  await foto(pai.page, '05a/N13-resumo-hora', { inteira: false });
  const veio = await ate(async () => (await avisos('Pai Teste', t0)).find((x) => x.startsWith('Hoje: ')), 30000);
  conferir(veio, 'o resumo do dia não chegou em 30 s');
  // confere os números com uma conta própria
  const esperado = await sql(`select m.nome, count(*) filter (where o.status='cumprida') f, count(*) tot from ra_ocorrencias o join ra_membros m on m.id=o.membro_id where o.familia_id=$1 and o.data=$2 and o.status not in ('adiada','cancelada') and m.ativo group by m.nome order by m.nome`, [FAM, HOJE]);
  const ped = (await um(`select (select count(*) from ra_adiamentos where familia_id=$1 and status='pendente') + (select count(*) from ra_ocorrencias where familia_id=$1 and justificativa_status='pendente') + (select count(*) from ra_tela_proposta where familia_id=$1 and status='pendente') n`, [FAM])).n;
  const txtEsperado = `Hoje: ${esperado.map((r) => `${r.nome} ${r.f} de ${r.tot}`).join(', ')}.${ped > 0 ? ` ${ped} ${ped === 1 ? 'pedido esperando.' : 'pedidos esperando.'}` : ''} -> /painel`;
  igual(veio, txtEsperado, 'texto do resumo');
  await new Promise((r) => setTimeout(r, 13000));
  igual((await avisos('Pai Teste', t0)).filter((x) => x.startsWith('Hoje: ')).length, 1, 'quantidade de resumos no mesmo dia');
  // desliga de novo
  await pai.page.click('#resumo-hora');
  await pai.page.locator('.folha[role=dialog] button', { hasText: 'Desativado' }).click();
  conferir(await ate(async () => ((await notifDe('Pai Teste')).resumo_hora || '') === ''), 'o resumo não desligou');
  return `antes "${antes}"; chegou: "${veio.replace(' -> /painel', '')}" (${veio.length - 10} letras)`;
});

await c('N13b', 'Os números do resumo do dia batem com o cartão "Cumpridas hoje" do Painel', async () => {
  const r = await um(`select count(*) filter (where o.status='cumprida') f, count(*) tot from ra_ocorrencias o join ra_membros m on m.id=o.membro_id where o.familia_id=$1 and o.data=$2 and o.status not in ('adiada','cancelada') and m.ativo`, [FAM, HOJE]);
  await ir(pai, '/painel');
  const kpi = (await texto(pai.page, '.kpis a.kpi.destaque')).replace(/\s+/g, ' ');
  const m = kpi.match(/(\d+) de (\d+)/);
  const esp = await sql(`select t.especial, o.status, count(*) n from ra_ocorrencias o join ra_tarefas t on t.id=o.tarefa_id where o.familia_id=$1 and o.data=$2 group by 1,2 order by 1,2`, [FAM, HOJE]);
  conferir(m && Number(m[1]) === r.f && Number(m[2]) === r.tot, `Painel mostra "${kpi}" e o resumo do dia somaria ${r.f} de ${r.tot} (tarefas de hoje por tipo/situação: ${esp.map((e) => `${e.especial || 'comum'}/${e.status}=${e.n}`).join(', ')})`);
  return `Painel "${kpi}" = resumo ${r.f} de ${r.tot}`;
});

// ───────── lembretes automáticos ─────────
// T26 (corrigido em 04/12, SQL 0045): o lembrete diz o tempo que falta DE VERDADE. A tarefa nasce faltando 20 min com lembrete de
// 30 min: o texto certo é "Daqui a 20 min" (antes dizia "Daqui a 30 min", o tempo configurado).
await c('N14', 'Tarefa Prioritária com lembrete de 30 min, criada faltando 20 min: o Caio recebe "Daqui a 20 min" uma única vez', async () => {
  const h = maisMin(20);
  t0 = await agoraBanco();
  await novaTarefa(pai.page, { titulo: 'Aula de natação', para: 'Caio', repetir: 'Uma vez', hora: h, prio: true, lembrete: '30 min' });
  const veio = await ate(async () => (await avisos('Caio', t0)).find((x) => x.startsWith('Daqui a')), 30000);
  conferir(veio, 'o lembrete não chegou em 30 s: ' + (await avisos('Caio', t0)).join(' | '));
  igual(veio, `Daqui a 20 min: Aula de natação (às ${h}) -> /hoje`, 'texto do lembrete (o tempo que falta de verdade)');
  await new Promise((r) => setTimeout(r, 12000));
  igual((await avisos('Caio', t0)).filter((x) => x.startsWith('Daqui a')).length, 1, 'quantidade de lembretes');
  conferir((await oc('Aula de natação')).lembrete_em, 'a tarefa não ficou marcada como lembrada');
  return `tarefa às ${h} (faltando 20 min) → "${veio.replace(' -> /hoje', '')}"`;
});

await c('N15', 'Lembrete de 1 h, criada faltando 1 h: texto "Daqui a 1 h" e nenhum aviso para os Responsáveis', async () => {
  const h = maisMin(60);
  t0 = await agoraBanco();
  await novaTarefa(pai.page, { titulo: 'Dentista', para: 'Caio', repetir: 'Uma vez', hora: h, prio: true, lembrete: '1 h' });
  const veio = await ate(async () => (await avisos('Caio', t0)).find((x) => x.startsWith('Daqui a')), 30000);
  conferir(veio, 'o lembrete não chegou em 30 s');
  igual(veio, `Daqui a 1 h: Dentista (às ${h}) -> /hoje`, 'texto do lembrete');
  const p = (await avisos('Pai Teste', t0)).filter((x) => /Daqui a/.test(x));
  igual(p, [], 'lembrete indo também para o Pai');
  return veio.replace(' -> /hoje', '');
});

await c('N16', 'Lembrete "Nenhum" numa Prioritária: não chega aviso de lembrete', async () => {
  const h = maisMin(10);
  t0 = await agoraBanco();
  await novaTarefa(pai.page, { titulo: 'Ligar para a tia', para: 'Caio', repetir: 'Uma vez', hora: h, prio: true, lembrete: 'Nenhum' });
  await new Promise((r) => setTimeout(r, 22000));
  const cv = await avisos('Caio', t0);
  igual(cv.filter((x) => /Daqui a/.test(x)), [], 'lembretes recebidos');
  return `Caio recebeu só: ${cv.join(' | ')}`;
});

if (!SO || SO.includes('N17')) {
  const falta = new Date(T_COMUM || 0).getTime() + 3 * 60000 + 25000 - Date.now();
  if (T_COMUM && falta > 0) await new Promise((r) => setTimeout(r, falta));
  const cv = T_COMUM ? (await avisos('Caio', T_COMUM)).filter((x) => /Tomar água/.test(x)) : (await sql(`select titulo from ra_notificacoes where para_membro=$1 and titulo ~ 'Tomar água'`, [M.Caio])).map((r) => r.titulo);
  nota('N17', 'Tarefa comum com horário: quando a hora chega, a pessoa NÃO recebe aviso (só a Prioritária com lembrete avisa)', `"Tomar água" marcada para ${HORA_COMUM || '20:27'}: a hora passou e os únicos avisos foram: ${cv.join(' | ') || 'nenhum (o aviso "Nova tarefa" veio antes do relógio do teste)'}`);
}

await c('N18', 'Sino com 1 aviso novo: o texto lido em voz alta fica no singular', async () => {
  await sql(`update ra_notificacoes set lida=true where para_membro=$1`, [M['Vovó Nena']]);
  await sql(`update ra_notificacoes set lida=false where id=(select id from ra_notificacoes where para_membro=$1 order by criado_em desc limit 1)`, [M['Vovó Nena']]);
  telaAtual = vovo.page;
  await ir(vovo, '/hoje');
  const s = await sino(vovo.page);
  await foto(vovo.page, '05a/N18-sino-vovo', { inteira: false });
  igual(s.selo, '1', 'número no sino');
  conferir(!/ 1 novas/.test(s.rotulo), `o leitor de tela diz "${s.rotulo}"`);
  return s.rotulo;
});

nota('N99', 'Resumo 05a', `Pai ${await naoLidas('Pai Teste')} não lidos; Mãe ${await naoLidas('Mãe Teste')}; Lia ${await naoLidas('Lia')}; Caio ${await naoLidas('Caio')}`);
await t.fechar();
