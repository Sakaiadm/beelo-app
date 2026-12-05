// @arquivo  sessao.js: quem está logado, a família e as pessoas; exigirMembro() e exigirGestor() para as telas.
// @tipo     regra
// @usa      banco ra_membros, banco ra_notificacoes, banco ra_familias, banco ra_tarefas (contagem), rpc ra_sessao (SQL 0048; sem ela, as de antes:) rpc ra_eu, rpc ra_sou_super, rpc ra_emails_grupo, rpc ra_vincular, lib/supabase/server, lib/rede, lib/membros
// @usado-por app/(app)/agenda/page.js, app/(app)/ajuda/page.js, app/(app)/config/familias/[id]/page.js e mais 30
// @cuidado  cache de 30 s por login (globalThis.__beeloSessoes); qualquer ação deve chamar esquecerSessoes(), senão a tela mostra dado velho.
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { createHash } from 'node:crypto';
import { supabaseServer } from '@/lib/supabase/server';
import { traduzirErro } from '@/lib/rede';
import { COLS_MEMBRO, COLS_JEITO, juntarEmails, juntarJeito } from '@/lib/membros';

// Guarda por alguns segundos o que o topo de toda tela precisa (eu, família, pessoas, avisos não lidos).
// Assim, trocar de tela não faz mais 5 idas ao Supabase toda vez. A chave é o próprio token de login
// (com hash), então só quem tem aquele login recebe aqueles dados. Qualquer alteração no app limpa tudo.
const VIDA_MS = 30000;
// Fica no globalThis: as ações (server actions) e as telas rodam em cópias separadas deste arquivo,
// e sem isso o esquecerSessoes() de uma ação não limpava o que as telas guardaram (lista desatualizada por 30 s).
const memo = globalThis.__beeloSessoes ??= new Map();
// Também limpa parte da lembrança de "ocorrências já geradas" (lib/dados.js): só os períodos que passam de 5 semanas
// à frente. Até lá, a própria ação que cria ou muda tarefa já gera as ocorrências (ra_gerar_ocorrencias em
// app/acoes.js e app/acoes-desafios.js, 40 dias ou mais); mais longe que isso, a tela seguinte gera de novo.
export function esquecerSessoes() {
  memo.clear();
  const geradas = globalThis.__beeloGeradas;
  if (!geradas) return;
  const limite = new Date(Date.now() + 35 * 86400000).toISOString().slice(0, 10);
  for (const k of [...geradas.keys()]) if (k.slice(-10) > limite) geradas.delete(k); // a chave termina com a data final do período
}
// Depois de uma ação "leve" (marcar a caixinha, desfazer, conferir: SO_OCORRENCIA em app/acoes.js), a tela é refeita
// na mesma hora. Essas ações não mudam quem a pessoa é, o grupo nem as permissões, então o que foi lido há poucos
// minutos continua valendo para ESSA tela: renova por mais 30 s em vez de buscar tudo de novo (uma ida a menos).
// @cuidado só renova o que foi lido há menos de 5 minutos e só o do próprio login; passou disso, busca de novo.
const RENOVA_ATE_MS = 300000;
export async function manterSessao() {
  try {
    const supabase = await supabaseServer();
    const { data: { session } } = await supabase.auth.getSession();
    const g = session?.access_token ? memo.get(chaveDe(session.access_token)) : null;
    if (g?.em && Date.now() - g.em < RENOVA_ATE_MS) g.ate = Math.max(g.ate, Date.now() + VIDA_MS);
  } catch {}
}
const chaveDe = (token) => createHash('sha256').update(token).digest('hex');

