'use client';
// @arquivo  SegRola.js: faixa de abas (nomes) que rola de lado, com setinhas redondas nas pontas.
// @tipo     componente
// @usa      (classes .seg, .seg.pessoas e .seta-rola do globals.css)
// @usado-por app/(app)/tela, agenda, hoje, relatorios, desafios/mural; components/AbasPessoa, FiltroHoje, NovoDesafio (toda faixa de nomes que pode rolar)
// @decisao  30/11 Thomas (Modelo A): uma setinha redonda em cada ponta, que só aparece quando há mais nomes para aquele lado; tocar nela anda um pouco.
// @cuidado  as abas (Links) entram como filhos; o container que rola é o próprio .seg.pessoas.
import { useEffect, useRef, useState } from 'react';

export default function SegRola({ rotulo, children }) {
  const ref = useRef(null);
  const [lado, setLado] = useState({ e: false, d: false });
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const ver = () => setLado({ e: el.scrollLeft > 4, d: el.scrollLeft < el.scrollWidth - el.clientWidth - 4 });
    ver();
    el.addEventListener('scroll', ver, { passive: true });
    window.addEventListener('resize', ver);
    // Centraliza o nome marcado ao abrir, para a pessoa escolhida aparecer à vista.
    const on = el.querySelector('.on');
    if (on) el.scrollLeft = Math.max(0, on.offsetLeft - (el.clientWidth - on.offsetWidth) / 2);
    return () => { el.removeEventListener('scroll', ver); window.removeEventListener('resize', ver); };
  }, []);
  const andar = (d) => ref.current?.scrollBy({ left: d * 140, behavior: 'smooth' });
  return (
    <div className="rola-wrap">
      <div className="seg pessoas" aria-label={rotulo} ref={ref}>{children}</div>
      <button type="button" className={`seta-rola e${lado.e ? ' vis' : ''}`} aria-label="Ver nomes à esquerda" tabIndex={lado.e ? 0 : -1} onClick={() => andar(-1)}>‹</button>
      <button type="button" className={`seta-rola d${lado.d ? ' vis' : ''}`} aria-label="Ver nomes à direita" tabIndex={lado.d ? 0 : -1} onClick={() => andar(1)}>›</button>
    </div>
  );
}
