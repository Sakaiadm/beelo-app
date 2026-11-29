// @arquivo  moeda.js: desenhos (SVG em texto) da moeda do beelo e das peças de nível e jornada.
// @tipo     regra
// @usado-por components/MoedaHex.js, lib/moedasAnim.js, lib/festaAnim.js, public/cofrinho-mel.js (cópia do desenho)
// @cuidado  só desenha (não mexe na tela); pode rodar no servidor. Cada chamada cria ids novos de gradiente,
//           então duas moedas na mesma tela não brigam entre si.
// @decisao  29/11 Thomas aprovou "uma moeda só em todo o beelo": hexágono de mel com o check do símbolo em relevo,
//           borda grossa (3D), chanfro claro e reflexo. Os favos de nível usam o mesmo desenho, com o número no lugar do check.

let uid = 0;
const novoId = (p) => `${p}${(++uid).toString(36)}${Math.random().toString(36).slice(2, 6)}`;
export const HEXP = (cx, cy, r) => { let d = ''; for (let i = 0; i < 6; i++) { const a = (Math.PI / 3) * i - Math.PI / 2; d += (i ? 'L' : 'M') + (cx + Math.cos(a) * r).toFixed(2) + ' ' + (cy + Math.sin(a) * r).toFixed(2); } return d + 'Z'; };
const FONTE = 'Plus Jakarta Sans, system-ui, sans-serif';

// ═══ SEÇÃO: Moeda ═══
// Moeda do beelo (viewBox 44x48). O <g class="mh-br"> é o reflexo: anime translateX de -40px a 60px para ele passar.
export function moedaHexSVG(t = 26, cls = 'mh') {
  const u = novoId('mo');
  return `<svg class="${cls}" width="${t}" height="${Math.round((t * 48) / 44)}" viewBox="0 0 44 48" aria-hidden="true" style="overflow:visible"><defs>
  <radialGradient id="${u}f" cx="34%" cy="28%" r="82%"><stop offset="0" stop-color="#fff5cc"/><stop offset=".34" stop-color="#ffd457"/><stop offset=".72" stop-color="#F5B82E"/><stop offset="1" stop-color="#d98a0c"/></radialGradient>
  <linearGradient id="${u}b" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#9a5604"/><stop offset=".35" stop-color="#d48a0c"/><stop offset=".62" stop-color="#e8a317"/><stop offset="1" stop-color="#8f5204"/></linearGradient>
  <clipPath id="${u}k"><path d="${HEXP(22, 22, 19.5)}"/></clipPath></defs>
  <path d="${HEXP(22, 26.5, 19.5)}" fill="url(#${u}b)"/>
  <path d="${HEXP(22, 22, 19.5)}" fill="url(#${u}f)" stroke="#fff1bd" stroke-width=".9" stroke-linejoin="round"/>
  <path d="${HEXP(22, 22, 14.6)}" fill="none" stroke="#c98510" stroke-opacity=".55" stroke-width="1.2" stroke-linejoin="round" transform="translate(0 .8)"/>
  <path d="${HEXP(22, 22, 14.6)}" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="1.2" stroke-linejoin="round"/>
  <path d="m14.4 23.6 5.1 5.1 10-11" fill="none" stroke="#b5700a" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round" opacity=".55"/>
  <path d="m14.4 22.4 5.1 5.1 10-11" fill="none" stroke="#fffbe8" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>
  <g clip-path="url(#${u}k)"><g class="mh-br" style="transform:translateX(-40px)"><rect x="4" y="-6" width="9" height="60" fill="#fff" opacity=".6" transform="skewX(-20)"/></g></g>
  </svg>`;
}

