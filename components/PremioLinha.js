'use client';
// @arquivo  PremioLinha.js: linha de um prêmio na vitrine.
// @tipo     componente
// @usa      ./Form, ./ConfirmarBotao, ./DesafioCartao, lib/rede, app/acoes-desafios
// @decisao  04/12 Thomas: retirar o prêmio pergunta no balão padrão; se retirar ou ativar/desativar der erro, a tela avisa.
// @usado-por app/(app)/desafios/premios/page.js
import { useState, useTransition } from 'react';
import Form from './Form';
import ConfirmarBotao from './ConfirmarBotao';
import { mensagemDeErro } from '@/lib/rede';
import { Hexagono } from './DesafioCartao';
import Icone from './Icone';
import { editarPremio, alternarPremio, excluirPremio } from '@/app/acoes-desafios';

// Vitrine: tocar na linha abre o prêmio para editar; a chave à direita ativa ou desativa (Raio-X U92).
export default function PremioLinha({ premio, un, teen, sub }) {
  const [aberto, setAberto] = useState(false);
  // @decisao 27/11 Thomas: "Tirar da vitrine" virou chave Ativado/Desativado na própria linha (prévia).
  const [ativo, setAtivo] = useState(!!premio.ativo);
  const [, comeco] = useTransition();
  const [erro, setErro] = useState('');
  const trocar = () => {
    const novo = !ativo;
    setAtivo(novo); setErro('');
    const fd = new FormData(); fd.set('id', premio.id); fd.set('ativo', novo ? '1' : '0');
    // Muda na hora; se o servidor recusar ou a internet cair, volta ao que era e avisa.
    comeco(async () => {
      let r;
      try { r = await alternarPremio(fd); } catch (e) { r = { erro: mensagemDeErro(e) }; }
      if (r?.erro) { setAtivo(!novo); setErro(r.erro); }
    });
  };
  const Moeda = Hexagono; // 27/11 Thomas: hexágono com check também nas crianças (prévia)
  return (
    <div className={`vit vit-col${ativo ? '' : ' apagado'}`}>
      <div className="vit-topo">
      <button type="button" className="vit-linha" aria-expanded={aberto} onClick={() => setAberto((v) => !v)}>
        <span className="des-ic mel"><Moeda tam={22} /></span>
        <span className="corpo"><b>{premio.nome}</b><small>{sub}</small></span>
        <span className="seta" aria-hidden="true">{aberto ? '⌄' : '›'}</span>
      </button>
      <button type="button" role="switch" aria-checked={ativo} aria-label={`${premio.nome}: ${ativo ? 'ativado' : 'desativado'}`} className={`chave ${ativo ? 'on' : ''}`} onClick={trocar} />
      <ConfirmarBotao acao={excluirPremio} campos={{ id: premio.id }} classeForm="vit-x-form" classe="vit-x" rotulo={<Icone nome="x" tam={16} />}
        gatilho={{ 'aria-label': `Retirar ${premio.nome} da vitrine` }} titulo="Retirar prêmio?" nome={premio.nome} detalhe={sub}
        pergunta="Ele sai da vitrine de vez. Os pedidos já feitos continuam guardados." sim="Sim, retirar" />
      </div>
      {erro && <p className="aviso erro" role="alert" style={{ margin: '8px 0 0' }}>{erro}</p>}
      {!ativo && <p className="vit-aviso" role="status">Desativado: a criança não vê este prêmio. Você pode ativar de novo quando quiser.</p>}
      {aberto && (
        <div className="vit-ed">
          <Form acao={editarPremio} aoConcluir={() => setTimeout(() => setAberto(false), 900)}>
            <input type="hidden" name="id" value={premio.id} />
            <div className="dupla">
              <div><label htmlFor={`en-${premio.id}`} style={{ marginTop: 0 }}>Nome</label><input id={`en-${premio.id}`} name="nome" maxLength={80} defaultValue={premio.nome} /></div>
              <div><label htmlFor={`ec-${premio.id}`} style={{ marginTop: 0 }}>Moedas</label><input id={`ec-${premio.id}`} name="custo" type="number" min="1" max="100000" inputMode="numeric" defaultValue={premio.custo} /></div>
            </div>
            <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
              <button className="btn peq">Salvar</button>
              <button type="button" className="btn sec peq" onClick={() => setAberto(false)}>Cancelar</button>
            </div>
          </Form>
        </div>
      )}
    </div>
  );
}
