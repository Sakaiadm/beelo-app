// @arquivo  e2e-08-visual.mjs: roteiro 08: passada visual: contraste, sobra de largura, toque, letras e nomes (só leitura).
// @tipo     teste
// @usa      h/lib/t.mjs e o ambiente local (montar-ambiente.sh)
// @usado-por h/r.sh, h/bateria.sh e h/cadeia.sh
// Passada visual: abre cada tela, por perfil, no claro e no escuro, e mede contraste (WCAG AA), sobra de largura,
// alvos de toque pequenos, letras pequenas, nomes de botões/links e erros de console. Só leitura (não clica em nada que grave).
// uso: TEMA=claro|escuro AP=celular|pequeno|pc PERFIS=pai,lia node e2e-08-visual.mjs
import fs from 'node:fs';
import * as t from './lib/t.mjs';
const { APP, sql, um, hojeBR } = t;
const TEMA = process.env.TEMA || 'claro', AP = process.env.AP || 'celular';
t.definirSuite(`08-visual-${TEMA}-${AP}`);
const aparelho = AP === 'pequeno' ? t.PEQUENO : AP === 'pc' ? t.PC : t.CELULAR;
const SAIDA = `${t.OUT}/visual.jsonl`;
const AXE = fs.readFileSync(`${t.H}/node_modules/axe-core/axe.min.js`, 'utf8');

const FAM = (await um(`select id from ra_familias where nome='Família Teste Colmeia'`)).id;
const M = Object.fromEntries((await sql(`select nome, id from ra_membros where familia_id=$1`, [FAM])).map((r) => [r.nome, r.id]));
const HOJE = hojeBR();
const tarefaLia = (await um(`select t.id from ra_tarefas t where t.responsavel_id=$1 and t.ativa and t.especial is null order by t.criado_em limit 1`, [M.Lia]))?.id;
const tarefaCaio = (await um(`select t.id from ra_tarefas t where t.responsavel_id=$1 and t.ativa and t.especial is null and t.criada_por=$1 order by t.criado_em limit 1`, [M.Caio]))?.id;

const ROTAS = {
  anon: ['/login', '/termos', '/privacidade', '/sem-acesso'],
  pai: ['/painel', `/agenda?v=dia&d=${HOJE}`, `/agenda?v=dia&d=${HOJE}&m=${M.Lia}`, `/agenda?v=semana&d=${HOJE}`, `/agenda?v=mes&d=${HOJE}`, '/hoje', '/tarefas', '/tarefas/nova', `/tarefas/${tarefaLia}`, `/tarefas/${tarefaLia}/editar`,
    '/desafios', '/desafios/novo', '/desafios/premios', '/desafios/mural', '/desafios/ajustes', '/desafios/cofrinho', '/relatorios', `/relatorios?per=semana&m=${M.Caio}`, '/config', '/config/pessoas', '/config/pessoas/nova', `/config/pessoas/${M.Lia}`,
    `/config/pessoas/${M['Vovó Nena']}`, '/config/ajustes', '/config/familias', `/tela?m=${M.Caio}`, '/notificacoes', '/perfil', '/ajuda', '/ideias', '/seguranca'],
  lia: ['/hoje', `/agenda?v=dia&d=${HOJE}`, `/agenda?v=semana&d=${HOJE}`, `/agenda?v=mes&d=${HOJE}`, '/desafios', '/desafios/mural', '/desafios/desejos', '/desafios/cofrinho', '/relatorios', '/notificacoes', '/perfil', '/ajuda', '/ideias'],
  caio: ['/hoje', `/agenda?v=dia&d=${HOJE}`, `/agenda?v=semana&d=${HOJE}`, `/agenda?v=mes&d=${HOJE}`, '/tarefas/nova', ...(tarefaCaio ? [`/tarefas/${tarefaCaio}/editar`] : []), '/desafios', '/desafios/novo', '/desafios/mural', '/desafios/cofrinho', '/desafios/desejos', '/relatorios', '/notificacoes', '/perfil', '/ideias'],
  vovo: ['/hoje', `/agenda?v=dia&d=${HOJE}`, '/relatorios', '/tela', '/tarefas/nova', '/perfil'],
  admin: ['/config', '/config/familias', '/config/familias/nova', '/config/contas', '/config/relatos', '/admin', '/painel'],
};
// Estados abertos (só abrir e fechar, nada grava): menu da pessoa, detalhes de tarefa, sanfonas.
const ABRIR = {
  '/hoje': [['detalhes', 'button.abre >> nth=0'], ['menu-pessoa', 'button.usuario-btn']],
  '/painel': [['menu-pessoa', 'button.usuario-btn']],
  '/perfil': [['tipos-de-aviso', 'details.av-tipos summary']],
  '/relatorios': [['mais-filtros', 'summary:has-text("Mais filtros")'], ['todas', 'main :is(summary, button):has-text("Todas as tarefas")']],
  '/tarefas/nova': [['repetir', 'button:has-text("Uma vez"), button:has-text("Diariamente") >> nth=0']],
};

