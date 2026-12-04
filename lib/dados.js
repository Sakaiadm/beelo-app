// @arquivo  dados.js: busca as ocorrências (tarefas do dia) de um período e gera as que faltam.
// @tipo     regra
// @usa      banco ra_ocorrencias, banco ra_tarefas, rpc ra_gerar_ocorrencias, ./links, ./util
// @usado-por app/(app)/agenda/page.js, app/(app)/desafios/page.js, app/(app)/hoje/page.js, app/(app)/painel/page.js, lib/relatorio.js, lib/sugestoesDesafio.js
// @cuidado  a geração é idempotente e fica guardada 10 min por período (ver esquecerSessoes() em lib/sessao.js); datas sempre no fuso de São Paulo. As ocorrências e as tarefas vêm em duas buscas ao mesmo tempo e são juntadas aqui (ver SEÇÃO: Ocorrências de um período).
import { linksAssinados } from './links';
import { CORES_CAT } from './util';

// A geração das ocorrências é idempotente, então não precisa repetir a cada toque: guarda quais períodos já foram gerados.
// @decisao 04/12 (desempenho): a lembrança passou de 60 s para 10 minutos. Sem ela, toda troca de tela esperava
// uma ida a mais ao banco antes de começar a buscar as tarefas. É seguro porque toda ação que cria ou muda tarefa
// já gera, ela mesma, as ocorrências dos próximos 40 dias ou mais; e os períodos mais distantes que isso são
// esquecidos a cada ação que grava (esquecerSessoes() em lib/sessao.js), então a tela seguinte gera de novo.
// @cuidado fica no globalThis pelo mesmo motivo da sessão: as ações e as telas rodam em cópias separadas deste arquivo.
const VIDA_GERADAS_MS = 600000;
const geradas = globalThis.__beeloGeradas ??= new Map();
async function gerar(supabase, de, ate, chave) {
  const agora = Date.now();
  if (chave && geradas.get(chave) > agora) return;
  const { error } = await supabase.rpc('ra_gerar_ocorrencias', { p_de: de, p_ate: ate });
  if (chave && !error) { geradas.set(chave, agora + VIDA_GERADAS_MS); if (geradas.size > 500) geradas.clear(); }
}

// ═══ SEÇÃO: Ocorrências de um período ═══
// @decisao 04/12 (desempenho): antes cada ocorrência vinha com a tarefa inteira repetida dentro dela
// (a mesma tarefa diária aparecia 30 vezes no mês). No Painel de uma família de 8 pessoas isso dava
// quase 1 MB por tela e a consulta mais demorada do app. Agora as ocorrências vêm "magras" e as
// tarefas do período vêm uma vez só, ao mesmo tempo; a junção é feita aqui. O formato devolvido é o mesmo
// (cada ocorrência com `tarefa` e `tarefa.categoria`), então as telas não mudam.
const COLS_TAREFA = '*, categoria:ra_categorias(id, nome, cor)';
const pedacos = (lista, n) => { const out = []; for (let i = 0; i < lista.length; i += n) out.push(lista.slice(i, i + n)); return out; };

// @banco ra_tarefas: as tarefas que podem ter ocorrência no período (repetidas em vigor e as de uma vez só recentes).
// As que ficarem de fora (ex.: tarefa antiga adiada para dentro do período) são buscadas depois, pelo id.
function tarefasDoPeriodo(supabase, { de, ate, tarefaId }) {
  let q = supabase.from('ra_tarefas').select(COLS_TAREFA);
  if (tarefaId) return q.eq('id', tarefaId);
  return q.lte('data_inicio', ate).or(`data_fim.is.null,data_fim.gte.${de}`).or(`tipo.eq.recorrente,data_inicio.gte.${somarDias(de, -45)}`);
}
function somarDias(iso, n) { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }

export async function ocorrencias(supabase, { de, ate, membros, tarefaId, incluirCanceladas = false }) {
  await gerar(supabase, de, ate, tarefaId ? `t:${tarefaId}:${de}:${ate}` : membros?.length ? `m:${[...membros].sort().join(',')}:${de}:${ate}` : null);
  let q = supabase.from('ra_ocorrencias')
    .select('*')
    .gte('data', de).lte('data', ate)
    .order('data').order('hora_inicio', { ascending: true, nullsFirst: true });
  if (membros?.length) q = q.in('membro_id', membros);
  if (tarefaId) q = q.eq('tarefa_id', tarefaId);
  if (!incluirCanceladas) q = q.neq('status', 'cancelada');
  const [{ data }, rt] = await Promise.all([q, tarefasDoPeriodo(supabase, { de, ate, tarefaId })]);
  const ocs = data || [];
  const porId = new Map((rt.data || []).map((t) => [t.id, t]));
  // Tarefas que as ocorrências citam e não vieram na busca do período: busca só essas, pelo id.
  const faltam = [...new Set(ocs.map((o) => o.tarefa_id))].filter((id) => id && !porId.has(id));
  if (faltam.length) {
    const extras = await Promise.all(pedacos(faltam, 80).map((ids) => supabase.from('ra_tarefas').select(COLS_TAREFA).in('id', ids)));
    extras.forEach((r) => (r.data || []).forEach((t) => porId.set(t.id, t)));
  }
  // @cuidado a mesma tarefa (o mesmo objeto) fica em várias ocorrências: nunca altere `o.tarefa` no lugar.
  return ocs.map((o) => ({ ...o, tarefa: porId.get(o.tarefa_id) || null }));
}

export async function urlsFotos(supabase, caminhos) {
  return linksAssinados(supabase, 'rotina-fotos', caminhos, 600);
}

export function corCategoria(cat) { return CORES_CAT[cat?.cor] || CORES_CAT.cinza; }
