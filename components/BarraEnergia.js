'use client';
// @arquivo  BarraEnergia.js: barra de energia do dia no cartão do desafio de "dia bom" (um tracinho por tarefa, máx 10), com texto curto e pílula de bônus.
// @tipo     componente (cliente)
// @usa      lib/festa (tocarSom, ganharMoedas), components/MoedaHex, localStorage
// @usado-por components/DesafioCartao.js (só quando a tela Desafios pede com a propriedade "barra"; Hoje e Painel ficam como estavam)
// @decisao  29/11 Thomas aprovou a prévia "Barra e texto B": tracinhos finos, verde chegando do meio em diante, ao encher o verde volta da direita
//           para a esquerda, texto B curto, bônus pequeno (moedinha + "+N") no canto esquerdo embaixo da barra. Sons só ao encher (ding) e no bônus (plim).
// @regra    meta do dia = pct% das tarefas (arredonda para cima). Antes de encher, tarefa nova aumenta a meta e a barra recua (perde o último tracinho aceso).
//           Depois de cheia, trava: ninguém tira, tarefa nova vira bônus e tarefa feita a mais vale moeda bônus.
// @regra    animar=false (Responsável olhando o cartão de outra pessoa): mostra a barra, mas sem sons nem moedas voando no aparelho dele.
// @cuidado  a trava (cheia, nº de tracinhos, bônus visto) fica no aparelho (localStorage, uma chave por desafio e dia). Se o aparelho não guarda,
//           a barra continua certa pelos números do dia, só sem trava e sem animação. "Reduzir movimento": sem animação, só o som.
//           O nº de tracinhos é fixado na 1ª vez que o dia é visto (máx 10) para não "dançar" quando entra tarefa.
import { useEffect, useRef, useState } from 'react';
import MoedaHex from './MoedaHex';
import { tocarSom, ganharMoedas } from '@/lib/festa';

// ═══ SEÇÃO: Regras e cores ═══
const MAX = 10;
const STAR = 'M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9z';
const VERDE = '#1fa855';
export const metaDoDia = (n, pct = 80) => Math.max(1, Math.ceil((n * pct) / 100));
// @regra cor pela posição do tracinho: até 25% vermelho, 40% laranja, 55% amarelo, 70% verde-claro, depois verde (com 6+ tracinhos, de dois em dois).
const corCedo = (i, seg) => {
  const passo = seg >= 6 ? 2 : 1, G = Math.ceil(seg / passo), q = (Math.floor(i / passo) + 1) / G;
  return q <= 0.25 ? '#e23d3d' : q <= 0.4 ? '#ff7a00' : q <= 0.55 ? '#ffc400' : q <= 0.7 ? '#8fd14f' : VERDE;
};

// ═══ SEÇÃO: Textos (TEXTO B, por perfil: criança estrela, adolescente dia conquistado, adulto dia bom) ═══
const tarefas = (k) => (k === 1 ? '1 tarefa' : `${k} tarefas`);
function textos(pf) {
  const alvo = pf === 'c' ? 'a estrela' : pf === 'a' ? 'o dia conquistado' : 'o dia bom';
  return {
    regra: (m) => (pf === 'c' ? `Hoje: ${tarefas(m)} ${m === 1 ? 'enche' : 'enchem'} a barra e ${m === 1 ? 'acende' : 'acendem'} a estrela.`
      : `Hoje: ${tarefas(m)} ${m === 1 ? 'enche' : 'enchem'} a barra e ${m === 1 ? 'faz' : 'fazem'} ${alvo}.`),
    regraCheia: pf === 'c' ? 'Estrela de hoje acesa! Agora cada tarefa a mais é bônus.' : `${pf === 'a' ? 'Dia conquistado' : 'Dia bom'}! Agora cada tarefa a mais é bônus.`,
    falta: (k) => (pf === 'c' ? (k === 1 ? 'Só mais 1 e a estrela acende!' : `Mais ${k} e a estrela acende!`)
      : (k === 1 ? `Só mais 1 e é ${alvo.replace('o ', '')}!` : `Mais ${k} e é ${alvo.replace('o ', '')}!`)),
    nova: (k) => `Chegou tarefa nova: a barra voltou um tracinho. Mais ${k}!`,
    ok: pf === 'c' ? 'Estrela acesa! Hoje ela já é sua.' : 'Barra cheia! Hoje já é seu.',
    okPend: (k) => (k === 1 ? 'Tarefa bônus! Faça e ganhe moeda extra.' : `${k} tarefas bônus! Cada uma vale moeda extra.`),
    okBonus: 'Bônus! Moeda extra no cofrinho.',
  };
}

// ═══ SEÇÃO: Guardar o dia no aparelho ═══
const chaveDe = (desafio, dia) => `beelo.energia.${desafio}.${dia}`;
function ler(chave) { try { return JSON.parse(localStorage.getItem(chave) || 'null'); } catch { return null; } }
function gravar(chave, v) { try { localStorage.setItem(chave, JSON.stringify(v)); } catch { /* sem localStorage: sem trava nem animação */ } }

