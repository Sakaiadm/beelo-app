// @arquivo  moedasAnim.js: animações de moedas chegando, subiu de nível e jornada concluída (criança com a Mel, Jeito Calmo, adolescente e adulto).
// @tipo     regra
// @usa      ./festaAnim (o mesmo motor: molas, partículas, Mel, selo Favo, camada .fz-palco), ./festa (sons e vibração), ./moeda (desenhos)
// @usado-por components/Festa.js (escuta os avisos ra-moedas, ra-nivel e ra-jornada que lib/festa.js dispara)
// @cuidado  respeita "reduzir movimento" (sem voos nem partículas; o número vai direto ao final). Não mexe no que o React desenha:
//           o número que rola é uma cópia por cima do saldo da tela, que some no fim.
// @decisao  29/11/2026 Thomas aprovou a prévia "Moedas e níveis do beelo" (Moedas, Subiu de nível, Jornada) e as sugestões:
//           moeda única, juntar ganhos que chegam juntos, vibração leve, mostrar o próximo nível e respeitar o Jeito Calmo.
// @decisao  os estilos ficam aqui (injetados uma vez), como em public/cofrinho-mel.js, para não disputar o globals.css com outras mudanças.
import { tocarSom, vibrar } from './festa';
import { calmo, abelhaMel, seloFavo, an, M, EO, EI, EIO, espera, centro, voar, explode, canhao, getPalco, camada, fechaCom, mostraBotao, beePousa, beeComemora, esc } from './festaAnim';
import { moedaHexSVG, medalhaSVG, noTrilhaSVG, gotaSVG, favinhoSVG, anelNivelSVG, hexPonto } from './moeda';

// ═══ SEÇÃO: Estilos (injetados uma vez) ═══
const CSS = `.odo{display:inline-flex;align-items:flex-start;font-variant-numeric:tabular-nums;line-height:1.3;height:1.3em;vertical-align:baseline}
.odo-c{display:inline-block;height:1.3em;overflow:hidden;transition:max-width .35s ease,opacity .35s ease;max-width:1em;-webkit-mask:linear-gradient(transparent,#000 18%,#000 82%,transparent);mask:linear-gradient(transparent,#000 18%,#000 82%,transparent)}
.odo-c.oculta,.odo-p.oculta{max-width:0;opacity:0}.odo-s{display:block}.odo-s>span{display:block;height:1.3em;text-align:center}
.odo-p{transition:max-width .35s ease,opacity .35s ease;max-width:.5em;overflow:hidden}
.mv svg,.fz-cmo svg,.gm-moeda>svg,.md-giro>svg{display:block;overflow:visible}
.gn-pill{display:flex;align-items:center;gap:8px;padding:7px 16px 7px 9px;border-radius:999px;background:#F5B82E;color:#13203a;font-weight:800;font-size:20px;box-shadow:0 0 0 2.5px #fff,0 10px 24px rgba(19,32,58,.25);white-space:nowrap}
.gn-mini{padding:3px 10px;border-radius:999px;background:#F5B82E;color:#13203a;font-weight:800;font-size:14px;box-shadow:0 0 0 2px #fff;white-space:nowrap}
.gn-aro{position:absolute;pointer-events:none;overflow:visible;z-index:3}
.gn-odo{position:absolute;pointer-events:none;z-index:3;white-space:nowrap}
.gn-aviso{position:absolute;left:50%;bottom:calc(96px + env(safe-area-inset-bottom));translate:-50% 0;display:flex;align-items:center;gap:8px;background:#13203a;color:#fff;padding:8px 16px 8px 10px;border-radius:999px;font-size:var(--f-apoio);font-weight:700;white-space:nowrap;box-shadow:0 8px 22px rgba(19,32,58,.28)}
.gn-aviso b{color:#ffd457;font-size:var(--f-texto)}
.gm-palco{position:relative;width:170px;height:180px;display:grid;place-items:center}
.gm-moeda,.md-giro{position:relative;filter:drop-shadow(0 14px 18px rgba(8,26,60,.35))}
.gm-bee{position:absolute;left:50%;top:0;width:70px;height:70px;margin:-38px 0 0 10px;opacity:0;z-index:2}
.gm-num{font-size:46px;font-weight:800;letter-spacing:-.03em;color:#ffd457;line-height:1;display:flex;align-items:center;text-shadow:0 2px 0 rgba(140,80,0,.35);margin-top:4px}
.fz-eyb{font-size:12.5px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:#bcd6fb}
.tr{display:flex;align-items:center;justify-content:center;margin:4px 0 6px}.tr .no{overflow:visible;display:block}
.tr-l{width:40px;height:4px;border-radius:2px;background:rgba(255,255,255,.25);overflow:hidden}.tr-l b{display:block;height:100%;width:0;background:#F5B82E;border-radius:2px}.tr-l.on b{width:100%}
.tr-no{position:relative}
.md-palco{position:relative;width:170px;height:190px;display:grid;place-items:center}
.md .md-n{transform-box:fill-box;transform-origin:50% 50%}
.md-bee{position:absolute;right:-4px;top:-10px;width:64px;height:64px;opacity:0;z-index:2}
.fz-prox{margin:2px 0 0;font-size:14px;font-weight:700;color:#ffd457}
.coroa{position:absolute;left:50%;top:-30px;width:0;height:0}.coroa svg{position:absolute;left:-14px;top:-15px;overflow:visible}
.sl-palco{position:relative;width:170px;height:200px;display:grid;place-items:center;margin-top:18px}
.nvc .nvc-top{display:flex;gap:14px;align-items:center}.nvc-anel{width:88px;height:88px;flex:none}.nvc-anel svg{display:block}
.nvc-anel .selo{transform-box:fill-box;transform-origin:50% 50%}
.nvc .eyb{font-size:12px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--mel-txt)}
.nvc-pr{display:flex;align-items:center;gap:8px;background:var(--mel-fundo);border-radius:12px;padding:8px 12px;font-size:var(--f-apoio);color:var(--mel-txt)}
.nvc-pr b{font-size:var(--f-texto);color:var(--texto)}
.fz-cmo{display:grid;place-items:center;flex:none}`;
function estilos() {
  if (document.getElementById('gn-css')) return;
  const s = document.createElement('style'); s.id = 'gn-css'; s.textContent = CSS; document.head.appendChild(s);
}