// ═══ SEÇÃO: Favos de nível (cartão da jornada) ═══
// Mesmo desenho da moeda, com o número. Nível feito = mel; ainda não feito = azul-claro. viewBox 44x50.
export function favoNivelSVG(i, feito, t = 38) {
  const u = novoId('fn');
  const c = feito ? { f0: '#fff5cc', f1: '#ffd457', f2: '#F5B82E', f3: '#d98a0c', b0: '#9a5604', b1: '#d48a0c', b2: '#e8a317', bev: '#c98510', txt: '#13203a', luz: '#fff6d0', borda: '#fff1bd' }
    : { f0: '#ffffff', f1: '#eef5ff', f2: '#dceafc', f3: '#b9d4f6', b0: '#7fa6db', b1: '#a9c8f1', b2: '#bcd6f7', bev: '#8fb5e8', txt: '#5a6880', luz: '#ffffff', borda: '#ffffff' };
  return `<svg class="fn" width="${t}" height="${Math.round((t * 50) / 44)}" viewBox="0 0 44 50" aria-hidden="true" style="overflow:visible"><defs>
  <radialGradient id="${u}f" cx="34%" cy="28%" r="82%"><stop offset="0" stop-color="${c.f0}"/><stop offset=".34" stop-color="${c.f1}"/><stop offset=".72" stop-color="${c.f2}"/><stop offset="1" stop-color="${c.f3}"/></radialGradient>
  <linearGradient id="${u}b" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${c.b0}"/><stop offset=".35" stop-color="${c.b1}"/><stop offset=".62" stop-color="${c.b2}"/><stop offset="1" stop-color="${c.b0}"/></linearGradient>
  <clipPath id="${u}k"><path d="${HEXP(22, 22, 19.5)}"/></clipPath></defs>
  <ellipse cx="22" cy="47" rx="14" ry="2.4" fill="#13203a" opacity=".1"/>
  <path d="${HEXP(22, 26.5, 19.5)}" fill="url(#${u}b)"/>
  <path d="${HEXP(22, 22, 19.5)}" fill="url(#${u}f)" stroke="${c.borda}" stroke-width=".9" stroke-linejoin="round"/>
  <path d="${HEXP(22, 22, 14.6)}" fill="none" stroke="${c.bev}" stroke-opacity=".55" stroke-width="1.2" stroke-linejoin="round" transform="translate(0 .8)"/>
  <path d="${HEXP(22, 22, 14.6)}" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="1.2" stroke-linejoin="round"/>
  <text x="22" y="29" text-anchor="middle" font-family="${FONTE}" font-size="18" font-weight="800" fill="${c.luz}" opacity=".9">${i}</text>
  <text x="22" y="28" text-anchor="middle" font-family="${FONTE}" font-size="18" font-weight="800" fill="${c.txt}">${i}</text>
  <g clip-path="url(#${u}k)"><g class="mh-br" style="transform:translateX(-40px)"><rect x="4" y="-6" width="9" height="60" fill="#fff" opacity="${feito ? 0.6 : 0.8}" transform="skewX(-20)"/></g></g>
  </svg>`;
}

