// @arquivo  page.js: Painel da família (Pai, Mãe e quem acompanha): atrasos, pedidos, resumo do dia.
// @tipo     tela
// @decisao  01/12: o cartão "Precisa da sua atenção" mostra prioritárias no topo e, por pessoa, faixas de atrasadas e concluídas (components/AtencaoPessoas). Pedidos continuam como estavam.
// @decisao  02/12: com o seletor "Layout do app (teste)" em Novo (só administrador geral), o cartão vira abas + sanfona (components/AtencaoAbas, lib/layout). O atual continua igual para todos os outros.
// @usa      lib/layout, lib/avatar, components/AtencaoAbas, banco ra_adiamentos, banco ra_tela_proposta, banco ra_tarefas, components/AtencaoPessoas, lib/atencao, components/MaisAtencao, components/PrimeirosPassos, components/SugestaoDesafio, banco ra_desafio_dispensas, lib/sugestoesDesafio, components/AvisosConvite, components/IdadePergunta, lib/jeito, lib/sessao, lib/papeis, lib/dados, lib/tela, lib/util, components/Calendario, components/FiltroHoje, components/Form, components/Icone, components/LampadaFlutuante, lib/dicas, lib/desafiosDados, lib/desafios, components/Responder, lib/respostas, app/acoes
// @decisao  04/12 Thomas (análise de navegação): N13 desejos e prêmios viram linhas do cartão de atenção, com o botão ali; N14 faixa "Suas tarefas" no alto; N15 andamento de cada um na aba Pessoas (o cartão Hoje do fim sai no layout novo); N16 só 2 números (Cumpridas hoje e Semana) no layout novo.
// @usado-por Next.js (rota /painel)
import AtencaoPessoas from '@/components/AtencaoPessoas';
import AtencaoAbas from '@/components/AtencaoAbas';
import { layoutNovo } from '@/lib/layout';
import { urlsAvatares } from '@/lib/avatar';
import { montarAtencao } from '@/lib/atencao';
import MaisAtencao from '@/components/MaisAtencao';
import PrimeirosPassos from '@/components/PrimeirosPassos';
import FavoMel from '@/components/FavoMel';
import SugestaoDesafio from '@/components/SugestaoDesafio';
import { sugestoesDesafio } from '@/lib/sugestoesDesafio';
import AvisosConvite from '@/components/AvisosConvite';
import IdadePergunta from '@/components/IdadePergunta';
import { temJeito } from '@/lib/jeito';
import Link from 'next/link';
import FiltroHoje from '@/components/FiltroHoje';
import { redirect } from 'next/navigation';
import { exigirMembro, contarTarefas } from '@/lib/sessao';
import { acesso } from '@/lib/papeis';
import { ocorrencias, urlsFotos } from '@/lib/dados';
import { telaResumoVarios, totalReal, textoPrevisto } from '@/lib/tela';
import { hojeISO, addDias, inicioMes, fimMes, inicioSemana, dataTitulo, dataCurta, statusExibido, fmtMin } from '@/lib/util';
import Calendario from '@/components/Calendario';
import Form from '@/components/Form';
import Icone from '@/components/Icone';
import LampadaFlutuante from '@/components/LampadaFlutuante';
import { fatos, candidatosPais } from '@/lib/dicas';
import { carregarDesafios, desafiosLigados, pessoasDesafio } from '@/lib/desafiosDados';
import { desafioDe, textoMeta, cicloDe } from '@/lib/desafios';
import Responder from '@/components/Responder';
import { desejoGrande, precoSugerido, AGORA_NAO } from '@/lib/desafios';
import { responderDesejo, entregarPremio } from '@/app/acoes-desafios';
import { PEDIDO } from '@/lib/respostas';
import { responderAdiamento, avaliarJustificativa, responderTela, lembrarTela } from '@/app/acoes';

export const dynamic = 'force-dynamic';

