// @arquivo  page.js: tela Hoje: as tarefas do dia da pessoa, com concluir, foto, adiar e justificar.
// @tipo     tela
// @usa      lib/energia, components/Vazio, components/ChegadaLembrete, components/MoedasGanhas, components/MoedaHex, banco ra_tela_real, rpc ra_tela_previsto_dia, components/AvisosConvite, lib/jeito, lib/sessao, lib/papeis, lib/dados, lib/util, components/Tarefa, components/Icone, components/LampadaFlutuante, lib/dicas, lib/desafiosDados, lib/desafios, components/DesafioCartao, components/Comemorar, lib/layout
// @decisao  04/12 Thomas (N11): o dia de Pai/Mãe abre na última pessoa vista e a faixa de nomes põe primeiro quem a pessoa mais abre (cookies do aparelho, sem banco).
// @usado-por Next.js (rota /hoje)
import AvisosConvite from '@/components/AvisosConvite';
import { visaoCrianca } from '@/lib/jeito';
import VoltarHistorico from '@/components/VoltarHistorico';
import Link from 'next/link';
import { exigirMembro } from '@/lib/sessao';
import { acesso, ehAcompanhado } from '@/lib/papeis';
import { ocorrencias, urlsFotos } from '@/lib/dados';
import { hojeISO, addDias, dataTitulo, statusExibido, diaSemana, agoraHHMM, hhmm } from '@/lib/util';
import Tarefa from '@/components/Tarefa';
import Icone from '@/components/Icone';
import LampadaFlutuante from '@/components/LampadaFlutuante';
import { fatos, candidatosFilho } from '@/lib/dicas';
import { carregarDesafios, desafiosLigados, paraComemorar, vitrineDe } from '@/lib/desafiosDados';
import { perfil, usaDiaBom } from '@/lib/desafios';
import { tracinhos, corCedo, VERDE_ENERGIA } from '@/lib/energia';
import Vazio from '@/components/Vazio';
import { mensagem, Estrela } from '@/components/DesafioCartao';
import Comemorar from '@/components/Comemorar';
import ChegadaLembrete from '@/components/ChegadaLembrete';
import MoedasGanhas from '@/components/MoedasGanhas';
import MoedaHex from '@/components/MoedaHex';
import SegRola from '@/components/SegRola';
import { layoutNovo } from '@/lib/layout';
import { lembrado } from '@/lib/lembrar';
import Lembrar from '@/components/Lembrar';

export const dynamic = 'force-dynamic';

const ESTRELA_D = 'M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9z';