const MEDIR = () => {
  const vis = (e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && Number(cs.opacity) > 0.05; };
  const rot = (e) => (e.getAttribute('aria-label') || e.innerText || e.value || e.title || e.getAttribute('name') || '').replace(/\s+/g, ' ').trim().slice(0, 50);
  const sel = (e) => { let s = e.tagName.toLowerCase(); if (e.id && !/[0-9a-f]{8}-/.test(e.id)) s += '#' + e.id; const c = [...e.classList].slice(0, 3).join('.'); if (c) s += '.' + c; return s; };
  const caminho = (e) => { const p = []; let x = e; for (let i = 0; i < 3 && x && x !== document.body; i++, x = x.parentElement) p.unshift(sel(x)); return p.join(' > '); };
  const larg = innerWidth;
  const sobra = document.documentElement.scrollWidth - larg;
  const fora = [];
  if (sobra > 1) for (const e of document.querySelectorAll('body *')) { if (!vis(e)) continue; const r = e.getBoundingClientRect(); if (r.right > larg + 1 && r.width < larg * 1.5 && !fora.some((f) => f.el.contains(e))) fora.push({ el: e, c: caminho(e), dir: Math.round(r.right), txt: rot(e) }); }
  // alvos de toque
  const alvos = [];
  for (const e of document.querySelectorAll('a[href], button, [role=button], [role=switch], [role=tab], [role=radio], [role=menuitem], input:not([type=hidden]), select, textarea, summary')) {
    if (!vis(e) || e.disabled) continue;
    const cs = getComputedStyle(e);
    if (e.tagName === 'A' && cs.display === 'inline' && e.closest('p, li, small, em, span.sub')) continue; // link no meio de um texto
    const r = e.getBoundingClientRect();
    if (r.bottom < 0 || r.right < 0) continue;
    const w = Math.round(r.width), h = Math.round(r.height);
    if (w < 44 || h < 44) alvos.push({ c: caminho(e), txt: rot(e), w, h });
  }
  // letras pequenas (texto próprio visível)
  const letras = {};
  const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let n;
  while ((n = tw.nextNode())) {
    const tx = n.nodeValue.replace(/\s+/g, ' ').trim(); if (tx.length < 2) continue;
    const e = n.parentElement; if (!e || !vis(e)) continue;
    const fs = parseFloat(getComputedStyle(e).fontSize);
    if (fs < 12) { const k = `${caminho(e)}|${fs}`; (letras[k] ||= { c: caminho(e), px: fs, n: 0, ex: tx.slice(0, 40) }).n++; }
  }
  // texto cortado com reticências
  const cortados = [];
  for (const e of document.querySelectorAll('body *')) { if (!vis(e) || !e.childElementCount === 0) continue; const cs = getComputedStyle(e); if (cs.textOverflow === 'ellipsis' && e.scrollWidth > e.clientWidth + 1) cortados.push({ c: caminho(e), txt: rot(e) }); }
  return { larg, sobra, fora: fora.slice(0, 6).map(({ c, dir, txt }) => ({ c, dir, txt })), alvos, letras: Object.values(letras), cortados: cortados.slice(0, 12), titulo: document.title, h1: document.querySelector('h1')?.innerText?.replace(/\s+/g, ' ').slice(0, 60) || '', links: [...new Set([...document.querySelectorAll('a[href^="/"]')].map((a) => a.getAttribute('href')))] };
};
const AXE_RODAR = async () => {
  const r = await window.axe.run(document, { runOnly: ['color-contrast', 'button-name', 'link-name', 'image-alt', 'label', 'select-name', 'aria-allowed-attr', 'aria-required-attr', 'aria-valid-attr-value', 'aria-roles', 'nested-interactive', 'duplicate-id-aria', 'meta-viewport', 'html-has-lang', 'document-title', 'aria-dialog-name', 'aria-toggle-field-name', 'aria-input-field-name'], resultTypes: ['violations', 'incomplete'] });
  const no = (n) => { const d = n.any?.[0]?.data || {}; return { alvo: String(n.target?.[0] || '').slice(0, 140), html: n.html.replace(/\s+/g, ' ').slice(0, 160), fg: d.fgColor, bg: d.bgColor, r: d.contrastRatio, fs: d.fontSize, fw: d.fontWeight, exp: d.expectedContrastRatio, msg: d.messageKey }; };
  return { viol: r.violations.map((v) => ({ id: v.id, impacto: v.impact, nos: v.nodes.map(no) })), inc: r.incomplete.filter((v) => v.id === 'color-contrast').flatMap((v) => v.nodes.map(no)) };
};

