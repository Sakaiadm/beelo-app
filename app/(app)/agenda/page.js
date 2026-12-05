// @arquivo  page.js: Agenda em três formatos (Dia, Semana, Mês), com abas por pessoa e lápis para editar.
// @tipo     tela
// @usa      lib/sessao, lib/papeis, lib/jeito, lib/dados, lib/util, lib/layout, lib/avatar, components/Icone, components/Calendario, components/Tarefa, components/RolagemSemana, components/AgendaNova
// @decisao  03/12: com o seletor "Layout do app (teste)" em Novo (só administrador geral), a mesma Agenda é desenhada por components/AgendaNova.js.
// @decisao  04/12 Thomas (N9): a Agenda abre na última visão (Dia/Semana/Mês) e na última pessoa deste aparelho (cookie, sem banco). Só vale ao entrar sem escolher; o botão Hoje continua trazendo para hoje.
// @usado-por Next.js (rota /agenda)
import { exigirMembro } from '@/lib/sessao';
import { acesso, ehAcompanhado } from '@/lib/papeis';
import { visaoCrianca } from '@/lib/jeito';
import { ocorrencias, urlsFotos } from '@/lib/dados';
import Link from 'next/link';
import { hojeISO, addDias, inicioMes, fimMes, dataLonga, periodoSemana, diaSemana, statusExibido, hhmm, agoraHHMM, DIAS } from '@/lib/util';
import Icone from '@/components/Icone';
import Calendario from '@/components/Calendario';
import Tarefa from '@/components/Tarefa';
import RolagemSemana from '@/components/RolagemSemana';
import SegRola from '@/components/SegRola';
import AgendaNova from '@/components/AgendaNova';
import { layoutNovo } from '@/lib/layout';
import { urlsAvatares } from '@/lib/avatar';
import { lembrado } from '@/lib/lembrar';
import Lembrar from '@/components/Lembrar';

export const dynamic = 'force-dynamic';

