'use client';
// @arquivo  Balao.js: o balão de confirmação do app ("Excluir pessoa?", "Sair do beelo?"), por cima da tela.
// @tipo     componente
// @usa      ./Icone (classes .balao-fundo e .balao do globals.css)
// @usado-por components/ConfirmarBotao.js, components/MenuUsuario.js
// @decisao  04/12 Thomas: toda ação que apaga, desliga ou tira alguém usa este mesmo balão: título em pergunta, o nome do
//           que será afetado, uma frase curta com a consequência, botão vermelho "Sim, ..." e "Cancelar".
// @cuidado  só é desenhado enquanto está aberto (quem usa decide com um estado). O botão de confirmar é de enviar
//           formulário: o balão precisa estar DENTRO de um <form>, a não ser quando recebe `aoSim` (aí é só um toque).
//           Fecha em Cancelar, tocando fora, com Esc ou com o botão voltar do celular.
import { useEffect, useRef } from 'react';
import Icone from './Icone';

export default function Balao({ aoFechar, fecharRef, icone = 'lixeira', titulo, nome, detalhe, avatar, pergunta, children, sim = 'Sim', nao = 'Cancelar', aoSim, bloqueado = false }) {
  const comHistorico = useRef(false);
  const naoRef = useRef(null);

  function fechar() {
    if (comHistorico.current) { comHistorico.current = false; window.history.back(); } // o popstate chega depois, já sem efeito
    aoFechar?.();
  }
  if (fecharRef) fecharRef.current = fechar;

  // Botão voltar do celular: abre uma "página" no histórico e fecha o balão quando ela é desfeita.
  useEffect(() => {
    try { window.history.pushState({ ...(window.history.state || {}), balao: 1 }, ''); comHistorico.current = true; } catch { comHistorico.current = false; }
    const aoVoltar = () => { if (!comHistorico.current) return; comHistorico.current = false; aoFechar?.(); };
    const aoTecla = (e) => { if (e.key === 'Escape') fechar(); };
    window.addEventListener('popstate', aoVoltar);
    document.addEventListener('keydown', aoTecla);
    const rolagem = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    naoRef.current?.focus();
    return () => {
      window.removeEventListener('popstate', aoVoltar);
      document.removeEventListener('keydown', aoTecla);
      document.body.style.overflow = rolagem;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="balao-fundo" onClick={(e) => { if (e.target === e.currentTarget) fechar(); }}>
      <div className="balao" role="alertdialog" aria-modal="true" aria-labelledby="balao-titulo" aria-describedby="balao-msg">
        <span className="balao-ic"><Icone nome={icone} tam={24} /></span>
        {titulo && <h2 id="balao-titulo">{titulo}</h2>}
        {nome && (
          <div className="balao-quem">
            {avatar}
            <span><b>{nome}</b>{detalhe && <small>{detalhe}</small>}</span>
          </div>
        )}
        <p id="balao-msg">{pergunta}</p>
        {children}
        <div className="balao-bts">
          {aoSim
            ? <button type="button" className="btn perigo" disabled={bloqueado} onClick={() => { aoSim(); fechar(); }}>{sim}</button>
            : <button className="btn perigo" disabled={bloqueado}>{sim}</button>}
          <button ref={naoRef} type="button" className="btn" onClick={fechar}>{nao}</button>
        </div>
      </div>
    </div>
  );
}