export default async function Hoje({ searchParams }) {
  const sp = await searchParams;
  const { supabase, eu, membros, gestor, familia: fam, superAdmin } = await exigirMembro();
  // Layout novo (cartão de cabeçalho azul) é o padrão; só o administrador geral pode voltar para o Atual (lib/layout.js).
  const novo = await layoutNovo(superAdmin);
  const hoje = hojeISO();
  const dia = /^\d{4}-\d{2}-\d{2}$/.test(sp.d || '') ? sp.d : hoje;
  const filhos = membros.filter((m) => m.papel === 'filho' && m.ativo);
  // Pai e Mãe abrem o dia de cada pessoa; a supervisora com o painel liberado também (começando pelo dela).
  const a = acesso(eu);
  const veTodos = gestor || a.painel;
  // Abas do dia: os filhos primeiro, depois você e os outros responsáveis (Raio-X E1).
  // N11: a faixa põe primeiro quem a pessoa mais abre (empate: ordem de antes) e o dia abre em quem foi visto por último, ao entrar sem escolher.
  const abertas = Object.fromEntries((await lembrado('hoje_n')).split('_').filter(Boolean).map((p) => p.split('.')));
  const ultimo = sp.m === undefined && veTodos ? await lembrado('hoje') : '';
  const pessoasDia = veTodos ? [...filhos, ...membros.filter((m) => m.ativo && m.papel !== 'filho')].sort((p, q) => (Number(abertas[q.id]) || 0) - (Number(abertas[p.id]) || 0)) : [];
  const alvo = veTodos ? (pessoasDia.find((f) => f.id === (sp.m || ultimo)) || (gestor ? pessoasDia[0] || eu : eu)) : eu;
  if (!alvo) return <main><div className="card">Cadastre as pessoas em Cadastros.</div></main>;

  // Semana de segunda a domingo (para a barra da semana). A busca já cobre os 7 dias antes, para as atrasadas.
  const seg = addDias(dia, -((diaSemana(dia) + 6) % 7)), dom = addDias(seg, 6);
  const lista = await ocorrencias(supabase, { de: addDias(dia, -7), ate: dom, membros: [alvo.id] });
  const comSt = lista.map((o) => ({ o, st: statusExibido(o, hoje) }));
  const prio = (a, b) => (b.o.tarefa?.prioritaria ? 1 : 0) - (a.o.tarefa?.prioritaria ? 1 : 0);
  // @decisao D10 (testes de 03/12, Thomas): a tarefa adiada some do dia original (ela já aparece no dia novo).
  const doDia = comSt.filter((x) => x.o.data === dia && x.st !== 'adiada');
  const pendentesAntes = comSt.filter((x) => x.o.data < dia && (x.st === 'atrasada'));
  const fotos = await urlsFotos(supabase, lista.filter((o) => o.data <= dia).map((o) => o.foto_path));
  const feitas = doDia.filter((x) => x.st.startsWith('cumprida')).length;
  const total = doDia.filter((x) => x.st !== 'adiada').length;
  const semHora = doDia.filter((x) => !x.o.hora_inicio).sort(prio);
  const comHora = doDia.filter((x) => x.o.hora_inicio).sort(prio);
  const restantes = doDia.filter((x) => !x.st.startsWith('cumprida') && !['adiada', 'adiamento_pedido'].includes(x.st)).length;
  // @regra 28/11 Thomas: tudo feito antes das 19h NÃO parece dia encerrado (pode entrar tarefa nova): "por enquanto". Vale para todos os perfis.
  const porEnquanto = dia === hoje && total > 0 && feitas === total && Number(agoraHHMM().slice(0, 2)) < 19;
  // @decisao 29/11 Thomas (opção C): UMA conta só no quadro azul. Criança: uma estrela por tarefa (até 8; mais que isso,
  // uma estrela grande com "10 de 12"). Adolescente e adulto: "N de M feitas" com a barra. A conta da semana fica na Evolução.
  const estrelasDia = visaoCrianca(alvo) && total > 0;
  // Para a comemoração do fim do dia: dias seguidos com tudo feito (contando hoje) e os dias completos da semana.
  const diaOk = (d) => { const l = comSt.filter((x) => x.o.data === d && x.st !== 'adiada'); return l.length > 0 && l.every((x) => x.st.startsWith('cumprida')); };
  let seqAntes = 0; while (seqAntes < 7 && diaOk(addDias(hoje, -(seqAntes + 1)))) seqAntes++;
  const festaDia = { seq: seqAntes + 1, hj: (diaSemana(hoje) + 6) % 7, semana: [0, 1, 2, 3, 4, 5, 6].map((i) => { const d = addDias(seg, i); return d < hoje && diaOk(d); }) };
  // Tarefa "Lançar tempo de tela" da própria pessoa: o lançamento abre ali mesmo, sem trocar de tela (Raio-X S19).
  const telaOcs = [...pendentesAntes, ...doDia].filter((x) => x.o.membro_id === eu.id && x.o.tarefa?.especial === 'tela' && !x.st.startsWith('cumprida') && x.o.data <= hoje);
  const telaDados = Object.fromEntries(await Promise.all(telaOcs.map(async (x) => {
    const d = addDias(x.o.data, -1);
    const [{ data: p }, { data: atual }] = await Promise.all([
      supabase.rpc('ra_tela_previsto_dia', { p_membro: eu.id, p_data: d }),
      supabase.from('ra_tela_real').select('*').eq('membro_id', eu.id).eq('data', d).maybeSingle(),
    ]);
    return [x.o.id, { data: d, previsto: p?.[0] || null, atual: atual || null, crianca: !gestor && visaoCrianca(eu), restrito: !gestor && ehAcompanhado(eu) }];
  })));
  // Desafios (beta): o desafio da pessoa e o cofrinho logo abaixo do quadro azul, só no dia de hoje.
  const des = desafiosLigados(fam) && dia === hoje ? await carregarDesafios(supabase, { eu, membros }) : null;
  const desAlvo = des ? des.desafios.filter((d) => d.membro_id === alvo.id || !d.membro_id) : [];
  const pfAlvo = perfil(alvo);
  const cofre = des && pfAlvo !== 'j' && (desAlvo.some((d) => d.membro_id) || des.saldo[alvo.id]?.estrelas) ? vitrineDe(alvo, des.premios, des.saldo) : null;
  // Moedas ganhas hoje (pílula do quadro azul). Sem as colunas do SQL 0039 a consulta falha e a pílula não aparece.
  let moedasHoje = null;
  if (des && cofre) {
    const { data: g, error } = await supabase.from('ra_cofrinho').select('valor').eq('membro_id', alvo.id).eq('moeda', 'estrelas').eq('dia', hoje).gt('valor', 0);
    if (!error) moedasHoje = (g || []).reduce((t, x) => t + (x.valor || 0), 0);
  }
  // Lista de desejos: o desejo aprovado que a pessoa está juntando aparece no cartão do desafio.
  const desejoMeta = cofre && !cofre.sugerida && cofre.meta?.membro_id === alvo.id ? cofre.meta : null;
  const desAprovado = des && alvo.id === eu.id ? des.desejos.find((x) => x.membro_id === eu.id && x.desejo === 'aprovado' && Date.now() - new Date(x.respondido_em).getTime() < 2 * 86400e3) : null;
  // Lista de criança (Raio-X U7): uma lista só, círculo grande e sem Adiar/Horário.
  const crianca = !gestor && alvo.id === eu.id && visaoCrianca(eu);
  // Chegada: 15 min depois do horário, a própria pessoa vê um cartão suave "Já chegou?" (só se os pais ligaram o lembrete).
  // @decisao D8 (testes de 03/12, Thomas): o cartão some 2 horas depois do horário esperado (antes ficava o dia todo). A tarefa continua na lista.
  const minutos = (h) => { const [a, b] = String(h || '').split(':').map(Number); return a * 60 + b; };
  const botaoChegada = crianca ? 'Cheguei' : 'Tudo certo';
  const lembretesChegada = dia === hoje && alvo.id === eu.id ? doDia.filter((x) => x.o.membro_id === eu.id && x.o.tarefa?.especial === 'chegada' && x.o.tarefa?.chegada_lembrar && x.st === 'pendente' && x.o.hora_inicio
    && minutos(agoraHHMM()) >= minutos(hhmm(x.o.hora_inicio)) + 15 && minutos(agoraHHMM()) < minutos(hhmm(x.o.hora_inicio)) + 120) : [];
  // Editar direto no Hoje (U11): os pais editam tudo; cada pessoa edita a tarefa que ela mesma criou para si.
  const editar = (o) => o.tarefa?.especial === 'tela' ? (gestor ? `/tela?m=${o.membro_id}` : null) : gestor || (o.tarefa?.criada_por === eu.id && o.membro_id === eu.id) ? `/tarefas/${o.tarefa_id}/editar?${new URLSearchParams({ d: o.data, volta: `/hoje${veTodos ? `?m=${alvo.id}` : ''}` })}` : null;
  const props = (x) => ({ oc: x.o, st: x.st, dono: x.o.membro_id === eu.id, quemMarca: alvo.nome, gestor, confere: a.conferir, familia: eu.familia_id, fotoUrl: fotos[x.o.foto_path], hoje, ultima: dia === hoje && x.o.data === dia && restantes === 1, dia: festaDia, tela: telaDados[x.o.id], crianca, editarHref: editar(x.o) });
  const novaHref = `/tarefas/nova?${new URLSearchParams({ ...(dia !== hoje ? { d: dia } : {}), ...(gestor ? { m: alvo.id } : {}), volta: `/hoje${veTodos ? `?m=${alvo.id}` : ''}` })}`;
  const temLado = desAlvo.length > 0 || cofre || (des && !gestor && alvo.id === eu.id && pfAlvo !== 'c' && !desAlvo.some((d) => d.membro_id));

  // Pílula de mel com as moedas ganhas hoje (destino das moedas que voam). @decisao 29/11 Thomas aprovou.
  const pilulaMoedas = moedasHoje != null && (
    <span className="fd-moedas" data-moedas-caixa="" aria-label={`${moedasHoje} ${moedasHoje === 1 ? 'moeda ganha' : 'moedas ganhas'} hoje`}>
      <span className="ic" data-moedas-ic=""><MoedaHex tam={22} /></span>
      <span aria-hidden="true">+<span data-moedas-alvo="" data-moedas-valor={moedasHoje} data-moedas-novo="1">{moedasHoje}</span></span><small aria-hidden="true">hoje</small>
    </span>
  );

  // ═══ SEÇÃO: Pedaços usados nos dois layouts (atual e novo) ═══
  const pessoasFaixa = veTodos && pessoasDia.length > 1 && (<>
        <Lembrar nome="hoje" valor={alvo.id} conta={alvo.id} />
        // Pessoas em abas, no mesmo padrão da Agenda (pedido do Thomas, 24/11).
        <SegRola rotulo="Pessoa">
          {pessoasDia.map((f) => <Link prefetch={false} key={f.id} href={`/hoje?m=${f.id}${dia !== hoje ? `&d=${dia}` : ''}`} className={f.id === alvo.id ? 'on' : ''} aria-current={f.id === alvo.id ? 'page' : undefined}>{f.id === eu.id ? 'Eu' : f.nome}</Link>)}
        </SegRola>
      </>);
  // Tarefas primeiro (U1): o quadro azul vira uma faixa fina. No layout novo ela fica dentro do cabeçalho azul do cartão.
  const faixaDia = (
    <div className="faixa-dia" aria-label={`${feitas} de ${total} tarefas feitas${porEnquanto ? ', por enquanto' : ''}`}>
        {estrelasDia ? (
          <div className="fd-baixo">
            {total <= 8
              ? <div className="estrelas uma" aria-hidden="true">{Array.from({ length: total }, (_, i) => <svg key={i} width="24" height="24" viewBox="0 0 24 24" className={i < feitas ? 'on' : ''}><path d={ESTRELA_D} /></svg>)}</div>
              : <div className="estrelas uma muitas" aria-hidden="true"><svg width="28" height="28" viewBox="0 0 24 24" className="on"><path d={ESTRELA_D} /></svg><b>{feitas} de {total}</b></div>}
            {pilulaMoedas}
          </div>
        ) : (
          <>
            <div className="faixa-l fd-linha"><b>{feitas} de {total} feitas{porEnquanto ? ' por enquanto' : ''}</b>{pilulaMoedas}</div>
            <div className="barra"><div style={{ width: `${total ? (feitas / total) * 100 : 0}%` }} /></div>
          </>
        )}
      </div>
  );
  // @decisao 03/12 Thomas (tela 12 da prévia aprovada): no Hoje do Acompanhado, o cabeçalho azul traz a barra de energia
  // de tracinhos no lugar das estrelas e da barra lisa. Continua UMA conta só no azul. É só desenho: não toca som nem dá
  // moeda aqui (isso continua no cartão do desafio, em Desafios). Quem tem desafio de "dia bom" usa a mesma meta dele (ex. 80%).
  const pctDia = desAlvo.find((d) => d.membro_id === alvo.id && usaDiaBom(d))?.dia_bom_pct ?? 100;
  const en = novo && !gestor && alvo.id === eu.id && total > 0 ? tracinhos(feitas, total, pctDia) : null;
  const faixaEnergia = en && (
    <div className="faixa-dia en3" aria-label={`Energia do dia: ${en.feitas} de ${en.meta} tarefas${en.cheia ? ', cheia' : ''}`}>
      <div className="faixa-l fd-linha"><b>{en.cheia ? `Energia cheia${porEnquanto ? ' por enquanto' : '!'}` : `Energia: ${en.feitas} de ${en.meta}`}</b>{pilulaMoedas}</div>
      <div className={`trc${en.cheia ? ' cheia' : ''}`} aria-hidden="true">
        {Array.from({ length: en.seg }, (_, i) => <i key={i} style={i < en.on ? { background: en.cheia ? VERDE_ENERGIA : corCedo(i, en.seg) } : undefined} />)}
      </div>
    </div>
  );
  // @decisao 03/12 Thomas (tela 3 da prévia aprovada): "Dia do Eduardo", em uma linha, no tamanho dos outros títulos de cartão.
  const artigo = alvo.sexo === 'f' ? 'da' : alvo.sexo === 'm' ? 'do' : 'de';
  const cabecalhoNovo = (
    <div className="hd2">
      <div className="l3">
        {alvo.id !== eu.id && <VoltarHistorico href={veTodos && a.painel ? '/painel' : '/hoje'} so />}
        <div className="tt3"><h1>{alvo.id !== eu.id ? `Dia ${artigo} ${alvo.nome}` : `Olá, ${eu.nome}`}</h1><p>{dataTitulo(dia)}</p></div>
        <Link prefetch={false} className="mais3" href={novaHref}><Icone nome="mais" tam={18} />Tarefa</Link>
      </div>
      {faixaEnergia || faixaDia}
    </div>
  );

  return (
    <main className={`estreito hoje-tela${novo ? ' agn dia3' : ''}`}>
      {!novo && (
      <div className="cab">
          {/* @decisao 01/12 Thomas: no dia de outra pessoa (vindo do nome no Painel) tem a setinha azul de voltar, que volta para a tela de onde veio. */}
          {alvo.id !== eu.id
            ? <VoltarHistorico href={veTodos && a.painel ? '/painel' : '/hoje'} titulo={`Dia de ${alvo.nome}`} sub={dataTitulo(dia)} />
            : <div>
              <h1 className="titulo">{`Olá, ${eu.nome}`}</h1>
              <p className="sub">{dataTitulo(dia)}</p>
            </div>}
          {/* Hoje só com o dia de hoje (U10): os outros dias ficam na Agenda. */}
          {dia !== hoje && <Link prefetch={false} className="btn sec peq" href={`/hoje${veTodos ? `?m=${alvo.id}` : ''}`}>Voltar para hoje</Link>}
          {/* Mesmo botão "+ Tarefa" azul do Painel e da Agenda (pedido do Thomas, 25/11): sai o botão tracejado do fim da lista. */}
          <Link prefetch={false} className="btn" href={novaHref}><Icone nome="mais" tam={18} cor="#fff" />Tarefa</Link>
        </div>
      )}

      <AvisosConvite chavePublica={process.env.VAPID_PUBLIC_KEY || ''} texto={gestor ? 'Saiba na hora quando alguém concluir uma tarefa, justificar ou pedir para adiar.' : 'Receba um aviso quando tiver novidade nas suas tarefas.'} />

      {!novo && pessoasFaixa}

      {/* Moedas novas desde a última visita: a festa das moedas (só para a própria pessoa). */}
      {des && alvo.id === eu.id && <MoedasGanhas quem={eu.id} saldo={des.saldo[eu.id]?.estrelas || 0} />}

      {lembretesChegada.map((x) => {
        const t = x.o.tarefa.titulo;
        const desc = /^chegar +/i.test(t) ? t.replace(/^chegar +/i, 'chegou ') : `chegou: ${t}`;
        return <ChegadaLembrete key={x.o.id} oc={x.o.id} pergunta={`Já ${desc}?`} botao={botaoChegada} />;
      })}

      {!novo && faixaDia}

      {des && alvo.id === eu.id && <Comemorar itens={paraComemorar(des.periodos, eu, des.desafios)} nome={eu.nome.split(' ')[0]} crianca={!gestor && !!eu.modo_crianca} />}
      {desAprovado && <div className="aviso ok" role="status">Seus responsáveis aprovaram seu desejo: {desAprovado.nome}!</div>}

      <div className="hoje-grade">
        <section className={`hoje-tarefas${novo ? ' card atn2 ag2' : ''}`}>
          {novo && cabecalhoNovo}
          {/* No layout novo as tarefas ficam no corpo do cartão; no atual este div não muda nada (display: contents). */}
          <div className={novo ? 'bd2' : 'so-conteudo'}>
          {novo && dia !== hoje && <Link prefetch={false} className="btn sec peq" style={{ marginBottom: 10 }} href={`/hoje${veTodos ? `?m=${alvo.id}` : ''}`}>Voltar para hoje</Link>}
          {novo && pessoasFaixa}
          {crianca ? (
            /* @decisao 04/12 Thomas (prévia das correções, D9 A): no Hoje da criança, o que falta fazer vem primeiro e as feitas vão para o fim da lista, sem título. */
            <>
              {[...pendentesAntes, ...semHora, ...comHora].filter((x) => !x.st.startsWith('cumprida')).map((x) => <Tarefa key={x.o.id} {...props(x)} />)}
              {[...pendentesAntes, ...semHora, ...comHora].filter((x) => x.st.startsWith('cumprida')).map((x) => <Tarefa key={x.o.id} {...props(x)} />)}
            </>
          ) : <>
            {pendentesAntes.length > 0 && <>
              <div className="grupo-titulo">Ficou de outro dia</div>
              {pendentesAntes.map((x) => <Tarefa key={x.o.id} {...props(x)} />)}
            </>}
            {semHora.length > 0 && <>
              <div className="grupo-titulo">A qualquer hora</div>
              {semHora.map((x) => <Tarefa key={x.o.id} {...props(x)} />)}
            </>}
            {comHora.length > 0 && <>
              <div className="grupo-titulo">Com hora marcada</div>
              {comHora.map((x) => <Tarefa key={x.o.id} {...props(x)} />)}
            </>}
          </>}
          {doDia.length === 0 && (novo
            ? (alvo.id === eu.id && dia === hoje
              ? <Vazio icone="estrela" cor="ml" titulo="Hoje está livre!" texto="Nenhuma tarefa para hoje. Aproveite o dia!" />
              : <Vazio icone="agenda" titulo="Dia livre" texto="Nenhuma tarefa neste dia." />)
            : <div className="card vazio">Nenhuma tarefa neste dia.</div>)}
          </div>
        </section>

        {temLado && (
          <aside className="hoje-lado">
            {(desAlvo.length > 0 || cofre) && <div className="grupo-titulo">Desafios e conquistas</div>}
            {desAlvo.map((d) => (
              <Link prefetch={false} key={d.id} className="lin-des" href="/desafios">
                <span className={`des-ic${d.membro_id ? '' : ' mel'}`}><Icone nome={d.icone || 'hoje'} tam={20} /></span>
                <span className="corpo"><b>{d.membro_id ? d.titulo : `Família: ${d.titulo}`}</b><small>{mensagem(d, d.atual)}</small>
                  {desejoMeta && d.membro_id === alvo.id && ['estrelas', 'semanas'].includes(d.recompensa) && <small>Cumprindo: {`+${d.estrelas || 50}`} para {desejoMeta.nome}</small>}</span>
                <i aria-hidden="true">›</i>
              </Link>
            ))}
            {cofre && (
              <Link prefetch={false} className="lin-des" href={alvo.id === eu.id ? '/desafios/cofrinho' : `/desafios/cofrinho?m=${alvo.id}`}>
                {/* @decisao 29/11: moeda única (a mesma das animações); o número é o destino das moedas que voam. */}
                <span className="des-ic mel" data-moedas-ic=""><MoedaHex tam={24} /></span>
                <span className="corpo"><b>{alvo.id === eu.id ? 'Meu cofrinho' : `Cofrinho de ${alvo.nome}`}</b>
                  <small><span data-moedas-alvo="" data-moedas-valor={cofre.tem} data-moedas-novo="1">{cofre.tem}</span> {cofre.tem === 1 ? 'moeda' : 'moedas'}{cofre.meta ? ` · ${cofre.meta.nome}: ${Math.min(cofre.tem, cofre.meta.custo)} de ${cofre.meta.custo}` : ''}</small></span>
                <i aria-hidden="true">›</i>
              </Link>
            )}
            {des && !gestor && alvo.id === eu.id && pfAlvo !== 'c' && !desAlvo.some((d) => d.membro_id) && <Link prefetch={false} className="btn sec bloco" style={{ borderStyle: 'dashed', marginBottom: 14 }} href="/desafios/novo"><Icone nome="mais" tam={18} />Escolher meu desafio da semana</Link>}
          </aside>
        )}
      </div>
      {/* Ideia do dia: bolinha amarela flutuante no canto direito (L1 + balão B2). */}
      {!gestor && dia === hoje && <LampadaFlutuante membro={eu.id} hoje={hoje} cands={candidatosFilho(fatos(comSt, eu.id, hoje), hoje)} />}
    </main>
  );
}