// Estado do dia a partir dos números (f feitas de n) e do que o aparelho já guardou.
function calcular({ f, n, pct, guardado }) {
  const meta = metaDoDia(n, pct);
  const seg = Math.min(guardado?.seg ?? meta, MAX);
  const cheia = !!guardado?.cheia || f >= meta;
  const m = guardado?.cheia ? guardado.m : meta; // meta no momento em que encheu
  const on = cheia ? seg : Math.floor((Math.min(f, meta) / meta) * seg);
  const bonus = cheia ? Math.max(0, f - m) : 0;
  const pend = cheia ? Math.max(0, n - f) : 0;
  return { meta, seg, cheia, m, on, bonus, pend };
}

// ═══ SEÇÃO: Componente ═══
export default function BarraEnergia({ desafio, hoje, f, n, pct = 80, pf = 'j', animar = true }) {
  const T = textos(pf);
  const [e, setE] = useState(() => calcular({ f, n, pct, guardado: null }));
  const [anima, setAnima] = useState(false); // durante o "verde voltando" os tracinhos aparecem coloridos
  const [recuou, setRecuou] = useState(false);
  const refs = useRef([]);
  const numRef = useRef(null);

  useEffect(() => {
    const chave = chaveDe(desafio, hoje);
    const g = ler(chave);
    const novo = calcular({ f, n, pct, guardado: g });
    const calmo = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const vistoAntes = g != null;
    gravar(chave, { seg: novo.seg, cheia: novo.cheia, m: novo.m, on: novo.on, b: novo.bonus });
    setE(novo);
    if (!vistoAntes || !animar) return; // 1ª vez do dia neste aparelho: só mostra, sem festa
    const tempos = [];
    const rodar = (fn, ms) => tempos.push(setTimeout(fn, ms));
    if (!g.cheia && novo.cheia) {
      // encheu desde a última vez: ding, e o verde volta da direita para a esquerda
      tocarSom('ding');
      if (!calmo) {
        setAnima(true);
        const ps = refs.current.filter(Boolean);
        ps.slice().reverse().forEach((p, j) => rodar(() => {
          p.style.background = VERDE;
          p.animate([{ transform: 'scaleY(1.7)' }, { transform: 'none' }], { duration: 260, easing: 'ease-out' });
        }, 450 + j * 90));
        rodar(() => setAnima(false), 450 + ps.length * 90 + 200);
      }
    } else if (novo.on > (g.on ?? 0) && !novo.cheia && !calmo) {
      // tarefa feita: o tracinho novo acende com um pulinho, sem som
      refs.current.forEach((p, i) => { if (p && i >= (g.on ?? 0) && i < novo.on) p.animate([{ transform: 'scaleX(.2) scaleY(1.8)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 300, delay: (i - (g.on ?? 0)) * 90, easing: 'cubic-bezier(.3,1.6,.5,1)' }); });
    } else if (novo.on < (g.on ?? 0) && !novo.cheia) {
      // tarefa nova antes de encher: o último aceso pisca e apaga
      setRecuou(true);
    }
    if (novo.cheia && g.cheia && novo.bonus > (g.b ?? 0)) {
      // bônus: a mesma animação de moedas do app (PR 129); o número da pílula é o destino (som "plim" vem junto)
      ganharMoedas(novo.bonus - (g.b ?? 0));
    }
    return () => tempos.forEach(clearTimeout);
  }, [desafio, hoje, f, n, pct, animar]);

  const falta = Math.max(e.meta - f, 0);
  const lig = e.cheia && !anima ? 'cheia' : '';
  const msg = e.cheia
    ? (e.pend ? ['bonus', T.okPend(e.pend)] : e.bonus ? ['ok', T.okBonus] : ['ok', T.ok])
    : (recuou ? ['anda', T.nova(falta)] : ['anda', T.falta(falta)]);
  return (
    <div className="en-bloco">
      <p className="en-regra">{e.cheia ? T.regraCheia : T.regra(e.meta)}</p>
      <div className="en-t"><b>Sua barra</b><span>{e.cheia ? 'Cheia!' : `${Math.min(f, e.meta)}/${e.meta}`}</span></div>
      <div className="en-l">
        <div className={`en-pedacos ${lig}`} role="img" aria-label={`${Math.min(f, e.meta)} de ${e.meta} tarefas`}>
          {Array.from({ length: e.seg }, (_, i) => {
            const aceso = i < e.on;
            const cor = e.cheia && !anima ? VERDE : corCedo(i, e.seg);
            return <i key={i} ref={(el) => { refs.current[i] = el; }} style={{ background: aceso ? cor : undefined }} />;
          })}
        </div>
        <span className={`en-ponta${e.cheia ? '' : ' apagada'}`}><svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true"><path d={STAR} fill="#F5B82E" stroke="#d48a0c" strokeWidth="1" strokeLinejoin="round" /></svg></span>
      </div>
      {e.cheia && e.bonus > 0 && (
        <div className="en-bonus" data-moedas-caixa aria-label={`${e.bonus} ${e.bonus === 1 ? 'moeda bônus' : 'moedas bônus'} hoje`}>
          <span className="ic" data-moedas-ic><MoedaHex tam={16} /></span>+<span ref={numRef} data-moedas-alvo="" data-moedas-valor={e.bonus} data-moedas-novo="1">{e.bonus}</span>
        </div>
      )}
      <div className={`en-msg ${msg[0]}`}>{msg[1]}</div>
    </div>
  );
}
