// @arquivo  analise-pixels.mjs: agrupa as medidas de contraste nos pixels (roteiro 08c) e mostra as que ficam abaixo do pedido.
// @tipo     teste
// @usa      $W/out/pixels-<tema>.json
// @usado-por quem analisa a passada visual
// Agrupa out/pixels-<tema>.json (contraste medido nos pixels) por elemento e mostra os que ficam abaixo do pedido.
// uso: node analise-pixels.mjs claro|escuro [limiar-de-folga=0.93] [so-degrade]
import fs from 'node:fs';
const tema = process.argv[2] || 'claro', folga = Number(process.argv[3] || 0.93), soGrad = process.argv[4] === 'so-degrade';
const L = JSON.parse(fs.readFileSync(`${process.env.W}/out/pixels-${tema}.json`, 'utf8'));
const g = new Map();
for (const o of L) {
  if (soGrad && !o.grad) continue;
  const k = `${o.sel} < ${o.pai} | ${o.px}px/${o.peso}${o.grad ? ' | degradê' : ''}`;
  const e = g.get(k) || { ...o, n: 0, pags: new Set(), piorDeTodos: 99, somaMeio: 0, txts: new Set(), ex: null };
  e.n++; e.pags.add(o.quem + o.rota); e.somaMeio += o.meio; e.txts.add(o.txt);
  if (o.pior < e.piorDeTodos) { e.piorDeTodos = o.pior; e.ex = o; }
  g.set(k, e);
}
const lista = [...g.entries()].map(([k, e]) => ({ k, ...e, medio: Math.round((e.somaMeio / e.n) * 100) / 100 })).sort((a, b) => a.medio - b.medio);
const ruins = lista.filter((e) => e.medio < e.pede * folga);
console.log(`${tema}: ${L.length} textos medidos em ${new Set(L.map((o) => o.quem + o.rota)).size} telas; ${lista.length} tipos de elemento; ${ruins.length} tipos com contraste médio abaixo de ${folga} × o pedido`);
for (const e of ruins) console.log(`${String(e.medio).padStart(5)} médio (pior ${e.piorDeTodos}; pede ${e.pede}) ×${e.n} em ${e.pags.size} telas · ${e.k}\n        letra ${e.ex.letra} fundo ${e.ex.fundo} (cor declarada ${e.ex.cor}, op ${e.ex.op}) · "${[...e.txts].slice(0, 4).join('" "')}" · ${[...e.pags].slice(0, 3).join(', ')}`);
