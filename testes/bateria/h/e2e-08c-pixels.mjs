// @arquivo  e2e-08c-pixels.mjs: roteiro 08c: contraste medido nos pixels da foto da tela.
// @tipo     teste
// @usa      h/lib/t.mjs e o ambiente local (montar-ambiente.sh)
// @usado-por h/r.sh, h/bateria.sh e h/cadeia.sh
// Contraste "como o olho vê": fotografa a tela inteira e mede, nos PIXELS, a cor da letra contra o fundo logo atrás dela.
// Serve para o que o axe não mede: letras em cima de degradê, fundos translúcidos, opacidade, pseudo-elementos.
// Mede por fatias de 60px ao longo do texto (o fundo de um degradê muda da esquerda para a direita).
// uso: TEMA=claro|escuro node e2e-08c-pixels.mjs
import * as t from './lib/t.mjs';
import fs from 'node:fs';
const tema = process.env.TEMA || 'claro';
const hoje = t.hojeBR();
const ROTAS = {
  anon: ['/login'],
  pai: ['/painel', `/agenda?v=dia&d=${hoje}`, `/agenda?v=semana&d=${hoje}`, `/agenda?v=mes&d=${hoje}`, '/hoje', '/tarefas', '/tarefas/nova', '/desafios', '/desafios/cofrinho', '/desafios/premios', '/relatorios', '/config', '/config/pessoas', '/notificacoes', '/perfil', '/tela', '/ajuda'],
  lia: ['/hoje', `/agenda?v=dia&d=${hoje}`, `/agenda?v=semana&d=${hoje}`, `/agenda?v=mes&d=${hoje}`, '/desafios', '/desafios/cofrinho', '/desafios/desejos', '/relatorios', '/notificacoes', '/perfil'],
  caio: ['/hoje', `/agenda?v=dia&d=${hoje}`, '/desafios', '/desafios/cofrinho', '/relatorios', '/notificacoes'],
  vovo: ['/hoje', '/tela'],
};
const analisar = async ({ b64, els }) => {
  const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
  const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const lum = (r, gg, b) => 0.2126 * lin(r) + 0.7152 * lin(gg) + 0.0722 * lin(b);
  const cr = (la, lb) => (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
  const hex = (r, gg, b) => '#' + [r, gg, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
  const med = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
  const out = [];
  for (const e of els) {
    const x0 = Math.max(0, Math.floor(e.x) - 2), y0 = Math.max(0, Math.floor(e.y) - 2);
    const x1 = Math.min(c.width, Math.ceil(e.x + e.w) + 2), y1 = Math.min(c.height, Math.ceil(e.y + e.h) + 2);
    const w = x1 - x0, h = y1 - y0;
    if (w < 6 || h < 6) { out.push(null); continue; }
    const d = g.getImageData(x0, y0, w, h).data;
    const px = (x, y) => { const i = (y * w + x) * 4; return [d[i], d[i + 1], d[i + 2]]; };
    const larg = 60; let n = Math.max(1, Math.round(w / larg)); const passo = w / n;
    const fat = [];
    for (let k = 0; k < n; k++) {
      const a = Math.floor(k * passo), b = Math.min(w, Math.floor((k + 1) * passo));
      // fundo: mediana das linhas de cima e de baixo da fatia (margem de 2px em volta do texto)
      const R = [], G = [], B = [];
      for (let x = a; x < b; x++) for (const y of [0, 1, h - 2, h - 1]) { const p = px(x, y); R.push(p[0]); G.push(p[1]); B.push(p[2]); }
      const f = [med(R), med(G), med(B)]; const lf = lum(...f);
      // letra: 3º pixel de maior contraste com o fundo (ignora 2 pontos soltos)
      const cs = [];
      for (let y = 2; y < h - 2; y++) for (let x = a; x < b; x++) { const p = px(x, y); cs.push([cr(lum(...p), lf), p]); }
      if (cs.length < 20) continue;
      cs.sort((m, q) => q[0] - m[0]);
      const topo = cs[Math.min(2, cs.length - 1)];
      const tinta = cs.filter((v) => v[0] > 1 + 0.5 * (topo[0] - 1)).length;
      if (topo[0] < 1.12 || tinta < 10) continue; // fatia sem letra
      fat.push({ r: topo[0], letra: hex(...topo[1]), fundo: hex(...f) });
    }
    if (!fat.length) { out.push(null); continue; }
    fat.sort((m, q) => m.r - q.r);
    const pior = fat[0], meio = fat[Math.floor(fat.length / 2)], melhor = fat[fat.length - 1];
    out.push({ pior: Math.round(pior.r * 100) / 100, meio: Math.round(meio.r * 100) / 100, melhor: Math.round(melhor.r * 100) / 100, letra: pior.letra, fundo: pior.fundo, fundoMelhor: melhor.fundo, fatias: fat.length });
  }
  return out;
};
const colher = () => {
  const vis = (e) => { const cs = getComputedStyle(e); return cs.visibility !== 'hidden' && cs.display !== 'none'; };
  const out = [];
  for (const e of document.querySelectorAll('body *')) {
    if (['SCRIPT', 'STYLE', 'NOSCRIPT', 'OPTION'].includes(e.tagName)) continue;
    if (!vis(e)) continue;
    const nos = [...e.childNodes].filter((n) => n.nodeType === 3 && /[A-Za-zÀ-ú0-9]/.test(n.textContent));
    if (!nos.length) continue;
    const cs = getComputedStyle(e);
    // opacidade acumulada 0 = invisível de propósito
    let op = 1; for (let a = e; a && a !== document.documentElement; a = a.parentElement) op *= Number(getComputedStyle(a).opacity);
    if (op < 0.05) continue;
    let grad = false; for (let a = e; a && a !== document.documentElement; a = a.parentElement) { const s = getComputedStyle(a); if (s.backgroundImage.includes('gradient')) { grad = true; break; } const m = /rgba?\(([^)]+)\)/.exec(s.backgroundColor); if (m) { const p = m[1].split(/[, /]+/).map(Number); if ((p.length < 4 || p[3] >= 0.99)) break; } }
    for (const n of nos) {
      const r = document.createRange(); r.selectNodeContents(n);
      const rs = [...r.getClientRects()].filter((q) => q.width >= 6 && q.height >= 7).slice(0, 2);
      for (const q of rs) {
        // só o que está de fato à vista (não cortado por um pai com overflow escondido)
        const el = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2);
        if (!el || !(el === e || e.contains(el) || el.contains(e))) continue;
        const px = parseFloat(cs.fontSize), peso = Number(cs.fontWeight) || 400;
        out.push({ sel: e.tagName.toLowerCase() + (typeof e.className === 'string' && e.className.trim() ? '.' + e.className.trim().split(/\s+/).join('.') : ''), pai: (e.parentElement?.tagName.toLowerCase() || '') + (typeof e.parentElement?.className === 'string' && e.parentElement.className.trim() ? '.' + e.parentElement.className.trim().split(/\s+/).join('.') : ''), txt: n.textContent.trim().slice(0, 40), x: q.left + scrollX, y: q.top + scrollY, w: q.width, h: q.height, px, peso, cor: cs.color, op: Math.round(op * 100) / 100, grad, pede: (px >= 24 || (px >= 18.66 && peso >= 700)) ? 3 : 4.5 });
      }
    }
  }
  return out;
};
const saida = [];
for (const quem of Object.keys(ROTAS)) {
  const x = quem === 'anon' ? await t.abrir({ tema, aparelho: t.CELULAR, etiqueta: '08c-anon' }) : await t.abrirComo(quem, { tema, aparelho: t.CELULAR, etiqueta: '08c-' + quem });
  const util = await x.ctx.newPage(); await util.goto('about:blank');
  for (const rota of ROTAS[quem]) {
    try {
      await x.page.setViewportSize({ width: 390, height: 844 });
      await x.page.goto(`${t.APP}${rota}`); await x.page.waitForLoadState('networkidle').catch(() => {});
      const festa = x.page.locator('button.btn', { hasText: /^Ok$/ }).first();
      if (await festa.waitFor({ timeout: 2600 }).then(() => true).catch(() => false)) { await festa.click().catch(() => {}); await x.page.waitForTimeout(500); }
      const alt = await x.page.evaluate(() => document.documentElement.scrollHeight);
      await x.page.setViewportSize({ width: 390, height: Math.min(alt + 80, 7000) });
      await x.page.waitForTimeout(900);
      const els = await x.page.evaluate(colher);
      const png = await x.page.screenshot({ type: 'png' });
      const nome = `${t.OUT}/telas/08c/${quem}-${tema}${rota.replace(hoje, 'DIA').replace(/[^a-z0-9]+/gi, '_')}.png`;
      fs.mkdirSync(`${t.OUT}/telas/08c`, { recursive: true }); fs.writeFileSync(nome, png);
      const res = await util.evaluate(analisar, { b64: png.toString('base64'), els });
      els.forEach((e, i) => { if (res[i]) saida.push({ tema, quem, rota: rota.replace(hoje, 'DIA'), ...e, ...res[i] }); });
      process.stdout.write('.');
    } catch (err) { process.stdout.write('E'); console.log(`\nERRO ${quem} ${rota}: ${String(err.message).slice(0, 200)}`); }
  }
  await x.ctx.close();
}
fs.writeFileSync(`${t.W}/out/pixels-${tema}.json`, JSON.stringify(saida));
console.log(`\n${tema}: ${saida.length} textos medidos`);
console.log('fim-pixels-' + tema);
await t.fechar();
