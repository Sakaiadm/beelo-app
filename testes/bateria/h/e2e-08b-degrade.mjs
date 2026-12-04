// @arquivo  e2e-08b-degrade.mjs: roteiro 08b: contraste dos textos em cima de degradê.
// @tipo     teste
// @usa      h/lib/t.mjs e o ambiente local (montar-ambiente.sh)
// @usado-por h/r.sh, h/bateria.sh e h/cadeia.sh
// Mede o contraste dos textos que ficam em cima de DEGRADÊ (o axe não consegue medir esses).
// Para cada texto, compara a cor da letra com TODAS as cores do degradê e fica com o pior caso.
// uso: TEMA=claro|escuro node e2e-08b-degrade.mjs
import * as t from './lib/t.mjs';
import fs from 'node:fs';
const tema = process.env.TEMA || 'claro';
const hoje = t.hojeBR();
const ROTAS = {
  anon: ['/login'],
  pai: ['/painel', `/agenda?v=dia&d=${hoje}`, `/agenda?v=semana&d=${hoje}`, `/agenda?v=mes&d=${hoje}`, '/hoje', '/desafios', '/desafios/cofrinho', '/relatorios', '/config', '/notificacoes', '/tarefas', '/tela'],
  lia: ['/hoje', `/agenda?v=dia&d=${hoje}`, `/agenda?v=semana&d=${hoje}`, '/desafios', '/desafios/cofrinho', '/desafios/desejos', '/relatorios'],
  caio: ['/hoje', `/agenda?v=dia&d=${hoje}`, '/desafios', '/desafios/cofrinho', '/relatorios'],
  vovo: ['/hoje', '/tela'],
};
const saida = [];
for (const quem of Object.keys(ROTAS)) {
  const x = quem === 'anon' ? await t.abrir({ tema, aparelho: t.CELULAR, etiqueta: '08b-anon' }) : await t.abrirComo(quem, { tema, aparelho: t.CELULAR, etiqueta: '08b-' + quem });
  for (const rota of ROTAS[quem]) {
    await x.page.goto(`${t.APP}${rota}`); await x.page.waitForLoadState('networkidle').catch(() => {}); await x.page.waitForTimeout(700);
    const r = await x.page.evaluate(() => {
      const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
      const lum = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
      const cr = (a, b) => { const la = lum(a), lb = lum(b); return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05); };
      const cor = (s) => { const m = /rgba?\(([^)]+)\)/.exec(s); if (!m) return null; const p = m[1].split(/[, /]+/).map(Number); return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1]; };
      const cores = (s) => [...s.matchAll(/rgba?\([^)]+\)/g)].map((m) => cor(m[0]));
      const sobre = (f, b) => [0, 1, 2].map((i) => f[i] * f[3] + b[i] * (1 - f[3]));
      const hex = (c) => '#' + c.slice(0, 3).map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
      const vis = (e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 1 && r.height > 1 && cs.visibility !== 'hidden' && cs.display !== 'none' && Number(cs.opacity) > 0; };
      const out = [];
      for (const e of document.querySelectorAll('body *')) {
        if (!vis(e)) continue;
        const proprio = [...e.childNodes].filter((n) => n.nodeType === 3 && n.textContent.trim().length > 0).map((n) => n.textContent.trim()).join(' ');
        if (!proprio) continue;
        const cs = getComputedStyle(e);
        // opacidade acumulada + fundo: sobe até achar degradê ou cor cheia
        let op = 1, a = e, grad = null, fundoCheio = null, camadas = [];
        while (a && a !== document.documentElement) {
          const s = getComputedStyle(a);
          op *= Number(s.opacity);
          if (!grad && s.backgroundImage && s.backgroundImage.includes('gradient')) { grad = { s: s.backgroundImage, cl: a.className?.toString?.().slice(0, 40) || a.tagName }; break; }
          const bc = cor(s.backgroundColor);
          if (bc && bc[3] > 0) { if (bc[3] >= 0.99) { fundoCheio = bc; break; } camadas.push(bc); }
          a = a.parentElement;
        }
        if (!grad) continue;
        const paradas = cores(grad.s).filter(Boolean);
        if (!paradas.length) continue;
        const f = cor(cs.color); if (!f) continue;
        const fEf = [f[0], f[1], f[2], f[3] * op];
        let pior = 99, piorFundo = null, melhor = 0;
        for (const p0 of paradas) {
          // parada translúcida: não sabemos o que há embaixo; trata como está (aproximação) só se for opaca
          if (p0[3] < 0.99) continue;
          let fundo = p0.slice(0, 3);
          for (const c of [...camadas].reverse()) fundo = sobre(c, fundo);
          const letra = sobre(fEf, fundo);
          const k = cr(letra, fundo);
          if (k < pior) { pior = k; piorFundo = fundo; }
          if (k > melhor) melhor = k;
        }
        if (pior === 99) continue;
        const px = parseFloat(cs.fontSize), peso = Number(cs.fontWeight) || 400;
        const grande = px >= 24 || (px >= 18.66 && peso >= 700);
        out.push({ sel: e.tagName.toLowerCase() + (e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/).join('.') : ''), pai: grad.cl, txt: proprio.slice(0, 40), letra: hex(sobre(fEf, piorFundo)), cor: cs.color, op: Math.round(op * 100) / 100, fundo: hex(piorFundo), pior: Math.round(pior * 100) / 100, melhor: Math.round(melhor * 100) / 100, px, peso, pede: grande ? 3 : 4.5 });
      }
      return out;
    });
    for (const o of r) saida.push({ tema, quem, rota: rota.replace(hoje, 'DIA'), ...o });
    process.stdout.write('.');
  }
  await x.ctx.close();
}
fs.writeFileSync(`${t.W}/out/degrade-${tema}.json`, JSON.stringify(saida));
const g = new Map();
for (const o of saida) { const k = `${o.sel} em ${o.pai} | letra ${o.letra} (op ${o.op}) fundo ${o.fundo} | ${o.px}px ${o.peso}`; const e = g.get(k) || { ...o, n: 0, pags: new Set() }; e.n++; e.pags.add(o.quem + o.rota); g.set(k, e); }
const lista = [...g.values()].sort((a, b) => a.pior - b.pior);
console.log(`\n${tema}: ${saida.length} textos sobre degradê, ${lista.length} assinaturas; reprovam: ${lista.filter((e) => e.pior < e.pede).length}`);
for (const e of lista) console.log(`${e.pior < e.pede ? 'REPROVA' : 'ok     '} ${String(e.pior).padStart(5)} (melhor ${e.melhor}, pede ${e.pede}) ×${e.n} em ${e.pags.size} telas · ${e.sel} em [${e.pai}] letra ${e.letra} op ${e.op} fundo ${e.fundo} ${e.px}px/${e.peso} · "${e.txt}" · ${[...e.pags].slice(0, 3).join(', ')}`);
await t.fechar();