// ═══ SEÇÃO: Peças das comemorações de nível e jornada ═══
// Medalha de nível (criança): hexágono grosso com borda azul em 3D, mel por dentro, "NÍVEL" e o número em relevo.
// Traz o número antigo (.md-velho) e o novo (.md-novo, começa achatado) para a animação virar um no outro.
export function medalhaSVG(n, t = 140) {
  const u = novoId('md');
  const num = (v, cls, extra = '') => `<g class="md-n ${cls}" ${extra}><text x="80" y="114" text-anchor="middle" font-family="${FONTE}" font-weight="800" font-size="62" fill="#fff6d0">${v}</text><text x="80" y="111" text-anchor="middle" font-family="${FONTE}" font-weight="800" font-size="62" fill="#13203a">${v}</text></g>`;
  return `<svg class="md" width="${t}" height="${Math.round((t * 178) / 160)}" viewBox="0 0 160 178" aria-hidden="true" style="overflow:visible"><defs>
  <linearGradient id="${u}a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5aa0ff"/><stop offset=".45" stop-color="#1a6fe0"/><stop offset="1" stop-color="#0f4fae"/></linearGradient>
  <linearGradient id="${u}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe089"/><stop offset=".55" stop-color="#F5B82E"/><stop offset="1" stop-color="#e3a01c"/></linearGradient>
  <clipPath id="${u}k"><path d="${HEXP(80, 84, 55)}"/></clipPath></defs>
  <path d="${HEXP(80, 100, 66)}" fill="#0b2a5a" opacity=".25"/>
  <path d="${HEXP(80, 93, 66)}" fill="#0b3d87"/>
  <path d="${HEXP(80, 84, 66)}" fill="url(#${u}a)"/>
  <path d="M30 56 L80 26 L130 56" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="2.4" stroke-linejoin="round"/>
  <path d="${HEXP(80, 84, 60)}" fill="#fff"/>
  <path d="${HEXP(80, 84, 55)}" fill="url(#${u}g)"/>
  <g clip-path="url(#${u}k)"><g fill="none" stroke="#fff" stroke-width="1.4" opacity=".28">${[[50, 50], [80, 34], [110, 50], [50, 118], [110, 118], [80, 134]].map(([x, y]) => `<path d="${HEXP(x, y, 16)}"/>`).join('')}</g>
  <g class="md-br" style="transform:translateX(-40px)"><rect x="-30" y="0" width="30" height="178" fill="#fff" opacity=".5" transform="skewX(-18)"/></g></g>
  <path d="M42 64 Q54 42 80 35" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round" opacity=".5"/>
  <text x="80" y="62" text-anchor="middle" font-family="${FONTE}" font-weight="800" font-size="11" letter-spacing="2.4" fill="#8a5a00">NÍVEL</text>
  ${num(Math.max(1, n - 1), 'md-velho')}${num(n, 'md-novo', 'style="transform:scaleY(0)"')}
  </svg>`;
}
// Favo da trilha de níveis no fundo azul: contorno branco que enche de mel (.no-mel sobe), com o número no meio.
export function noTrilhaSVG(i, cheio, t = 40) {
  const u = novoId('nh');
  return `<svg class="no" width="${t}" height="${Math.round(t * 1.1)}" viewBox="0 0 40 44" aria-hidden="true"><defs><clipPath id="${u}"><path d="${HEXP(20, 22, 16.6)}"/></clipPath></defs>
  <path d="${HEXP(20, 25, 18)}" fill="#0b3d87" opacity=".35"/>
  <path class="no-b" d="${HEXP(20, 22, 18)}" fill="rgba(255,255,255,.12)" stroke="${cheio ? '#fff' : 'rgba(255,255,255,.6)'}" stroke-width="2.2" ${cheio ? '' : 'stroke-dasharray="4 3"'} stroke-linejoin="round"/>
  <g clip-path="url(#${u})"><g class="no-mel" style="transform:translateY(${cheio ? 0 : 40}px)"><path d="M-12 7 q6 -4 12 0 t12 0 t12 0 t12 0 t12 0 V60 H-12z" fill="#F5B82E"/><path d="M0 9 h40" stroke="#ffe7a3" stroke-width="1.5" opacity=".6"/></g></g>
  <text class="no-t" x="20" y="28" text-anchor="middle" font-family="${FONTE}" font-weight="800" font-size="16" fill="${cheio ? '#13203a' : '#fff'}">${i}</text></svg>`;
}
// Gota de mel que a Mel carrega.
export const gotaSVG = (t = 20) => `<svg width="${t}" height="${t}" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 1.5 C13 6 16 9 16 12.5 a6 6 0 0 1 -12 0 C4 9 7 6 10 1.5Z" fill="#F5B82E" stroke="#fff" stroke-width="1.6"/><ellipse cx="7.8" cy="12" rx="1.6" ry="2.4" fill="#fff" opacity=".7"/></svg>`;
// Favinho com check da "coroa" da jornada (um por nível).
export const favinhoSVG = (t = 28, extra = '') => `<svg ${extra} width="${t}" height="${Math.round(t * 1.1)}" viewBox="0 0 40 44" aria-hidden="true"><path d="${HEXP(20, 25, 17)}" fill="#d48a0c"/><path d="${HEXP(20, 22, 17)}" fill="#F5B82E" stroke="#fff" stroke-width="2.4" stroke-linejoin="round"/><path d="m13 22.5 5 5 9-10" fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

// Anel do nível (adolescente e adulto): o mesmo anel do Cofre (T3), em 3 partes (uma por nível); selo no meio.
export const hexPonto = (cx, cy, r, f) => {
  const pts = []; for (let i = 0; i < 6; i++) { const a = (Math.PI / 3) * i - Math.PI / 2; pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
  const g = Math.max(0, Math.min(0.99999, f)) * 6, i = Math.floor(g), t = g - i, A = pts[i], B = pts[(i + 1) % 6];
  return [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t];
};
export function anelNivelSVG(feitos, total, num, t = 88) {
  const u = novoId('an'), f0 = feitos / total, [px, py] = hexPonto(70, 70, 46, f0);
  const marcas = Array.from({ length: total }, (_, k) => hexPonto(70, 70, 46, k / total));
  return `<svg width="${t}" height="${t}" viewBox="0 0 140 140" aria-hidden="true" style="overflow:visible"><defs><linearGradient id="${u}m" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd457"/><stop offset="1" stop-color="#e39612"/></linearGradient></defs>
  <path d="${HEXP(70, 70, 46)}" fill="none" stroke="#e8eef7" stroke-width="10" stroke-linejoin="round"/>
  <path class="prog" d="${HEXP(70, 70, 46)}" pathLength="1" fill="none" stroke="#F5B82E" stroke-width="10" stroke-linejoin="round" stroke-dasharray="1 1" stroke-dashoffset="${1 - f0}"/>
  ${marcas.map(([x, y]) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3" fill="#fff"/>`).join('')}
  <g class="ponta" style="transform:translate(${px.toFixed(1)}px,${py.toFixed(1)}px)"><circle r="8" fill="#F5B82E" stroke="#fff" stroke-width="3"/></g>
  <g class="selo"><path d="${HEXP(70, 70, 27)}" fill="url(#${u}m)" stroke="#fff" stroke-width="3" stroke-linejoin="round"/>
  <text class="sn" x="70" y="80" text-anchor="middle" font-family="${FONTE}" font-weight="800" font-size="29" fill="#13203a">${num}</text>
  <path class="sck" d="m59.5 70.5 7 7 13-14" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" opacity="0"/></g></svg>`;
}
