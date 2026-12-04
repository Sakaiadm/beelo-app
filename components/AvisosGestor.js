'use client';
// @arquivo  AvisosGestor.js: escolha dos avisos que cada Responsável quer receber (e, para quem só confere, os avisos de tarefa concluída).
// @tipo     componente
// @usa      app/acoes
// @usado-por app/(app)/perfil/page.js
// @decisao  03/12 Thomas (testes, D6): quem tem a chave "Confere tarefas" também recebe "concluiu". Para essa pessoa a tela
//           mostra só as duas chaves desse aviso (prop `so`), sem "Avisar tudo".
// @decisao  03/12 Thomas (testes, D12): "Avisar tudo" diz quando só alguns estão ligados ("5 de 7 avisos ligados").
import { useState } from 'react';
import { salvarAvisos } from '@/app/acoes';

const ITENS = [
  ['concluir', 'Quando alguém concluir uma tarefa'],
  ['sem_foto', 'Também quando concluir sem foto', 'Desligado: só avisa quando a tarefa for concluída com foto'],
  ['justificativa', 'Quando justificar uma tarefa não feita'],
  ['adiamento', 'Quando pedir para adiar'],
  ['tela', 'Quando propor tempo de tela'],
  ['tarefa_filho', 'Quando criar uma tarefa para si'],
  ['chegada', 'Quando alguém avisar que chegou', 'Inclui o "ainda sem confirmação", se você ligou na tarefa'],
];

export default function AvisosGestor({ inicial, so = null }) {
  const [v, setV] = useState({
    concluir: inicial.concluida !== 'nenhuma', sem_foto: inicial.concluida !== 'com_foto',
    justificativa: inicial.justificativa !== false, adiamento: inicial.adiamento !== false,
    tela: inicial.tela !== false, tarefa_filho: inicial.tarefa_filho !== false, chegada: inicial.chegada !== false,
  });
  // "Avisar tudo" só fica ligado quando todos os avisos estão ligados.
  const todos = Object.keys(v);
  const tudo = todos.every((k) => v[k]);
  const ligados = todos.filter((k) => v[k]).length;
  const [msg, setMsg] = useState('');
  // Cada chave vale ao tocar, com um "Salvo" discreto (Raio-X U64).
  const salvar = (novo) => {
    setV(novo);
    const fd = new FormData();
    Object.entries(novo).forEach(([k, on]) => on && fd.set(k, '1'));
    setMsg('Salvando…');
    salvarAvisos(null, fd).then((r) => setMsg(r?.erro || 'Salvo.')).catch(() => setMsg('Sem internet. Tente de novo.'));
  };
  const marcarTudo = () => salvar(Object.fromEntries(todos.map((k) => [k, !tudo])));
  const troca = (k) => salvar({ ...v, [k]: !v[k] });
  const linhas = ITENS.filter(([k]) => !so || so.includes(k)).map(([k, t, ajuda]) => (
    <div className="lin-chave" key={k} style={k === 'sem_foto' && !v.concluir ? { opacity: 0.5 } : undefined}>
      <span>{t}{ajuda && <small>{ajuda}</small>}</span>
      <button type="button" role="switch" aria-checked={v[k]} aria-label={t} disabled={k === 'sem_foto' && !v.concluir} className={`chave ${v[k] ? 'on' : ''}`} onClick={() => troca(k)} />
    </div>
  ));
  return (
    <div>
      {so ? linhas : (<>
        <div className="lin-chave destaque">
          <span><b>Avisar tudo</b><small>{tudo || ligados === 0 ? 'Liga ou desliga todos de uma vez' : `${ligados} de ${todos.length} avisos ligados. Toque para ligar todos.`}</small></span>
          <button type="button" role="switch" aria-checked={tudo} aria-label="Avisar tudo" className={`chave ${tudo ? 'on' : ''}`} onClick={marcarTudo} />
        </div>
        {/* U65: a lista dos tipos fica fechada em "Escolher quais avisos". */}
        <details className="av-tipos">
          <summary>Escolher quais avisos</summary>
          {linhas}
        </details>
      </>)}
      {msg && <p className="salvo-msg" role="status">{msg}</p>}
      <p className="rodape-av">{so ? 'Os avisos aparecem no sino do app.' : 'Cada responsável escolhe os próprios avisos. Os avisos aparecem no sino do app.'}</p>
    </div>
  );
}
