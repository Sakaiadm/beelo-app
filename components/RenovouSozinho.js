'use client';
// @arquivo  RenovouSozinho.js: faixa para os Responsáveis quando o beelo renovou um desafio sozinho (1 vez): Manter ou Trocar.
// @tipo     componente (cliente)
// @usa      ./Form, ./ConfirmarBotao, app/acoes-desafios (confirmarAuto, trocarDesafio)
// @usado-por app/(app)/desafios/page.js
// @decisao  28/11 Thomas: renovação automática com limite: renova 1 vez sozinho e avisa; se ninguém responder, na 2ª vez pausa e avisa.
// @regra    "Manter" zera a conta do automático (o desafio volta a ser escolha do Responsável). Subir de nível só no fim do ciclo.
import Form from './Form';
import ConfirmarBotao from './ConfirmarBotao';
import { confirmarAuto, trocarDesafio } from '@/app/acoes-desafios';

export default function RenovouSozinho({ d, quem = '' }) {
  return (
    <div className="aviso info" style={{ margin: '10px 0 0', padding: '8px 12px', fontSize: 'var(--f-apoio)' }}>
      <span><b>Renovei o desafio{quem ? ` de ${quem}` : ''} por mais {d.ciclo_semanas} semanas.</b> Você não escolheu a tempo. Quer mudar?</span>
      <div className="des-acoes" style={{ marginTop: 8 }}>
        <Form acao={confirmarAuto}><input type="hidden" name="id" value={d.id} /><button className="btn peq">Manter</button></Form>
        <ConfirmarBotao acao={trocarDesafio} campos={{ id: d.id, membro: d.membro_id || '' }} rotulo="Trocar" titulo="Trocar de desafio?" nome={d.titulo}
          pergunta="Este desafio termina e você escolhe outro. O que já foi conquistado continua guardado." sim="Sim, trocar" icone="bloquear" />
      </div>
    </div>
  );
}
