'use client';
// @arquivo  Tarefa.js: cartão de uma tarefa do dia: concluir, foto, adiar, justificar, conferir.
// @tipo     componente
// @decisao  Tarefa de chegada (especial = 'chegada', migração 0027): em vez da bolinha, um botão grande "Cheguei" (criança) ou "Tudo certo" (adolescente e adultos).
// @usa      ./HorarioCampo, ./Icone, ./CatIcone, ./Form, ./Foto, app/acoes, lib/util, ./Motivos, ./Responder, lib/respostas, lib/fila, lib/festa, ./TelaForms
// @usado-por app/(app)/agenda/page.js, app/(app)/hoje/page.js
// @decisao  04/12 Thomas (N17 a N21): bolinha de tarefa com foto abre a câmera direto; justificar e adiar enviam ao tocar no motivo (desfazer 5 s); Adiar já vem em "Amanhã"; para a criança a tarefa que passou do horário não fica vermelha e não mostra "Justificar" (exceto quando a tarefa EXIGE justificativa).
// @cuidado  é a peça mais usada do app; mexer aqui afeta Hoje, Agenda e Painel.
// @decisao  03/12 Thomas (Agenda nova): com a prop `lembrar`, a tarefa atrasada de outra pessoa ganha o sininho laranja do Painel;
//           depois de lembrar, a própria tarefa mostra a etiqueta "Lembrado às 16h40". Sem a prop, nada muda.
// @decisao  03/12 Thomas (testes do layout novo): T13 "Desfazer" aparece também para o Responsável na tarefa dele; T22 "Lembrado às" no
//           mesmo formato do Painel ("16h40"); D4 no modo criança, "Adiar" e "Horário" aparecem quando a tarefa está com "Pode adiar" ligado.
import { useRef, useState } from 'react';
import Link from 'next/link';
import HorarioCampo from './HorarioCampo';
import Icone from './Icone';
import Form from './Form';
import Foto from './Foto';
import { concluir, trocarFoto, cheguei, desfazer, justificar, pedirAdiamento, adiarLivre, definirHorario, conferir, lembrarTarefa } from '@/app/acoes';
import { CORES_CAT, STATUS_TXT, hhmm, DIAS, diaSemana, addDias, horaCurtaDe, agoraHHMM } from '@/lib/util';
import CatIcone from '@/components/CatIcone';
import Motivos from './Motivos';
import Responder from './Responder';
import { CONFERIR } from '@/lib/respostas';
import { useFila } from '@/lib/fila';
import { prepararSom, comemorar } from '@/lib/festa';
import { RealForm, PropostaForm } from './TelaForms';

const ICONE_STATUS = {
  cumprida: ['hoje', 'var(--ok)'], cumprida_atraso: ['hoje', 'var(--ok)'], justificada: ['hoje', 'var(--aviso)'],
  atrasada: ['alerta', 'var(--erro)'], nao_cumprida: ['alerta', 'var(--erro)'], adiamento_pedido: ['relogio', 'var(--aviso)'],
  adiada: ['relogio', 'var(--cinza)'], pendente: ['circulo', 'var(--cinza)'],
};

// @regra o banco só deixa lembrar a mesma tarefa de novo depois de 2 horas (ra_lembrar_tarefa); até lá fica só a etiqueta.
const DUAS_HORAS = 2 * 60 * 60 * 1000;