// Formato da Agenda que o Thomas aprovou (24/11): abas Dia, Semana e Mês, pessoas em abas e Nova tarefa no alto.
export default async function Agenda({ searchParams }) {
  const sp = await searchParams;
  const { supabase, eu, membros, gestor, familia: fam, superAdmin } = await exigirMembro();
  const novo = await layoutNovo(superAdmin);
  const hoje = hojeISO();
  // N9: ao entrar sem escolha (menu, aviso), vale o que ficou da última vez. Dentro da Agenda todo link já leva a visão, então a escolha manda.
  const [lv, lm] = sp.v === undefined && sp.m === undefined ? (await lembrado('agenda')).split('.') : [];
  const v = ['dia', 'semana', 'mes'].includes(sp.v) ? sp.v : ['dia', 'semana', 'mes'].includes(lv) ? lv : 'semana';
  const d = /^\d{4}-\d{2}-\d{2}$/.test(sp.d || '') ? sp.d : hoje;
  const filhos = membros.filter((m) => m.papel === 'filho' && m.ativo);
  // O pai/mãe também pode ter tarefas próprias: "Eu" entra junto com as pessoas.
  // A supervisora com o painel liberado também vê a agenda de todos (sem editar).
  const a = acesso(eu);
  const veTodos = gestor || a.painel;
  const pessoas = veTodos ? [eu, ...filhos.filter((f) => f.id !== eu.id)] : [eu];
  const filtroM = veTodos ? (pessoas.find((f) => f.id === (sp.m ?? lm))?.id || '') : eu.id;
  const alvo = filtroM ? [filtroM] : pessoas.map((f) => f.id);
  const nome = Object.fromEntries(membros.map((m) => [m.id, m.nome]));
  const lembra = <Lembrar nome="agenda" valor={`${v}.${filtroM && veTodos ? filtroM : ''}`} />;

  // Semana sempre de segunda a domingo (U15).
  const seg = addDias(d, -((diaSemana(d) + 6) % 7));
  const de = v === 'dia' ? d : v === 'semana' ? seg : inicioMes(d);
  const ate = v === 'dia' ? d : v === 'semana' ? addDias(seg, 6) : fimMes(d);
  const ordem = (p, q) => (hhmm(p.o.hora_inicio) || '99').localeCompare(hhmm(q.o.hora_inicio) || '99');
  // @decisao 05/12 Thomas (prévia da Agenda do dia, "pode aplicar"): ordem do dia = atrasadas, prioritária, chegada (só sobe se faltar até 30 min),
  // com hora, sem hora, concluídas no fim. Vale só para a visão Dia; Semana e Mês continuam por horário.
  // @cuidado a chegada sobe acima da prioritária só nos 30 min antes do horário (ou depois dele, enquanto não foi feita).
  const agoraMin = (() => { const [h, m] = agoraHHMM().split(':').map(Number); return h * 60 + m; })();
  const minutosDe = (h) => { const s = hhmm(h); return s ? Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5)) : null; };
  const posicaoDia = (x) => {
    if (x.st.startsWith('cumprida') || x.st === 'justificada') return 5;
    if (x.st === 'atrasada' || x.st === 'nao_cumprida') return 0;
    if (x.o.tarefa?.especial === 'chegada' && x.o.hora_inicio && minutosDe(x.o.hora_inicio) - 30 <= agoraMin) return 1;
    if (x.o.tarefa?.prioritaria) return 2;
    return x.o.hora_inicio ? 3 : 4;
  };
  const ordemDia = (p, q) => posicaoDia(p) - posicaoDia(q) || ordem(p, q);
  // @decisao D10 (testes de 03/12, Thomas): a tarefa adiada some do dia original (ela já aparece no dia novo). Antes ficava nos dois,
  // com a etiqueta "Adiada" no dia antigo. No banco nada muda: a marca "adiada" continua lá para os Relatórios.
  const lista = (await ocorrencias(supabase, { de, ate, membros: alvo })).map((o) => ({ o, st: statusExibido(o, hoje) })).filter((x) => x.st !== 'adiada');
  const qs = (o) => { const p = new URLSearchParams({ v, d, ...(filtroM && veTodos ? { m: filtroM } : {}), ...o }); return `/agenda?${p}`; };

  // Tarefa "Lançar tempo de tela" da própria pessoa: o lançamento abre ali mesmo, como em Hoje (30/11: o realizado de todos é lançado pela tarefa).
  const telaOcs = lista.filter((x) => x.o.membro_id === eu.id && x.o.tarefa?.especial === 'tela' && !x.st.startsWith('cumprida') && x.o.data <= hoje);
  const telaDados = Object.fromEntries(await Promise.all(telaOcs.map(async (x) => {
    const dd = addDias(x.o.data, -1);
    const [{ data: p }, { data: atual }] = await Promise.all([
      supabase.rpc('ra_tela_previsto_dia', { p_membro: eu.id, p_data: dd }),
      supabase.from('ra_tela_real').select('*').eq('membro_id', eu.id).eq('data', dd).maybeSingle(),
    ]);
    return [x.o.id, { data: dd, previsto: p?.[0] || null, atual: atual || null, crianca: !gestor && visaoCrianca(eu), restrito: !gestor && ehAcompanhado(eu) }];
  })));
  const porDia = {};
  lista.forEach(({ o, st }) => {
    if (st === 'adiada') return;
    const x = (porDia[o.data] ||= { total: 0, feitas: 0 });
    x.total++; if (st.startsWith('cumprida') || st === 'justificada') x.feitas++;
  });
  const fotos = v === 'dia' ? await urlsFotos(supabase, lista.map((x) => x.o.foto_path)) : {};
  // "Hoje" fica azul cheio quando o que está na tela é hoje; em outra data, só o contorno (toque volta para hoje).
  // @decisao 26/11: na Semana, só fica cheio quando HOJE é o dia do meio (antes ficava cheio a semana inteira).
  const emHoje = v === 'mes' ? d.slice(0, 7) === hoje.slice(0, 7) : d === hoje;
  const passo = v === 'dia' ? 1 : v === 'semana' ? 7 : 31;

  const cartao = (x) => (
    <Tarefa key={x.o.id} oc={x.o} st={x.st} dono={x.o.membro_id === eu.id} quemMarca={nome[x.o.membro_id]} gestor={gestor} confere={a.conferir} familia={eu.familia_id}
              editarHref={x.o.tarefa?.especial === 'tela' ? (gestor ? `/tela?m=${x.o.membro_id}` : null) : gestor || (x.o.tarefa?.criada_por === eu.id && x.o.membro_id === eu.id) ? `/tarefas/${x.o.tarefa_id}/editar?${new URLSearchParams({ d, volta: qs({}) })}` : null} fotoUrl={fotos[x.o.foto_path]} hoje={hoje} tela={telaDados[x.o.id]} crianca={!gestor && visaoCrianca(eu)}
              lembrar={novo && gestor && x.o.membro_id !== eu.id ? { em: x.o.lembrado_em || null } : null} />
  );

  const novaHref = `/tarefas/nova?${new URLSearchParams({ d: d < hoje ? hoje : d, volta: qs({}), ...(filtroM && gestor ? { m: filtroM } : {}) })}`;

  // ═══ SEÇÃO: Layout novo (etapa 3) ═══
  if (novo) {
    // Bolinha de cada pessoa na sanfona do Dia: foto, desenho ou inicial na cor dela (igual ao Painel).
    let avatares = {};
    if (v === 'dia' && veTodos && !filtroM) {
      const urls = await urlsAvatares(supabase, pessoas.map((m) => m.avatar));
      avatares = Object.fromEntries(pessoas.map((m) => [m.id, { cor: m.cor || '#1a6fe0', avatar: m.avatar || null, url: urls[m.avatar] || null }]));
    }
    return (<>
      {lembra}
      <AgendaNova v={v} d={d} hoje={hoje} emHoje={emHoje} passo={passo} de={de} ate={ate} qs={qs} lista={lista} pessoas={pessoas} eu={eu}
        filtroM={filtroM} veTodos={veTodos} nome={nome} porDia={porDia} cartao={cartao} novaHref={novaHref} ordem={ordem} ordemDia={ordemDia} avatares={avatares}
        aviso={sp.aviso === 'amanha' ? 'Tarefa salva. Como o horário de hoje já passou, ela começa amanhã.' : ''} />
    </>);
  }

  return (
    <main className="agenda-tela">
      {lembra}
      <div className="cab-agenda">
        <div className="tit"><h1 className="titulo">Agenda</h1>{emHoje
          ? <span className="hoje-peq on" aria-current="date" title="Você está vendo hoje">Hoje</span>
          : <Link prefetch={false} className="hoje-peq" href={qs({ d: hoje })} title="Voltar para hoje">Hoje</Link>}</div>
        <Link prefetch={false} className="btn" href={novaHref}><Icone nome="mais" tam={18} cor="#fff" />Tarefa</Link>
      </div>
      {sp.aviso === 'amanha' && <div className="aviso ok" role="status">Tarefa salva. Como o horário de hoje já passou, ela começa amanhã.</div>}
      <div className="seg" role="tablist" aria-label="Visão">
        <Link prefetch={false} href={qs({ v: 'dia' })} className={v === 'dia' ? 'on' : ''}>Dia</Link>
        <Link prefetch={false} href={qs({ v: 'semana' })} className={v === 'semana' ? 'on' : ''}>Semana</Link>
        <Link prefetch={false} href={qs({ v: 'mes' })} className={v === 'mes' ? 'on' : ''}>Mês</Link>
      </div>
      {v !== 'mes' && (
        <div className="nv-data">
          <Link prefetch={false} className="seta" href={qs({ d: addDias(d, -passo) })} aria-label="Anterior"><Icone nome="esq" tam={26} /></Link>
          <div className="dt">{v === 'semana' ? periodoSemana(de, ate) : dataLonga(d)}</div>
          <Link prefetch={false} className="seta" href={qs({ d: addDias(d, passo) })} aria-label="Próximo"><Icone nome="dir" tam={26} /></Link>
        </div>
      )}
      {veTodos && (
        <SegRola rotulo="Pessoa">
          <Link prefetch={false} href={`/agenda?v=${v}&d=${d}`} className={!filtroM ? 'on' : ''}>Todos</Link>
          {pessoas.map((f) => <Link prefetch={false} key={f.id} href={`/agenda?v=${v}&d=${d}&m=${f.id}`} className={filtroM === f.id ? 'on' : ''}>{f.id === eu.id ? 'Eu' : f.nome}</Link>)}
        </SegRola>
      )}

      {v === 'mes' && (
        <div className="card" style={{ maxWidth: 560 }}>
          <Calendario mes={d} porDia={porDia} hoje={hoje} sel={d}
            link={(x, dia) => (dia ? `/agenda?v=dia&d=${x}${filtroM && veTodos ? `&m=${filtroM}` : ''}` : qs({ d: x }))} />
        </div>
      )}

      {v === 'semana' && (
        <RolagemSemana chave={`${d}|${filtroM}`}>
          {Array.from({ length: 7 }).map((_, i) => {
            const dia = addDias(de, i);
            const itens = lista.filter((x) => x.o.data === dia && x.st !== 'adiada').sort(ordem);
            return (
              <Link prefetch={false} className={`dia${dia === d ? ' sel' : ''}`} data-sel={dia === d ? '1' : '0'} key={dia} href={`/agenda?v=dia&d=${dia}${filtroM && veTodos ? `&m=${filtroM}` : ''}`} style={{ display: 'block', color: 'var(--texto)', textDecoration: 'none' }}>
                <h3>{DIAS[diaSemana(dia)].slice(0, 3)} {dia.slice(8)}</h3>
                {itens.length === 0 && <div style={{ fontSize: 'var(--f-etq)', color: 'var(--cinza)' }}>Livre</div>}
                {itens.map(({ o, st }) => (
                  <div key={o.id} className={`mini ${st.startsWith('cumprida') ? 'ok' : st === 'atrasada' || st === 'nao_cumprida' ? 'atr' : ''}`}>
                    <strong>{o.hora_inicio ? hhmm(o.hora_inicio) : '—'}</strong> {o.tarefa?.titulo}{!filtroM && veTodos ? ` · ${nome[o.membro_id]}` : ''}
                  </div>
                ))}
              </Link>
            );
          })}
        </RolagemSemana>
      )}

      {v === 'dia' && (
        <div style={{ maxWidth: 680 }}>
          {lista.length === 0 && <div className="card vazio">Nenhuma tarefa neste dia.</div>}
          {/* Em "Todos", um título por pessoa, que abre e fecha (U18); tarefas em ordem de horário. */}
          {veTodos && !filtroM ? pessoas.map((p) => {
            const dela = lista.filter((x) => x.o.membro_id === p.id).sort(ordem);
            if (!dela.length) return null;
            const f = dela.filter((x) => x.st.startsWith('cumprida') || x.st === 'justificada').length;
            return (
              <details key={p.id} className="ag-pessoa" open>
                <summary><b>{p.id === eu.id ? 'Eu' : p.nome}</b><span>{f} de {dela.length}</span></summary>
                {dela.map(cartao)}
              </details>
            );
          }) : [...lista].sort(ordem).map(cartao)}
        </div>
      )}
    </main>
  );
}
