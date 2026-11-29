// @arquivo  MoedaHex.js: a moeda do beelo (e o favo de nível) como componente, para usar em qualquer tela.
// @tipo     componente
// @usa      lib/moeda (o desenho é o mesmo das animações)
// @usado-por (pronto para Cofrinho, Vitrine, Desejos e cartão da jornada)
// @decisao  29/11 Thomas: "uma moeda só em todo o beelo". Use sempre este componente em vez de desenhar outra moeda.
// @cuidado  o SVG vem de lib/moeda.js (texto nosso, sem nada digitado por usuário), por isso pode ir em dangerouslySetInnerHTML.
import { useMemo } from 'react';
import { moedaHexSVG, favoNivelSVG } from '@/lib/moeda';

// Moeda: tam = largura em px (a altura é um pouco maior por causa da borda 3D).
export default function MoedaHex({ tam = 24, className = '' }) {
  const html = useMemo(() => moedaHexSVG(tam), [tam]);
  return <span className={`moeda-hex ${className}`} style={{ display: 'inline-flex', flex: 'none' }} aria-hidden="true" dangerouslySetInnerHTML={{ __html: html }} />;
}

// Favo de nível da jornada: mel quando o nível já foi feito, azul-claro quando ainda falta. O nível atual vem maior.
export function FavoNivel({ n, feito, atual = false }) {
  const html = useMemo(() => favoNivelSVG(n, feito, atual ? 46 : 38), [n, feito, atual]);
  return <span className="favo-nivel" data-nivel={n} style={{ display: 'inline-flex', flex: 'none' }} aria-label={`Nível ${n}${feito ? ', feito' : ''}`} dangerouslySetInnerHTML={{ __html: html }} />;
}