export default async function Painel({ searchParams }) {
  const sp = (await searchParams) || {};
  const { supabase, eu, membros, familia, superAdmin } = await exigirMembro();
  const novo = await layoutNovo(superAdmin);
  // Pai e Mãe respondem a tudo; a supervisora (com a chave Ver o painel) acompanha e, se liberado, confere.
  const a = acesso(eu);
  if (!a.painel) redirect('/hoje');
  const gestor = a.gestor;
  const hoje = hojeISO();
  const filhos = membros.filter((m) => m.papel === 'filho' && m.ativo);
  // Todas as pessoas ativas (inclui responsáveis com tarefas para si), quem é você aparece primeiro.
  const pessoas = [...membros.filter((m) => m.ativo && m.id === eu.id), ...membros.filter((m) => m.ativo && m.id !== eu.id)];
  const nome = Object.fromEntries(membros.map((m) => [m.id, m.nome]));
  const de = [inicioMes(hoje), inicioSemana(hoje), addDias(hoje, -7)].sort()[0];
  const telaFilhos = filhos.filter((f) => f.tela_ativo);
  // A contagem de tarefas (usada lá embaixo, nos Primeiros passos) já sai junto com as outras buscas, sem esperar por elas.
  const pTarefas = gestor ? contarTarefas() : null;
  // Tudo ao mesmo tempo: antes cada consulta esperava a anterior terminar.
  const [ocs, { data: adiamentos }, { data: propostas }, telaRes] = await Promise.all([
    ocorrencias(supabase, { de, ate: fimMes(hoje), membros: pessoas.map((f) => f.id) }),
    supabase.from('ra_adiamentos').select('*, oc:ra_ocorrencias(data, hora_inicio, tarefa:ra_tarefas(titulo))').eq('status', 'pendente').order('criado_em'),
    supabase.from('ra_tela_proposta').select('*').eq('status', 'pendente').order('criado_em'),
    telaResumoVarios(supabase, telaFilhos.map((f) => f.id), addDias(hoje, -1), addDias(hoje, -1)), // uma busca só para todos
  ]);
  const lista = ocs.map((o) => ({ o, st: statusExibido(o, hoje) }));
  const conta = (arr) => ({ total: arr.filter((x) => x.st !== 'adiada').length, feitas: arr.filter((x) => x.st.startsWith('cumprida')).length });
  const doDia = lista.filter((x) => x.o.data === hoje);
  // Filtro do cartão "Hoje" (seção 35): pessoa e categoria vêm do endereço. Valor que não existe vira "todos".
  const hp = pessoas.some((m) => m.id === sp.hp) ? sp.hp : '';
  const catsHoje = [...new Map(lista.map((x) => x.o.tarefa?.categoria).filter(Boolean).map((c) => [c.id, c])).values()].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  const hc = catsHoje.some((c) => c.id === sp.hc) ? sp.hc : '';
  const doDiaF = doDia.filter((x) => (!hc || x.o.tarefa?.categoria?.id === hc));
  const pessoasF = hp ? pessoas.filter((f) => f.id === hp) : pessoas;
  const kHoje = conta(doDia);
  const semana = lista.filter((x) => x.o.data >= inicioSemana(hoje) && x.o.data <= hoje);
  const kSem = conta(semana);
  const atrasadas = lista.filter((x) => x.o.data <= hoje && x.o.data >= addDias(hoje, -7) && x.st === 'atrasada');
  const justif = lista.filter((x) => x.o.justificativa_status === 'pendente');
  // @decisao 01/12: as concluídas (com ou sem foto, últimos 2 dias) aparecem por pessoa no cartão de atenção; a foto vem em link assinado.
  const fotos = await urlsFotos(supabase, lista.filter((x) => x.st.startsWith('cumprida') && x.o.foto_path && !x.o.conferido && x.o.data >= addDias(hoje, -2)).map((x) => x.o.foto_path));
  const aten = montarAtencao({ lista, hoje, eu, pessoas, nome, gestor, podeConferir: !!a.conferir, fotos });
  // Layout novo: foto/desenho de cada pessoa na sanfona (só lido quando o novo está ligado).
  let avatares = {};
  // N15: a aba Pessoas lista todo mundo, então as fotos vêm de todos os ativos.
  if (novo && pessoas.length) {
    const ms = membros.filter((m) => m.ativo);
    const urls = await urlsAvatares(supabase, ms.map((m) => m.avatar));
    avatares = Object.fromEntries(ms.map((m) => [m.id, { cor: m.cor || '#1a6fe0', avatar: m.avatar || null, url: urls[m.avatar] || null }]));
  }
  const porDia = {};
  lista.forEach(({ o, st }) => { if (st === 'adiada') return; const x = (porDia[o.data] ||= { total: 0, feitas: 0 }); x.total++; if (st.startsWith('cumprida') || st === 'justificada') x.feitas++; });
  const telas = {};
  telaFilhos.forEach((f) => { telas[f.id] = telaRes[f.id]?.[0]; });
  const dicas = candidatosPais(filhos.map((f) => ({ nome: f.nome, fatos: fatos(lista, f.id, hoje) })), hoje);
  // Desafios (beta): resumo com o andamento de cada desafio e os prêmios para entregar.
  const des = gestor && desafiosLigados(familia) ? await carregarDesafios(supabase, { eu, membros }) : null;
  const paraEntregar = des ? des.pedidos.filter((p) => p.status === 'pedido').length : 0;
  const paraAprovar = des ? des.desejos.filter((x) => x.desejo === 'esperando').length : 0;
  // U98: quem está sem desafio recebe uma sugestão pronta (Aceitar ou Trocar).
  // SQL 0030: quem teve a sugestão fechada no X só volta depois de 14 dias. Sem o SQL, a leitura falha e nada é escondido.
  let semDesafio = des ? pessoasDesafio(membros).filter((p) => !des.desafios.some((d) => d.membro_id === p.id)) : [];
  if (semDesafio.length) {
    const { data: fechadas } = await supabase.from('ra_desafio_dispensas').select('membro_id').gt('volta_em', new Date().toISOString());
    const ocultas = new Set((fechadas || []).map((x) => x.membro_id));
    semDesafio = semDesafio.filter((p) => !ocultas.has(p.id));
  }
  semDesafio = semDesafio.slice(0, 2);
  const sugs = [];
  if (semDesafio.length) {
    const { sugestoes } = await sugestoesDesafio(supabase, semDesafio, hoje);
    for (const p of semDesafio) {
      const s = (sugestoes[p.id] || []).map((x) => ({ ...x, c: desafioDe(x.id) })).find((x) => x.c && (!x.c.tela || p.tela_ativo));
      if (s) sugs.push({ p, s });
    }
  }
  // U79: primeiros passos para família nova, até completar.
  // Com o Guia da Mel ligado (beta), o Favo de começo substitui estes passos.
  const guiaLigado = familia.guia_mel === true;
  let passos = null;
  let favo = null;
  if (gestor) {
    const quemFaz = membros.filter((m) => m.ativo && m.papel !== 'gestor');
    const convidados = quemFaz.filter((m) => m.convidado_em || m.user_id);
    const nTarefas = await pTarefas; // contagem única por tela (lib/sessao.js); o topo da tela usa a mesma
    const lista = [
      { txt: 'Adicionar as pessoas que fazem as tarefas', href: '/config/pessoas/nova', ok: quemFaz.length > 0 },
      { txt: 'Criar a primeira tarefa', href: '/tarefas/nova?volta=/painel', ok: (nTarefas || 0) > 0 },
      { txt: 'Todos entrarem no beelo', href: '/config/pessoas', ok: convidados.length > 0 && convidados.every((m) => m.user_id) },
    ];
    if (guiaLigado) favo = { pessoas: quemFaz.length > 0, tarefas: (nTarefas || 0) > 0 };
    else if (!lista.every((x) => x.ok)) passos = lista;
  }
  // N14: as tarefas do próprio Responsável hoje (para a faixa "Suas tarefas").
  const minhas = conta(doDia.filter((x) => x.o.membro_id === eu.id));
  // N15: andamento de cada pessoa hoje, para a aba Pessoas (no lugar do cartão "Hoje" do fim).
  const andamento = pessoas.map((f) => {
    const l = doDia.filter((x) => x.o.membro_id === f.id && x.st !== 'adiada');
    const t = telas[f.id];
    return {
      id: f.id, nome: f.nome, rotulo: f.id === eu.id ? 'Eu' : f.nome, total: l.length, feitas: l.filter((x) => x.st.startsWith('cumprida')).length,
      falta: l.filter((x) => !x.st.startsWith('cumprida')).map((x) => x.o.tarefa?.titulo).filter(Boolean).slice(0, 3),
      tela: f.tela_ativo && f.papel === 'filho' ? (t ? `Tela ontem: ${t.previsto?.min_total != null ? `combinado ${fmtMin(t.previsto.min_total)} · ` : ''}realizado ${fmtMin(totalReal(t))}` : 'Tela ontem: não lançado') : '',
      lembrar: !!(gestor && f.tela_ativo && f.papel === 'filho' && !t && f.id !== eu.id),
    };
  });
  const pend = (adiamentos?.length || 0) + justif.length + (propostas?.length || 0);

  // N13: desejos para aprovar e prêmios para entregar também são pedidos esperando.
  const desejosEsperando = des ? des.desejos.filter((x) => x.desejo === 'esperando') : [];
  const premiosAbertos = des ? des.pedidos.filter((x) => x.status === 'pedido') : [];
  const nPedidos = (adiamentos?.length || 0) + (propostas?.length || 0) + justif.length + desejosEsperando.length + premiosAbertos.length;
  const nada = nPedidos + aten.total === 0;
  const resp = (t) => (gestor ? null : <div className="meta" style={{ marginTop: 6 }}>Os responsáveis respondem.</div>);
  const pctSem = kSem.total ? Math.round((kSem.feitas / kSem.total) * 100) : 0;
  const cumpridos = des ? des.desafios.filter((d) => d.atual?.status === 'cumprido').length : 0;
  // @regra 26/11 Thomas: aviso amigável quando falta 1 semana para o ciclo terminar e quando ele terminou (os pais decidem).
  const cicloFim = des ? des.desafios.filter((d) => d.descansando_em).length : 0;
  const cicloPerto = des ? des.desafios.filter((d) => cicloDe(d, des.hoje)?.ultima) : [];
  const donoDe = (d) => (d.membro_id ? (membros.find((x) => x.id === d.membro_id)?.nome || 'Alguém') : 'Família');

  // Pedidos (adiamento, tela, justificativa): iguais nos dois layouts.
  const pedidos = (
    <>
      {nPedidos > 0 && <div id="pedidos" className="alvo-ancora" />}
      {aten.pessoas.some((p) => p.atrasadas.length) && <div id="atrasadas" className="alvo-ancora" />}
      {/* @decisao 26/11: só os 2 primeiros itens à vista; o resto abre no botão "Ver mais precisa de atenção (N)". */}
      <MaisAtencao visiveis={2}>
      {(adiamentos || []).map((a) => (
        <div key={a.id} id={`a-${a.id}`} className="tarefa pedido alvo">
          <div className="tt">{nome[a.membro_id]} pediu adiamento: {a.oc?.tarefa?.titulo}</div>
          <div className="meta">{dataCurta(a.oc?.data || hoje)} → {dataCurta(a.nova_data)}{a.nova_hora ? ' ' + a.nova_hora.slice(0, 5) : ''} · “{a.motivo}”</div>
          {gestor ? <Responder acao={responderAdiamento} fila="responderAdiamento" rotulo="Resposta ao pedido de adiamento" campos={{ id: a.id }} opcoes={PEDIDO('aprovar')} /> : resp()}
        </div>
      ))}
      {(propostas || []).map((p) => (
        <div key={p.id} id={`p-${p.id}`} className="tarefa pedido alvo">
          <div className="tt">{nome[p.membro_id]} propôs outro tempo de tela para {dataCurta(p.data)}</div>
          <div className="meta">{textoPrevisto({ ...p, formato: p.min_total != null ? 'total' : 'aparelho' }, fmtMin)} · “{p.motivo}”</div>
          {gestor ? <Responder acao={responderTela} fila="responderTela" rotulo="Resposta sobre tempo de tela" campos={{ id: p.id }} opcoes={PEDIDO('aprovar')} /> : resp()}
        </div>
      ))}
      {justif.map(({ o }) => (
        <div key={o.id} id={`j-${o.id}`} className="tarefa alvo">
          <div className="tt">{nome[o.membro_id]} justificou: {o.tarefa?.titulo}</div>
          <div className="meta">{dataCurta(o.data)} · “{o.justificativa}”</div>
          {gestor ? <Responder acao={avaliarJustificativa} fila="avaliarJustificativa" rotulo="Resposta à justificativa" campos={{ oc: o.id }} opcoes={PEDIDO('aceitar')} /> : resp()}
        </div>
      ))}
      {/* N13: desejo e prêmio no mesmo cartão, com resposta de 1 toque (desfazer por 5 s). Desejo "grande" pede combinar regras: abre em Desafios. */}
      {gestor && desejosEsperando.map((x) => {
        const custo = precoSugerido(x.sugerido || x.nome, x.moeda, (des.premios || []).filter((q) => !q.membro_id));
        const nm = x.sugerido || x.nome;
        return (
          <div key={x.id} id={`d-${x.id}`} className="tarefa pedido alvo">
            <div className="tt">{nome[x.membro_id]} sugeriu um desejo: {nm}</div>
            <div className="meta">Sugestão de valor: {custo} {custo === 1 ? 'moeda' : 'moedas'}</div>
            {desejoGrande(custo)
              ? <Link prefetch={false} className="btn peq" href="/desafios#desejos" style={{ marginTop: 8 }}>Ver desejo</Link>
              : <Responder acao={responderDesejo} rotulo="Resposta ao desejo" campos={{ id: x.id, nome: nm, custo }}
                  opcoes={[{ txt: `Aprovar com ${custo} ${custo === 1 ? 'moeda' : 'moedas'}`, feito: 'Aprovado', valores: { aprovar: '1' }, classe: 'btn peq' }, { txt: 'Agora não', feito: 'Respondido: agora não', valores: { aprovar: '0', resposta: AGORA_NAO[0] }, classe: 'btn sec peq' }]} />}
          </div>
        );
      })}
      {gestor && premiosAbertos.map((pe) => (
        <div key={pe.id} id={`pr-${pe.id}`} className="tarefa pedido alvo">
          <div className="tt">{pe.membro_id ? `${nome[pe.membro_id]} trocou ${pe.custo || 0} ${pe.custo === 1 ? 'moeda' : 'moedas'}` : 'A família cumpriu o desafio'}: {pe.nome}</div>
          <div className="meta">Prêmio para entregar</div>
          <Responder acao={entregarPremio} rotulo="Prêmio entregue" campos={{ id: pe.id }}
            opcoes={[{ txt: 'Marcar como entregue', feito: 'Marcado como entregue', valores: { entregue: '1' }, classe: 'btn peq' }]} />
        </div>
      ))}
      </MaisAtencao>
    </>
  );

  return (
    <main className="painel-tela">
      <div className="cab">
        <div><h1 className="titulo">{familia.nome}</h1><p className="sub">{dataTitulo(hoje)}</p></div>
        {gestor && <Link prefetch={false} className="btn" href="/tarefas/nova?volta=/painel"><Icone nome="mais" tam={18} cor="#fff" />Tarefa</Link>}
      </div>

      {favo && <FavoMel membro={eu.id} pessoas={favo.pessoas} tarefas={favo.tarefas} familiaId={familia.id} />}
      {passos && <PrimeirosPassos passos={passos} chave={`beelo_primeiros_${eu.familia_id}`} />}

      {/* U29: o motivo de abrir o app logo abaixo do título. Sem nada pendente, uma linha só. */}
      {/* N14: "Suas tarefas" em 1 linha, só para quem tem tarefa própria hoje (o Responsável não tem Hoje no menu). */}
      {novo && minhas.total > 0 && (
        <Link prefetch={false} href={`/hoje?m=${eu.id}`} className="faixa-minhas"><b>Suas tarefas</b><span>{minhas.feitas} de {minhas.total}</span><Icone nome="dir" tam={18} /></Link>
      )}
      {nada && <div className="tudo-dia"><Icone nome="check" tam={20} /> Tudo em dia. Nenhum pedido esperando.</div>}
      {novo ? (
        // N15: com o cartão sempre à mostra, a aba Pessoas mostra o andamento de cada um (some o cartão "Hoje" do fim).
        <AtencaoAbas prioritarias={aten.prioritarias} pessoas={aten.pessoas} andamento={andamento} podeConferir={!!a.conferir} avatares={avatares}>{pedidos}</AtencaoAbas>
      ) : !nada && (
        <div className="card atencao atn">
          <h2>Precisa da sua atenção</h2>
          {pedidos}
          <AtencaoPessoas prioritarias={aten.prioritarias} pessoas={aten.pessoas} podeConferir={!!a.conferir} />
        </div>
      )}

      {/* U30 e U31: os 4 números em 2 por 2, e cada um abre o que conta. */}
      {novo ? (
        // N16: só dois números, lado a lado (Atrasadas e Pedidos já estão nas abas do cartão de atenção).
        <div className="kpis k2">
          <Link prefetch={false} href="/agenda?v=dia" className="kpi destaque"><span className="kpi-ic" aria-hidden="true"><Icone nome="hoje" tam={19} /></span><small>Cumpridas hoje</small><strong>{kHoje.feitas} <span style={{ fontSize: 'var(--f-texto)' }}>de {kHoje.total}</span></strong></Link>
          <Link prefetch={false} href="/relatorios?per=semana" className="kpi"><span className="kpi-ic" aria-hidden="true"><Icone nome="grafico" tam={19} /></span><small>Semana</small><strong>{pctSem}<span style={{ fontSize: 'var(--f-texto)' }}>%</span></strong>
            <div className="barra" style={{ marginTop: 10 }}><div style={{ width: `${pctSem}%` }} /></div></Link>
        </div>
      ) : (
      <div className="kpis k4">
        <a href="#hoje" className="kpi destaque"><span className="kpi-ic" aria-hidden="true"><Icone nome="hoje" tam={19} /></span><small>Cumpridas hoje</small><strong>{kHoje.feitas} <span style={{ fontSize: 'var(--f-texto)' }}>de {kHoje.total}</span></strong></a>
        <a href={atrasadas.length ? '#atrasadas' : '#hoje'} className={`kpi${atrasadas.length ? ' atr' : ''}`}><span className="kpi-ic vm" aria-hidden="true"><Icone nome="alerta" tam={19} /></span><small>Atrasadas hoje</small><strong style={{ color: atrasadas.length ? 'var(--erro)' : undefined }}>{atrasadas.length}</strong><em>{justif.length === 0 ? 'nada para avaliar' : justif.length === 1 ? '1 justificativa' : `${justif.length} justificativas`}</em></a>
        <a href={nPedidos ? '#pedidos' : '#hoje'} className="kpi"><span className="kpi-ic mel" aria-hidden="true"><Icone nome="fala" tam={19} /></span><small>Pedidos aguardando</small><strong style={{ color: pend ? 'var(--aviso)' : undefined }}>{pend}</strong><em>adiamentos, justificativas e tela</em></a>
        <Link prefetch={false} href="/relatorios?per=semana" className="kpi"><span className="kpi-ic" aria-hidden="true"><Icone nome="grafico" tam={19} /></span><small>Semana</small><strong>{pctSem}<span style={{ fontSize: 'var(--f-texto)' }}>%</span></strong>
          <div className="barra" style={{ marginTop: 10 }}><div style={{ width: `${pctSem}%` }} /></div></Link>
      </div>
      )}

      {des && (
        // U38: os desafios numa linha só; as barras por pessoa ficam na tela de Desafios.
        <Link prefetch={false} href={paraAprovar > 0 ? '/desafios#desejos' : paraEntregar > 0 ? '/desafios#premios' : '/desafios'} className="card des-card des-linha">
          <span className="des-ic mel"><Icone nome="check" tam={20} /></span>
          <span className="des-txt"><b>Desafios da semana</b><small>{des.desafios.length ? `${cumpridos} de ${des.desafios.length} cumpridos` : 'Nenhum desafio ainda. Toque para escolher.'}</small></span>
          {paraEntregar > 0 && <span className="tg mel">{paraEntregar === 1 ? '1 prêmio para entregar' : `${paraEntregar} prêmios para entregar`}</span>}
          {paraAprovar > 0 && <span className="tg mel">{paraAprovar === 1 ? '1 desejo para aprovar' : `${paraAprovar} desejos para aprovar`}</span>}
          {cicloFim > 0 && <span className="tg mel">{cicloFim === 1 ? '1 ciclo terminou: renovar ou trocar' : `${cicloFim} ciclos terminaram: renovar ou trocar`}</span>}
          {cicloFim === 0 && cicloPerto.length > 0 && <span className="tg mel">{cicloPerto.length === 1 ? `Falta 1 semana para o ciclo de ${donoDe(cicloPerto[0])} terminar` : `Falta 1 semana para ${cicloPerto.length} ciclos terminarem`}</span>}
          <span className="selo-beta">beta</span>
        </Link>
      )}

      {sugs.map(({ p, s: sg }) => <SugestaoDesafio key={p.id} pessoa={{ id: p.id, nome: p.nome }} desafio={{ id: sg.c.id, t: sg.c.t, meta: sg.c.meta }} tag={sg.tag} meta={textoMeta(sg.c)[0].toUpperCase() + textoMeta(sg.c).slice(1)} />)}

      {eu.papel === 'gestor' && <IdadePergunta pessoas={membros.filter((m) => m.ativo && temJeito(m) && m.jeito_livre !== undefined && !m.idade_ano && m.criado_em && Date.now() - new Date(m.criado_em).getTime() > 7 * 86400000)
        .map((m) => ({ id: m.id, nome: m.nome, cor: m.cor, avatar: m.avatar, sexo: m.sexo }))} />}
      <AvisosConvite chavePublica={process.env.VAPID_PUBLIC_KEY || ''} texto="Saiba na hora quando alguém concluir uma tarefa, justificar ou pedir para adiar." />

      <div className="duas">
        <div className="grande">
          {!novo && <div className="card alvo" id="hoje">
            <h2>Hoje</h2>
            <FiltroHoje pessoas={[...pessoas.filter((f) => f.id !== eu.id).map((f) => ({ id: f.id, rotulo: f.nome })), { id: eu.id, rotulo: 'Eu' }]} categorias={catsHoje.map((c) => ({ id: c.id, nome: c.nome }))} hp={hp} hc={hc} />
            <div className="linha">
              {pessoasF.filter((f) => doDiaF.some((x) => x.o.membro_id === f.id && x.st !== 'adiada')).map((f) => {
                const k = conta(doDiaF.filter((x) => x.o.membro_id === f.id));
                const falta = doDiaF.filter((x) => x.o.membro_id === f.id && !x.st.startsWith('cumprida') && x.st !== 'adiada').map((x) => x.o.tarefa?.titulo);
                const t = telas[f.id];
                const real = t ? totalReal(t) : null, prev = t?.previsto?.min_total;
                const lembrar = gestor && f.tela_ativo && f.papel === 'filho' && !t && f.id !== eu.id;
                return (
                  <div key={f.id} className="tarefa" style={{ padding: 0 }}>
                  <Link prefetch={false} href={`/hoje?m=${f.id}`} className="tarefa-link" style={{ textDecoration: 'none', color: 'var(--texto)', display: 'block' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}><span>{f.nome}{f.id === eu.id ? ' (você)' : ''}</span><span style={{ color: 'var(--azul)' }}>{k.feitas} de {k.total}</span></div>
                    <div className="barra" style={{ marginTop: 8 }}><div style={{ width: `${k.total ? (k.feitas / k.total) * 100 : 0}%` }} /></div>
                    <div className="meta" style={{ marginTop: 8 }}>{falta.length ? `Falta: ${falta.slice(0, 3).join(', ')}${falta.length > 3 ? '…' : ''}` : 'Tudo feito'}</div>
                    {f.tela_ativo && f.papel === 'filho' && <div className="meta"><strong>Tela ontem:</strong> {t ? `${prev != null ? `combinado ${fmtMin(prev)} · ` : ''}realizado ${fmtMin(real)}` : 'não lançado'}
                      {t && prev != null && <span style={{ fontWeight: 700, color: real > prev ? 'var(--erro)' : 'var(--ok)' }}> ({real > prev ? '+' : ''}{fmtMin(real - prev)})</span>}</div>}
                  </Link>
                  {lembrar && (
                    // "Lembrar": aviso no celular da pessoa para lançar o tempo de ontem (Raio-X S17).
                    <Form acao={lembrarTela} className="tarefa-acao"><input type="hidden" name="membro" value={f.id} /><button className="btn sec peq">Lembrar</button></Form>
                  )}
                  </div>
                );
              })}
            </div>
            {(() => {
              const sem = pessoasF.filter((f) => !doDiaF.some((x) => x.o.membro_id === f.id && x.st !== 'adiada'));
              return sem.length > 0 && <p className="meta" style={{ margin: '12px 0 0' }}>Sem tarefas hoje: {sem.map((f) => f.nome).join(', ')}</p>;
            })()}
          </div>}
        </div>
        <div className="lado so-pc3">
          <div className="card">
            <Calendario mes={hoje} porDia={porDia} hoje={hoje} sel={null} link={(x, dia) => (dia ? `/agenda?d=${x}` : `/agenda?v=mes&d=${x}`)} />
            <p style={{ fontSize: 'var(--f-apoio)', color: 'var(--cinza)', margin: '12px 0 0' }}>A cor mostra quanto da rotina foi cumprida no dia. Toque num dia para ver as tarefas.</p>
          </div>
        </div>
      </div>
      {/* U37: no celular, o calendário do mês fica na Agenda. */}
      <Link prefetch={false} href={`/agenda?v=mes&d=${hoje}`} className="card linha-ir so-cel3"><Icone nome="agenda" tam={20} /><span>Ver o mês na Agenda</span><Icone nome="dir" tam={20} /></Link>
      {/* Ideia do dia: bolinha amarela flutuante no canto direito (L1 + balão B2). */}
      {filhos.length > 0 && <LampadaFlutuante membro={eu.id} hoje={hoje} cands={dicas} />}
    </main>
  );
}
