// @arquivo  page.js: Tempo de tela: só o COMBINADO (título + formulário aberto, combinados em vigor). O realizado é lançado pela tarefa em Hoje e Agenda; gráfico e dia a dia em Relatórios.
// @tipo     tela
// @usa      banco ra_tela_previsto, banco ra_tela_real, banco ra_tela_proposta, banco ra_ocorrencias, banco ra_tarefas, rpc ra_tela_previsto_dia, lib/papeis, lib/sessao, lib/tela, lib/util, components/TelaForms, components/Form, components/Responder, lib/respostas, components/ConfirmarBotao, components/TelaAjustes, app/acoes
// @usado-por Next.js (rota /tela)
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { exigirMembro } from '@/lib/sessao';
import { telaVisivel, chavesIniciais } from '@/lib/papeis';
import { textoPrevisto } from '@/lib/tela';
import { hojeISO, addDias, dataCurta, dataLonga, fmtMin, DIAS_CURTO } from '@/lib/util';
import { PrevistoForm } from '@/components/TelaForms';
import Form from '@/components/Form';
import Responder from '@/components/Responder';
import { PEDIDO } from '@/lib/respostas';
import ConfirmarBotao from '@/components/ConfirmarBotao';
import AvisoTela from '@/components/AvisoTela';
import InfoI from '@/components/InfoI';
import SegRola from '@/components/SegRola';
import Voltar from '@/components/Voltar';
import { encerrarPrevisto, responderTela, ligarTela } from '@/app/acoes';

export const dynamic = 'force-dynamic';

const TODOS = [0, 1, 2, 3, 4, 5, 6];
// @decisao 01/12 Thomas: título com setinha de voltar para a Agenda (igual Nova tarefa/Chegada) e ⓘ com o resumo do que é o tempo de tela, inclusive a foto.
const tituloTela = <>Tempo de tela<InfoI nome="Para que serve o tempo de tela" texto="Aqui você combina quanto tempo cada pessoa pode usar o celular e o computador por dia. Ao lançar o que usou, a pessoa envia o print da tela de uso do celular e a foto do controle de uso do computador, tirados até 1 hora antes. Assim todo mundo acompanha junto, com calma e sem cobrança." /></>;
const soUmDia = (r) => r.vigencia_fim != null && r.vigencia_fim === r.vigencia_inicio;
const diasTxt = (r) => (soUmDia(r) ? `Só em ${dataCurta(r.vigencia_inicio)}` : r.dias_semana.length === 7 ? 'Todos os dias'
  : [...r.dias_semana].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((d) => DIAS_CURTO[d]).join(' '));
// Previsto salvo -> valores iniciais do formulário (Raio-X S6, S15).
// Resumo curto do previsto para o selo da faixa fechada: "Cel 3h · PC 2h".
const curto = (m) => fmtMin(m).replace('h00', 'h');
const seloPrevisto = (r) => (r ? [r.min_celular != null && `Cel ${curto(r.min_celular)}`, r.min_computador != null && `PC ${curto(r.min_computador)}`].filter(Boolean).join(' · ') || (r.min_total != null ? `Total ${curto(r.min_total)}` : '') : '');
const doPrevisto = (r) => (r ? { cel: r.min_celular, pc: r.min_computador, dias: r.dias_semana, inicio: r.vigencia_inicio, fim: r.vigencia_fim, umDia: soUmDia(r) } : null);

// Previstos em vigor: tocar para editar (S15). Excluir com balão.
function Previstos({ regras, base, editando }) {
  return (
    <div className="card"><h2>Combinados em vigor<InfoI nome="Combinados em vigor" texto="É o combinado que está valendo agora. Vale a partir de quando você salva e aparece na tarefa “Lançar tempo de tela”. Para mudar, toque nele e salve de novo." /></h2>
      {regras.length === 0 && <div className="vazio">Nada combinado ainda.</div>}
      {regras.map((r) => (
        <div key={r.id} className={`prev-linha${r.id === editando ? ' on' : ''}`}>
          <Link prefetch={false} href={`${base}${base.includes('?') ? '&' : '?'}e=${r.id}#previsto`} className="prev-txt" aria-label={`Editar ${textoPrevisto(r, fmtMin)}`}>
            <b>{textoPrevisto(r, fmtMin)}</b>
            <small>{diasTxt(r)}{r.vigencia_fim && !soUmDia(r) ? ` · até ${dataCurta(r.vigencia_fim)}` : ''}{r.vigencia_inicio > hojeISO() && !soUmDia(r) ? ` · a partir de ${dataCurta(r.vigencia_inicio)}` : ''}{r.origem === 'proposta' ? ' · pedido aprovado' : ''}</small>
          </Link>
          <ConfirmarBotao acao={encerrarPrevisto} campos={{ id: r.id }} rotulo="Excluir" classe="btn perigo peq" titulo="Excluir este combinado?" nome={textoPrevisto(r, fmtMin)}
            pergunta="Ele sai da tela. Os dias que já passaram continuam nos relatórios do mesmo jeito." sim="Sim, excluir" nao="Cancelar" />
        </div>
      ))}
    </div>
  );
}

