'use client';
// @arquivo  HoraIntervalo.js: "Lançar de" e "Até" do tempo de tela (início e fim OBRIGATÓRIOS), com o seletor do app.
// @tipo     componente
// @usa      ./Icone, ./HoraSeletor
// @usado-por components/TelaForms.js
import { useState } from 'react';
import Icone from './Icone';
import HoraSeletor, { maisUmaHora } from './HoraSeletor';

// @decisao 30/11 Thomas: no Tempo de tela o horário de lançar é um intervalo (de e até), sempre os dois; sem "Só horário" e sem janela de 30 min.
// Dois campos lado a lado; tocar em qualquer um abre a folha do seletor já no horário tocado.
// - rotuloDe: o que vai no rótulo do primeiro campo (texto + ⓘ).  Envia tela_hora (início) e tela_ate (fim).
export default function HoraIntervalo({ idDe, idAte, inicio: ini0, fim: fim0, rotuloDe }) {
  const comeco = ini0 || '08:00';
  const [inicio, setInicio] = useState(comeco);
  const [fim, setFim] = useState(fim0 && fim0 > comeco ? fim0 : maisUmaHora(comeco));
  const [aberto, setAberto] = useState(null); // null | 'i' | 'f'
  const [errado, setErrado] = useState(false); // T21: o que está digitado no seletor não é um horário (o "Pronto" fica travado)
  const invalido = fim <= inicio;
  const campo = (id, v, aba) => (
    <button type="button" id={id} className="campo-botao" onClick={() => setAberto(aba)} aria-label={`${aba === 'i' ? 'Lançar de' : 'Até'}: ${v}`}>
      <span style={{ fontWeight: 600 }}>{v}</span><span className="relogio-ic" aria-hidden="true"><Icone nome="relogio" tam={20} /></span>
    </button>
  );
  return (
    <>
      <input type="hidden" name="tela_hora" value={inicio} />
      <input type="hidden" name="tela_ate" value={fim} />
      <div className="duas-campos">
        <div><label htmlFor={idDe}>{rotuloDe}</label>{campo(idDe, inicio, 'i')}</div>
        <div><label htmlFor={idAte}>Até</label>{campo(idAte, fim, 'f')}</div>
      </div>
      {aberto && (
        <div className="folha" role="dialog" aria-modal="true" aria-label="Horário para lançar">
          <div className="folha-in">
            <div className="folha-cab"><button type="button" className="folha-volta" aria-label="Voltar" onClick={() => setAberto(null)}><Icone nome="esq" tam={26} /></button><h2>Horário para lançar</h2></div>
            <div className="card" style={{ margin: 0 }}>
              <HoraSeletor inicio={inicio} fim={fim} alterna={false} abaInicial={aberto} rotuloInicio="Lançar de" rotuloFim="Até" aoMudar={(i, f) => { setInicio(i); setFim(f); }} aoErro={setErrado} />
              {invalido && <p className="erro-campo">O fim deve ser depois do início.</p>}
            </div>
            <button type="button" className="btn bloco" disabled={invalido || errado} onClick={() => setAberto(null)}>Pronto</button>
          </div>
        </div>
      )}
    </>
  );
}
