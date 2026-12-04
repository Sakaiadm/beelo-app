// @arquivo  AgendaNova.js: a Agenda no layout NOVO (cartão com cabeçalho azul, abas em pasta, sanfona no Dia).
// @tipo     componente (servidor)
// @usa      lib/util, components/Icone, components/Avatar, components/Calendario, components/RolagemSemana, components/SegRola, components/SanfonaDia, components/HojeSemana, components/Vazio
// @usado-por app/(app)/agenda/page.js (só quando lib/layout diz que o layout é o novo)
// @decisao  03/12 Thomas aprovou a prévia (versão 15) e disse "pode aplicar": "Agenda", Hoje e "+ Tarefa" na parte branca;
//           cartão azul com a data, as setas e as abas Dia | Semana | Mês em pasta; faixa de pessoas que rola com bolinha azul;
//           Dia em sanfona por pessoa; Semana com colunas brancas, filete de cor e risquinho entre as tarefas;
//           Mês só com verde (tudo feito), vermelho claro (falta) e contorno azul (hoje).
// @cuidado  os dados e as regras são os mesmos da Agenda atual (app/(app)/agenda/page.js); aqui só muda o desenho.
//           As tarefas do Dia continuam sendo o components/Tarefa.js, com o CSS da seção "Layout novo, etapa 3".
import Link from 'next/link';
import { addDias, dataLonga, periodoSemana, diaSemana, hhmm, mesAno, inicioMes, fimMes, DIAS } from '@/lib/util';
import Icone from '@/components/Icone';
import Vazio from '@/components/Vazio';
import Avatar from '@/components/Avatar';
import Calendario from '@/components/Calendario';
import RolagemSemana from '@/components/RolagemSemana';
import SegRola from '@/components/SegRola';
import SanfonaDia from '@/components/SanfonaDia';
import HojeSemana from '@/components/HojeSemana';

const feitaSt = (st) => st.startsWith('cumprida') || st === 'justificada';
const atrasadaSt = (st) => st === 'atrasada' || st === 'nao_cumprida';

// Setinha de voltar do botão Hoje quando se está em outro dia (mesmo desenho da prévia aprovada).
const VOLTAR = <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /></svg>;