export const sessao = cache(async () => {
  const supabase = await supabaseServer();
  // O middleware já confirmou o login no Supabase; aqui basta ler a sessão guardada (sem outra ida à rede).
  // Uma única rodada de consultas ao mesmo tempo. O banco só devolve dados da própria família (RLS),
  // então não precisa esperar o perfil para buscar o resto; filtramos aqui.
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) redirect('/login');
  const chave = chaveDe(session.access_token);
  const guardado = memo.get(chave);
  if (guardado && guardado.ate > Date.now()) return { supabase, chave, ...guardado.dados };
  // Caminho rápido (SQL 0048): UMA ida ao banco traz tudo. Antes eram 7 consultas ao mesmo tempo, e cada uma
  // abria a sua conexão "fria" no Supabase (cerca de 1 s no total, medido em 04/12).
  const rapido = await sessaoRapida(supabase);
  if (rapido) {
    if (rapido.eu?.id) {
      const dados = { user: true, ...rapido };
      if (memo.size > 300) memo.clear();
      memo.set(chave, { ate: Date.now() + VIDA_MS, em: Date.now(), dados });
      return { supabase, chave, ...dados };
    }
    // Sem pessoa ligada a este login: segue pelo caminho antigo, que tenta vincular pelo e-mail (ra_vincular).
  }
  const [r1, rm, rn, rf, rs, re, rj] = await Promise.all([
    supabase.rpc('ra_eu'),
    supabase.from('ra_membros').select(COLS_MEMBRO).order('papel').order('nome'),
    supabase.from('ra_notificacoes').select('id', { count: 'exact', head: true }).eq('lida', false),
    supabase.from('ra_familias').select('*'),
    supabase.rpc('ra_sou_super'),
    supabase.rpc('ra_emails_grupo'), // e-mails: só voltam para Pai e Mãe
    supabase.from('ra_membros').select(COLS_JEITO), // jeito de ver e idade aproximada (SQL 0022; sem ele, vem erro e segue)
  ]);
  // Banco fora do ar ou login vencido: não confunde com "sem acesso" (que mandaria a pessoa criar outra família).
  falhaDoServidor(r1.error);
  let eu = r1.data;
  if (!eu?.id) {
    const r = await supabase.rpc('ra_vincular');
    falhaDoServidor(r.error);
    eu = r.data;
    if (!eu?.id) return { supabase, user: true, eu: null };
    // @regra T5 (prévia das correções, 04/12): quem teve o acesso tirado, ou está num grupo desativado, não abre o app vazio.
    //        O ra_vincular devolve a pessoa mesmo desativada; o ra_eu só devolve quem está ativo num grupo ativo.
    //        A tela /sem-acesso explica o que houve e com quem falar. Os dados já ficavam protegidos pelo banco (RLS).
    if (eu.ativo === false) return { supabase, user: true, eu: null, desativado: 'pessoa' };
    const { data: ativo, error: e2 } = await supabase.rpc('ra_eu');
    falhaDoServidor(e2);
    if (!ativo?.id) return { supabase, user: true, eu: null, desativado: 'grupo' };
    return sessaoCompleta(supabase, eu);
  }
  const membros = juntarJeito(juntarEmails((rm.data || []).filter((m) => m.familia_id === eu.familia_id), re.data), rj.error ? [] : rj.data);
  const familia = (rf.data || []).find((f) => f.id === eu.familia_id) || { id: eu.familia_id, nome: 'Família' };
  const dados = { user: true, eu, membros, naoLidas: rn.count || 0, gestor: eu.papel === 'gestor', familia, superAdmin: rs.data === true };
  // Só guarda se tudo veio sem erro.
  if (!r1.error && !rm.error && !rn.error && !rf.error && !rs.error) {
    if (memo.size > 300) memo.clear();
    memo.set(chave, { ate: Date.now() + VIDA_MS, em: Date.now(), dados });
  }
  return { supabase, chave, ...dados };
});

// Quantas tarefas comuns o grupo tem (sem contar "Lançar tempo de tela" e "Chegada").
// O topo de toda tela (Guia da Mel) e o Painel (Primeiros passos) faziam a mesma contagem, cada um a sua;
// agora é uma só por tela, e fica guardada junto com a sessão (30 s; qualquer ação limpa).
// @banco ra_tarefas (só a contagem)
export const contarTarefas = cache(async () => {
  const { supabase, chave } = await sessao();
  const g = chave ? memo.get(chave) : null;
  if (g && g.ate > Date.now() && g.nTarefas != null) return g.nTarefas;
  const { count, error } = await supabase.from('ra_tarefas').select('id', { count: 'exact', head: true }).is('especial', null);
  if (!error && g) g.nTarefas = count || 0;
  return count || 0;
});