// Valores para "Usar o mesmo de…" (S31): o previsto que repete mais recente de cada outra pessoa.
async function previstosDosOutros(supabase, pessoas, hoje) {
  const ids = pessoas.map((p) => p.id);
  if (!ids.length) return [];
  const { data } = await supabase.from('ra_tela_previsto').select('membro_id, dias_semana, min_celular, min_computador, vigencia_inicio, vigencia_fim, criado_em')
    .in('membro_id', ids).or(`vigencia_fim.is.null,vigencia_fim.gte.${hoje}`).order('criado_em', { ascending: false });
  const out = [];
  for (const p of pessoas) {
    const r = (data || []).find((x) => x.membro_id === p.id && !soUmDia(x));
    if (r) out.push({ nome: p.nome, cel: r.min_celular, pc: r.min_computador, dias: r.dias_semana });
  }
  return out;
}

export default async function Tela({ searchParams }) {
  const sp = await searchParams;
  const { supabase, eu, membros, gestor } = await exigirMembro();
  const hoje = hojeISO(), ontem = addDias(hoje, -1);

  if (!gestor) {
    // @regra 30/11 Thomas: só quem tem "Tempo de tela" e "Lança o tempo combinado" ligados tem esta tela (adulto: ligados de início).
    // Criança e adolescente sem a chave lançam o realizado pela tarefa "Lançar tempo de tela" em Hoje.
    if (!telaVisivel(eu)) redirect('/hoje');
    // @decisao 30/11 Thomas: a tela Tempo de tela é só do COMBINADO. O realizado de TODOS é lançado pela tarefa "Lançar tempo de tela" (Hoje e Agenda);
    // o gráfico dos 7 dias e o dia a dia ficam em Relatórios.
    const { data: regras0 } = await supabase.from('ra_tela_previsto').select('*').eq('membro_id', eu.id).or(`vigencia_fim.is.null,vigencia_fim.gte.${hoje}`).order('criado_em', { ascending: false });
    const regras = regras0 || [];
    const editar = regras.find((r) => r.id === sp.e) || null;
    return (
      <main className="estreito">
        <Voltar href="/agenda" titulo={tituloTela} />
        {/* @decisao 30/11 Thomas: quem também cria tarefa vê Tarefa | Tela; quem só lança vai direto, sem seletor e sem faixa de nomes. */}
        {sp.de === 'nova' && chavesIniciais(eu.funcao || 'filho', eu.permissoes).criar_tarefa_si && (
          <div className="seg" role="group" aria-label="Tipo">
            <Link prefetch={false} href="/tarefas/nova">Tarefa</Link>
            <Link prefetch={false} href="#" className="on" aria-current="page">Tela</Link>
          </div>
        )}
        <div className="card" id="previsto"><h2>Meu tempo combinado</h2>
          <PrevistoForm key={editar?.id || 'novo'} membro={eu.id} hoje={hoje} inicial={doPrevisto(editar || regras.find((r) => !soUmDia(r)))}
            substitui={editar?.id} cancelarHref="/tela" /></div>
        <Previstos regras={regras} base="/tela" editando={editar?.id} />
      </main>
    );
  }

  // ===== Pai e Mãe =====
  const ativos = [...membros.filter((m) => m.ativo && m.id === eu.id), ...membros.filter((m) => m.ativo && m.id !== eu.id)];
  const ligados = ativos.filter((m) => m.tela_ativo);
  const alvo = ligados.find((f) => f.id === sp.m) || ligados[0];
  const souEu = alvo?.id === eu.id;
  if (!alvo) {
    return (
      <main className="estreito">
        <Voltar href="/agenda" titulo={tituloTela} />
        <div className="card"><p className="sub" style={{ margin: 0 }}>Ninguém está com o tempo de tela ligado. Ligue em <Link prefetch={false} href="/config">Cadastros</Link>, no perfil da pessoa, na chave “Tempo de tela”.</p></div>
      </main>
    );
  }
  const [{ data: regras0 }, { data: propostas }, { data: tarefaTela }, outros] = await Promise.all([
    supabase.from('ra_tela_previsto').select('*').eq('membro_id', alvo.id).or(`vigencia_fim.is.null,vigencia_fim.gte.${hoje}`).order('criado_em', { ascending: false }),
    supabase.from('ra_tela_proposta').select('*').eq('membro_id', alvo.id).eq('status', 'pendente'),
    supabase.from('ra_tarefas').select('hora_inicio, hora_fim, permite_adiar, exige_justificativa').eq('responsavel_id', alvo.id).eq('especial', 'tela').eq('ativa', true).maybeSingle(),
    previstosDosOutros(supabase, ligados.filter((m) => m.id !== alvo.id), hoje),
  ]);
  const regras = regras0 || [];
  const editar = regras.find((r) => r.id === sp.e) || null;
  // Sem nada salvo: vem a sugestão (3h de celular, todos os dias). Com previsto: vem o atual (S6, S30).
  const inicial = doPrevisto(editar || regras.find((r) => !soUmDia(r)));
  const base = `/tela?m=${alvo.id}`;
  const r0 = regras.find((r) => !soUmDia(r)) || regras[0];
  // @decisao 30/11 Thomas: em outra pessoa o Responsável só lança o PREVISTO; em si mesmo tem duas telas: Previsto e Realizado (uso de verdade).
  const form = (
    <PrevistoForm key={`${alvo.id}-${editar?.id || 'novo'}`} membro={alvo.id} hoje={hoje} inicial={inicial} substitui={editar?.id} outros={outros} cancelarHref={base}
      horarios={{ hora: tarefaTela?.hora_inicio?.slice(0, 5), ate: tarefaTela?.hora_fim?.slice(0, 5) }}
      regras={tarefaTela && !souEu ? { adiar: tarefaTela.permite_adiar, justificativa: tarefaTela.exige_justificativa } : null} />
  );
  const pedidos = (propostas || []).length > 0 && (
    <div className="card"><h2>Pedidos para responder</h2>
      {propostas.map((p) => (
        <div key={p.id} className="tarefa" style={{ background: 'var(--aviso-fundo)', borderColor: 'var(--aviso-borda)' }}>
          <div className="tt">{dataCurta(p.data)}: {textoPrevisto({ ...p, formato: p.min_total != null ? 'total' : 'aparelho' }, fmtMin)}</div>
          <div className="meta">“{p.motivo}”</div>
          <Responder acao={responderTela} fila="responderTela" rotulo="Resposta sobre tempo de tela" campos={{ id: p.id }} opcoes={PEDIDO('aprovar')} />
        </div>))}
    </div>
  );
  return (
    <main>
      <Voltar href="/agenda" titulo={tituloTela} />
      {sp.de === 'nova' && (
        // @decisao 30/11 Thomas: vindo de "Nova tarefa", o mesmo seletor Tarefa | Chegada | Tela (Tela marcada) para trocar de tipo.
        <div className="seg" role="group" aria-label="Tipo">
          <Link prefetch={false} href="/tarefas/nova">Tarefa</Link>
          <Link prefetch={false} href="/tarefas/nova?tipo=chegada">Chegada</Link>
          <Link prefetch={false} href="#" className="on" aria-current="page">Tela</Link>
        </div>
      )}
      <SegRola rotulo="Pessoa">
        {ligados.map((f) => <Link prefetch={false} key={f.id} href={`/tela?m=${f.id}`} className={f.id === alvo.id ? 'on' : ''}>{f.id === eu.id ? 'Eu' : f.nome}</Link>)}
      </SegRola>
      <AvisoTela />
      {(
        <div className="duas">
          <div className="lado">
            {pedidos}
            {/* @decisao 30/11 Thomas: no Combinado não tem barra que recolhe; só o título e o formulário aberto. */}
            <div className="card" id="previsto">
              <h2>{souEu ? 'Meu tempo combinado' : `Tempo combinado de ${alvo.nome}`}</h2>
              {form}
            </div>
          </div>
          <div className="grande">
            <Previstos regras={regras} base={base} editando={editar?.id} />
          </div>
        </div>
      )}
    </main>
  );
}
