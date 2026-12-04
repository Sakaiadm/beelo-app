// @arquivo  analise-visual.mjs: analisa a passada visual (roteiro 08) e agrupa os achados.
// @tipo     teste
// @usa      $W/out/visual.jsonl
// @usado-por quem analisa a passada visual
// Analisa out/visual.jsonl (varredura visual) e agrupa os achados por "assinatura" (mesmo elemento, mesmas cores).
// uso: node analise-visual.mjs [contraste|inc|regras|sobra|alvos|letras|cortados|tudo]
import fs from 'node:fs';
const W = process.env.W;
const L = fs.readFileSync(`${W}/out/visual.jsonl`, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
const pg = L.filter((l) => l.rota);
const oque = process.argv[2] || 'tudo';
const quer = (x) => oque === 'tudo' || oque === x;

// assinatura do elemento: etiqueta + classes do primeiro elemento do html (sem ids variáveis)
const assin = (html) => {
  const m = /^<([a-z0-9]+)([^>]*)>/i.exec(html || '');
  if (!m) return '?';
  const cl = /class="([^"]*)"/.exec(m[2]);
  const st = /style="([^"]*)"/.exec(m[2]);
  return m[1] + (cl ? '.' + cl[1].trim().split(/\s+/).join('.') : '') + (st ? '{' + st[1].replace(/\s+/g, '').slice(0, 70) + '}' : '');
};
const txt = (html) => (html || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 50);
const onde = (p) => `${p.quem}${p.rota}${p.estado ? '--' + p.estado : ''}`;

if (quer('contraste')) {
  for (const tema of ['claro', 'escuro']) {
    const g = new Map();
    for (const p of pg.filter((x) => x.tema === tema)) {
      for (const v of p.axe.viol.filter((x) => x.id === 'color-contrast')) {
        for (const n of v.nos) {
          const k = `${assin(n.html)} | ${n.fg} em ${n.bg} | ${n.r} | ${n.fs} ${n.fw}`;
          const e = g.get(k) || { n: 0, pags: new Set(), aps: new Set(), ex: txt(n.html), r: n.r, exp: n.exp };
          e.n++; e.pags.add(onde(p)); e.aps.add(p.ap); g.set(k, e);
        }
      }
    }
    const lista = [...g.entries()].sort((a, b) => a[1].r - b[1].r);
    console.log(`\n═══ CONTRASTE REPROVADO (${tema}): ${lista.length} assinaturas, ${lista.reduce((s, x) => s + x[1].n, 0)} ocorrências`);
    for (const [k, e] of lista) console.log(`${String(e.r).padStart(5)} (pede ${e.exp}) ×${e.n} em ${e.pags.size} telas [${[...e.aps].join(',')}] ${k}\n        ex.: "${e.ex}" · ${[...e.pags].slice(0, 4).join(', ')}`);
  }
}

if (quer('inc')) {
  for (const tema of ['claro', 'escuro']) {
    const g = new Map();
    for (const p of pg.filter((x) => x.tema === tema && x.ap === 'celular')) {
      for (const n of p.axe.inc || []) {
        const k = `${n.msg} | ${assin(n.html)} | ${n.fg || '?'} em ${n.bg || '?'} | ${n.r ?? '?'} | ${n.fs || ''} ${n.fw || ''}`;
        const e = g.get(k) || { n: 0, pags: new Set(), ex: txt(n.html), r: n.r, msg: n.msg };
        e.n++; e.pags.add(onde(p)); g.set(k, e);
      }
    }
    const lista = [...g.entries()].sort((a, b) => (a[1].r ?? 99) - (b[1].r ?? 99));
    console.log(`\n═══ CONTRASTE "NÃO DEU PARA MEDIR" (${tema}, celular): ${lista.length} assinaturas`);
    const porMsg = {}; for (const [, e] of lista) porMsg[e.msg] = (porMsg[e.msg] || 0) + e.n; console.log(porMsg);
    for (const [k, e] of lista) console.log(`${String(e.r ?? '?').padStart(5)} ×${e.n} em ${e.pags.size} telas ${k}\n        ex.: "${e.ex}" · ${[...e.pags].slice(0, 3).join(', ')}`);
  }
}

if (quer('regras')) {
  const g = new Map();
  for (const p of pg) for (const v of p.axe.viol.filter((x) => x.id !== 'color-contrast')) for (const n of v.nos) {
    const k = `${v.id} (${v.impacto}) | ${assin(n.html)}`;
    const e = g.get(k) || { n: 0, pags: new Set(), ex: (n.html || '').slice(0, 200), temas: new Set() };
    e.n++; e.pags.add(onde(p)); e.temas.add(p.tema + '/' + p.ap); g.set(k, e);
  }
  console.log(`\n═══ OUTRAS REGRAS DO AXE: ${g.size} assinaturas`);
  for (const [k, e] of [...g.entries()].sort((a, b) => b[1].pags.size - a[1].pags.size)) console.log(`×${e.n} em ${e.pags.size} telas [${[...e.temas].join(' ')}] ${k}\n        ${e.ex}\n        ${[...e.pags].slice(0, 5).join(', ')}`);
}