// ═══ SEÇÃO: Sessão numa ida só (rpc ra_sessao, SQL 0048) ═══
// @rpc ra_sessao. Devolve null quando não dá para usar (função ainda não criada no banco, erro, ou resposta
// sem alguma coluna que o app usa); aí quem chamou segue pelas 7 consultas de antes, e nada quebra.
// Se a função não existe, lembra disso por 10 minutos para não perguntar ao banco a cada tela.
const COLS_PESSOA = `${COLS_MEMBRO}, ${COLS_JEITO}`.split(',').map((c) => c.trim()).filter((c, i, l) => l.indexOf(c) === i);
const rpcSessao = globalThis.__beeloRpcSessao ??= { semAte: 0 };
async function sessaoRapida(supabase) {
  if (rpcSessao.semAte > Date.now()) return null;
  const { data, error } = await supabase.rpc('ra_sessao');
  if (error) {
    // PGRST202 / 42883: a função não existe neste banco (SQL 0048 ainda não rodou).
    if (['PGRST202', '42883'].includes(error.code)) { rpcSessao.semAte = Date.now() + 600000; return null; }
    if (traduzirErro(error).sessao) redirect('/login?expirou=1');
    return null;
  }
  if (!data || typeof data !== 'object' || !Array.isArray(data.membros)) return null;
  const eu = data.eu || null;
  if (!eu?.id) return { eu: null };
  // Só as colunas que o app já lia (nada a mais vai para as telas). Faltou alguma: usa o caminho antigo.
  if (!data.membros.length || COLS_PESSOA.some((c) => !(c in data.membros[0]))) return null;
  const pessoas = data.membros.map((m) => Object.fromEntries(COLS_PESSOA.map((c) => [c, m[c]])));
  const membros = juntarEmails(pessoas, data.emails);
  const familia = data.familia || { id: eu.familia_id, nome: 'Família' };
  return { eu, membros, naoLidas: Number(data.nao_lidas) || 0, gestor: eu.papel === 'gestor', familia, superAdmin: data.super === true };
}

function falhaDoServidor(error) {
  if (!error) return;
  if (traduzirErro(error).sessao) redirect('/login?expirou=1');
  throw new Error('O servidor não respondeu: ' + String(error.message || '').slice(0, 120));
}

// Caminho raro: acabou de ser vinculado a uma família (primeiro acesso).
async function sessaoCompleta(supabase, eu) {
  const [{ data: membros }, { count }, { data: familia }, { data: superAdmin }, { data: emails }, { data: jeitos }] = await Promise.all([
    supabase.from('ra_membros').select(COLS_MEMBRO).eq('familia_id', eu.familia_id).order('papel').order('nome'),
    supabase.from('ra_notificacoes').select('id', { count: 'exact', head: true }).eq('lida', false),
    supabase.from('ra_familias').select('*').eq('id', eu.familia_id).maybeSingle(),
    supabase.rpc('ra_sou_super'),
    supabase.rpc('ra_emails_grupo'),
    supabase.from('ra_membros').select(COLS_JEITO).eq('familia_id', eu.familia_id),
  ]);
  return { supabase, user: true, eu, membros: juntarJeito(juntarEmails(membros, emails), jeitos), naoLidas: count || 0, gestor: eu.papel === 'gestor', familia: familia || { id: eu.familia_id, nome: 'Família' }, superAdmin: superAdmin === true };
}

export async function exigirMembro() {
  const s = await sessao();
  if (!s.eu) redirect('/sem-acesso');
  return s;
}
export async function exigirGestor() {
  const s = await exigirMembro();
  if (!s.gestor) redirect('/hoje');
  return s;
}
