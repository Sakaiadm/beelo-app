// @arquivo  atencao.js: monta os dados do cartão "Precisa da sua atenção" do Painel (prioritárias, atrasadas e concluídas por pessoa).
// @tipo     regra
// @usa      lib/util (addDias, dataCurta), ocorrências já lidas do banco (ra_ocorrencias + ra_tarefas)
// @usado-por app/(app)/painel/page.js, components/AtencaoPessoas.js (recebe o resultado pronto)
// @cuidado  só devolve texto e números simples (nada de função), porque o resultado passa do servidor para um componente de cliente.
import { addDias, dataCurta } from '@/lib/util';

const SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const diaSem = (iso) => SEMANA[new Date(`${iso}T12:00:00`).getDay()];
// "19:00:00" vira "19h"; "19:42" vira "19h42".
const horaCurta = (hhmm) => { if (!hhmm) return ''; const [h, m] = hhmm.split(':'); return m === '00' ? `${Number(h)}h` : `${Number(h)}h${m}`; };
// Hora de São Paulo de um instante (para "Marcada": quando a pessoa concluiu).
const horaSP = (ts) => (ts ? new Date(ts).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'America/Sao_Paulo' }) : '');

// "Ver o dia do Pedro" / "da Ana"; sem o sexo escolhido, "de".
const artigo = (m) => (m?.sexo === 'f' ? 'da' : m?.sexo === 'm' ? 'do' : 'de');

// ═══ SEÇÃO: Montagem ═══════════════════════════════════
// @regra 01/12 (Thomas aprovou a prévia):
//  - Prioritária: ainda não feita, de hoje ou de amanhã. Fica no topo, sem faixa, com o nome da pessoa na linha.
//  - Atrasada: últimos 7 dias; a mesma tarefa atrasada em vários dias vira uma linha só.
//  - Concluída: feita nos últimos 2 dias e ainda não conferida (com ou sem foto). Tarefa da própria pessoa que olha não entra (não dá para conferir a si mesmo).
//  - "Chegada" nunca entra: não tem atraso nem conferência.
export function montarAtencao({ lista, hoje, eu, pessoas, nome, gestor, podeConferir, fotos = {} }) {
  const porId = Object.fromEntries(pessoas.map((p) => [p.id, p]));
  const comum = (o, m) => ({
    oc: o.id,
    titulo: o.tarefa?.titulo || 'Tarefa',
    // Categoria (nome e cor) para o quadradinho com ícone da linha; vazio quando a tarefa não tem categoria.
    cat: o.tarefa?.categoria ? { nome: o.tarefa.categoria.nome, cor: o.tarefa.categoria.cor } : null,
    pessoaId: o.membro_id,
    pessoa: nome[o.membro_id] || '',
    art: artigo(m),
    dia: `${diaSem(o.data)}, ${dataCurta(o.data)}`,
    definido: o.hora_inicio ? o.hora_inicio.slice(0, 5) : '',
    criadoPor: nome[o.tarefa?.criada_por] || '',
    detalhes: o.tarefa?.descricao || '', // T12: o Painel também mostra o que foi escrito em "Detalhes"
    href: `/hoje?m=${o.membro_id}&d=${o.data}#t-${o.id}`,
    prio: !!o.tarefa?.prioritaria,
    foto: !!o.foto_path,
    fotoUrl: fotos[o.foto_path] || '',
    podeLembrar: gestor && o.membro_id !== eu.id,
  });
  const rotuloDia = (iso) => (iso === hoje ? 'Hoje' : iso === addDias(hoje, 1) ? 'Amanhã' : `${diaSem(iso)} ${dataCurta(iso)}`);
  const ok = (x) => x.o.tarefa?.especial !== 'chegada';

  const prioritarias = lista
    .filter((x) => ok(x) && x.o.tarefa?.prioritaria && x.st === 'pendente' && x.o.data >= hoje && x.o.data <= addDias(hoje, 1) && x.o.membro_id !== eu.id)
    .map(({ o }) => ({ ...comum(o, porId[o.membro_id]), a2: `${nome[o.membro_id]} · ${rotuloDia(o.data)}${o.hora_inicio ? ` · ${horaCurta(o.hora_inicio)}` : ''}`, lembrado: o.lembrado_em || null }));

  const grupos = [];
  lista.filter((x) => ok(x) && x.o.data <= hoje && x.o.data >= addDias(hoje, -7) && x.st === 'atrasada').forEach(({ o }) => {
    const g = grupos.find((x) => x.o.membro_id === o.membro_id && x.o.tarefa_id === o.tarefa_id);
    if (g) { g.datas.push(o.data); if (o.data > g.o.data) g.o = o; g.lembrado = [g.lembrado, o.lembrado_em].filter(Boolean).sort().pop(); }
    else grupos.push({ o, datas: [o.data], lembrado: o.lembrado_em || null });
  });
  const atrasadas = grupos.map(({ o, datas, lembrado }) => {
    const hora = o.hora_inicio ? ` · ${horaCurta(o.hora_inicio)}` : '';
    return {
      ...comum(o, porId[o.membro_id]),
      a2: datas.length > 1 ? `${datas.length} dias atrasada` : `${rotuloDia(o.data)}${hora}`,
      justificativa: o.justificativa || '',
      // Só dá para aceitar ou negar quando a justificativa está esperando resposta e quem olha é Pai ou Mãe.
      podeAvaliar: gestor && o.justificativa_status === 'pendente' && datas.length === 1,
      lembrado,
    };
  });

  const concluidas = lista
    .filter((x) => ok(x) && x.st.startsWith('cumprida') && !x.o.conferido && x.o.data >= addDias(hoje, -2) && x.o.data <= hoje && x.o.membro_id !== eu.id)
    .map(({ o }) => ({
      ...comum(o, porId[o.membro_id]),
      a2: `${rotuloDia(o.data)} · ${horaCurta(horaSP(o.concluida_em)) || ''}`.replace(/ · $/, ''),
      marcada: horaSP(o.concluida_em),
      podeConferir,
    }));

  const quem = pessoas
    .map((p) => ({
      id: p.id, nome: p.nome, art: artigo(p),
      atrasadas: atrasadas.filter((r) => r.pessoaId === p.id),
      concluidas: concluidas.filter((r) => r.pessoaId === p.id),
    }))
    .filter((p) => p.atrasadas.length || p.concluidas.length);
  return { prioritarias, pessoas: quem, total: prioritarias.length + atrasadas.length + concluidas.length };
}
