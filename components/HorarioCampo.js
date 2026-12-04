'use client';
// @arquivo  HorarioCampo.js: campo de horário das tarefas ("Sem horário", só um horário ou início e fim), com o seletor do app.
// @tipo     componente
// @usa      ./Icone, ./HoraSeletor
// @usado-por components/Tarefa.js, components/TarefaForm.js, components/AutomacoesGestor.js
// @decisao  04/12 Thomas (N8): com `fechaNoAtalho`, tocar num horário pronto já fecha a folha (2 toques no total) e `maisUsados` põe no alto os horários que a família mais grava. Só a Nova tarefa liga isso; os outros usos ficam como eram.
// @regra    T21 (testes de 03/12): com horário digitado errado na tela, o "Pronto" fica travado (antes gravava 08:00 sem a pessoa escolher).
import { useState } from 'react';
import Icone from './Icone';
import HoraSeletor from './HoraSeletor';

// Horário num campo só (Raio-X U26 e V7): começa em "Sem horário"; ao tocar, abre a folha com o seletor do app (HoraSeletor, padrão F).
// Com nomes.fim: dá para escolher "Só horário" ou "Com intervalo". Sem nomes.fim (ex.: adiar): só um horário.
// Envia com_horario, hora_inicio e hora_fim.
// - textoVazio: nome do "sem horário" (ex.: "Desativado").  aoConcluir(i, f): chamado ao tocar em Pronto ou no texto vazio (para quem salva na hora).
export default function HorarioCampo({ id = 'horario', inicio: ini0 = '', fim: fim0 = '', nomes = { com: 'com_horario', inicio: 'hora_inicio', fim: 'hora_fim' }, aoMudar, textoVazio = 'Sem horário', rotulo = 'Horário', aoConcluir, fechaNoAtalho = false, maisUsados = [] }) {
  const [inicio, setInicio] = useState(ini0 || '');
  const [fim, setFim] = useState(fim0 || '');
  const [aberto, setAberto] = useState(false);
  // @cuidado tocar no campo vazio já põe 08:00 para o seletor abrir; se a pessoa sai pela setinha (sem tocar em Pronto),
  //          volta a "Sem horário" se nada foi mexido. Sem isso, "Sem horário" virava 08:00 gravado sem ninguém escolher.
  const [antes, setAntes] = useState({ i: '', f: '' });
  const [errado, setErrado] = useState(false); // o que está digitado no seletor não é um horário
  const mudar = (i, f) => { setInicio(i); setFim(f); aoMudar?.(i, f); };
  const txt = inicio ? `${inicio}${fim ? '–' + fim : ''}` : textoVazio;
  const invalido = !!fim && fim <= inicio;
  const titulo = fim ? 'Início e término' : rotulo; // com intervalo o título muda (Thomas 30/11)
  return (
    <>
      {nomes.com && <input type="hidden" name={nomes.com} value={inicio ? '1' : '0'} />}
      <input type="hidden" name={nomes.inicio} value={inicio} />
      {nomes.fim && <input type="hidden" name={nomes.fim} value={inicio ? fim : ''} />}
      <button type="button" id={id} className="campo-botao" onClick={() => { setAntes({ i: inicio, f: fim }); if (!inicio) mudar('08:00', ''); setAberto(true); }} aria-label={`${rotulo}: ${txt}`}>
        <span style={{ fontWeight: inicio ? 700 : 400 }}>{txt}</span><span className="relogio-ic" aria-hidden="true"><Icone nome="relogio" tam={20} /></span>
      </button>
      {aberto && (
        <div className="folha" role="dialog" aria-modal="true" aria-label={titulo}>
          <div className="folha-in">
            <div className="folha-cab"><button type="button" className="folha-volta" aria-label="Voltar" onClick={() => { if (!antes.i && inicio === '08:00' && !fim) mudar('', ''); setAberto(false); }}><Icone nome="esq" tam={26} /></button><h2>{titulo}</h2></div>
            <div className="card" style={{ margin: 0 }}>
              <HoraSeletor inicio={inicio || '08:00'} fim={fim} comFim={!!nomes.fim} aoMudar={mudar} aoErro={setErrado} maisUsados={maisUsados} aoAtalho={fechaNoAtalho ? () => { setAberto(false); aoConcluir?.(); } : undefined} />
              {invalido && <p className="erro-campo">O fim deve ser depois do início.</p>}
            </div>
            <button type="button" className="btn bloco" disabled={invalido || errado} onClick={() => { setAberto(false); aoConcluir?.(inicio, fim); }}>Pronto</button>
            <button type="button" className="btn texto" onClick={() => { mudar('', ''); setAberto(false); aoConcluir?.('', ''); }}>{textoVazio}</button>
          </div>
        </div>
      )}
    </>
  );
}