export default function AgendaNova({ v, d, hoje, emHoje, passo, de, ate, qs, lista, pessoas, eu, filtroM, veTodos, nome, porDia, cartao, novaHref, aviso, avatares, ordem }) {
  // ═══ SEÇÃO: Cabeçalho do cartão (data e setas) ═══
  const iniM = inicioMes(d), fimM = fimMes(d);
  const ant = v === 'mes' ? addDias(iniM, -1).slice(0, 8) + '01' : addDias(d, -passo);
  const prox = v === 'mes' ? addDias(fimM, 1) : addDias(d, passo);
  const titulo = v === 'mes' ? mesAno(iniM) : v === 'semana' ? periodoSemana(de, ate) : dataLonga(d);
  const linkDia = (dia) => `/agenda?v=dia&d=${dia}${filtroM && veTodos ? `&m=${filtroM}` : ''}`;
  const av = (p) => { const x = avatares[p.id] || {}; return <Avatar nome={p.nome} cor={x.cor || '#1a6fe0'} url={x.url} avatar={x.avatar} tam={34} />; };

  return (
    <main className="agenda-tela agn">
      {/* ═══ SEÇÃO: Topo na parte branca (igual ao Painel) ═══ */}
      <div className="tp3">
        <h1 className="titulo">Agenda</h1>
        {emHoje
          ? <HojeSemana icone={VOLTAR} />
          : <Link prefetch={false} className="hj3" href={qs({ d: hoje })} title="Voltar para hoje">{VOLTAR}Hoje</Link>}
        <Link prefetch={false} className="btn tr3" href={novaHref}><Icone nome="mais" tam={20} cor="#fff" />Tarefa</Link>
      </div>
      {aviso && <div className="aviso ok" role="status">{aviso}</div>}

      <div className="card atn2 ag2">
        <div className="hd2">
          <div className="nv3">
            <Link prefetch={false} className="st" href={qs({ d: ant })} aria-label="Anterior"><Icone nome="esq" tam={22} /></Link>
            <div className="dt">{titulo}</div>
            <Link prefetch={false} className="st" href={qs({ d: prox })} aria-label="Próximo"><Icone nome="dir" tam={22} /></Link>
          </div>
          <div className="tabs2" role="tablist" aria-label="Visão">
            <Link prefetch={false} role="tab" aria-selected={v === 'dia'} href={qs({ v: 'dia' })} className={v === 'dia' ? 'on' : ''}>Dia</Link>
            <Link prefetch={false} role="tab" aria-selected={v === 'semana'} href={qs({ v: 'semana' })} className={v === 'semana' ? 'on' : ''}>Semana</Link>
            <Link prefetch={false} role="tab" aria-selected={v === 'mes'} href={qs({ v: 'mes' })} className={v === 'mes' ? 'on' : ''}>Mês</Link>
          </div>
        </div>

        <div className="bd2">
          {veTodos && (
            <SegRola rotulo="Pessoa">
              <Link prefetch={false} href={`/agenda?v=${v}&d=${d}`} className={!filtroM ? 'on' : ''}>Todos</Link>
              {pessoas.map((f) => <Link prefetch={false} key={f.id} href={`/agenda?v=${v}&d=${d}&m=${f.id}`} className={filtroM === f.id ? 'on' : ''}>{f.id === eu.id ? 'Eu' : f.nome}</Link>)}
            </SegRola>
          )}

          {/* ═══ SEÇÃO: Dia ═══ */}
          {v === 'dia' && (lista.length === 0
            ? <Vazio icone="agenda" titulo="Dia livre" texto="Nenhuma tarefa neste dia." />
            : veTodos && !filtroM
              ? (() => {
                const faixas = [], paineis = [];
                pessoas.forEach((p) => {
                  const dela = lista.filter((x) => x.o.membro_id === p.id).sort(ordem);
                  if (!dela.length) return;
                  faixas.push({ id: p.id, rotulo: p.id === eu.id ? 'Eu' : p.nome, avatar: av(p), feitas: dela.filter((x) => feitaSt(x.st)).length, total: dela.length, atrasadas: dela.filter((x) => atrasadaSt(x.st)).length });
                  paineis.push(dela.map(cartao));
                });
                return <SanfonaDia faixas={faixas} paineis={paineis} />;
              })()
              : <div className="lista-n">{[...lista].sort(ordem).map(cartao)}</div>)}

          {/* ═══ SEÇÃO: Semana ═══ */}
          {v === 'semana' && (
            <>
              <RolagemSemana chave={`${d}|${filtroM}`}>
                {Array.from({ length: 7 }).map((_, i) => {
                  const dia = addDias(de, i);
                  const itens = lista.filter((x) => x.o.data === dia && x.st !== 'adiada').sort(ordem);
                  const feitas = itens.filter((x) => feitaSt(x.st)).length;
                  return (
                    <Link prefetch={false} className={`dia${dia === d ? ' sel' : ''}`} data-sel={dia === d ? '1' : '0'} key={dia} href={linkDia(dia)}>
                      <h3><span>{DIAS[diaSemana(dia)].slice(0, 3)} {dia.slice(8)}</span>{itens.length > 0 && <small>{feitas} de {itens.length}</small>}</h3>
                      {itens.length === 0 && <div className="livre">Livre</div>}
                      {itens.map(({ o, st }) => (
                        <div key={o.id} className={`mini2${feitaSt(st) ? ' ok' : atrasadaSt(st) ? ' atr' : ''}${o.tarefa?.prioritaria ? ' prio' : ''}`}>
                          <strong>{o.hora_inicio ? hhmm(o.hora_inicio) : '—'}</strong>
                          <span className="t">{o.tarefa?.prioritaria && <Icone nome="bandeira" tam={12} cor="var(--prio)" rotulo="Prioritária" />}{o.tarefa?.titulo}</span>
                          {!filtroM && veTodos && <small>{nome[o.membro_id]}</small>}
                        </div>
                      ))}
                    </Link>
                  );
                })}
              </RolagemSemana>
              <div className="leg2"><span><i className="lg-atr" />Atrasada</span><span><i className="lg-fazer" />A fazer</span><span><i className="lg-ok" />Feita</span><span><i className="lg-prio" />Prioritária</span></div>
            </>
          )}

          {/* ═══ SEÇÃO: Mês ═══ */}
          {v === 'mes' && (
            <>
              <Calendario mes={d} porDia={porDia} hoje={hoje} sel={d} link={(x, dia) => (dia ? linkDia(x) : qs({ d: x }))} />
              <div className="leg2"><span><i className="lg-ok" />Tudo feito</span><span><i className="lg-falta" />Falta</span><span><i className="lg-hoje" />Hoje</span></div>
            </>
          )}
        </div>
      </div>
    </main>
  );
}
