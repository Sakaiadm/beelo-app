// @arquivo  page.js: criar tarefa (com sugestões prontas).
// @tipo     tela
// @usa      banco ra_categorias, lib/sessao, lib/util, components/TarefaForm, components/Voltar, lib/volta
// @usado-por Next.js (rota /tarefas/nova)
import { redirect } from 'next/navigation';
import { exigirMembro } from '@/lib/sessao';
import { hojeISO, hhmm } from '@/lib/util';
import TarefaForm from '@/components/TarefaForm';
import Voltar from '@/components/Voltar';
import { lerVolta, hrefVolta } from '@/lib/volta';
import { podeCriarParaSi, telaVisivel, chavesIniciais } from '@/lib/papeis';

export default async function Nova({ searchParams }) {
  const sp = await searchParams;
  const { supabase, membros, gestor, eu } = await exigirMembro();
  const { data: categorias } = await supabase.from('ra_categorias').select('*').order('ordem');
  // @decisao 01/12 Thomas: as sugestões mais usadas pela família sobem sozinhas na lista (sem botão nem marca). Conta tarefas com o mesmo nome (RLS já limita ao grupo).
  const { data: ja } = await supabase.from('ra_tarefas').select('titulo, hora_inicio, tipo, recorrencia, dias_semana').order('criado_em', { ascending: false }).limit(1500);
  const usos = {};
  const ultimas = {}; // @decisao 01/12 Thomas: a sugestão vem com a ÚLTIMA gravação do grupo (horário, frequência e dias). A lista vem da mais nova para a mais antiga: vale a primeira de cada nome.
  for (const x of ja || []) {
    usos[x.titulo] = (usos[x.titulo] || 0) + 1;
    if (!(x.titulo in ultimas)) ultimas[x.titulo] = { tipo: x.tipo, recorrencia: x.recorrencia, dias_semana: x.dias_semana || [], hora: hhmm(x.hora_inicio) || '' };
  }
  const filhos = membros.filter((m) => m.papel === 'filho' && m.ativo);
  // @regra Responsável com a chave "Cria tarefa para si" desligada não aparece como "Eu mesmo".
  const euMembro = membros.find((m) => m.id === eu.id) || eu;
  const pessoas = gestor ? (podeCriarParaSi(euMembro) ? [eu, ...filhos] : filhos) : filhos;
  const voltar = lerVolta(sp);
  // @decisao 30/11 Thomas: quem não é Responsável e tem "Lança o tempo combinado" ligado ganha a aba Tela na Nova tarefa (cai em "Meu tempo combinado", sem faixa de nomes).
  // Sem a chave de criar tarefa para si, só a Tela faz sentido: abre direto. Sem permissão de lançar, o formulário é só de tarefa, sem seletor.
  const criaTarefa = gestor || !!chavesIniciais(eu.funcao || 'filho', eu.permissoes).criar_tarefa_si;
  const telaHref = !gestor && telaVisivel(eu) ? '/tela?de=nova' : undefined;
  if (telaHref && !criaTarefa) redirect(telaHref);
  return (
    <main className="estreito">
      <Voltar href={hrefVolta(voltar)} titulo="Nova tarefa" />
      <TarefaForm paraId={gestor ? pessoas.find((p) => p.id === sp?.m)?.id : undefined} euId={eu.id} filhos={pessoas} categorias={categorias || []} usos={usos} ultimas={ultimas} gestor={gestor} hoje={/^\d{4}-\d{2}-\d{2}$/.test(sp?.d || '') ? sp.d : hojeISO()} voltar={voltar} telaHref={telaHref} tipoInicial={sp?.tipo === 'chegada' ? 'chegada' : undefined} />
    </main>
  );
}