// ═══ SEÇÃO: Ajudantes ═══
const R = (a, b) => a + Math.random() * (b - a);
const fmt = (v) => Math.round(v).toLocaleString('pt-BR');
function solto(html, w, h = w) {
  const s = document.createElement('div'); s.className = 'fz-solto';
  s.style.cssText = `width:${w}px;height:${h}px;margin:${-h / 2}px 0 0 ${-w / 2}px`; s.innerHTML = html; getPalco().appendChild(s); return s;
}
function brilhoMoeda(svg, d = 700, delay = 0) {
  const g = svg?.querySelector('.mh-br, .md-br'); if (!g || calmo()) return Promise.resolve();
  return an(g, [{ transform: 'translateX(-40px)' }, { transform: `translateX(${g.classList.contains('md-br') ? 220 : 60}px)` }], { d, e: EIO, delay, fill: 'none' });
}
const naTela = (el) => { if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.bottom > 0 && r.top < innerHeight; };

// ═══ SEÇÃO: Número que rola (odômetro) ═══
function odoMontar(el, valor, digitos) {
  const n = Math.max(digitos || 1, String(Math.round(valor)).length);
  el.classList.add('odo'); el.innerHTML = ''; el._cols = []; el._v = valor; el.setAttribute('aria-label', fmt(valor));
  for (let k = n - 1; k >= 0; k--) {
    const c = document.createElement('span'); c.className = 'odo-c'; c.setAttribute('aria-hidden', 'true');
    c.innerHTML = `<span class="odo-s">${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map((d) => `<span>${d}</span>`).join('')}</span>`;
    el.appendChild(c); const col = { k, c, s: c.firstChild, p: null };
    if (k % 3 === 0 && k > 0) { const p = document.createElement('span'); p.className = 'odo-p'; p.textContent = '.'; p.setAttribute('aria-hidden', 'true'); el.appendChild(p); col.p = p; }
    el._cols.push(col);
  }
  odoPor(el, valor);
}
// Cada coluna é uma fita de 0 a 9; as dezenas só "viram" quando as unidades passam do 9 (como um contador de verdade).
function odoPor(el, v) {
  el._v = v;
  for (const { k, c, s, p } of el._cols) {
    const P = Math.pow(10, k), q = Math.floor(v / P);
    let pos;
    if (k === 0) pos = v % 10;
    else { pos = q % 10; const r = v - q * P, lim = P - 1; if (r > lim) pos += r - lim; }
    s.style.transform = `translateY(${(-pos * 1.3).toFixed(4)}em)`;
    const mostra = k === 0 || v >= P - 0.5;
    c.classList.toggle('oculta', !mostra); if (p) p.classList.toggle('oculta', !mostra);
  }
}
function odoIr(el, ate, d = 900, o = {}) {
  const de = el._v ?? 0;
  if (String(Math.round(ate)).length > el._cols.length) odoMontar(el, de, String(Math.round(ate)).length);
  el.setAttribute('aria-label', fmt(ate));
  return new Promise((res) => {
    if (calmo() || d <= 0) { odoPor(el, ate); return res(); }
    const t0 = performance.now(); let ult = de, k = 0;
    const f = (t) => {
      const x = Math.min(1, (t - t0) / d), e = o.ease === 'io' ? (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2) : 1 - Math.pow(1 - x, 3), v = de + (ate - de) * e;
      odoPor(el, x < 1 ? v : ate);
      if (o.tique && Math.floor(v / o.tique.passo) !== Math.floor(ult / o.tique.passo)) { tocarSom(o.tique.som, k++); ult = v; }
      x < 1 ? requestAnimationFrame(f) : res();
    };
    requestAnimationFrame(f);
  });
}