if (quer('sobra')) {
  console.log('\n═══ PASSA DA LARGURA (rolagem para o lado)');
  for (const ap of ['celular', 'pequeno', 'pc']) {
    const l = pg.filter((p) => p.ap === ap && p.tema === 'claro' && p.sobra > 1);
    console.log(`-- ${ap}: ${l.length} telas`);
    for (const p of l) console.log(`   ${onde(p)} sobra ${p.sobra}px · ${JSON.stringify(p.fora).slice(0, 400)}`);
  }
  console.log('\n═══ ELEMENTOS QUE SAEM DA TELA (mesmo sem rolagem da página)');
  for (const ap of ['celular', 'pequeno', 'pc']) {
    const g = new Map();
    for (const p of pg.filter((x) => x.ap === ap && x.tema === 'claro')) for (const f of p.fora || []) {
      const k = typeof f === 'string' ? f : `${f.c} | ${f.txt || ''}`.slice(0, 120);
      const e = g.get(k) || { n: 0, pags: new Set(), ex: f }; e.n++; e.pags.add(onde(p)); g.set(k, e);
    }
    console.log(`-- ${ap}: ${g.size} assinaturas`);
    for (const [k, e] of [...g.entries()].sort((a, b) => b[1].pags.size - a[1].pags.size).slice(0, 25)) console.log(`   ×${e.n} em ${e.pags.size} telas ${k} · ${JSON.stringify(e.ex).slice(0, 160)} · ${[...e.pags].slice(0, 3).join(', ')}`);
  }
}

if (quer('alvos')) {
  for (const ap of ['celular', 'pequeno']) {
    const g = new Map();
    for (const p of pg.filter((x) => x.ap === ap && x.tema === 'claro')) for (const a of p.alvos || []) {
      const k = `${a.c} | ${a.txt}`.slice(0, 110);
      const e = g.get(k) || { n: 0, pags: new Set(), w: a.w, h: a.h }; e.n++; e.pags.add(onde(p)); e.w = Math.min(e.w, a.w); e.h = Math.min(e.h, a.h); g.set(k, e);
    }
    const l = [...g.entries()];
    const p24 = l.filter(([, e]) => Math.min(e.w, e.h) < 24), p44 = l.filter(([, e]) => Math.min(e.w, e.h) >= 24);
    console.log(`\n═══ ALVOS DE TOQUE (${ap}): ${p24.length} assinaturas abaixo de 24px; ${p44.length} entre 24 e 43px`);
    // agrupa por seletor (sem o texto) para caber
    const porSel = (lista) => { const m = new Map(); for (const [k, e] of lista) { const s = k.split(' | ')[0]; const x = m.get(s) || { n: 0, pags: new Set(), w: 999, h: 999, txts: new Set() }; x.n += e.n; e.pags.forEach((y) => x.pags.add(y)); x.w = Math.min(x.w, e.w); x.h = Math.min(x.h, e.h); x.txts.add(k.split(' | ')[1]); m.set(s, x); } return [...m.entries()].sort((a, b) => b[1].pags.size - a[1].pags.size); };
    console.log('-- abaixo de 24px:'); for (const [s, x] of porSel(p24)) console.log(`   ${x.w}×${x.h} ×${x.n} em ${x.pags.size} telas ${s} · "${[...x.txts].slice(0, 5).join('" "')}" · ${[...x.pags].slice(0, 3).join(', ')}`);
    console.log('-- de 24 a 43px:'); for (const [s, x] of porSel(p44).slice(0, 60)) console.log(`   ${x.w}×${x.h} ×${x.n} em ${x.pags.size} telas ${s} · "${[...x.txts].slice(0, 5).join('" "')}" · ${[...x.pags].slice(0, 2).join(', ')}`);
  }
}

if (quer('letras')) {
  for (const ap of ['celular', 'pequeno']) {
    const g = new Map();
    for (const p of pg.filter((x) => x.ap === ap && x.tema === 'claro')) for (const a of p.letras || []) {
      const k = `${a.px}px | ${a.c}`;
      const e = g.get(k) || { n: 0, pags: new Set(), ex: a.ex, px: a.px }; e.n += a.n || 1; e.pags.add(onde(p)); g.set(k, e);
    }
    console.log(`\n═══ LETRAS ABAIXO DE 12px (${ap}): ${g.size} assinaturas`);
    for (const [k, e] of [...g.entries()].sort((a, b) => a[1].px - b[1].px || b[1].pags.size - a[1].pags.size)) console.log(`   ×${e.n} em ${e.pags.size} telas ${k} · "${String(e.ex).slice(0, 60)}" · ${[...e.pags].slice(0, 3).join(', ')}`);
  }
}

if (quer('cortados')) {
  for (const ap of ['celular', 'pequeno', 'pc']) {
    const g = new Map();
    for (const p of pg.filter((x) => x.ap === ap && x.tema === 'claro')) for (const a of p.cortados || []) {
      const k = typeof a === 'string' ? a : `${a.c} | ${a.txt}`;
      const e = g.get(k) || { n: 0, pags: new Set() }; e.n++; e.pags.add(onde(p)); g.set(k, e);
    }
    console.log(`\n═══ TEXTOS CORTADOS COM "…" (${ap}): ${g.size} assinaturas`);
    for (const [k, e] of [...g.entries()].sort((a, b) => b[1].pags.size - a[1].pags.size).slice(0, 60)) console.log(`   ×${e.n} em ${e.pags.size} telas ${k.slice(0, 150)} · ${[...e.pags].slice(0, 3).join(', ')}`);
  }
}
