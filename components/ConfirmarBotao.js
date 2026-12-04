'use client';
// @arquivo  ConfirmarBotao.js: botão que pede confirmação antes de executar (excluir, sair).
// @tipo     componente
// @usa      ./Form, ./Balao
// @usado-por app/(app)/config/familias/[id]/page.js, app/(app)/desafios/ajustes/page.js, app/(app)/desafios/page.js, app/(app)/tela/page.js, components/ExcluirTarefa.js e mais 1
import { useRef, useState } from 'react';
import Form from './Form';
import Balao from './Balao';

// Botão que abre o balão do app (components/Balao.js) perguntando "Tem certeza?" antes de enviar
// (usado em todos os lugares de excluir, desativar, desligar e trocar).
// - rotulo/classe: o botão que fica na página.  gatilho: atributos extras desse botão (ex.: interruptor).
// - titulo: título do balão ("Excluir pessoa?").  nome/detalhe/avatar: o que será apagado, em destaque.
// - simples: false quando a ação recebe (estado, dados), como excluirTarefa.
// - pergunta: a mensagem.  sim/nao: textos dos botões.  icone: 'lixeira', 'bloquear' ou 'sair'.
// - children: algo a mais dentro do balão (ex.: campo para digitar o nome do grupo).  bloqueado: trava o "Sim".
// - aoSim: em vez de enviar uma ação ao servidor, só avisa quem chamou (ex.: chave que vale ao tocar em Salvar).
// - classeForm: classe do formulário em volta (para encaixar o botão numa linha).
export default function ConfirmarBotao({ acao, campos = {}, rotulo, pergunta, sim = 'Sim', nao = 'Cancelar', titulo, nome, detalhe, avatar, icone = 'lixeira', classe = 'btn sec peq', gatilho, simples = true, children, bloqueado, aoSim, classeForm }) {
  const [aberto, setAberto] = useState(false);
  const gatilhoRef = useRef(null);
  const fecharRef = useRef(null);
  const aoFechar = () => { setAberto(false); setTimeout(() => gatilhoRef.current?.focus(), 0); };
  // Terminou (ou deu erro, ex.: sem internet): fecha o balão para a mensagem aparecer na página.
  const fechar = () => (fecharRef.current ? fecharRef.current() : aoFechar());

  const dentro = (
    <>
      {Object.entries(campos).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <button ref={gatilhoRef} type="button" className={classe} {...gatilho} onClick={() => setAberto(true)}>{rotulo}</button>
      {aberto && (
        <Balao aoFechar={aoFechar} fecharRef={fecharRef} icone={icone} titulo={titulo} nome={nome} detalhe={detalhe} avatar={avatar}
          pergunta={pergunta} sim={sim} nao={nao} aoSim={aoSim} bloqueado={bloqueado}>{children}</Balao>
      )}
    </>
  );
  if (aoSim) return dentro;
  return <Form acao={acao} simples={simples} aoErro={fechar} aoEnviado={fechar} className={classeForm}>{dentro}</Form>;
}
