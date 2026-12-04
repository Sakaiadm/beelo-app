// @arquivo  page.js: criar tarefa (com sugestões prontas).
// @tipo     tela
// @usa      banco ra_categorias, lib/sessao, lib/util, components/TarefaForm, components/Voltar, lib/volta
// @usado-por Next.js (rota /tarefas/nova)
// @decisao 04/12 Thomas (N3, N6, N7, N8 da análise de navegação): Sugestões ganham "Suas tarefas" (nomes próprios da família), abrem na categoria mais usada e na idade de quem recebe, aprendem horário por pessoa, e o horário mostra os mais usados.
import { redirect } from 'next/navigation';
import { exigirMembro } from '@/lib/sessao';
import { hojeISO, hhmm } from '@/lib/util';
import TarefaForm from '@/components/TarefaForm';
import Voltar from '@/components/Voltar';
import { lerVolta, hrefVolta } from '@/lib/volta';
import { SUGESTOES } from '@/lib/sugestoes';
import { idadeDe } from '@/lib/jeito';
import { podeCriarParaSi, telaVisivel, chavesIniciais } from '@/lib/papeis';

export default async function Nova({ searchParams }) {
  const sp = await searchParams;
  const { supabase, membros, gestor, eu } = await exigirMembro();
  const { data: categorias } = await supabase.from('ra_categorias').select('*').order('ordem');
  // @decisao 01/12 Thomas: as sugestões mais usadas pela família sobem sozinhas na lista (sem botão nem marca). Conta tarefas com o mesmo nome (RLS já limita ao grupo).
  const { data: ja } = await supabase.from('ra_tarefas').select('titulo, hora_inicio, tipo, recorrencia, dias_semana, responsavel_id, especial, categoria_id').order('criado_em', { ascending: false }).limit(1500);
  const usos = {};
  const ultimas = {}; // @decisao 01/12 Thomas: a sugestão vem com a ÚLTIMA gravação do grupo (horário, frequência e dias). A lista vem da mais nova para a mais antiga: vale a primeira de cada nome.
  const ultimasPessoa = {}; // @decisao 04/12 Thomas (N7): primeiro vale a última gravação DAQUELA pessoa; sem histórico dela, a do grupo. Forma: { pessoaId: { titulo: gravação } }.
  const horas = {}; // @decisao 04/12 Thomas (N8): horários que a família mais grava (linha "Mais usados" do seletor).
  const propriasN = {}; // @decisao 04/12 Thomas (N3): tarefas com nome próprio (fora da lista fixa e de Chegada), com quantas vezes foram criadas. 04/12 (Thomas, prévia aprovada): separado POR PESSOA (responsavel_id); 'Suas tarefas' começa vazia e enche só com o que cada pessoa usa.
  const fixos = new Set(SUGESTOES.map((x) => x.nome));
  const catPorNome = Object.fromEntries(SUGESTOES.map((x) => [x.nome, x.cat]));
  const catConta = {};
  for (const x of ja || []) {
    usos[x.titulo] = (usos[x.titulo] || 0) + 1;
    const g = { tipo: x.tipo, recorrencia: x.recorrencia, dias_semana: x.dias_semana || [], hora: hhmm(x.hora_inicio) || '', categoria_id: x.categoria_id || '' };
    if (!(x.titulo in ultimas)) ultimas[x.titulo] = g;
    if (x.responsavel_id) { const m = (ultimasPessoa[x.responsavel_id] ||= {}); if (!(x.titulo in m)) m[x.titulo] = g; }
    if (g.hora && !x.especial) horas[g.hora] = (horas[g.hora] || 0) + 1;
    if (x.responsavel_id && !x.especial && !fixos.has(x.titulo)) { const mapa = (propriasN[x.responsavel_id] ||= {}); const o = (mapa[x.titulo] ||= { n: 0, pontual: x.tipo === 'pontual' }); o.n += 1; }
    if (catPorNome[x.titulo]) catConta[catPorNome[x.titulo]] = (catConta[catPorNome[x.titulo]] || 0) + 1;
  }
  // Nome próprio de uma vez só (consulta, aniversário) não vira sugestão: precisa ter se repetido ou ser recorrente.
  const propriasPessoa = Object.fromEntries(Object.entries(propriasN).map(([pid, mapa]) => [pid, Object.entries(mapa).filter(([, o]) => o.n >= 2 || !o.pontual).sort((a, b) => b[1].n - a[1].n).slice(0, 20).map(([nome]) => nome)]));
  const maisUsados = Object.entries(horas).filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([h]) => h).sort();
  const catMais = Object.entries(catConta).sort((a, b) => b[1] - a[1])[0]?.[0] || '';
  const filhos = membros.filter((m) => m.papel === 'filho' && m.ativo);
  // @regra Responsável com a chave "Cria tarefa para si" desligada não aparece como "Eu mesmo".
  const euMembro = membros.find((m) => m.id === eu.id) || eu;
  const pessoas0 = gestor ? (podeCriarParaSi(euMembro) ? [eu, ...filhos] : filhos) : filhos;
  // N6: faixa de idade de cada pessoa (c, a, j) para as Sugestões abrirem na idade de quem recebe. Sem idade cadastrada, abre em Todas.
  const faixa = (m) => { const i = idadeDe(membros.find((x) => x.id === m.id) || m); return i == null ? '' : i <= 12 ? 'c' : i <= 17 ? 'a' : 'j'; };
  const pessoas = pessoas0.map((p) => ({ ...p, faixa: faixa(p) }));
  const voltar = lerVolta(sp);
  // @decisao 30/11 Thomas: quem não é Responsável e tem "Lança o tempo combinado" ligado ganha a aba Tela na Nova tarefa (cai em "Meu tempo combinado", sem faixa de nomes).
  // Sem a chave de criar tarefa para si, só a Tela faz sentido: abre direto. Sem permissão de lançar, o formulário é só de tarefa, sem seletor.
  const criaTarefa = gestor || !!chavesIniciais(eu.funcao || 'filho', eu.permissoes).criar_tarefa_si;
  const telaHref = !gestor && telaVisivel(eu) ? '/tela?de=nova' : undefined;
  if (telaHref && !criaTarefa) redirect(telaHref);
  return (
    <main className="estreito">
      <Voltar href={hrefVolta(voltar)} titulo="Nova tarefa" />
      <TarefaForm paraId={gestor ? pessoas.find((p) => p.id === sp?.m)?.id : undefined} euId={eu.id} filhos={pessoas} categorias={categorias || []} usos={usos} ultimas={ultimas} ultimasPessoa={ultimasPessoa} propriasPessoa={propriasPessoa} maisUsados={maisUsados} catMais={catMais} gestor={gestor} hoje={/^\d{4}-\d{2}-\d{2}$/.test(sp?.d || '') ? sp.d : hojeISO()} voltar={voltar} telaHref={telaHref} tipoInicial={sp?.tipo === 'chegada' ? 'chegada' : undefined} />
    </main>
  );
}
