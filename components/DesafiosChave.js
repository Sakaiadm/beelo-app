'use client';
// @arquivo  DesafiosChave.js: chave "Desafios, Mural e Vitrine (beta)" em Cadastros (só administrador geral), com ⓘ explicando.
// @tipo     componente
// @usa      components/Form, app/acoes-desafios (ligarDesafios)
// @usado-por app/(app)/config/page.js
// @decisao  30/11 Thomas: uma chave só desliga Desafios, Mural, Vitrine, Desejos, Cofrinho, moedas e barra de energia (é a mesma chave
//           "Desligar os desafios" dos Ajustes; coluna ra_familias.desafios_beta). Nada é apagado.
// @cuidado  Erros (sem internet, banco recusou, falta SQL) aparecem em português dentro do Form; a chave só muda se a ação deu certo
//           (a tela é recarregada pelo servidor). Ligar já cria a vitrine padrão se estiver vazia (regra do ligarDesafios).
import { useRef, useState } from 'react';
import Form from './Form';
import ConfirmarBotao from './ConfirmarBotao';
import { ligarDesafios } from '@/app/acoes-desafios';

export default function DesafiosChave({ ligado }) {
  const [info, setInfo] = useState(false);
  const envio = useRef(null);
  return (
    <Form acao={ligarDesafios} className="card guia-chave">
      <div className="lin-chave" style={{ border: 0, padding: 0 }}>
        <input type="hidden" name="ligar" value={ligado ? '0' : '1'} /><input type="hidden" name="volta" value="config" />
        <span>
          Desafios, Mural e Vitrine (beta)
          <button type="button" className="info-i" aria-label="O que esta chave faz" aria-expanded={info} onClick={() => setInfo((v) => !v)}
            style={{ marginLeft: 6, width: 20, height: 20, borderRadius: '50%', border: 0, background: 'var(--azul-claro, #e8f1fd)', color: 'var(--azul, #1a6fe0)', fontWeight: 800, fontSize: 12, cursor: 'pointer', padding: 0 }}>i</button>
          <small>{ligado ? 'Só você vê esta chave.' : 'Escondidos de todos.'}</small>
        </span>
        {ligado
          /* @decisao 04/12 Thomas: desligar pergunta antes, com o mesmo balão e o mesmo texto dos Ajustes dos desafios. */
          ? <ConfirmarBotao aoSim={() => envio.current?.click()} rotulo={null} classe="chave on" gatilho={{ role: 'switch', 'aria-checked': true, 'aria-label': 'Desafios, Mural e Vitrine (beta)' }}
              icone="bloquear" titulo="Desligar os desafios?" pergunta="Os desafios somem das telas de todos. Nada se perde: ao ligar de novo, tudo volta como estava." sim="Sim, desligar" />
          : <button className="chave" role="switch" aria-checked={false} aria-label="Desafios, Mural e Vitrine (beta)" />}
        {/* botão escondido: é ele que envia o formulário quando a pessoa confirma no balão */}
        <button ref={envio} hidden tabIndex={-1} aria-hidden="true" />
      </div>
      {info && (
        <p className="sub" role="note" style={{ fontSize: 'var(--f-apoio)', margin: '10px 0 0' }}>
          Liga ou desliga Desafios, Mural, Vitrine, Desejos, Cofrinho, moedas e a barra de energia para todos. Desligando, nada se perde: ao ligar, tudo volta como estava.
          Tarefas, Agenda, Cheguei, Tempo de tela e Relatórios não mudam.
        </p>
      )}
    </Form>
  );
}
