'use client';
// @arquivo  HoraSeletor.js: seletor de horário do beelo (padrão F): atalhos em 2 colunas + linha de cima para digitar.
// @tipo     componente
// @usa      (classes .hs-* do globals.css, ./Icone)
// @usado-por components/HorarioCampo.js, components/HoraIntervalo.js
// @cuidado  é o ÚNICO seletor de horário do app (substitui o relógio circular, Thomas 30/11). Ele só mostra e edita os valores;
//           quem usa decide o que fazer com eles (guardar, validar, fechar a folha).
// @regra    T21 (testes de 03/12): horário digitado errado (ex.: 25:99) NÃO muda o valor. O seletor avisa quem usa por `aoErro`,
//           para o botão "Pronto" ficar travado enquanto o aviso "Use de 00:00 até 23:59." estiver na tela.
import { useEffect, useRef, useState } from 'react';
import Icone from './Icone';

// @decisao 30/11 Thomas (padrão F): horários mais usados em ordem crescente, lidos coluna a coluna (esquerda de cima para baixo, depois a direita).
// Tocar num atalho joga o horário para a linha de cima (hora e minutos), que fica marcada em azul para mostrar que dá para digitar.
const ATALHOS = ['06:00', '07:00', '07:30', '08:00', '09:00', '10:00', '12:00', '14:00', '15:00', '16:00', '18:00', '20:00'];
const pad = (n) => String(n).padStart(2, '0');

// Soma 1 hora ao horário (para o fim começar uma hora depois do início). Passa de 23:59? fica em 23:59.
export const maisUmaHora = (h) => { const [a, b] = String(h || '08:00').split(':').map(Number); const t = Math.min(a * 60 + b + 60, 1439); return `${pad(Math.floor(t / 60))}:${pad(t % 60)}`; };