// ═══ SEÇÃO: Destino das moedas (o saldo na tela, ou um aviso) ═══
// @regra a tela que mostra o saldo marca o número com data-moedas-alvo (valor em data-moedas-valor) e a moedinha ao lado
//        com data-moedas-ic. Se não houver saldo visível, as moedas vão para um aviso "+N moedas" no pé da tela.
function destino(n) {
  const num = [...document.querySelectorAll('[data-moedas-alvo]')].find(naTela);
  if (num) {
    const box = num.closest('.kpi, .card, .lin-des, [data-moedas-caixa]') || num.parentElement;
    const ic = box.querySelector('[data-moedas-ic]') || num;
    const valor = parseInt(num.dataset.moedasValor ?? String(num.textContent).replace(/\D/g, ''), 10) || 0;
    // cópia do número por cima do saldo de verdade (o React continua dono do original)
    const r = num.getBoundingClientRect(), cs = getComputedStyle(num), cp = document.createElement('span');
    cp.className = 'gn-odo'; cp.style.cssText += `;left:${r.left}px;top:${r.top}px;font:${cs.font};color:${cs.color};letter-spacing:${cs.letterSpacing};line-height:${r.height}px`;
    // o novo saldo pode já ter chegado do servidor: conta do valor de antes
    const antes = Math.max(0, valor >= n && num.dataset.moedasNovo === '1' ? valor - n : valor);
    getPalco().appendChild(cp); odoMontar(cp, antes, String(antes + n).length); num.style.visibility = 'hidden';
    const fim = () => { cp.remove(); num.style.visibility = ''; };
    return { tipo: 'saldo', box, ic, num: cp, antes, ate: antes + n, fim };
  }
  // sem saldo na tela: aviso no pé, com a moeda e "+N moedas" rolando
  const av = camada('gn-aviso', `<span class="gn-ic">${moedaHexSVG(22)}</span><b>+<span class="gn-n"></span></b><span>moedas no cofrinho</span>`);
  av.setAttribute('role', 'status'); av.setAttribute('aria-label', `Mais ${n} moedas no cofrinho`);
  const cp = av.querySelector('.gn-n'); odoMontar(cp, 0, String(n).length);
  an(av, [{ transform: 'translateY(24px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { m: M().suave });
  return { tipo: 'aviso', box: av, ic: av.querySelector('.gn-ic'), num: cp, antes: 0, ate: n, fim: async () => { await espera(1600); await an(av, [{ opacity: 1 }, { opacity: 0, transform: 'translateY(8px)' }], { d: 200, e: EI }); av.remove(); } };
}
function bate(ic, forte = false) {
  const s = ic?.querySelector('svg') || ic;
  an(s, [{ transform: 'scale(1) rotate(0)' }, { transform: `scale(${forte ? 1.32 : 1.2}) rotate(-8deg)`, offset: 0.4 }, { transform: 'scale(1) rotate(0)' }], { d: 320, e: EO, fill: 'none' });
}
// Moeda que voa girando em 3D (fica fina e larga, como moeda de verdade).
function voaMoeda(de, ate, o = {}) {
  const t = o.t || 22, m = solto(moedaHexSVG(t), t, Math.round((t * 48) / 44)); m.classList.add('mv');
  const p1 = o.p1 || [de.x + R(-50, 50), de.y - R(60, 140)], p2 = o.p2 || [ate.x + R(-30, 30), ate.y - R(40, 80)];
  const N = 36, fr = [], giro = o.giro ?? R(400, 760) * (Math.random() < 0.5 ? -1 : 1), es = o.escala || [1, 0.75];
  const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
  const P = [[de.x, de.y], p1, p2, [ate.x, ate.y]];
  const B = (x, k) => { const u = 1 - x; return u * u * u * P[0][k] + 3 * u * u * x * P[1][k] + 3 * u * x * x * P[2][k] + x * x * x * P[3][k]; };
  for (let i = 0; i <= N; i++) { const x = ease(i / N); fr.push({ transform: `translate(${B(x, 0).toFixed(1)}px,${B(x, 1).toFixed(1)}px) perspective(260px) rotateY(${(giro * x).toFixed(1)}deg) scale(${(es[0] + (es[1] - es[0]) * x).toFixed(3)})`, opacity: o.some && i > N - 3 ? (N - i) / 3 : 1 }); }
  return an(m, fr, { d: o.d || 650, e: 'linear', delay: o.delay || 0 }).then(() => m.remove());
}
// Chuva de moedas até o destino, com o número rolando no ritmo da chegada.
async function chover(de, D, k, o = {}) {
  const alvo = centro(D.ic), gap = o.gap ?? 90, d = o.d ?? 620;
  let primeira = false; const chegadas = [];
  if (calmo()) { odoPor(D.num, D.ate); return; }
  for (let i = 0; i < k; i++) {
    const ori = { x: de.x + R(-14, 14), y: de.y + R(-8, 8) };
    const p1 = o.explode ? [ori.x + R(-110, 110), ori.y - R(90, 200)] : undefined;
    chegadas.push(voaMoeda(ori, alvo, { d: d + R(-40, 60), t: o.t || 22, p1, escala: [1.05, 0.7] }).then(() => {
      if (!primeira) { primeira = true; odoIr(D.num, D.ate, Math.max(500, (k - i - 1) * gap + 420)); }
      tocarSom(o.suave ? 'moedinhaSuave' : 'moedinha', i); bate(D.ic, i === k - 1);
      if (i === k - 1) explode(alvo.x, alvo.y, { n: o.festa ? 14 : 6, tipos: ['brilho', 'polen', 'hex'], v0: 40, v1: o.festa ? 170 : 100, g: 120, vida0: 0.4, vida1: 0.9, anel: [10, o.festa ? 40 : 26], anelHex: true, anelCor: '#fff', anelLw: 2 });
    }));
    await espera(gap);
  }
  await Promise.all(chegadas); await espera(450);
}
function varre(box, d = 900) {
  if (!box || calmo()) return Promise.resolve();
  const r = box.getBoundingClientRect(), br = camada('fz-varre', '');
  br.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;border-radius:${getComputedStyle(box).borderRadius}`;
  return an(br, [{ backgroundPosition: '130% 0' }, { backgroundPosition: '-30% 0' }], { d, e: EIO }).then(() => br.remove());
}
// Fio dourado que percorre a borda do quadro do saldo.
function aro(box, d = 1100) {
  if (!box || calmo()) return Promise.resolve();
  const r = box.getBoundingClientRect(), w = r.width + 8, h = r.height + 8, sv = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  sv.setAttribute('class', 'gn-aro'); sv.setAttribute('width', w); sv.setAttribute('height', h); sv.style.left = r.left - 4 + 'px'; sv.style.top = r.top - 4 + 'px';
  sv.innerHTML = `<rect x="2" y="2" width="${w - 4}" height="${h - 4}" rx="19" fill="none" stroke="#F5B82E" stroke-width="2.5" pathLength="1" stroke-dasharray="1" stroke-dashoffset="1"/>`;
  getPalco().appendChild(sv);
  return an(sv.firstChild, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { d, e: EIO }).then(() => an(sv, [{ opacity: 1 }, { opacity: 0 }], { d: 500, delay: 250 })).then(() => sv.remove());
}

// ═══ SEÇÃO: Moedas chegando (4 degraus) ═══
// @regra a festa cresce com o valor: até 5, até 20, até 100 e acima de 100. Só acima de 100 abre tela cheia (e só para a criança).
const degrau = (n) => (n <= 5 ? 0 : n <= 20 ? 1 : n <= 100 ? 2 : 3);
async function moedasCrianca(n, origem) {
  const g = degrau(n);
  if (g === 3) return moedasGrande(n);
  const D = destino(n), W = innerWidth, pc = origem || { x: W / 2, y: innerHeight * 0.62 };
  const pill = solto(`<div class="gn-pill">${moedaHexSVG(24)}<span>+${fmt(n)}</span></div>`, 10);
  pill.style.cssText += ';width:auto;height:auto;margin:0;transform:translate(-50%,-50%)'; pill.style.left = pc.x + 'px'; pill.style.top = pc.y + 'px';
  const fp = pill.firstChild;
  tocarSom('ding');
  await an(fp, [{ transform: 'translateY(26px) scale(.3)', opacity: 0 }, { transform: 'none', opacity: 1 }], { m: M().boing });
  brilhoMoeda(fp.querySelector('svg'), 600);
  let bee = null;
  if (g === 2 && !calmo()) {
    // +50: a Mel chega voando, bate na pílula e as moedas saltam
    bee = solto(abelhaMel(58), 58); tocarSom('zumbido');
    await voar(bee, [[W + 40, pc.y - 150], [W - 10, pc.y - 170], [pc.x + 90, pc.y - 70], [pc.x + 60, pc.y - 36]], { d: 720, inclina: true, bob: 2 });
    beePousa(bee.querySelector('.fz-bee'));
    an(fp, [{ transform: 'rotate(0) scale(1)' }, { transform: 'rotate(-8deg) scale(1.12,.9)', offset: 0.3 }, { transform: 'rotate(4deg) scale(.96,1.06)', offset: 0.65 }, { transform: 'none' }], { d: 420, e: 'ease-out' });
    explode(pc.x, pc.y - 10, { n: 10, tipos: ['brilho', 'gota', 'polen'], v0: 80, v1: 200, g: 300, vida0: 0.5, vida1: 0.9 });
  } else await espera(220);
  const k = [2, 5, 12][g], gap = [160, 95, 55][g];
  if (g >= 1) setTimeout(() => varre(D.box), 300);
  const chuva = chover(pc, D, k, { gap, explode: g === 2, festa: g === 2, d: g === 2 ? 760 : 620 });
  an(fp, [{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(.6) translateY(-10px)', opacity: 0 }], { d: 360, delay: k * gap * 0.6, e: EI });
  if (bee) {
    const a = centro(D.ic);
    await voar(bee, [[pc.x + 60, pc.y - 36], [pc.x + 90, pc.y - 120], [a.x + 150, a.y + 40], [a.x + 120, a.y + 8]], { d: 820, inclina: true, bob: 2 });
    await chuva; beePousa(bee.querySelector('.fz-bee')); await beeComemora(bee.querySelector('.fz-bee'), 1);
    await voar(bee, [[a.x + 120, a.y + 8], [a.x + 150, a.y - 40], [W, -40], [W + 60, -80]], { d: 600, inclina: true });
    bee.remove();
  } else await chuva;
  if (g === 2) aro(D.box, 900);
  pill.remove(); await D.fim();
}
async function moedasGrande(n) {
  const id = 'gm' + Date.now();
  const ov = camada('fz-ov', `<div class="fz-fundo"></div><div class="fz-raios"></div><div class="fz-cx" role="dialog" aria-modal="true" aria-labelledby="${id}">
    <div class="gm-palco"><div class="gm-moeda">${moedaHexSVG(124)}</div><div class="gm-bee">${abelhaMel(70)}</div></div>
    <div class="gm-num" aria-label="Mais ${n} moedas">+<span class="gm-odo"></span></div>
    <h2 class="fz-tit" id="${id}" style="opacity:0">Que conquista!</h2><p class="fz-sub" style="opacity:0">Moedas para o seu cofrinho.</p>
    <button type="button" class="fz-btn mel">Guardar no cofrinho</button></div>`);
  const q = (s) => ov.querySelector(s), moeda = q('.gm-moeda'), msv = moeda.querySelector('svg'), odo = q('.gm-odo'), bt = q('.fz-btn'), bee = q('.gm-bee');
  odoMontar(odo, 0, String(n).length);
  an(q('.fz-fundo'), [{ clipPath: 'circle(0% at 50% 45%)' }, { clipPath: 'circle(120% at 50% 45%)' }], { d: 560 });
  an(q('.fz-raios'), [{ opacity: 0 }, { opacity: 1 }], { d: 700, delay: 300 });
  if (!calmo()) q('.fz-raios').animate([{ rotate: '0deg' }, { rotate: '360deg' }], { duration: 24000, iterations: Infinity });
  // a moedona cai do alto, amassa no chão e gira três voltas em 3D
  await an(moeda, [{ transform: 'translateY(-420px)' }, { transform: 'translateY(0)' }], { d: 520, delay: 200, e: 'cubic-bezier(.5,0,.75,0)' });
  tocarSom('moedinha', 4); vibrar([14]);
  an(moeda, [{ transform: 'scale(1.18,.82)' }, { transform: 'scale(1)' }], { m: M().boing });
  const pm = centro(moeda); explode(pm.x, pm.y + 50, { n: 14, ang: -Math.PI / 2, abre: 1.2, v0: 140, v1: 300, g: 600, tipos: ['brilho', 'polen', 'hex'], vida0: 0.5, vida1: 1 });
  tocarSom('varinha');
  an(msv, [{ transform: 'perspective(700px) rotateY(0)' }, { transform: 'perspective(700px) rotateY(1080deg)' }], { d: 1700, e: 'cubic-bezier(.15,.65,.2,1)' });
  await odoIr(odo, n, 1700, { tique: { passo: Math.max(1, Math.round(n / 14)), som: 'moedinha' } });
  tocarSom('fanfarra'); vibrar();
  brilhoMoeda(msv, 800);
  explode(pm.x, pm.y, { n: 30, abre: Math.PI, v0: 200, v1: 440, g: 520, tipos: ['moeda', 'hex', 'brilho', 'fita', 'moeda', 'gota'], vida0: 1, vida1: 1.8, anel: [40, 120], anelHex: true, anelCor: '#ffe089', anelLw: 4 });
  an(q('.gm-num'), [{ transform: 'scale(1)' }, { transform: 'scale(1.25)', offset: 0.35 }, { transform: 'scale(1)' }], { d: 520, e: 'cubic-bezier(.3,1.4,.5,1)' });
  if (!calmo()) {
    setTimeout(() => tocarSom('zumbido'), 80);
    await an(bee, [{ opacity: 0, transform: 'translate(-120px,80px) scale(.5) rotate(-20deg)' }, { opacity: 1, transform: 'translate(-60px,-30px) scale(.9) rotate(10deg)', offset: 0.5 }, { opacity: 1, transform: 'none' }], { d: 760, e: EIO });
    beePousa(bee.querySelector('.fz-bee')); beeComemora(bee.querySelector('.fz-bee'), 2);
  } else bee.style.opacity = 1;
  an(q('.fz-tit'), [{ opacity: 0, transform: 'translateY(14px) scale(.8)' }, { opacity: 1, transform: 'none' }], { m: M().boing });
  an(q('.fz-sub'), [{ opacity: 0 }, { opacity: 1 }], { d: 300, delay: 150 });
  mostraBotao(bt, 300);
  let viva = true;
  (async () => { while (viva && !calmo()) { await an(moeda, [{ transform: 'translateY(0)' }, { transform: 'translateY(-6px)' }, { transform: 'translateY(0)' }], { d: 2200, e: 'ease-in-out', fill: 'none' }); if (viva) brilhoMoeda(msv, 800); } })();
  await new Promise((r) => { bt.addEventListener('click', r, { once: true }); });
  viva = false;
  // ao guardar: a moedona some e uma chuva de moedinhas voa até o saldo
  const de = centro(moeda);
  await an(ov, [{ opacity: 1 }, { opacity: 0 }], { d: 360 });
  ov.remove();
  const D = destino(n);
  await chover(de, D, 16, { gap: 45, explode: true, festa: true, d: 780 });
  varre(D.box); aro(D.box, 1000); await D.fim();
}
// Adolescente e adulto (e criança no Jeito Calmo): discreto, sem tela cheia.
async function moedasCalma(n, { mel = false } = {}) {
  const g = degrau(n), D = destino(n), num = centro(D.num), a = centro(D.ic);
  const pl = solto(`<div class="gn-mini">+${fmt(n)}</div>`, 10); pl.style.cssText += ';width:auto;height:auto;margin:0';
  const x = Math.min(innerWidth - 40, num.x + num.w / 2 + 34), y = D.tipo === 'aviso' ? num.y - 30 : num.y;
  if (D.tipo === 'saldo') an(pl.firstChild, [{ transform: `translate(${x}px,${y + 16}px) translate(-50%,-50%) scale(.5)`, opacity: 0 }, { transform: `translate(${x}px,${y - 6}px) translate(-50%,-50%) scale(1)`, opacity: 1, offset: 0.22 }, { transform: `translate(${x}px,${y - 14}px) translate(-50%,-50%)`, opacity: 1, offset: 0.8 }, { transform: `translate(${x}px,${y - 26}px) translate(-50%,-50%) scale(.9)`, opacity: 0 }], { d: 2000, e: EO }).then(() => pl.remove());
  else pl.remove();
  const sv = D.ic.querySelector('svg') || D.ic;
  if (g === 3) { an(D.box, [{ transform: 'none' }, { transform: 'translateY(-3px) scale(1.02)', offset: 0.3 }, { transform: 'translateY(-3px) scale(1.02)', offset: 0.8 }, { transform: 'none' }], { d: 2400, e: EIO }); vibrar([16]); }
  an(sv, [{ transform: 'perspective(200px) rotateY(0)' }, { transform: `perspective(200px) rotateY(${g === 3 ? 720 : 360}deg)` }], { d: g === 3 ? 1500 : 800, e: 'cubic-bezier(.2,.7,.2,1)', fill: 'none' }).then(() => brilhoMoeda(sv, 700));
  // Jeito Calmo da criança: a Mel pequena espia do lado do saldo e acena uma vez
  if (mel && !calmo()) {
    const b = solto(abelhaMel(40), 40); tocarSom('zumbido');
    voar(b, [[innerWidth + 30, a.y - 60], [innerWidth - 20, a.y - 70], [a.x + 70, a.y - 40], [a.x + 44, a.y - 26]], { d: 700, inclina: true, bob: 2 })
      .then(() => beeComemora(b.querySelector('.fz-bee'), 1))
      .then(() => voar(b, [[a.x + 44, a.y - 26], [a.x + 70, a.y - 70], [innerWidth, a.y - 90], [innerWidth + 40, a.y - 100]], { d: 600, inclina: true }))
      .then(() => b.remove());
  }
  if (g >= 1 && !calmo()) {
    const k = g === 1 ? 3 : 5, de = { x, y: y - 4 };
    for (let i = 0; i < k; i++) { voaMoeda(de, a, { t: 14, d: 520, p1: [de.x - 10, de.y - 30 - i * 4], p2: [a.x + 30, a.y - 24], giro: 360, escala: [0.9, 0.6], some: true }).then(() => tocarSom('moedinhaSuave', i)); await espera(110); }
  } else tocarSom('moedinhaSuave', 2);
  const conta = odoIr(D.num, D.ate, [600, 900, 1200, 1600][g], { ease: 'io' });
  if (g >= 1) varre(D.box, 1000);
  if (g >= 2) { setTimeout(() => tocarSom('cristal'), 500); aro(D.box, 1200); setTimeout(() => explode(a.x, a.y, { n: g === 3 ? 8 : 4, tipos: ['brilho'], v0: 20, v1: 60, g: 0, vida0: 0.7, vida1: 1.1, escalona: 0.08, brilhoCor: '#ffe7a3' }), 700); }
  await conta; await espera(500); await D.fim();
}

// ═══ SEÇÃO: Subiu de nível ═══
function trilha(cheios, total) {
  return `<div class="tr">${Array.from({ length: total }, (_, k) => k + 1).map((i) => `${i > 1 ? `<i class="tr-l ${i <= cheios ? 'on' : ''}"><b></b></i>` : ''}<span class="tr-no" data-i="${i}">${noTrilhaSVG(i, i <= cheios)}</span>`).join('')}</div>`;
}
async function encherNo(no, linha) {
  if (linha) { await an(linha.querySelector('b'), [{ width: '0%' }, { width: '100%' }], { d: 380, e: EIO }); linha.classList.add('on'); }
  const svg = no.querySelector('svg'); svg.style.transformOrigin = '50% 55%';
  const b = svg.querySelector('.no-b'); b.removeAttribute('stroke-dasharray'); b.setAttribute('stroke', '#fff');
  an(svg.querySelector('.no-mel'), [{ transform: 'translateY(40px)' }, { transform: 'translateY(0)' }], { d: 620, e: EIO });
  await espera(380); svg.querySelector('.no-t').setAttribute('fill', '#13203a');
  an(svg, [{ transform: 'scale(1)' }, { transform: 'scale(1.32)', offset: 0.35 }, { transform: 'scale(1)' }], { d: 560, e: 'cubic-bezier(.3,1.4,.5,1)' });
  const p = centro(svg); explode(p.x, p.y, { n: 12, abre: Math.PI, v0: 80, v1: 200, g: 380, tipos: ['brilho', 'gota', 'hex', 'polen'], anel: [14, 40], anelHex: true, anelCor: '#ffe089', vida0: 0.6, vida1: 1.1 });
}
// A Mel traz uma gota de mel e enche o favo.
async function melEnche(no, linha, doLado = 'esq') {
  if (calmo()) return encherNo(no, linha);
  const W = innerWidth, pn = centro(no), s = solto(abelhaMel(56) + `<div class="fz-leva">${gotaSVG(20)}</div>`, 56);
  tocarSom('zumbido');
  const x0 = doLado === 'esq' ? -50 : W + 50;
  await voar(s, [[x0, pn.y + 120], [doLado === 'esq' ? W * 0.2 : W - 10, pn.y + 160], [pn.x + (doLado === 'esq' ? -70 : 70), pn.y - 10], [pn.x, pn.y - 46]], { d: 880, inclina: true, bob: 2 });
  beePousa(s.querySelector('.fz-bee'));
  const gt = s.querySelector('.fz-leva'); await an(gt, [{ transform: 'translateY(0) scale(1)' }, { transform: 'translateY(34px) scale(.6)', opacity: 0.4 }], { d: 260, e: EI }); gt.remove();
  tocarSom('ding'); await encherNo(no, linha);
  voar(s, [[pn.x, pn.y - 46], [pn.x + 60, pn.y - 110], [doLado === 'esq' ? W - 20 : 20, pn.y - 60], [doLado === 'esq' ? W + 60 : -60, pn.y - 40]], { d: 620, inclina: true }).then(() => s.remove());
}
async function premioNoCofre(ov, de, premio, k) {
  const q = (s) => ov.querySelector(s), cof = q('.fz-cofre');
  if (!cof) return;
  await an(cof, [{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], { m: M().pop, delay: 500 });
  if (calmo()) { odoPor(q('.fz-cof-n'), premio); return; }
  const alvo = centro(q('.fz-cmo')); let i0 = 0;
  for (let i = 0; i < k; i++) {
    voaMoeda({ x: de.x + R(-20, 20), y: de.y }, alvo, { d: 560, t: 20, p1: [de.x + R(-60, 60), de.y - 60], p2: [alvo.x - 30, alvo.y - 70] }).then(() => {
      tocarSom('moedinha', i); if (!i0++) odoIr(q('.fz-cof-n'), premio, 700);
      an(q('.fz-cmo svg'), [{ transform: 'scale(1.3)' }, { transform: 'scale(1)' }], { m: M().pop, fill: 'none' });
    });
    await espera(95);
  }
  await espera(800);
}
const cofreHTML = (premio) => (premio > 0 ? `<div class="fz-cofre" style="opacity:0"><span class="fz-cmo">${moedaHexSVG(24)}</span><div><small>No cofrinho</small><b>+<span class="fz-cof-n"></span> moedas</b></div></div>` : '');
async function nivelCrianca({ nivel, total = 3, jornada = '', premio = 0, proximo = '' }) {
  const id = 'nv' + Date.now();
  const ov = camada('fz-ov', `<div class="fz-fundo"></div><div class="fz-raios" style="top:44%"></div><div class="fz-cx" role="dialog" aria-modal="true" aria-labelledby="${id}">
    ${jornada ? `<span class="fz-eyb">Jornada ${esc(jornada)}</span>` : ''}${trilha(nivel - 1, total)}
    <div class="md-palco"><div class="md-giro" style="opacity:0">${medalhaSVG(nivel, 140)}</div><div class="md-bee">${abelhaMel(64)}</div></div>
    <h2 class="fz-tit" id="${id}" style="opacity:0">Você subiu de nível!</h2><p class="fz-sub" style="opacity:0">Agora você está no nível ${nivel} de ${total}.</p>
    ${proximo && nivel < total ? `<p class="fz-prox" style="opacity:0">Próximo: ${esc(proximo)}</p>` : ''}
    ${cofreHTML(premio)}<button type="button" class="fz-btn mel">Continuar</button></div>`);
  const q = (s) => ov.querySelector(s), giro = q('.md-giro'), md = giro.querySelector('svg'), bt = q('.fz-btn'), bee = q('.md-bee');
  if (q('.fz-cof-n')) odoMontar(q('.fz-cof-n'), 0, String(premio).length);
  an(q('.fz-fundo'), [{ clipPath: 'circle(0% at 50% 40%)' }, { clipPath: 'circle(120% at 50% 40%)' }], { d: 560 });
  an(q('.fz-raios'), [{ opacity: 0 }, { opacity: 1 }], { d: 700, delay: 300 });
  if (!calmo()) q('.fz-raios').animate([{ rotate: '0deg' }, { rotate: '360deg' }], { duration: 24000, iterations: Infinity });
  if (q('.fz-eyb')) an(q('.fz-eyb'), [{ opacity: 0, transform: 'translateY(-8px)' }, { opacity: 1, transform: 'none' }], { d: 400, delay: 250 });
  await an(q('.tr'), [{ opacity: 0, transform: 'translateY(-12px) scale(.9)' }, { opacity: 1, transform: 'none' }], { m: M().pop, delay: 300 });
  const no = q(`.tr-no[data-i="${nivel}"]`);
  await melEnche(no, no.previousElementSibling, 'esq');
  // a medalha nasce do favo, cresce girando e o número vira do antigo para o novo
  tocarSom('subida'); vibrar();
  giro.style.opacity = 1;
  an(giro, [{ transform: 'translateY(-150px) scale(.25)', opacity: 0 }, { transform: 'translateY(0) scale(1)', opacity: 1 }], { m: M().boing });
  await an(md, [{ transform: 'perspective(800px) rotateY(0)' }, { transform: 'perspective(800px) rotateY(720deg)' }], { d: 1300, e: 'cubic-bezier(.15,.65,.2,1)' });
  const velho = md.querySelector('.md-velho'), nv = md.querySelector('.md-novo');
  await an(velho, [{ transform: 'scaleY(1)' }, { transform: 'scaleY(0)' }], { d: 160, e: EI }); velho.style.opacity = 0;
  tocarSom('fanfarra');
  an(nv, [{ transform: 'scaleY(0)' }, { transform: 'scaleY(1)' }], { m: M().boing }); nv.style.transform = 'none';
  an(md, [{ transform: 'scale(1)' }, { transform: 'scale(1.12)', offset: 0.3 }, { transform: 'scale(1)' }], { d: 520, e: 'cubic-bezier(.3,1.4,.5,1)' });
  brilhoMoeda(md, 900, 150);
  const pm = centro(giro), W = innerWidth, H = innerHeight;
  explode(pm.x, pm.y, { n: 22, abre: Math.PI, v0: 160, v1: 360, g: 480, tipos: ['hex', 'brilho', 'fita', 'gota', 'polen'], vida0: 0.9, vida1: 1.6, anel: [50, 130], anelHex: true, anelCor: '#ffe089', anelLw: 4 });
  canhao(0, H, -Math.PI / 3); canhao(W, H, (-2 * Math.PI) / 3);
  if (!calmo()) { setTimeout(() => tocarSom('zumbido'), 200); an(bee, [{ opacity: 0, transform: 'translate(90px,-60px) scale(.5) rotate(20deg)' }, { opacity: 1, transform: 'none' }], { d: 700, delay: 250, e: EIO }).then(() => { beePousa(bee.querySelector('.fz-bee')); beeComemora(bee.querySelector('.fz-bee'), 2); }); }
  else bee.style.opacity = 1;
  an(q('.fz-tit'), [{ opacity: 0, transform: 'translateY(14px) scale(.8)' }, { opacity: 1, transform: 'none' }], { m: M().boing, delay: 150 });
  an(q('.fz-sub'), [{ opacity: 0 }, { opacity: 1 }], { d: 300, delay: 300 });
  // mostrar o próximo nível: o favo seguinte pisca e aparece o que falta
  const prox = q(`.tr-no[data-i="${nivel + 1}"] svg`);
  if (prox && !calmo()) an(prox, [{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(1.18)', opacity: 0.6, offset: 0.5 }, { transform: 'scale(1)', opacity: 1 }], { d: 900, delay: 900, e: 'ease-in-out', it: 2 });
  if (q('.fz-prox')) an(q('.fz-prox'), [{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { m: M().suave, delay: 900 });
  await premioNoCofre(ov, pm, premio, 5);
  mostraBotao(bt);
  await fechaCom(ov, bt);
}
// Adolescente e adulto: cartão discreto (igual ao de desafio cumprido) com o anel do Cofre em partes, uma por nível.
async function cartaoAnel({ feitos, total, depois, jornada, premio, fim, motivo, proximo, mel }) {
  const id = 'nc' + Date.now();
  const titulo = fim ? 'Jornada concluída' : `Nível ${depois} alcançado`;
  const rodape = fim ? 'Você manteve o ritmo do começo ao fim.' : proximo ? `Próximo passo: ${proximo}` : depois >= total ? 'Último nível: cumprindo este, a jornada fica completa.' : '';
  const ov = camada('fz-ov', `<div class="fz-fundo claro"></div><div class="fz-card nvc" role="dialog" aria-modal="true" aria-labelledby="${id}">
    <div class="nvc-top"><div class="nvc-anel">${anelNivelSVG(feitos, total, fim ? total : depois - 1)}</div>
      <div class="fz-tx">${jornada ? `<small class="eyb">Jornada ${esc(jornada)}</small>` : ''}<b id="${id}">${titulo}</b>${motivo ? `<small>${esc(motivo)}</small>` : ''}<span class="fz-chip" style="opacity:0">${fim ? 'Concluída' : `Nível ${depois} de ${total}`}</span></div></div>
    ${premio > 0 ? `<div class="nvc-pr" style="opacity:0">${moedaHexSVG(20)}<b>+<span class="nvc-n"></span>&nbsp;moedas</b><span style="margin-left:auto">no cofrinho</span></div>` : ''}
    ${rodape ? `<p>${esc(rodape)}</p>` : ''}
    <div class="balao-bts"><button type="button" class="btn fz-ok">Ok</button></div></div>`);
  const q = (s) => ov.querySelector(s), card = q('.fz-card'), sv = q('.nvc-anel svg'), selo = sv.querySelector('.selo');
  if (q('.nvc-n')) odoMontar(q('.nvc-n'), 0, String(premio).length);
  an(q('.fz-fundo'), [{ opacity: 0 }, { opacity: 1 }], { d: 240 });
  await an(card, [{ opacity: 0, transform: 'translateY(20px)' }, { opacity: 1, transform: 'none' }], { m: M().suave });
  await espera(150);
  // o anel anda até o nível novo
  const prog = sv.querySelector('.prog'), ponta = sv.querySelector('.ponta'), f0 = feitos / total, f1 = fim ? 1 : depois / total;
  const pos = (f) => { const [x, y] = hexPonto(70, 70, 46, f); return `translate(${x.toFixed(2)}px,${y.toFixed(2)}px)`; };
  an(prog, [{ strokeDashoffset: 1 - f0 }, { strokeDashoffset: 1 - f1 }], { d: 1000, e: EIO });
  const fr = []; for (let k = 0; k <= 24; k++) fr.push({ transform: pos(f0 + ((f1 - f0) * k) / 24) });
  await an(ponta, fr, { d: 1000, e: EIO }); prog.setAttribute('stroke-dashoffset', 1 - f1);
  tocarSom('cristal'); if (fim) vibrar([16]);
  // o selo do meio vira como uma moeda e mostra o número novo (ou o check, no fim da jornada)
  await an(selo, [{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }], { d: 220, e: EI });
  if (fim) { sv.querySelector('.sn').setAttribute('opacity', '0'); sv.querySelector('.sck').setAttribute('opacity', '1'); an(ponta, [{ opacity: 1 }, { opacity: 0 }], { d: 300 }); }
  else sv.querySelector('.sn').textContent = depois;
  an(selo, [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { m: M().pop });
  const pa = centro(sv);
  explode(pa.x, pa.y, { n: fim ? 10 : 0, tipos: ['brilho'], v0: 50, v1: 110, g: 0, vida0: 0.7, vida1: 1.2, escalona: 0.04, brilhoCor: '#ffe7a3', anel: [30, 58], anelHex: true, anelCor: fim ? '#F5B82E' : '#1a6fe0', anelLw: 1.8, anelA: 0.6 });
  if (fim) { setTimeout(() => tocarSom('acorde'), 250); an(prog, [{ strokeWidth: 10 }, { strokeWidth: 14, offset: 0.4 }, { strokeWidth: 10 }], { d: 900, e: 'ease-in-out', fill: 'none' }); }
  if (mel && !calmo()) { const b = solto(abelhaMel(40), 40); const c = centro(card); voar(b, [[innerWidth + 30, c.y - c.h / 2 - 30], [innerWidth - 30, c.y - c.h / 2 - 50], [c.x + c.w / 2 - 10, c.y - c.h / 2 - 20], [c.x + c.w / 2 - 24, c.y - c.h / 2 - 8]], { d: 700, inclina: true, bob: 2 }).then(() => beeComemora(b.querySelector('.fz-bee'), 1)); ov.appendChild(b); }
  an(q('.fz-chip'), [{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { m: M().suave, delay: 200 });
  const br = document.createElement('div'); br.className = 'fz-varre dentro'; card.appendChild(br);
  an(br, [{ backgroundPosition: '130% 0' }, { backgroundPosition: '-30% 0' }], { d: 1000, delay: 250, e: EIO }).then(() => br.remove());
  if (q('.nvc-pr')) {
    await an(q('.nvc-pr'), [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { m: M().suave, delay: 350 });
    const mo = q('.nvc-pr svg'); an(mo, [{ transform: 'perspective(200px) rotateY(0)' }, { transform: 'perspective(200px) rotateY(360deg)' }], { d: 800, e: 'cubic-bezier(.2,.7,.2,1)', fill: 'none' }).then(() => brilhoMoeda(mo, 600));
    odoIr(q('.nvc-n'), premio, 900, { ease: 'io', tique: { passo: Math.max(1, Math.round(premio / 5)), som: 'moedinhaSuave' } });
  }
  q('.fz-ok').focus({ preventScroll: true });
  await fechaCom(ov, q('.fz-ok'));
}

// ═══ SEÇÃO: Jornada concluída (criança) ═══
async function jornadaCrianca({ jornada = '', total = 3, premio = 0, icone = '' }) {
  const id = 'jr' + Date.now();
  const xs = total === 1 ? [0] : Array.from({ length: Math.min(total, 5) }, (_, k) => -46 + (92 * k) / (Math.min(total, 5) - 1));
  const ov = camada('fz-ov', `<div class="fz-fundo"></div><div class="fz-raios" style="top:48%"></div><div class="fz-cx" role="dialog" aria-modal="true" aria-labelledby="${id}">
    ${jornada ? `<span class="fz-eyb">Jornada ${esc(jornada)}</span>` : ''}${trilha(total - 1, total)}
    <div class="sl-palco"><div class="fz-selo-alvo" style="visibility:hidden">${seloFavo({ nome: jornada || 'Jornada', icone, largura: 140 })}<div class="coroa">${xs.map((x) => favinhoSVG(28, `class="cr" style="transform:translate(${x.toFixed(1)}px,${Math.abs(x) < 1 ? -14 : -14 + Math.abs(x) / 3.3}px);opacity:0"`)).join('')}</div></div></div>
    <h2 class="fz-tit" id="${id}" style="opacity:0">Jornada concluída!</h2><p class="fz-sub" style="opacity:0">Você completou os ${total} níveis${jornada ? ` de ${esc(jornada)}` : ''}.</p>
    ${cofreHTML(premio)}<button type="button" class="fz-btn mel">Guardar na coleção</button></div>`);
  const q = (s) => ov.querySelector(s), alvo = q('.fz-selo-alvo'), selo = alvo.querySelector('.fz-selo'), bt = q('.fz-btn');
  if (q('.fz-cof-n')) odoMontar(q('.fz-cof-n'), 0, String(premio).length);
  an(q('.fz-fundo'), [{ clipPath: 'circle(0% at 50% 40%)' }, { clipPath: 'circle(120% at 50% 40%)' }], { d: 560 });
  an(q('.fz-raios'), [{ opacity: 0 }, { opacity: 1 }], { d: 700, delay: 300 });
  if (!calmo()) q('.fz-raios').animate([{ rotate: '0deg' }, { rotate: '-360deg' }], { duration: 26000, iterations: Infinity });
  if (q('.fz-eyb')) an(q('.fz-eyb'), [{ opacity: 0 }, { opacity: 1 }], { d: 400, delay: 250 });
  await an(q('.tr'), [{ opacity: 0, transform: 'translateY(-12px) scale(.9)' }, { opacity: 1, transform: 'none' }], { m: M().pop, delay: 300 });
  const nos = [...ov.querySelectorAll('.tr-no')], ult = nos[nos.length - 1];
  await melEnche(ult, ult.previousElementSibling, 'dir');
  // os favos acendem um a um (escadinha) e voam juntos para virar o selo
  for (let i = 0; i < nos.length; i++) {
    const s = nos[i].querySelector('svg'); tocarSom('degrau', i);
    an(s, [{ transform: 'scale(1)', filter: 'brightness(1)' }, { transform: 'scale(1.3)', filter: 'brightness(1.35)', offset: 0.4 }, { transform: 'scale(1)', filter: 'brightness(1)' }], { d: 420, e: 'cubic-bezier(.3,1.4,.5,1)' });
    await espera(200);
  }
  await espera(200);
  const ps = centro(alvo);
  await Promise.all(nos.map((no, i) => { const p = centro(no); return an(no, [{ transform: 'none', opacity: 1 }, { transform: `translate(${ps.x - p.x}px,${ps.y - p.y}px) scale(.4) rotate(${(i - (nos.length - 1) / 2) * 90}deg)`, opacity: 0 }], { d: 520, e: EI, delay: i * 40 }); }));
  q('.tr').style.visibility = 'hidden';
  explode(ps.x, ps.y, { n: 0, anel: [10, 120], anelHex: true, anelCor: '#fff', anelLw: 5 });
  // o selo da jornada desce como um carimbo (o mesmo selo Favo dos desafios)
  alvo.style.visibility = 'visible'; tocarSom('fanfarra'); vibrar();
  await an(selo, [{ transform: 'scale(1.7) rotate(-14deg)', opacity: 0 }, { transform: 'scale(.9) rotate(2deg)', opacity: 1 }], { d: 300, e: 'cubic-bezier(.55,0,.8,.3)' });
  an(selo, [{ transform: 'scale(.9) rotate(2deg)' }, { transform: 'scale(1) rotate(0)' }], { m: M().boing });
  an(q('.fz-cx'), [{ transform: 'translateY(0)' }, { transform: 'translateY(5px)' }, { transform: 'translateY(0)' }], { d: 160, e: 'ease-out' });
  const W = innerWidth, H = innerHeight;
  explode(ps.x, ps.y, { n: 24, abre: Math.PI, v0: 140, v1: 320, g: 360, tipos: ['brilho', 'hex', 'polen', 'gota'], anel: [50, 120], anelHex: true, anelCor: '#F5B82E', anelLw: 4, vida0: 0.7, vida1: 1.2 });
  setTimeout(() => { tocarSom('varinha'); canhao(0, H, -Math.PI / 3); canhao(W, H, (-2 * Math.PI) / 3); }, 350);
  setTimeout(() => beeComemora(selo.querySelector('.fz-bee'), 2), 300);
  // a coroa: um favinho por nível conquistado pousa em cima do selo
  [...ov.querySelectorAll('.cr')].forEach((c, i) => { const tr = c.style.transform; setTimeout(() => tocarSom('degrau', i + 1), 700 + i * 160); an(c, [{ transform: `${tr} translateY(-30px) scale(.2)`, opacity: 0 }, { transform: tr, opacity: 1 }], { m: M().boing, delay: 700 + i * 160 }); });
  an(q('.fz-tit'), [{ opacity: 0, transform: 'translateY(14px) scale(.8)' }, { opacity: 1, transform: 'none' }], { m: M().boing, delay: 250 });
  an(q('.fz-sub'), [{ opacity: 0 }, { opacity: 1 }], { d: 300, delay: 400 });
  await espera(500);
  await premioNoCofre(ov, ps, premio, 7);
  mostraBotao(bt);
  await fechaCom(ov, bt);
}

// ═══ SEÇÃO: Fila (juntar ganhos e uma comemoração por vez) ═══
// @regra ganhos que chegam juntos (menos de 0,8 s entre um e outro, ou enquanto outra comemoração está na tela) viram
//        UMA animação com a soma. Nível e jornada esperam a vez e nunca se sobrepõem.
let fila = Promise.resolve(), soma = 0, origemSoma = null, timerSoma = null;
const naFila = (fn) => (fila = fila.then(() => { estilos(); return fn(); }).catch(() => {}));
// perfil: { crianca, calmo } (calmo = Jeito Calmo da criança).
export function moedas(n, perfil = {}, de = null) {
  soma += n; origemSoma = origemSoma || de;
  clearTimeout(timerSoma);
  timerSoma = setTimeout(() => {
    const total = soma, o = origemSoma; soma = 0; origemSoma = null;
    naFila(() => (perfil.crianca && !perfil.calmo ? moedasCrianca(total, o) : moedasCalma(total, { mel: perfil.crianca && perfil.calmo })));
  }, 800);
}
export function nivel(d, perfil = {}) {
  naFila(async () => {
    if (perfil.crianca && !perfil.calmo) await nivelCrianca(d);
    else await cartaoAnel({ feitos: d.nivel - 1, total: d.total || 3, depois: d.nivel, jornada: d.jornada, premio: d.premio, motivo: d.motivo, proximo: d.proximo, mel: perfil.crianca && perfil.calmo });
    // depois do quadro, o saldo da tela (se houver) conta as moedas do prêmio, sem outra festa
    if (d.premio > 0) await moedasCalma(d.premio, { mel: false });
  });
}
export function jornada(d, perfil = {}) {
  naFila(async () => {
    if (perfil.crianca && !perfil.calmo) await jornadaCrianca(d);
    else await cartaoAnel({ feitos: (d.total || 3) - 1, total: d.total || 3, depois: d.total || 3, jornada: d.jornada, premio: d.premio, motivo: d.motivo, fim: true, mel: perfil.crianca && perfil.calmo });
    if (d.premio > 0) await moedasCalma(d.premio, { mel: false });
  });
}
