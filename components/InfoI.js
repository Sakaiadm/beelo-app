'use client';
// @arquivo  InfoI.js: bolinha ⓘ (fundo branco) que abre um balão com a explicação de um interruptor.
// @tipo     componente
// @usa      (classes .balao-fundo e .balao do globals.css, as mesmas do ConfirmarBotao)
// @usado-por components/PessoaForm.js, components/TelaForms.js
import { useEffect, useState } from 'react';

// @decisao 30/11 Thomas: ⓘ depois do nome do interruptor, com fundo branco; ao tocar abre o balão padrão do app (mesmo de Excluir),
// que fecha em "Entendi", tocando fora ou com Esc.
// - nome: nome do interruptor (título do balão e leitor de tela).  texto: a explicação, em palavras simples.
export default function InfoI({ nome, texto }) {
  const [aberto, setAberto] = useState(false);
  useEffect(() => {
    if (!aberto) return;
    const tecla = (e) => { if (e.key === 'Escape') setAberto(false); };
    document.addEventListener('keydown', tecla);
    return () => document.removeEventListener('keydown', tecla);
  }, [aberto]);
  return (
    <>
      <button type="button" className="info-i" aria-label={`O que é: ${nome}`} aria-haspopup="dialog" onClick={() => setAberto(true)}
        style={{ marginLeft: 6, width: 22, height: 22, borderRadius: '50%', border: '1.5px solid var(--azul, #1a6fe0)', background: '#fff', color: 'var(--azul, #1a6fe0)', fontWeight: 800, fontSize: 13, cursor: 'pointer', padding: 0, verticalAlign: 'middle' }}>i</button>
      {aberto && (
        <div className="balao-fundo" onClick={(e) => { if (e.target === e.currentTarget) setAberto(false); }}>
          <div className="balao" role="dialog" aria-modal="true" aria-label={nome}>
            <h2>{nome}</h2>
            <p>{texto}</p>
            <div className="balao-bts"><button type="button" className="btn bloco" autoFocus onClick={() => setAberto(false)}>Entendi</button></div>
          </div>
        </div>
      )}
    </>
  );
}