// - inicio / fim: 'HH:MM' (fim '' = só horário, sem intervalo)
// - aoMudar(inicio, fim): avisa a tela de qualquer mudança
// - comFim: false = só um horário (sem alternador e sem aba de fim)
// - alterna: mostra o alternador "Só horário" / "Com intervalo" (só tem efeito com comFim)
// - abaInicial: 'i' ou 'f' (qual horário abre sendo editado)
// - rotuloInicio / rotuloFim: nomes das abas do intervalo
// - aoErro(temErro): avisa quando o que foi digitado não é um horário (true) e quando voltou a ser (false)
export default function HoraSeletor({ inicio, fim = '', aoMudar, comFim = true, alterna = true, abaInicial = 'i', maisUsados = [], aoAtalho, rotuloInicio = 'Começa', rotuloFim = 'Termina', aoErro }) {
  const [aba, setAba] = useState(abaInicial === 'f' && fim ? 'f' : 'i');
  const [marcado, setMarcado] = useState(false); // linha de cima destacada = editável
  const [erro, setErro] = useState(false);
  const intervalo = comFim && !!fim;
  const valor = aba === 'f' && fim ? fim : inicio;
  const [hh, mm] = valor.split(':');
  const [h, setH] = useState(hh);
  const [m, setM] = useState(mm);
  const refH = useRef(null), refM = useRef(null);
  const atual = useRef(valor); atual.current = valor; // @cuidado o blur chama soltou() antes de redesenhar: ler o valor mais novo por aqui
  useEffect(() => { setH(hh); setM(mm); setErro(false); }, [hh, mm, aba]);
  // Ao fechar a folha (o seletor sai da tela), o erro deixa de valer.
  useEffect(() => { aoErro?.(erro); return () => aoErro?.(false); }, [erro]); // eslint-disable-line react-hooks/exhaustive-deps

  const poe = (v) => {
    if (aba === 'f' && fim) aoMudar(inicio, v);
    else aoMudar(v, fim && fim <= v ? maisUmaHora(v) : fim); // mexeu no início: o fim acompanha se ficar para trás
  };
  // @decisao 04/12 Thomas (N8): com `aoAtalho` (e sem intervalo), tocar num horário pronto já grava e fecha. No intervalo continua jogando para a linha de cima, para ajustar os dois.
  const atalho = (x) => { poe(x); setErro(false); if (aoAtalho && !intervalo) { aoAtalho(); return; } setMarcado(true); };
  const trocarModo = (vaiIntervalo) => { setMarcado(false); setAba('i'); aoMudar(inicio, vaiIntervalo ? (fim || maisUmaHora(inicio)) : ''); };
  const trocarAba = (a) => { setAba(a); setMarcado(false); };

  // Digitar: hora com 2 números (ou 1 número de 3 a 9) pula para os minutos; minutos com 2 números fecham o teclado.
  const digitaH = (e) => {
    const d = e.target.value.replace(/\D/g, '').slice(0, 2); setH(d);
    if (d.length === 2 || (d.length === 1 && +d >= 3)) {
      if (+d > 23) { setErro(true); return; }
      setErro(false); poe(`${pad(+d)}:${mm}`); refM.current?.focus();
    }
  };
  const digitaM = (e) => {
    const d = e.target.value.replace(/\D/g, '').slice(0, 2); setM(d);
    if (d.length === 2) {
      if (+d > 59) { setErro(true); return; }
      setErro(false); poe(`${hh}:${d}`); refM.current?.blur();
    }
  };
  // Saiu do campo sem completar: volta ao valor que estava valendo.
  const soltou = () => setTimeout(() => {
    if (document.activeElement !== refH.current && document.activeElement !== refM.current) { const [a, b] = atual.current.split(':'); setH(a); setM(b); setErro(false); }
  }, 0);

  return (
    <div className="hs">
      {comFim && alterna && (
        <div className="seg hs-modo" role="group" aria-label="Tipo de horário">
          <button type="button" className={!intervalo ? 'on' : ''} aria-pressed={!intervalo} onClick={() => trocarModo(false)}>Só horário</button>
          <button type="button" className={intervalo ? 'on' : ''} aria-pressed={intervalo} onClick={() => trocarModo(true)}>Com intervalo</button>
        </div>
      )}
      {intervalo && (
        <div className="seg hs-abas" role="group" aria-label="Qual horário editar">
          <button type="button" className={aba === 'i' ? 'on' : ''} aria-pressed={aba === 'i'} onClick={() => trocarAba('i')}>{rotuloInicio}<b>{inicio}</b></button>
          <button type="button" className={aba === 'f' ? 'on' : ''} aria-pressed={aba === 'f'} onClick={() => trocarAba('f')}>{rotuloFim}<b>{fim}</b></button>
        </div>
      )}
      <div className={`hs-topo ${marcado ? 'editavel' : ''}`}>
        <input ref={refH} className="hs-num" type="text" inputMode="numeric" autoComplete="off" maxLength={2} aria-label="Hora" value={h}
          onFocus={(e) => { e.target.select(); setMarcado(true); }} onChange={digitaH} onBlur={soltou} />
        <span className="hs-dp" aria-hidden="true">:</span>
        <input ref={refM} className="hs-num" type="text" inputMode="numeric" autoComplete="off" maxLength={2} aria-label="Minutos" value={m}
          onFocus={(e) => { e.target.select(); setMarcado(true); }} onChange={digitaM} onBlur={soltou} />
      </div>
      {erro ? <p className="erro-campo hs-dica">Use de 00:00 até 23:59.</p> : <p className={`hs-dica ${marcado ? 'on' : ''}`}>Toque na hora ou nos minutos para digitar</p>}
      {maisUsados.length > 0 && (
        <div className="hs-mais" role="group" aria-label="Mais usados">
          <span>Mais usados</span>
          {maisUsados.map((x) => <button key={x} type="button" className={x === valor ? 'on' : ''} aria-pressed={x === valor} onClick={() => atalho(x)}>{x}</button>)}
        </div>
      )}
      <div className="hs-lista" role="group" aria-label="Horários comuns">
        {ATALHOS.map((x) => <button key={x} type="button" className={x === valor ? 'on' : ''} aria-pressed={x === valor} onClick={() => atalho(x)}>{x}</button>)}
      </div>
      <button type="button" className="btn sec bloco hs-outro" onClick={() => { setMarcado(true); refH.current?.focus(); }}><Icone nome="relogio" tam={18} /> Outro horário</button>
    </div>
  );
}
