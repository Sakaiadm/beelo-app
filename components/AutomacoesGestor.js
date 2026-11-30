'use client';
// @arquivo  AutomacoesGestor.js: resumo do dia por aviso e conferir sozinho depois de 2 dias (Pai e Mãe, em Meu perfil).
// @tipo     componente
// @usa      app/acoes, ./HorarioCampo
// @usado-por app/(app)/perfil/page.js
import { useState } from 'react';
import { salvarResumo, salvarConferirAuto } from '@/app/acoes';
import HorarioCampo from './HorarioCampo';

// Em Meu perfil (Pai e Mãe): resumo do dia por aviso (U52) e conferir sozinho depois de 2 dias (U53). Cada um vale ao tocar.
export default function AutomacoesGestor({ resumo, conferirAuto }) {
  const [hora, setHora] = useState(resumo || '');
  const [auto, setAuto] = useState(!!conferirAuto);
  const [msg, setMsg] = useState('');
  const depois = (p) => p.then((r) => setMsg(r?.erro || 'Salvo.')).catch(() => setMsg('Sem internet. Tente de novo.'));
  const mudarHora = (h) => { setHora(h); setMsg('Salvando…'); const fd = new FormData(); fd.set('hora', h); depois(salvarResumo(null, fd)); };
  const trocarAuto = () => { const novo = !auto; setAuto(novo); setMsg('Salvando…'); const fd = new FormData(); fd.set('ligar', novo ? '1' : '0'); depois(salvarConferirAuto(null, fd)); };
  return (
    <div className="av-auto">
      <div className="lin-chave">
        <span><b>Resumo do dia</b><small>Um aviso com o andamento de cada pessoa e os pedidos esperando</small></span>
        {/* @decisao 30/11 Thomas: todo horário do app usa o seletor padrão (HoraSeletor); o resumo salva ao tocar em Pronto. "Desativado" = sem horário. */}
        <div style={{ width: 150, flex: 'none' }}><HorarioCampo id="resumo-hora" inicio={hora} nomes={{ inicio: 'resumo_hora' }} textoVazio="Desativado" rotulo="Hora do resumo do dia" aoConcluir={(i) => mudarHora(i)} /></div>
      </div>
      <div className="lin-chave">
        <span><b>Conferir sozinho depois de 2 dias</b><small>Só tarefas sem foto. As com foto continuam esperando você.</small></span>
        <button type="button" role="switch" aria-checked={auto} aria-label="Conferir sozinho depois de 2 dias" className={`chave ${auto ? 'on' : ''}`} onClick={trocarAuto} />
      </div>
      {msg && <p className="salvo-msg" role="status">{msg}</p>}
    </div>
  );
}