const grava = (o) => fs.appendFileSync(SAIDA, JSON.stringify({ tema: TEMA, ap: AP, ...o }) + '\n');
const perfis = (process.env.PERFIS || Object.keys(ROTAS).join(',')).split(',');
const todosLinks = {};
for (const quem of perfis) {
  const x = quem === 'anon' ? await t.abrir({ tema: TEMA, aparelho, etiqueta: 'anon' }) : await t.abrirComo(quem, { tema: TEMA, aparelho });
  todosLinks[quem] = new Set();
  for (const rota of ROTAS[quem]) {
    const nome = `08/${quem}-${TEMA}-${AP}/${rota.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, 'ID').replace(/\d{4}-\d\d-\d\d/g, 'DIA').replace(/[^a-z0-9]+/gi, '_').replace(/^_|_$/g, '') || 'raiz'}`;
    try {
      const r = await x.page.goto(`${APP}${rota}`, { waitUntil: 'domcontentloaded' });
      await x.page.waitForLoadState('networkidle').catch(() => {});
      await x.page.waitForTimeout(700);
      // comemoração por cima da tela: fotografa uma vez e fecha
      const festa = x.page.locator('button.btn', { hasText: /^Ok$/ }).first();
      if (await festa.waitFor({ timeout: 2600 }).then(() => true).catch(() => false)) { await t.foto(x.page, nome + '--comemoracao', { inteira: false }); await festa.click().catch(() => {}); await x.page.waitForTimeout(400); }
      const fim = new URL(x.page.url());
      await x.page.addScriptTag({ content: AXE });
      const medir = async (estado) => {
        const m = await x.page.evaluate(MEDIR);
        const a = await x.page.evaluate(AXE_RODAR);
        for (const l of m.links) todosLinks[quem].add(l);
        delete m.links;
        grava({ quem, rota, estado, http: r?.status(), final: fim.pathname + fim.search, foto: nome + (estado ? '--' + estado : '') + '.png', ...m, axe: a });
      };
      await t.foto(x.page, nome);
      await medir('');
      for (const [rot, s] of ABRIR[rota.split('?')[0]] || []) {
        const el = x.page.locator(s).first();
        if (!(await el.count())) continue;
        await el.click({ timeout: 4000 }).catch(() => {});
        await x.page.waitForTimeout(500);
        await t.foto(x.page, `${nome}--${rot}`, { inteira: rot !== 'menu-pessoa' });
        await medir(rot);
        await x.page.keyboard.press('Escape').catch(() => {});
        if (rot === 'menu-pessoa') await x.page.mouse.click(5, 300).catch(() => {});
        await x.page.waitForTimeout(250);
      }
      process.stdout.write('.');
    } catch (e) { grava({ quem, rota, erro: String(e.message).slice(0, 300) }); process.stdout.write('x'); }
  }
  // todos os links internos que apareceram para este perfil: respondem?
  if (TEMA === 'claro' && AP === 'celular') {
    const st = {};
    for (const l of [...todosLinks[quem]].filter((l) => !/^\/auth\/sair|^\/perfil\/dados/.test(l)).slice(0, 220)) {
      try { const r = await x.ctx.request.get(`${APP}${l}`, { maxRedirects: 5, timeout: 20000 }); (st[r.status()] ||= []).push(l); } catch (e) { (st.falha ||= []).push(l); }
    }
    grava({ quem, links: Object.fromEntries(Object.entries(st).map(([k, v]) => [k, k === '200' ? v.length : v])) });
  }
  await x.ctx.close();
  process.stdout.write(` ${quem}\n`);
}
await t.fechar();
