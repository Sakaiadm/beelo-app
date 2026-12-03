'use client';
// @arquivo  SanfonaDia.js: Dia da Agenda nova em sanfona, uma faixa por pessoa e só uma aberta por vez.
// @tipo     componente
// @usa      react, components/Icone
// @usado-por components/AgendaNova.js
// @decisao  03/12 Thomas: igual ao "Precisa da sua atenção" do Painel (PR 153): bolinha da pessoa, "1 de 4" e as atrasadas
//           em vermelho numa coluna à direita, perto da setinha. Abre de início a primeira pessoa que tem tarefa.
// @cuidado  as tarefas chegam prontas do servidor (paineis); aqui só se escolhe qual mostrar.
import { useState } from 'react';
import Icone from '@/components/Icone';

// faixas: [{ id, rotulo, avatar (nó), feitas, total, atrasadas }]; paineis: um nó por faixa, na mesma ordem.
export default function SanfonaDia({ faixas, paineis }) {
  const [aberta, setAberta] = useState(faixas[0]?.id ?? null);
  return faixas.map((f, i) => {
    const on = aberta === f.id;
    return (
      <div key={f.id} className={`pes2${on ? ' on' : ''}`}>
        <button type="button" className="acc2" aria-expanded={on} onClick={() => setAberta(on ? null : f.id)}>
          {f.avatar}<b>{f.rotulo}</b>
          <span className="fx">{f.feitas} de {f.total}</span>
          <span className="nn verm">{f.atrasadas || ''}</span>
          <span className="cv"><Icone nome="baixo" tam={20} /></span>
        </button>
        {on && <div className="accb">{paineis[i]}</div>}
      </div>
    );
  });
}
