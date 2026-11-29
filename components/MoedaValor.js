'use client';
// @arquivo  MoedaValor.js: faixa discreta da Vitrine "1 moeda = R$ 0,25" com o botão Ajustar (25, 50 ou 100 centavos).
// @tipo     componente (cliente)
// @usa      ./Form, app/acoes-desafios (moedaValor), lib/desafios (CENTAVOS_OPCOES, fmtReais)
// @usado-por app/(app)/desafios/premios/page.js
// @decisao  28/11 Thomas: o valor fica fixado em R$ 0,25 e só o Responsável pode mudar, por um caminho discreto (Ajustar).
// @regra    A troca só vale para prêmios NOVOS: os que já existem guardam o preço em moedas. A criança nunca vê reais.
import { useState } from 'react';
import Form from './Form';
import { moedaValor } from '@/app/acoes-desafios';
import { CENTAVOS_OPCOES, fmtReais } from '@/lib/desafios';

export default function MoedaValor({ centavos = 25 }) {
  const [aberto, setAberto] = useState(false);
  return (
    <div className="aviso info" style={{ margin: '10px 0', padding: '8px 12px', fontSize: 'var(--f-apoio)' }}>
      <span>1 moeda = {fmtReais(centavos / 100)}. Só vale para prêmios novos.{' '}
        <button type="button" className="link-btn" style={{ background: 'none', border: 0, padding: 0, color: 'var(--azul)', fontWeight: 700, font: 'inherit', cursor: 'pointer' }}
          aria-expanded={aberto} onClick={() => setAberto((v) => !v)}>{aberto ? 'Fechar' : 'Ajustar'}</button></span>
      {aberto && (
        <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
          {CENTAVOS_OPCOES.map((c) => (
            <Form key={c} acao={moedaValor} aoConcluir={() => setTimeout(() => setAberto(false), 900)}>
              <input type="hidden" name="centavos" value={c} />
              <button className={`btn peq${c === centavos ? '' : ' sec'}`} aria-pressed={c === centavos}>{fmtReais(c / 100)}</button>
            </Form>
          ))}
          <p className="sub" style={{ flexBasis: '100%', margin: 0, fontSize: 'var(--f-apoio)' }}>Os prêmios que já estão na Vitrine não mudam de preço.</p>
        </div>
      )}
    </div>
  );
}