export default function Tarefa({ oc, st: stServidor, dono, gestor, confere, familia, fotoUrl, nomeMembro, hoje, editarHref, quemMarca, ultima, tela, crianca, dia, lembrar = null }) {
  const [aba, setAba] = useState(null);
  const [festa, setFesta] = useState(false);
  const [fotoPronta, setFotoPronta] = useState(false); // foto já enviada, pronta para concluir ou trocar
  // Sem internet: o que foi feito e está guardado no aparelho já aparece na tela, com o selo "Vai enviar" (mel). @decisao 04/12 Thomas (tela 23 da prévia aprovada): etiqueta curta "vai enviar" no lugar de "Aguardando internet".
  const guardados = useFila().filter((x) => x.dados?.oc === oc.id);
  const ultimo = [...guardados].reverse().find((x) => x.tipo === 'concluir' || x.tipo === 'desfazer');
  const st = ultimo?.tipo === 'concluir' ? 'cumprida' : ultimo?.tipo === 'desfazer' ? 'pendente' : stServidor;
  const t = oc.tarefa?.titulo || 'tarefa';
  // Concluiu: animação discreta na bolinha, som curtinho e (modo criança) a mensagem alegre.
  const ref = useRef(null);
  const festejar = () => {
    const r = ref.current?.querySelector('.circulo')?.getBoundingClientRect();
    setAba(null); setFesta(true); setTimeout(() => setFesta(false), 1000);
    comemorar({ ultima, dia, x: r ? r.left + r.width / 2 : null, y: r ? r.top + r.height / 2 : null });
  };
  const [aviso, setAviso] = useState('');
  const [aberto, setAberto] = useState(false);
  const [pedirTempo, setPedirTempo] = useState(false); // T9: o pedido de mais tempo de tela abre dentro da tarefa "Lançar tempo de tela"
  const [quando, setQuando] = useState(hoje ? addDias(hoje, 1) : null); // N20: Adiar já vem em "Amanhã"
  // Sininho (só na Agenda nova): hora do último lembrete, vinda do banco ou do toque agora.
  const [lembradoEm, setLembradoEm] = useState(lembrar?.em || null);
  const [lembrando, setLembrando] = useState(false);
  const lembradoRecente = !!lembrar && !!lembradoEm && Date.now() - new Date(lembradoEm).getTime() < DUAS_HORAS;
  const tocarSino = async () => {
    setLembrando(true); setAviso('');
    const fd = new FormData(); fd.set('oc', oc.id);
    try {
      const r = await lembrarTarefa(null, fd);
      if (r?.ok) setLembradoEm(new Date().toISOString()); else setAviso(r?.erro || 'Não consegui enviar. Tente de novo.');
    } catch { setAviso('Sem internet. Tente de novo.'); }
    setLembrando(false);
  };
  const cat = oc.tarefa?.categoria;
  const [fundo, letra] = CORES_CAT[cat?.cor] || CORES_CAT.cinza;
  const feita = st === 'cumprida' || st === 'cumprida_atraso';
  const atrasada = st === 'atrasada' || st === 'nao_cumprida';
  // N21: para a criança o atraso é leve (relógio cinza e "Passou do horário"), sem triângulo vermelho. Adolescentes e adultos seguem como antes.
  const suave = !!crianca && atrasada;
  const [ic, cor] = suave ? ['relogio', 'var(--cinza)'] : (ICONE_STATUS[st] || ICONE_STATUS.pendente);
  const futura = oc.data > hoje;
  const chegada = oc.tarefa?.especial === 'chegada';
  const rotuloChegada = crianca ? 'Cheguei' : 'Tudo certo';
  const chegouAs = chegada && feita && oc.concluida_em ? new Date(oc.concluida_em).toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' }).replace(':', 'h') : '';
  const temHora = !!oc.hora_inicio;
  const horario = temHora ? `${hhmm(oc.hora_inicio)}${oc.hora_fim ? '–' + hhmm(oc.hora_fim) : ''}` : 'Sem horário';
  const mostraCheguei = chegada && dono && !feita && !futura && (st === 'pendente');
  const podeConcluir = dono && !feita && st !== 'adiamento_pedido' && st !== 'adiada';
  const outraPessoa = (gestor || confere) && !dono;
  const alternar = (a) => setAba(aba === a ? null : a);
  const paraConferir = (gestor || confere) && !dono && feita && oc.conferido !== 'conferido';
  // @decisao D4: a criança só mexe na data e no horário quando os responsáveis ligaram "Pode adiar" nesta tarefa. Os outros perfis seguem como antes.
  const podeMexer = !crianca || !!oc.tarefa?.permite_adiar;
  const mostraAdiar = dono && !gestor && (st === 'pendente' || st === 'atrasada') && !!oc.tarefa?.permite_adiar;
  const mostraHorario = dono && !gestor && podeMexer && !feita && !oc.horario_travado;
  // @regra T13: quem marcou a própria tarefa por engano desfaz, seja Acompanhado ou Responsável (o banco já aceitava; faltava o botão).
  const mostraDesfazer = dono && feita && !oc.conferido;
  // @decisao D11 (testes de 03/12, Thomas): antes da hora combinada, o Acompanhado vê o aviso assim que abre o lançamento
  //          (antes preenchia tudo e só ao salvar era avisado). A conta usa a hora do aparelho, no momento do toque; o servidor e o banco conferem de novo.
  const abreTela = hhmm(oc.tarefa?.hora_inicio);
  const telaCedo = aba === 'tela' && !!tela?.restrito && oc.data === hoje && !!abreTela && agoraHHMM() < abreTela;
  // @regra T10 (testes de 03/12): o Acompanhado só lança o tempo de ontem (a tarefa de hoje). Tarefa de dia que já passou só abre o
  //        lançamento enquanto a justificativa espera resposta ("Ficou de outro dia"). O banco confere igual (SQL 0047): mudou aqui, mude lá.
  const telaPassou = aba === 'tela' && !!tela?.restrito && oc.data < hoje && oc.justificativa_status !== 'pendente';
  const selo = guardados.length ? ['Vai enviar', 'mel']
    : chegada && feita ? [`Chegou às ${chegouAs}`, 'ok']
    : suave ? ['Passou do horário', 'aviso']
    : atrasada ? [STATUS_TXT[st], 'erro']
    : feita && oc.conferido === 'conferido' ? ['Conferido', 'conf']
    : paraConferir ? ['Para conferir', 'ok']
    : feita ? [STATUS_TXT[st], 'ok']
    : st !== 'pendente' ? [STATUS_TXT[st], 'aviso'] : null;

  return (
    <div ref={ref} id={`t-${oc.id}`} className={`tarefa ${feita ? 'feita' : ''} ${atrasada && !suave ? 'atrasada' : ''} ${oc.tarefa?.prioritaria ? 'prio' : ''} ${festa ? 'festa' : ''}`}>
      <div className="topo-t" onClick={(e) => { if (!e.target.closest('button, a, form, input, textarea, label')) setAberto(!aberto); }}>
        {mostraCheguei ? (
          <span className={`circulo${crianca ? ' grande' : ''}`}><Icone nome={ic} cor={cor} tam={crianca ? 40 : 26} rotulo="Ainda não chegou" /></span>
        ) : futura && podeConcluir ? (
          <button type="button" className={`circulo${crianca ? ' grande' : ''}`} onClick={() => setAviso(`Esta tarefa é de ${DIAS[diaSemana(oc.data)]}, ${oc.data.slice(8, 10)}/${oc.data.slice(5, 7)}. Só dá para marcar como feita no próprio dia.`)} aria-label={`Marcar ${oc.tarefa?.titulo}`} title="Tarefa de outro dia"><Icone nome={ic} cor={cor} tam={crianca ? 40 : 26} /></button>
        ) : podeConcluir && oc.tarefa?.especial === 'tela' && tela ? (
          <button type="button" className={`circulo${crianca ? ' grande' : ''}`} onClick={() => alternar('tela')} aria-expanded={aba === 'tela'} aria-label="Lançar tempo de tela" title="Lançar tempo de tela"><Icone nome={ic} cor={cor} tam={crianca ? 40 : 26} /></button>
        ) : podeConcluir && oc.tarefa?.especial === 'tela' ? (
          <Link prefetch={false} className={`circulo${crianca ? ' grande' : ''}`} href="/hoje" aria-label="Lançar tempo de tela" title="Lançar tempo de tela"><Icone nome={ic} cor={cor} tam={crianca ? 40 : 26} /></Link>
        ) : podeConcluir && !oc.tarefa?.exige_foto ? (
          <Form acao={concluir} fila="concluir" rotulo={`Concluir “${t}”`} discreto aoConcluir={festejar}><input type="hidden" name="oc" value={oc.id} />
            <button className={`circulo${crianca ? ' grande' : ''}`} onPointerDown={prepararSom} onKeyDown={prepararSom} aria-label={`Concluir ${oc.tarefa?.titulo}`} title="Marcar como feita"><Icone nome={ic} cor={cor} tam={crianca ? 40 : 26} /></button>
          </Form>
        ) : podeConcluir ? (
          <button className={`circulo${crianca ? ' grande' : ''}`} onClick={() => alternar('concluir')} aria-label={`Concluir ${oc.tarefa?.titulo} com foto`} title="Esta tarefa pede foto"><Icone nome={ic} cor={cor} tam={crianca ? 40 : 26} /></button>
        ) : outraPessoa && !feita && (st === 'pendente' || st === 'atrasada') ? (
          <button type="button" className={`circulo${crianca ? ' grande' : ''}`} onClick={() => setAviso(chegada ? `A chegada é avisada pela própria pessoa, com um toque.` : `Quem marca é ${quemMarca || 'a própria pessoa'}. Você confere depois que a tarefa for marcada.`)} aria-label={`Quem marca ${oc.tarefa?.titulo}`} title="Só a própria pessoa marca"><Icone nome={ic} cor={cor} tam={crianca ? 40 : 26} /></button>
        ) : (
          <span className={`circulo${crianca ? ' grande' : ''}`}><Icone nome={ic} cor={cor} tam={crianca ? 40 : 26} rotulo={STATUS_TXT[st]} /></span>
        )}
        <CatIcone cat={cat} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="tt">{oc.tarefa?.prioritaria && <span className="prio-ic" title="Prioritária"><Icone nome="bandeira" tam={15} cor="var(--prio)" rotulo="Prioritária" /></span>}{oc.tarefa?.titulo}</div>
          {(oc.tarefa?.especial === 'tela' || nomeMembro) && <div className="meta">{[oc.tarefa?.especial === 'tela' ? 'tempo de ontem' : '', nomeMembro || ''].filter(Boolean).join(' · ')}</div>}
          {(selo || cat || temHora || chegada) && (
            <div className="selos">
              {chegada && <span className="selo-st conf">Chegada</span>}
              {temHora && <span className="tg cz">{chegada ? `Esperado ${horario}` : horario}</span>}
              {selo && <span className={`selo-st ${selo[1]}`}>{selo[0]}</span>}
              {lembradoRecente && <span className="selo-st lemb" role="status"><Icone nome="check" tam={13} />Lembrado às {horaCurtaDe(lembradoEm)}</span>}
              {oc.foto_trocada_em && !oc.conferido && (gestor || confere) && !dono && <span className="tg cz">foto trocada {new Date(oc.foto_trocada_em).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' })}</span>}
              {cat && <span className="pilula" style={{ background: fundo, color: letra }}>{cat.nome}</span>}
            </div>
          )}
          {oc.tarefa?.exige_justificativa && atrasada && oc.data < hoje && !oc.justificativa && dono && <div className="meta" style={suave ? undefined : { color: 'var(--erro)', fontWeight: 600 }}>Justifique o atraso para poder concluir.</div>}
        </div>
        {fotoUrl && <img src={fotoUrl} alt="" className="foto-mini" style={{ width: 44, height: 44 }} />}
        {lembrar && atrasada && !lembradoRecente && (
          <button type="button" className="sino-l" disabled={lembrando} onClick={tocarSino} aria-label={`Lembrar ${quemMarca || 'a pessoa'} no celular`} title="Lembrar"><Icone nome="sino" tam={20} /></button>
        )}
        <button type="button" className={`abre ${aberto ? 'on' : ''}`} onClick={() => setAberto(!aberto)} aria-expanded={aberto}
          aria-label={`${aberto ? 'Fechar' : 'Ver'} detalhes de ${oc.tarefa?.titulo}`} title={aberto ? 'Fechar detalhes' : 'Ver detalhes'}><Icone nome="baixo" tam={22} /></button>
      </div>

      {mostraCheguei && (
        <Form acao={cheguei} discreto rotulo={`${rotuloChegada}: “${t}”`} aoConcluir={festejar} msgSemInternet="Sem internet. O aviso de chegada precisa de internet. Tente de novo quando a conexão voltar.">
          <input type="hidden" name="oc" value={oc.id} />
          <button className="btn bloco" style={{ marginTop: 10 }} onPointerDown={prepararSom} onKeyDown={prepararSom}><Icone nome="check" tam={20} cor="#fff" />{rotuloChegada}</button>
        </Form>
      )}

      {aberto && (
        <div className="det">
          {/* @regra T12 (prévia das correções, 04/12): o que foi escrito em "Detalhes" aparece para quem abre a tarefa, antes de tudo. */}
          {oc.tarefa?.descricao && <div className="l txt"><span>Detalhes</span><span>{oc.tarefa.descricao}</span></div>}
          <div className="l"><span>Dia</span><span>{DIAS[diaSemana(oc.data)].replace(/^./, (c) => c.toUpperCase())}, {oc.data.slice(8, 10)}/{oc.data.slice(5, 7)}</span></div>
          <div className="l"><span>Horário</span><span>{horario}{oc.horario_travado ? ' · definido pelos responsáveis' : ''}</span></div>
          <div className="l"><span>Situação</span><span>{STATUS_TXT[st]}{oc.conferido === 'conferido' ? ' · conferido' : oc.conferido === 'refazer' ? ' · pedido para refazer' : ''}</span></div>
          {oc.tarefa?.exige_foto && !feita && <div className="l"><span>Foto</span><span>Precisa de foto para concluir</span></div>}
          {oc.tarefa?.criada_por === oc.membro_id && <div className="l"><span>Origem</span><span>Criada pela própria pessoa</span></div>}
          {oc.justificativa && <div className="l"><span>Justificativa</span><span>“{oc.justificativa}”{oc.justificativa_status === 'aceita' ? ' (aceita)' : oc.justificativa_status === 'recusada' ? ' (recusada)' : ''}</span></div>}
          {fotoUrl && (
            <>
              <div className="l"><span>Foto</span><span>{oc.foto_tirada_em ? `${oc.foto_trocada_em ? `trocada às ${new Date(oc.foto_trocada_em).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' })} · ` : ''}tirada ${new Date(oc.foto_tirada_em).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit' })} às ${new Date(oc.foto_tirada_em).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' })}` : 'enviada'}</span></div>
              <a href={fotoUrl} target="_blank" rel="noreferrer"><img src={fotoUrl} alt={`Foto de ${oc.tarefa?.titulo}`} /></a>
            </>
          )}
          {(mostraAdiar || mostraHorario || mostraDesfazer || editarHref) && (
            <div className="acoes">
              {mostraAdiar ? <button type="button" className="btn sec peq" onClick={() => alternar('adiar')}>Adiar</button> : null}
              {mostraAdiar && st === 'pendente' && oc.tarefa?.adiar_livre && oc.data >= hoje && (
                <Form acao={adiarLivre} discreto><input type="hidden" name="oc" value={oc.id} /><button className="btn sec peq">Adiar 1 dia</button></Form>
              )}
              {mostraHorario && <button type="button" className="btn sec peq" onClick={() => alternar('horario')}>Horário</button>}
              {dono && !gestor && feita && !oc.conferido && fotoUrl && <button type="button" className="btn sec peq" onClick={() => { setFotoPronta(false); alternar('trocar'); }}>Trocar foto</button>}
              {mostraDesfazer && (
                <Form acao={desfazer} fila="desfazer" rotulo={`Desfazer “${t}”`} discreto><input type="hidden" name="oc" value={oc.id} /><button className="btn sec peq">Desfazer</button></Form>
              )}
              {editarHref && <Link prefetch={false} className="btn sec peq" href={editarHref}><Icone nome="lapis" tam={16} />Editar</Link>}
            </div>
          )}
        </div>
      )}

      {aviso && <div className="aviso info" role="status" style={{ marginTop: 8, marginBottom: 0 }}>{aviso}</div>}

      {dono && !gestor && atrasada && (!suave || (oc.tarefa?.exige_justificativa && oc.data < hoje && !oc.justificativa)) && (
        <div className="acoes" style={{ marginTop: 8 }}>
          <button type="button" className="btn sec peq" onClick={() => alternar('justificar')}>Justificar</button>
        </div>
      )}

      {paraConferir && (
        <div style={{ marginTop: 8 }}><Responder acao={conferir} fila="conferir" rotulo={`Conferir “${t}”`} campos={{ oc: oc.id }} opcoes={CONFERIR} /></div>
      )}

      {aba === 'tela' && tela && (
        <div className="painel-acao">
          {telaCedo
            ? <div className="aviso info" role="status" style={{ marginBottom: 0 }}>Ainda não é a hora de lançar. Volte a partir das {abreTela.replace(':', 'h')}, combinado?</div>
            : telaPassou
            ? <div className="aviso info" role="status" style={{ marginBottom: 0 }}>Esse dia já passou.{oc.justificativa_status ? '' : ' Justifique o atraso para poder lançar.'}</div>
            : <RealForm eu={oc.membro_id} membroId={oc.membro_id} familia={familia} data={tela.data} previsto={tela.previsto} atual={tela.atual} crianca={tela.crianca} restrito={tela.restrito} aoConcluir={festejar} />}
          {/* @regra T9 (prévia das correções, 04/12): o Acompanhado pede mais tempo de tela aqui. Os Responsáveis recebem o aviso
              "Quando propor tempo de tela" e respondem no Painel. Antes o pedido existia, mas não tinha botão em nenhuma tela. */}
          {tela.restrito && (pedirTempo ? (
            <div className="pedir-tempo">
              <b>Pedir mais tempo</b>
              <PropostaForm hoje={hoje} previsto={tela.previsto} />
            </div>
          ) : <button type="button" className="link-mais" onClick={() => setPedirTempo(true)}>Pedir mais tempo</button>)}
        </div>
      )}
      {aba === 'concluir' && (
        <div className="painel-acao">
          <Form acao={concluir} aoConcluir={festejar} msgSemInternet="Sem internet. Tarefas com foto só podem ser concluídas com internet. Tente de novo quando a conexão voltar.">
            <input type="hidden" name="oc" value={oc.id} />
            <Foto familia={familia} membro={oc.membro_id} obrigatoria={oc.tarefa?.exige_foto} soHoje grande abrirCamera aoMudar={(c) => setFotoPronta(!!c)} />
            {/* Seção 42: só conclui depois de ver a foto e tocar em "Concluir com esta foto". */}
            <button className="btn bloco" disabled={!fotoPronta} onPointerDown={prepararSom} onKeyDown={prepararSom} style={{ marginTop: 10 }}><Icone nome="check" tam={20} cor="#fff" />Concluir com esta foto</button>
          </Form>
        </div>
      )}
      {aba === 'trocar' && (
        <div className="painel-acao">
          <Form acao={trocarFoto} aoConcluir={() => { setAba(null); setFotoPronta(false); }} okTxt="Foto trocada." msgSemInternet="Sem internet. Para trocar a foto, conecte-se ao Wi-Fi ou aos dados móveis e tente de novo.">
            <input type="hidden" name="oc" value={oc.id} />
            <Foto familia={familia} membro={oc.membro_id} obrigatoria soHoje grande aoMudar={(c) => setFotoPronta(!!c)} />
            <button className="btn bloco" disabled={!fotoPronta} style={{ marginTop: 10 }}>Usar esta foto</button>
          </Form>
        </div>
      )}
      {aba === 'justificar' && (
        <div className="painel-acao">
          <Form acao={justificar} fila="justificar" rotulo={`Justificativa de “${t}”`} okTxt="Justificativa enviada aos seus responsáveis.">
            <input type="hidden" name="oc" value={oc.id} />
            <Motivos id={`j-${oc.id}`} name="texto" rotulo="Por que atrasou?" botao="Enviar justificativa" direto chave="justificar" />
          </Form>
        </div>
      )}
      {aba === 'adiar' && (
        <div className="painel-acao">
          <Form acao={pedirAdiamento} fila="pedirAdiamento" rotulo={`Pedido para adiar “${t}”`} okTxt="Pedido enviado. Seus responsáveis vão responder.">
            <input type="hidden" name="oc" value={oc.id} />
            <label>Para quando?</label>
            <div className="chips" role="radiogroup" aria-label="Para quando?">
              {[['Amanhã', addDias(hoje, 1)], ['Depois de amanhã', addDias(hoje, 2)], ['Outro dia', 'outro']].map(([r, v]) => (
                <button key={v} type="button" role="radio" aria-checked={quando === v} className={quando === v ? 'on' : ''} onClick={() => setQuando(v)}>{r}</button>
              ))}
            </div>
            {quando && quando !== 'outro' && <input type="hidden" name="data" value={quando} />}
            {quando === 'outro' && (
              <div className="linha">
                <div><label htmlFor={`d-${oc.id}`}>Nova data</label><input id={`d-${oc.id}`} type="date" name="data" min={hoje} required /></div>
                <div><label htmlFor={`h-${oc.id}`}>Novo horário (opcional)</label><HorarioCampo id={`h-${oc.id}`} nomes={{ inicio: 'hora' }} rotulo="Novo horário" /></div>
              </div>
            )}
            {quando && <Motivos id={`m-${oc.id}`} name="motivo" rotulo="Motivo" botao="Pedir para adiar" direto chave="adiar" />}
          </Form>
        </div>
      )}
      {aba === 'horario' && (
        <div className="painel-acao">
          <Form acao={definirHorario} fila="definirHorario" rotulo={`Horário de “${t}”`} okTxt="Horário salvo.">
            <input type="hidden" name="oc" value={oc.id} />
            <label htmlFor={`i-${oc.id}`} style={{ marginTop: 0 }}>Horário</label>
            <HorarioCampo id={`i-${oc.id}`} inicio={hhmm(oc.hora_inicio) || ''} fim={hhmm(oc.hora_fim) || ''} nomes={{ inicio: 'inicio', fim: 'fim' }} />
            <button className="btn" style={{ marginTop: 10 }}>Salvar horário</button>
          </Form>
        </div>
      )}
    </div>
  );
}
