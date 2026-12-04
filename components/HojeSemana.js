'use client';
// @arquivo  HojeSemana.js: botão "Hoje" do cabeçalho da Agenda quando a Semana está em hoje.
// @tipo     componente (cliente)
// @usa      react
// @usado-por components/AgendaNova.js
// @decisao  04/12 (Thomas): na Semana, "Hoje" fica habilitado quando a coluna de hoje sai do centro da faixa;
//           ao tocar, a coluna de hoje volta para o centro. Com hoje centralizado, fica desabilitado (igual ao Dia).
// @cuidado  mede a coluna com data-sel="1" dentro de .rolavel (só existe na Semana). Fora da Semana não há faixa:
//           o botão fica desabilitado, como antes.
import { useEffect, useState } from 'react';

const TOLERANCIA = 24; // px: folga para considerar a coluna "no centro"

export default function HojeSemana({ icone }) {
  const [fora, setFora] = useState(false);

  useEffect(() => {
    const faixa = document.querySelector('.agn .rolavel');
    if (!faixa) return undefined;
    const medir = () => {
      const dia = faixa.querySelector('[data-sel="1"]');
      if (!dia) return setFora(false);
      const meio = dia.getBoundingClientRect().left + dia.offsetWidth / 2;
      const centro = faixa.getBoundingClientRect().left + faixa.clientWidth / 2;
      setFora(Math.abs(meio - centro) > TOLERANCIA);
    };
    medir();
    faixa.addEventListener('scroll', medir, { passive: true });
    window.addEventListener('resize', medir);
    return () => {
      faixa.removeEventListener('scroll', medir);
      window.removeEventListener('resize', medir);
    };
  }, []);

  function centrar(e) {
    e.preventDefault();
    const faixa = document.querySelector('.agn .rolavel');
    const dia = faixa?.querySelector('[data-sel="1"]');
    if (!faixa || !dia) return;
    const meio = dia.getBoundingClientRect().left + dia.offsetWidth / 2;
    const centro = faixa.getBoundingClientRect().left + faixa.clientWidth / 2;
    faixa.scrollTo({ left: faixa.scrollLeft + (meio - centro), behavior: 'smooth' });
  }

  if (!fora) {
    return <span className="hj3 on" aria-current="date" title="Você está vendo hoje">Hoje</span>;
  }
  return (
    <button type="button" className="hj3" onClick={centrar} title="Voltar para o dia de hoje">
      {icone}Hoje
    </button>
  );
}
