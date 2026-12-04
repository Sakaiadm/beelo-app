'use client';
// @arquivo  Motivos.js: motivos prontos para adiar e justificar, que aprendem com a pessoa.
// @tipo     componente
// @usado-por components/Tarefa.js
// @decisao  04/12 Thomas (N18 e N19): com `direto`, tocar no motivo já envia, com "Desfazer" por 5 segundos (como as respostas do Painel). Os motivos mais usados
//           pela pessoa vêm primeiro e o que ela escreveu em "Outro" vira botão na vez seguinte (até 2). Fica só neste aparelho (localStorage), sem banco.
// @cuidado  "Outro" nunca envia sozinho: abre o campo e o botão de enviar continua.
import { useEffect, useRef, useState } from 'react';

// Motivos prontos para adiar e justificar (Raio-X U5 e U6). "Outro" abre o campo para escrever.
export const MOTIVOS = ['Tenho prova', 'Não estou bem', 'Tenho compromisso'];
const ESPERA_MS = 5000;
const lerUso = (k) => { try { return JSON.parse(localStorage.getItem('beelo_motivos_' + k) || '{}'); } catch { return {}; } };
const gravarUso = (k, texto) => { try { const u = lerUso(k); u[texto] = (u[texto] || 0) + 1; localStorage.setItem('beelo_motivos_' + k, JSON.stringify(u)); } catch {} };

export default function Motivos({ id, name, rotulo, botao, direto = false, chave = 'geral' }) {
  const [esc, setEsc] = useState(null);
  const [texto, setTexto] = useState('');
  const [uso, setUso] = useState({});
  const [indo, setIndo] = useState(false); // dentro dos 5 s de "Desfazer"
  const timer = useRef(null), enviar = useRef(null);
  useEffect(() => { setUso(lerUso(chave)); return () => clearTimeout(timer.current); }, [chave]);
  // Os que a pessoa escreveu em "Outro" (até 2, os mais usados) entram na lista; depois tudo ordena por uso (empate: ordem de antes).
  const proprios = Object.entries(uso).filter(([m]) => !MOTIVOS.includes(m)).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([m]) => m);
  const lista = [...MOTIVOS, ...proprios].map((m, k) => ({ m, k })).sort((a, b) => (uso[b.m] || 0) - (uso[a.m] || 0) || a.k - b.k).map((x) => x.m);
  const valor = esc === 'Outro' ? texto : esc || '';
  const escolher = (m) => {
    setEsc(m);
    if (direto && m !== 'Outro') {
      setIndo(true);
      timer.current = setTimeout(() => { gravarUso(chave, m); enviar.current?.click(); }, ESPERA_MS);
    }
  };
  const desfazer = () => { clearTimeout(timer.current); setIndo(false); setEsc(null); };
  return (
    <div className="motivos">
      <label htmlFor={esc === 'Outro' ? id : undefined}>{rotulo}</label>
      <div className="chips" role="radiogroup" aria-label={rotulo}>
        {[...lista, 'Outro'].map((m) => (
          <button key={m} type="button" role="radio" aria-checked={esc === m} disabled={indo} className={esc === m ? 'on' : ''} onClick={() => escolher(m)}>{m}</button>
        ))}
      </div>
      {esc === 'Outro' && <textarea id={id} value={texto} onChange={(e) => setTexto(e.target.value)} required minLength={3} maxLength={500} autoFocus style={{ marginTop: 10 }} />}
      <input type="hidden" name={name} value={valor} />
      {indo && <div className="desfazer" role="status" style={{ marginTop: 10 }}><span>Enviando: {esc}.</span><button type="button" className="link-btn" onClick={desfazer}>Desfazer</button></div>}
      <button ref={enviar} className="btn" style={{ marginTop: 12, ...(direto && esc && esc !== 'Outro' ? { display: 'none' } : {}) }} disabled={valor.trim().length < 3}
        onClick={() => { if (esc === 'Outro' && texto.trim().length >= 3) gravarUso(chave, texto.trim()); }}>{botao}</button>
    </div>
  );
}
