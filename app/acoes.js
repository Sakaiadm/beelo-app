'use server';
// @arquivo  acoes.js: todas as ações que GRAVAM (tarefas, pessoas, tempo de tela, família, avisos, perfil). Cada uma valida o formulário e chama uma função rpc do banco.
// @tipo     acao
// @usa      banco ra_* (ver docs/02-banco.md), as funções rpc ra_*, lib/sessao, lib/util, lib/papeis, lib/convite, lib/membros, lib/rede
// @cuidado  depois de qualquer alteração chame revalidar() (limpa o cache de lib/sessao.js e refaz as telas); o helper rpc() abaixo já faz isso. Erros passam por traduzirErro() (lib/rede.js).
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { supabaseServer } from '@/lib/supabase/server';
import { parseMin, hojeISO, addDias, agoraHHMM, TEMPO_MAX_MIN, MSG_TEMPO_MAX } from '@/lib/util';
import { validarEmail } from '@/lib/email';
import { ehAcompanhado, lancaCombinado, funcaoDe, nomeFuncao, temModoCrianca, parentescoValido, podeCriarParaSi } from '@/lib/papeis';
import { emailConfigurado, enviarEmailConvite } from '@/lib/convite';
import { esquecerSessoes, manterSessao } from '@/lib/sessao';
import { traduzirErro } from '@/lib/rede';
import { emailsDoGrupo } from '@/lib/membros';
import { VERSAO_TERMOS } from '@/lib/contato';
import { jeitoValido, jeitoPorIdade, anoAgora } from '@/lib/jeito';

// Depois de qualquer alteração: limpa o que estava guardado e manda as telas buscarem de novo.
function revalidar() { esquecerSessoes(); revalidatePath('/', 'layout'); }
// Ações que só mudam o estado de uma ocorrência que JÁ existe (marcar a caixinha, desfazer, conferir...).
// Elas não mudam pessoas, grupo, permissões nem tarefas, então a tela seguinte não precisa perguntar tudo isso
// de novo ao banco: são 2 idas a menos a cada caixinha marcada. As tarefas do dia são sempre lidas de novo.
// @cuidado só entra aqui função que não cria nem altera tarefa, pessoa, grupo ou ocorrência nova. O número do sino
// de quem recebe o aviso continua atualizando em até 30 s, como já era (lib/sessao.js).
const SO_OCORRENCIA = new Set(['ra_concluir2', 'ra_desfazer', 'ra_cheguei', 'ra_conferir', 'ra_justificar', 'ra_avaliar_justificativa', 'ra_lembrar_tarefa']);

const txt = (fd, k, max = 500) => { const v = fd.get(k); return v == null ? null : String(v).trim().slice(0, max) || null; };
// Compara nomes sem diferença de maiúsculas, acentos e espaços (para avisar de nome repetido).
const mesmoNome = (a, b) => { const n = (x) => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toLowerCase(); return n(a) === n(b); };
async function nomeRepetido(supabase, tabela, familia, nome, exceto) {
  const { data } = await supabase.from(tabela).select('id, nome').eq('familia_id', familia);
  return (data || []).some((x) => x.id !== exceto && mesmoNome(x.nome, nome));
}
const uuid = (v) => (/^[0-9a-f-]{36}$/i.test(String(v || '')) ? String(v) : null);
const data = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? String(v) : null);
const hora = (v) => (/^\d{2}:\d{2}$/.test(String(v || '')) ? String(v) : null);
const caminhoFoto = (v) => (/^[0-9a-f-]{36}\/[0-9a-f-]{36}\/[0-9a-zA-Z_.-]{1,80}$/.test(String(v || '')) ? String(v) : null);

async function rpc(nome, args) {
  const supabase = await supabaseServer();
  const { error } = await supabase.rpc(nome, args);
  if (error) return traduzirErro(error);
  // Ação leve (lista SO_OCORRENCIA): refaz a tela sem jogar fora o que o servidor leu há pouco sobre a pessoa e o grupo.
  if (SO_OCORRENCIA.has(nome)) { await manterSessao(); revalidatePath('/', 'layout'); } else revalidar();
  return { ok: true };
}

// ═══ SEÇÃO: Relatos dos testadores (problema ou sugestão) ═══
// @rpc ra_relatar (SQL 0033): grava o relato e avisa o administrador geral (sino e push).
export async function enviarRelato(_, fd) {
  const tipo = fd.get('tipo') === 'sugestao' ? 'sugestao' : 'problema';
  const texto = txt(fd, 'texto', 2000);
  if (!texto || texto.length < 5) return { erro: 'Conte um pouco mais, em pelo menos uma frase.' };
  return rpc('ra_relatar', { p_tipo: tipo, p_texto: texto, p_foto: caminhoFoto(fd.get('foto')), p_tela: txt(fd, 'tela', 200), p_papel: txt(fd, 'papel', 60), p_aparelho: txt(fd, 'aparelho', 200) });
}

// ═══ SEÇÃO: Tarefas do dia: concluir, desfazer, justificar, adiar, conferir ═══

// ===== Filho =====
export async function concluir(_, fd) {
  const foto = caminhoFoto(fd.get('foto'));
  const em = foto && !Number.isNaN(Date.parse(fd.get('foto_em'))) ? new Date(fd.get('foto_em')).toISOString() : null;
  return rpc('ra_concluir2', { p_oc: uuid(fd.get('oc')), p_foto: foto, p_foto_em: em });
}
// Trocar a foto de uma tarefa já concluída (migração 0029): a foto antiga é apagada do armazenamento.
export async function trocarFoto(_, fd) {
  const foto = caminhoFoto(fd.get('foto'));
  if (!foto) return { erro: 'Tire ou escolha a foto nova' };
  const em = !Number.isNaN(Date.parse(fd.get('foto_em'))) ? new Date(fd.get('foto_em')).toISOString() : null;
  const supabase = await supabaseServer();
  const { data, error } = await supabase.rpc('ra_trocar_foto', { p_oc: uuid(fd.get('oc')), p_foto: foto, p_foto_em: em });
  if (error) return traduzirErro(error);
  if (data) await supabase.storage.from('rotina-fotos').remove([data]); // se falhar, só sobra uma foto sem uso
  revalidar();
  return { ok: true };
}
// Aviso de chegada: um toque marca como feita, grava a hora e avisa os responsáveis (migração 0027). Sem localização.
export async function cheguei(_, fd) { return rpc('ra_cheguei', { p_oc: uuid(fd.get('oc')) }); }
export async function desfazer(_, fd) { return rpc('ra_desfazer', { p_oc: uuid(fd.get('oc')) }); }
export async function justificar(_, fd) { return rpc('ra_justificar', { p_oc: uuid(fd.get('oc')), p_texto: txt(fd, 'texto') }); }
export async function pedirAdiamento(_, fd) {
  const d = data(fd.get('data'));
  if (!d) return { erro: 'Escolha a nova data' };
  return rpc('ra_pedir_adiamento', { p_oc: uuid(fd.get('oc')), p_data: d, p_hora: hora(fd.get('hora')), p_motivo: txt(fd, 'motivo') });
}
// U54: adiar 1 dia sem pedir (uma vez por semana, nas tarefas em que os pais ativaram).
export async function adiarLivre(_, fd) { return rpc('ra_adiar_livre', { p_oc: uuid(fd.get('oc')) }); }
export async function definirHorario(_, fd) {
  return rpc('ra_definir_horario', { p_oc: uuid(fd.get('oc')), p_inicio: hora(fd.get('inicio')), p_fim: hora(fd.get('fim')) });
}

// ===== Pais =====
export async function responderAdiamento(_, fd) {
  return rpc('ra_responder_adiamento', { p_id: uuid(fd.get('id')), p_aprovar: fd.get('aprovar') === '1', p_resposta: txt(fd, 'resposta') });
}
// U35: lembrete no celular da pessoa, a partir de uma tarefa atrasada no Painel.
export async function lembrarTarefa(_, fd) {
  const r = await rpc('ra_lembrar_tarefa', { p_oc: uuid(fd.get('oc')) });
  return r?.ok ? { ok: true, msg: 'Lembrete enviado.' } : r;
}
// U52 e U53: resumo do dia (hora ou vazio) e conferir sozinho, em Meu perfil.
export async function salvarResumo(_, fd) { const h = String(fd.get('hora') || ''); return rpc('ra_meu_resumo', { p_hora: /^\d{2}:\d{2}$/.test(h) ? h : '' }); }
export async function salvarConferirAuto(_, fd) { return rpc('ra_conferir_auto', { p_ligar: fd.get('ligar') === '1' }); }
export async function avaliarJustificativa(_, fd) { return rpc('ra_avaliar_justificativa', { p_oc: uuid(fd.get('oc')), p_aceitar: fd.get('aceitar') === '1' }); }
export async function conferir(_, fd) {
  const v = fd.get('valor'); if (!['conferido', 'refazer'].includes(v)) return { erro: 'Valor inválido' };
  return rpc('ra_conferir', { p_oc: uuid(fd.get('oc')), p_valor: v });
}
// "Conferir todas" de uma pessoa pelo Painel (Raio-X U34): marca como conferidas, uma a uma.
export async function conferirTodas(_, fd) {
  const ocs = fd.getAll('oc').map(uuid).filter(Boolean).slice(0, 60);
  for (const oc of ocs) { const r = await rpc('ra_conferir', { p_oc: oc, p_valor: 'conferido' }); if (r?.erro) return r; }
  return { ok: true, msg: ocs.length === 1 ? 'Tarefa conferida.' : `${ocs.length} tarefas conferidas.` };
}

// Enquanto o banco ainda não recebeu a 0009 (prioritária e modo criança), salva sem esses campos em vez de dar erro.
const NOVAS = ['prioritaria', 'lembrete_min', 'modo_crianca', 'adiar_livre', 'jeito', 'jeito_livre'];
const semColuna = (e) => !!e && NOVAS.some((c) => String(e.message || '').includes(c));
const semNovas = (reg) => Object.fromEntries(Object.entries(reg).filter(([k]) => !NOVAS.includes(k)));

// Depois de salvar ou excluir, volta para o dia que estava aberto na Agenda.
// Depois de salvar, volta para onde a pessoa estava (Raio-X U22): Hoje, Painel ou Agenda. Só caminhos do próprio app.
const VOLTAS = /^\/(hoje|painel|agenda)(\?[\w=&%.-]*)?$/;
const voltarAgenda = (fd) => {
  const v = String(fd.get('voltar') || '');
  if (VOLTAS.test(v)) return v;
  return /^\d{4}-\d{2}-\d{2}$/.test(v) ? `/agenda?d=${v}` : '/agenda';
};

// ═══ SEÇÃO: Cadastro de tarefas: salvar e excluir ═══════════════════════

export async function salvarTarefa(_, fd) {
  const supabase = await supabaseServer();
  const { data: eu } = await supabase.rpc('ra_eu');
  if (!eu?.id) return { erro: 'Sem acesso' };
  const tipo = fd.get('tipo') === 'recorrente' ? 'recorrente' : 'pontual';
  const recorrencia = tipo === 'recorrente' ? (['diaria', 'dias_semana', 'semanal', 'mensal'].includes(fd.get('recorrencia')) ? fd.get('recorrencia') : 'diaria') : null;
  const dias = fd.getAll('dias').map(Number).filter((n) => n >= 0 && n <= 6);
  const comHorario = fd.get('com_horario') === '1';
  const reg = {
    titulo: txt(fd, 'titulo', 100), descricao: txt(fd, 'descricao', 1000), categoria_id: uuid(fd.get('categoria')),
    responsavel_id: eu.papel === 'gestor' ? uuid(fd.get('responsavel')) : eu.id,
    tipo, recorrencia, dias_semana: recorrencia === 'dias_semana' ? dias : [],
    data_inicio: data(fd.get('data_inicio')) || hojeISO(), data_fim: tipo === 'recorrente' ? data(fd.get('data_fim')) : null,
    hora_inicio: comHorario ? hora(fd.get('hora_inicio')) : null, hora_fim: comHorario ? hora(fd.get('hora_fim')) : null,
    exige_foto: fd.get('exige_foto') === '1',
    permite_adiar: eu.papel === 'gestor' ? fd.get('permite_adiar') === '1' : true,
    exige_justificativa: eu.papel === 'gestor' ? fd.get('exige_justificativa') === '1' : false,
    prioritaria: fd.get('prioritaria') === '1',
  };
  // @regra chegada: só Pai e Mãe criam. Lembrar a pessoa (padrão ligado) e avisar os pais (padrão desligado) são por tarefa.
  if (eu.papel === 'gestor' && fd.get('chegada') === '1') {
    reg.especial = 'chegada'; reg.chegada_lembrar = fd.get('chegada_lembrar') === '1'; reg.chegada_avisar_pais = fd.get('chegada_avisar_pais') === '1';
    reg.prioritaria = false; reg.exige_foto = false; reg.exige_justificativa = false; reg.permite_adiar = false;
  } else if (eu.papel === 'gestor' && fd.get('era_chegada') === '1') {
    reg.especial = null; reg.chegada_lembrar = true; reg.chegada_avisar_pais = false;
  }
  // U54: adiar 1 dia sem pedir, uma vez por semana (só com "Pode adiar" ligado).
  reg.adiar_livre = eu.papel === 'gestor' && reg.permite_adiar && fd.get('adiar_livre') === '1';
  // Lembrete (D5): 0 = na hora; 15, 30 ou 60 = minutos antes. Vazio ("Nenhum") não guarda nada.
  const lembrete = fd.get('lembrete_min');
  reg.lembrete_min = reg.hora_inicio && lembrete !== null && lembrete !== '' && [0, 15, 30, 60].includes(Number(lembrete)) ? Number(lembrete) : null;
  if (fd.get('id') && eu.papel === 'gestor' && reg.responsavel_id === eu.id) { reg.permite_adiar = false; reg.adiar_livre = false; reg.exige_justificativa = false; }
  // @regra Responsável com "Cria tarefa para si" desligada não cria tarefa nova para si mesmo.
  if (eu.papel === 'gestor' && !fd.get('id') && fd.getAll('responsavel').includes(eu.id)) {
    const { data: meu } = await supabase.from('ra_membros').select('papel, permissoes').eq('id', eu.id).maybeSingle();
    if (!podeCriarParaSi(meu)) return { erro: 'A chave "Cria tarefa para si" está desligada no seu cadastro.' };
  }
  if (!reg.titulo) return { erro: 'Dê um nome para a tarefa' };
  if (!reg.responsavel_id) return { erro: 'Escolha para quem é a tarefa' };
  if (recorrencia === 'dias_semana' && dias.length === 0) return { erro: 'Escolha pelo menos um dia da semana' };
  if (reg.hora_inicio && reg.hora_fim && reg.hora_fim <= reg.hora_inicio) return { erro: 'O fim deve ser depois do início' };
  const id = uuid(fd.get('id'));
  // Tarefa nova que se repete, criada hoje depois do horário: começa amanhã, para não nascer atrasada
  // (sem alerta no Painel nem cobrança de justificativa por algo que nem existia na hora).
  const limite = reg.hora_fim || reg.hora_inicio;
  const comecaAmanha = !id && tipo === 'recorrente' && reg.data_inicio === hojeISO() && limite && limite < agoraHHMM();
  if (comecaAmanha) reg.data_inicio = addDias(hojeISO(), 1);
  let error;
  if (id) {
    ({ error } = await supabase.from('ra_tarefas').update(reg).eq('id', id));
    if (semColuna(error)) ({ error } = await supabase.from('ra_tarefas').update(semNovas(reg)).eq('id', id));
    if (!error) {
      // Atualiza ocorrências futuras ainda pendentes com o novo horário.
      // @cuidado Acompanhado não tem permissão direta em ra_ocorrencias: usa a função do SQL 0040 (antes o horário novo não chegava nas ocorrências).
      const { error: eOc } = await supabase.rpc('ra_ajustar_ocorrencias_tarefa', { p_id: id, p_inicio: reg.hora_inicio, p_fim: reg.hora_fim, p_membro: reg.responsavel_id });
      if (eOc) {
        await supabase.from('ra_ocorrencias').update({ hora_inicio: reg.hora_inicio, hora_fim: reg.hora_fim, membro_id: reg.responsavel_id })
          .eq('tarefa_id', id).eq('status', 'pendente').gte('data', hojeISO());
      }
    }
  } else {
    // "Para quem" com várias pessoas (U21): uma tarefa igual para cada pessoa marcada.
    const quem = eu.papel === 'gestor' ? [...new Set(fd.getAll('responsavel').map(uuid).filter(Boolean))] : [eu.id];
    const regs = (quem.length ? quem : [reg.responsavel_id]).map((r) => ({ ...reg, responsavel_id: r, familia_id: eu.familia_id, criada_por: eu.id }));
    regs.forEach((r) => { if (eu.papel === 'gestor' && r.responsavel_id === eu.id) { r.permite_adiar = false; r.adiar_livre = false; r.exige_justificativa = false; } });
    ({ error } = await supabase.from('ra_tarefas').insert(regs));
    if (semColuna(error)) ({ error } = await supabase.from('ra_tarefas').insert(regs.map(semNovas)));
  }
  if (error) return traduzirErro(error);
  // Gera já as ocorrências dos próximos dias, para a tarefa aparecer na hora na Agenda.
  await supabase.rpc('ra_gerar_ocorrencias', { p_de: addDias(hojeISO(), -7), p_ate: addDias(hojeISO(), 54) });
  revalidar();
  redirect(comecaAmanha ? `/agenda?d=${reg.data_inicio}&aviso=amanha` : voltarAgenda(fd));
}

export async function excluirTarefa(_, fd) {
  const supabase = await supabaseServer();
  const id = uuid(fd.get('id'));
  // Mantém histórico: desativa a tarefa e cancela ocorrências futuras pendentes.
  // @cuidado quem cria tarefa para si NÃO pode mexer em ra_ocorrencias (política ra_oc_upd é só do Responsável):
  //          antes a tarefa era desativada mas as ocorrências ficavam, e ela "não saía". A função do SQL 0040 faz tudo com a checagem de dono.
  const { error: eRpc } = await supabase.rpc('ra_excluir_tarefa', { p_id: id });
  if (eRpc && /ra_excluir_tarefa|schema cache|does not exist/i.test(eRpc.message || '')) {
    // SQL 0040 ainda não rodou: caminho antigo (só funciona para Responsável).
    await supabase.from('ra_tarefas').update({ ativa: false }).eq('id', id);
    await supabase.from('ra_ocorrencias').update({ status: 'cancelada' }).eq('tarefa_id', id).eq('status', 'pendente').gte('data', hojeISO());
  } else if (eRpc) {
    return traduzirErro(eRpc);
  }
  revalidar();
  redirect(voltarAgenda(fd));
}

// ═══ SEÇÃO: Pessoas e convites: salvar, tempo de tela da pessoa, convite, ativar, excluir ═══

export async function salvarPessoa(_, fd) {
  const supabase = await supabaseServer();
  const { data: eu } = await supabase.rpc('ra_eu');
  if (eu?.papel !== 'gestor') return { erro: 'Só os responsáveis podem fazer isso' };
  const bruto = txt(fd, 'email', 120);
  const v = bruto ? validarEmail(bruto) : { ok: true, email: null };
  if (!v.ok) return { erro: v.msg || 'E-mail inválido' };
  // "Adicionar pessoa" com o e-mail de alguém que já está neste grupo: não cria outra pessoa,
  // só manda o convite (ou o e-mail de acesso) para quem já está cadastrado.
  if (!fd.get('id') && v.email) {
    const ja = await pessoaDoGrupo(supabase, eu.familia_id, v.email);
    if (ja) return convidarExistente(supabase, eu, ja);
  }
  const f = funcaoDe(fd.get('funcao'));
  if (!f) return { erro: 'Escolha o papel da pessoa' };
  const permissoes = {};
  f.chaves.forEach(([k]) => { permissoes[k] = fd.get(`perm_${k}`) === '1'; });
  const reg = {
    nome: txt(fd, 'nome', 60), email: v.email || null, papel: f.papel, funcao: f.id, permissoes,
    parentesco: parentescoValido(fd.get('parentesco')) ? fd.get('parentesco') : null,
    ativo: fd.get('ativo') === '1',
    modo_crianca: temModoCrianca(f.id) && fd.get('modo_crianca') === '1',
    cor: /^#[0-9a-f]{6}$/i.test(fd.get('cor') || '') ? fd.get('cor') : '#1a6fe0',
  };
  // Tempo de tela no cadastro (30/11): só muda quando o formulário mandou o campo.
  const telaPedida = fd.has('tela_ativo') ? fd.get('tela_ativo') === '1' : null;
  if (telaPedida !== null) reg.tela_ativo = telaPedida;
  // Jeito de ver o beelo (SQL 0022): só no modo criança. O jeito vai só quando Pai ou Mãe mexeram na lista.
  if (reg.modo_crianca) {
    reg.jeito_livre = fd.get('jeito_livre') === '1';
    if (jeitoValido(fd.get('jeito'))) reg.jeito = fd.get('jeito');
  }
  if (!reg.nome) return { erro: 'Informe o nome' };
  const id = uuid(fd.get('id'));
  if (await nomeRepetido(supabase, 'ra_membros', eu.familia_id, reg.nome, id)) return { erro: 'Já existe uma pessoa com esse nome neste grupo. Use outro nome, por exemplo com o sobrenome.' };
  if (id && fd.has('avatar')) {
    const a = String(fd.get('avatar') || '');
    if (a && !a.startsWith('preset:') && !a.startsWith(`${eu.familia_id}/${id}/avatar-`)) return { erro: 'Imagem inválida' };
    if (a && !caminhoAvatar(a)) return { erro: 'Imagem inválida' };
    // Modo criança desligado: avatar de criança não vale mais, então fica sem avatar (letra com a cor).
    reg.avatar = a.startsWith('preset:') && !reg.modo_crianca ? null : a || null;
  } else if (id && !reg.modo_crianca) {
    const { data: atual } = await supabase.from('ra_membros').select('avatar').eq('id', id).maybeSingle();
    if (atual?.avatar?.startsWith('preset:')) reg.avatar = null;
  }
  if (id === eu.id && (!reg.ativo || reg.papel !== 'gestor')) return { erro: 'Você não pode tirar o seu próprio acesso de pai/mãe' };
  // Criança ou adolescente: o responsável precisa autorizar o uso dos dados (LGPD art. 14, §1º).
  const menor = temModoCrianca(f.id);
  const { data: atualAut } = id ? await supabase.from('ra_membros').select('autorizado_em, tela_ativo').eq('id', id).maybeSingle() : { data: null };
  const autorizar = menor && fd.get('autorizo') === '1';
  if (menor && !atualAut?.autorizado_em && !autorizar) return { erro: 'Marque a autorização do responsável para continuar.' };
  const gravar = (r) => (id
    ? supabase.from('ra_membros').update(r).eq('id', id).select('id, nome, user_id, funcao, papel').maybeSingle()
    : supabase.from('ra_membros').insert({ ...r, familia_id: eu.familia_id }).select('id, nome, user_id, funcao, papel').maybeSingle());
  let { data: salvo, error } = await gravar(reg);
  if (salvo) salvo = { ...salvo, email: reg.email };
  if (salvo && autorizar && !atualAut?.autorizado_em) {
    const { error: eAut } = await supabase.rpc('ra_autorizar', { p_membro: salvo.id, p_versao: VERSAO_TERMOS });
    if (eAut) return traduzirErro(eAut);
  }
  if (semColuna(error)) ({ data: salvo, error } = await gravar(semNovas(reg)));
  if (error) {
    if (!error.message.includes('duplicate')) return traduzirErro(error);
    // O e-mail é de alguém deste grupo (ex.: cadastrado entre a abertura da tela e o toque no botão).
    const ja = !id && reg.email ? await pessoaDoGrupo(supabase, eu.familia_id, reg.email) : null;
    if (ja) return convidarExistente(supabase, eu, ja);
    return { erro: 'Este e-mail já está cadastrado em outro grupo' };
  }
  // Ligou ou desligou o tempo de tela neste cadastro: cria ou encerra a tarefa "Lançar tempo de tela".
  if (salvo && telaPedida !== null && telaPedida !== (id ? !!atualAut?.tela_ativo : false)) {
    const erroTela = await sincronizarTarefaTela(supabase, eu, salvo.id, telaPedida);
    if (erroTela) { revalidar(); return { erro: 'Pessoa salva, mas ' + erroTela.replace(/^./, (c) => c.toLowerCase()) }; }
  }
  revalidar();
  let aviso = '';
  if (fd.get('enviar') === '1' && salvo) {
    const r = await mandarConvite(supabase, eu, salvo);
    aviso = r.ok ? 'convite:' + salvo.id : 'semconvite:' + r.erro; // U61: a lista mostra "Avisar pelo WhatsApp" para essa pessoa
  }
  if (!id) redirect('/config/pessoas' + (aviso ? `?aviso=${encodeURIComponent(aviso)}` : ''));
  if (aviso.startsWith('semconvite:')) return { erro: 'Pessoa salva, mas ' + aviso.slice(11).replace(/^./, (c) => c.toLowerCase()) };
  return { ok: true, msg: aviso ? 'Salvo e convite enviado.' : undefined };
}

// Aba Tela › "Quem lança tempo de tela": Pai ou Mãe liga ou desliga para cada pessoa e para si (Raio-X S3, S5).
// Ligando, abre a aba dessa pessoa com o previsto sugerido para conferir e salvar (S1, S30).
export async function ligarTela(fd) {
  const supabase = await supabaseServer();
  const { data: eu } = await supabase.rpc('ra_eu');
  if (eu?.papel !== 'gestor') return { erro: 'Só os responsáveis podem fazer isso' };
  const membro = uuid(fd.get('membro'));
  const ligado = fd.get('ligar') === '1';
  const { error } = await supabase.from('ra_membros').update({ tela_ativo: ligado }).eq('id', membro).eq('familia_id', eu.familia_id);
  if (error) return traduzirErro(error);
  const erroTela = await sincronizarTarefaTela(supabase, eu, membro, ligado);
  revalidar();
  if (erroTela) return { erro: erroTela };
  if (ligado) redirect(`/tela?m=${membro}`);
  return { ok: true };
}

// Tarefa "Lançar tempo de tela": existe enquanto o tempo de tela da pessoa está ligado.
// Os dias seguem o previsto (lança no dia seguinte a cada dia com previsto, SQL 0016); o horário e
// "Lançar de" e "Até" ficam no "Lançar tempo previsto" da aba Tela; "Pode adiar" na engrenagem. Desligando, para de ser gerada e o histórico fica.
async function sincronizarTarefaTela(supabase, eu, membroId, ligado) {
  const { data: atual, error: e1 } = await supabase.from('ra_tarefas').select('id').eq('responsavel_id', membroId).eq('especial', 'tela').eq('ativa', true).maybeSingle();
  if (e1) return traduzirErro(e1).erro;
  const hoje = hojeISO();
  if (!ligado) {
    if (atual) {
      await supabase.from('ra_tarefas').update({ ativa: false }).eq('id', atual.id);
      await supabase.from('ra_ocorrencias').update({ status: 'cancelada' }).eq('tarefa_id', atual.id).eq('status', 'pendente').gte('data', hoje);
    }
    return '';
  }
  if (!atual) {
    const { data: velha } = await supabase.from('ra_tarefas').select('hora_inicio, hora_fim').eq('responsavel_id', membroId).eq('especial', 'tela').order('criado_em', { ascending: false }).limit(1).maybeSingle();
    const ini0 = velha?.hora_inicio?.slice(0, 5) || '08:00';
    const { error } = await supabase.from('ra_tarefas').insert({
      familia_id: eu.familia_id, criada_por: eu.id, titulo: 'Lançar tempo de tela', categoria_id: null, responsavel_id: membroId, especial: 'tela',
      tipo: 'recorrente', recorrencia: 'diaria', dias_semana: [],
      // Ligando agora: o primeiro lançamento é amanhã (hoje ainda não há "tempo de ontem" combinado para lançar).
      data_inicio: addDias(hoje, 1), data_fim: null, hora_inicio: ini0, hora_fim: velha?.hora_fim?.slice(0, 5) > ini0 ? velha.hora_fim.slice(0, 5) : maisUmaHoraHHMM(ini0),
      exige_foto: false, permite_adiar: false, exige_justificativa: false,
    });
    if (error) return traduzirErro(error).erro;
  }
  await ajustarDiasTela(supabase, membroId);
  await supabase.rpc('ra_gerar_ocorrencias', { p_de: hoje, p_ate: addDias(hoje, 54) });
  return '';
}

// Dias de lançar = dia seguinte aos dias do previsto (função do SQL 0016; sem ela, fica todo dia).
async function ajustarDiasTela(supabase, membroId) {
  try { await supabase.rpc('ra_tela_ajustar_tarefa', { p_membro: membroId }); } catch { /* SQL 0018 ainda não rodou */ }
}

// Painel › "Lembrar": aviso no celular da pessoa para lançar o tempo de ontem (Raio-X S17, SQL 0016).
export async function lembrarTela(_, fd) {
  const r = await rpc('ra_lembrar_tela', { p_membro: uuid(fd.get('membro')) });
  return r?.erro ? r : { ok: true, msg: 'Lembrete enviado.' };
}

// Pessoa deste grupo que já usa o e-mail informado.
async function pessoaDoGrupo(supabase, familia, email) {
  const achado = (await emailsDoGrupo(supabase)).find((x) => (x.email || '').toLowerCase() === String(email).toLowerCase());
  if (!achado) return null;
  const { data } = await supabase.from('ra_membros').select('id, nome, user_id, funcao, papel').eq('familia_id', familia).eq('id', achado.id).maybeSingle();
  return data ? { ...data, email: achado.email } : null;
}

async function convidarExistente(supabase, eu, ja) {
  const r = await mandarConvite(supabase, eu, ja);
  if (!r.ok) return { erro: `${ja.nome} já está neste grupo, mas ` + r.erro.replace(/^./, (c) => c.toLowerCase()) };
  redirect('/config/pessoas?aviso=' + encodeURIComponent((ja.user_id ? 'acesso:' : 'reconvite:') + ja.nome));
}

// Envia o e-mail do convite e explica em português quando o servidor de e-mail falha.
// - ja: a pessoa já entrou alguma vez (o e-mail só lembra de entrar).
async function enviarConvite({ email, nome, grupo, quem, ja, papel }) {
  if (!email) return { erro: 'Esta pessoa não tem e-mail.' };
  if (!emailConfigurado()) return { erro: 'O e-mail de envio ainda não foi configurado no servidor.' };
  try {
    await enviarEmailConvite({ para: email, nomePessoa: nome, nomeFamilia: grupo || 'do grupo', quemConvida: quem, ja: !!ja, papel });
  } catch (e) {
    console.error('convite: falha ao enviar e-mail', e);
    const m = String(e?.message || e);
    if (/auth|login|credential|535|534/i.test(m)) return { erro: 'O servidor de e-mail recusou o envio (usuário ou senha do e-mail de envio). Confira a configuração do e-mail no servidor.' };
    if (/ECONN|ETIMEDOUT|ENOTFOUND|timeout|socket/i.test(m)) return { erro: 'O servidor de e-mail não respondeu. Tente de novo em alguns minutos.' };
    if (/recipient|address|550|553/i.test(m)) return { erro: 'O e-mail desta pessoa foi recusado. Confira se ele está escrito certo.' };
    return { erro: 'Não foi possível enviar o e-mail agora. Tente de novo em alguns minutos.' };
  }
  return { ok: true };
}

// Manda (ou manda de novo) o e-mail do convite para uma pessoa do meu grupo.
async function mandarConvite(supabase, eu, m) {
  if (!m.email) return { erro: 'Esta pessoa não tem e-mail.' };
  if (!emailConfigurado()) return { erro: 'O e-mail de envio ainda não foi configurado no servidor.' };
  const { data: fam } = await supabase.from('ra_familias').select('nome').eq('id', eu.familia_id).maybeSingle();
  const r = await enviarConvite({ email: m.email, nome: m.nome, grupo: fam?.nome, quem: eu.nome, ja: !!m.user_id, papel: nomeFuncao(m) });
  if (!r.ok) return r;
  if (!m.user_id) await supabase.from('ra_membros').update({ convidado_em: new Date().toISOString() }).eq('id', m.id);
  revalidar();
  return { ok: true };
}

// @regra T17 (testes de 03/12): o administrador geral manda o convite do Responsável de um grupo que não é o dele
// (tela do grupo, botão "Enviar convite"). @rpc ra_admin_membros e ra_admin_familias: só o administrador geral passa por elas.
async function conviteDoAdmin(supabase, eu, familiaId, membroId) {
  const [{ data: pessoas, error }, { data: grupos }] = await Promise.all([supabase.rpc('ra_admin_membros', { p_familia: familiaId }), supabase.rpc('ra_admin_familias')]);
  if (error) return traduzirErro(error);
  const p = (pessoas || []).find((x) => x.id === membroId), g = (grupos || []).find((x) => x.id === familiaId);
  if (!p || !g) return { erro: 'Pessoa não encontrada' };
  const r = await enviarConvite({ email: p.email, nome: p.nome, grupo: g.nome, quem: eu.nome, ja: p.entrou, papel: nomeFuncao(p) });
  return r.ok ? { ok: true, msg: p.entrou ? 'E-mail enviado.' : 'Convite enviado.' } : r;
}

export async function reenviarConvite(_, fd) {
  const supabase = await supabaseServer();
  const { data: eu } = await supabase.rpc('ra_eu');
  if (eu?.papel !== 'gestor') return { erro: 'Só os responsáveis podem fazer isso' };
  const outroGrupo = uuid(fd.get('familia'));
  if (outroGrupo && outroGrupo !== eu.familia_id) return conviteDoAdmin(supabase, eu, outroGrupo, uuid(fd.get('id')));
  const { data: p } = await supabase.from('ra_membros').select('id, nome, user_id, funcao, papel').eq('id', uuid(fd.get('id'))).eq('familia_id', eu.familia_id).maybeSingle();
  if (!p) return { erro: 'Pessoa não encontrada' };
  const m = { ...p, email: (await emailsDoGrupo(supabase)).find((x) => x.id === p.id)?.email || null };
  const r = await mandarConvite(supabase, eu, m);
  return r.ok ? { ok: true, msg: m.user_id ? 'E-mail enviado.' : 'Convite enviado.' } : r;
}

export async function alternarPessoa(fd) {
  const supabase = await supabaseServer();
  const { data: eu } = await supabase.rpc('ra_eu');
  const id = uuid(fd.get('id'));
  if (eu?.papel !== 'gestor' || !id || id === eu.id) return;
  await supabase.from('ra_membros').update({ ativo: fd.get('ativo') === '1' }).eq('id', id);
  revalidar();
}

// Apaga todos os arquivos (fotos e avatares) de uma pasta do grupo, inclusive subpastas.
async function apagarPasta(supabase, prefixo, nivel = 0) {
  for (const bucket of ['rotina-fotos', 'rotina-avatares']) {
    for (let volta = 0; volta < 50; volta++) {
      const { data, error } = await supabase.storage.from(bucket).list(prefixo, { limit: 1000 });
      if (error || !data?.length) break;
      const arquivos = data.filter((x) => x.id).map((x) => `${prefixo}/${x.name}`);
      const pastas = data.filter((x) => !x.id).map((x) => `${prefixo}/${x.name}`);
      if (nivel < 2) for (const p of pastas) await apagarPasta(supabase, p, nivel + 1);
      if (!arquivos.length) break;
      const { error: e2 } = await supabase.storage.from(bucket).remove(arquivos);
      if (e2) { console.error('apagar arquivos', e2.message); break; }
      if (data.length < 1000) break;
    }
  }
}

export async function excluirPessoa(fd) {
  const supabase = await supabaseServer();
  const { data: eu } = await supabase.rpc('ra_eu');
  const id = uuid(fd.get('id'));
  const { error } = await supabase.rpc('ra_excluir_membro', { p_id: id });
  // A pessoa saiu: as fotos e o avatar dela saem também (varredura, item M3).
  if (!error && eu?.familia_id && id) await apagarPasta(supabase, `${eu.familia_id}/${id}`);
  revalidar();
  redirect('/config/pessoas');
}

// ═══ SEÇÃO: Termos e privacidade (LGPD) ═════════════════════════════════

// Aceite dos Termos de uso e da Privacidade (e, para Pai e Mãe, a autorização das crianças do grupo).
export async function aceitarTermos(_, fd) {
  const supabase = await supabaseServer();
  const { data: eu } = await supabase.rpc('ra_eu');
  if (!eu?.id) return { erro: 'Entre de novo para continuar.' };
  const crianca = eu.papel !== 'gestor' && temModoCrianca(eu.funcao);
  const docs = crianca ? ['aviso_crianca'] : ['termos', 'privacidade'];
  if (eu.termos_versao !== VERSAO_TERMOS) {
    if (docs.some((d) => fd.get(d) !== '1')) return { erro: crianca ? 'Marque a caixa para continuar.' : 'Marque as duas caixas para continuar.' };
    const { error } = await supabase.rpc('ra_aceitar', { p_versao: VERSAO_TERMOS, p_docs: docs });
    if (error) return traduzirErro(error);
  }
  if (eu.papel === 'gestor') {
    const ids = fd.getAll('menor').map(uuid).filter(Boolean);
    for (const id of ids) {
      if (fd.get(`autorizo_${id}`) !== '1') return { erro: 'Marque a autorização de cada criança ou adolescente para continuar.' };
      const { error } = await supabase.rpc('ra_autorizar', { p_membro: id, p_versao: VERSAO_TERMOS });
      if (error) return traduzirErro(error);
    }
  }
  revalidar();
  redirect('/');
}

// ═══ SEÇÃO: Grupos/famílias: apagar, editar, trocar responsável ═════════

// Apagar o grupo inteiro (Pai ou Mãe). Primeiro as fotos e avatares, depois os dados.
export async function apagarGrupo(_, fd) {
  const supabase = await supabaseServer();
  const { data: eu } = await supabase.rpc('ra_eu');
  if (eu?.papel !== 'gestor') return { erro: 'Só Pai ou Mãe pode apagar o grupo.' };
  const { data: fam } = await supabase.from('ra_familias').select('nome').eq('id', eu.familia_id).maybeSingle();
  const confirmar = txt(fd, 'confirmar', 80);
  if (!fam || (confirmar || '').toLowerCase() !== fam.nome.trim().toLowerCase()) return { erro: 'Digite o nome do grupo exatamente como aparece.' };
  await apagarPasta(supabase, eu.familia_id);
  const { error } = await supabase.rpc('ra_apagar_familia', { p_confirmar: confirmar });
  if (error) return traduzirErro(error);
  esquecerSessoes();
  await supabase.auth.signOut();
  redirect('/login?apagado=1');
}

export async function editarFamilia(_, fd) {
  const id = uuid(fd.get('id'));
  const nome = txt(fd, 'nome', 60);
  if (!nome) return { erro: 'Informe o nome da família' };
  const mudar = fd.has('avatar');
  const a = mudar ? String(fd.get('avatar') || '') : '';
  if (mudar && a && !(caminhoAvatar(a) && (a.startsWith('preset:') || a.startsWith(`${id}/familia/`)))) return { erro: 'Imagem inválida' };
  const r = await rpc('ra_editar_familia', { p_id: id, p_nome: nome, p_avatar: a || null, p_mudar_avatar: mudar });
  if (r.erro || !fd.has('cor')) return r;
  // Cor do grupo (SQL 0014).
  const cor = String(fd.get('cor') || '');
  if (!/^#[0-9a-f]{6}$/i.test(cor)) return { erro: 'Cor inválida' };
  return rpc('ra_cor_familia', { p_id: id, p_cor: cor });
}

export async function trocarResponsavel(_, fd) {
  const familia = uuid(fd.get('familia'));
  const membro = uuid(fd.get('membro'));
  if (membro) return rpc('ra_definir_responsavel', { p_familia: familia, p_membro: membro, p_nome: null, p_email: null });
  const v = validarEmail(txt(fd, 'email', 120));
  if (!v.ok) return { erro: v.msg || 'Informe o e-mail do novo responsável' };
  if (!txt(fd, 'nome', 60)) return { erro: 'Informe o nome do novo responsável' };
  return rpc('ra_definir_responsavel', { p_familia: familia, p_membro: null, p_nome: txt(fd, 'nome', 60), p_email: v.email });
}


// ===== Tempo de tela =====
// @regra T8 (testes de 03/12, Thomas): passando de 24h num campo, a resposta explica o que fazer (antes o banco recusava e a tela
//        dizia só "Não foi possível salvar agora"). Número sozinho maior que 12 vale como minutos: ver parseMin em lib/util.js.
function lerMinutos(fd, formato, prefixo = '') {
  if (formato === 'total') {
    const t = parseMin(fd.get(prefixo + 'total'));
    if (Number.isNaN(t)) return { erro: 'Tempo inválido. Use por exemplo 2h30, 2:30 ou 90min' };
    if (t > TEMPO_MAX_MIN) return { erro: MSG_TEMPO_MAX };
    return { min_total: t, min_celular: null, min_computador: null };
  }
  const c = parseMin(fd.get(prefixo + 'celular')), p = parseMin(fd.get(prefixo + 'computador'));
  if (Number.isNaN(c) || Number.isNaN(p)) return { erro: 'Tempo inválido. Use por exemplo 2h30, 2:30 ou 90min' };
  if (c > TEMPO_MAX_MIN || p > TEMPO_MAX_MIN) return { erro: MSG_TEMPO_MAX };
  return { min_celular: c, min_computador: p, min_total: null };
}

// ═══ SEÇÃO: Tempo de tela: previsto, lançar o real, pedidos ═════════════

// @regra Pode adiar / Exige justificativa: só valem para outra pessoa e só os responsáveis gravam. Vão junto do "Salvar combinado" (e ainda salvam sozinhas, se vier só elas).
// exigir: sem tarefa de tela ligada dá erro (true) ou segue em silêncio (false, vindo do Salvar combinado).
async function gravarRegrasTela(supabase, eu, membroId, fd, exigir) {
  const { data: t, error } = await supabase.from('ra_tarefas').select('id').eq('responsavel_id', membroId).eq('especial', 'tela').eq('ativa', true).maybeSingle();
  if (error) return traduzirErro(error);
  if (!t) return exigir ? { erro: 'Ligue o tempo de tela desta pessoa primeiro.' } : null;
  const outro = membroId !== eu.id;
  const { error: e2 } = await supabase.from('ra_tarefas').update({ permite_adiar: outro && fd.get('tela_adiar') === '1', exige_justificativa: outro && fd.get('tela_justificativa') === '1' }).eq('id', t.id);
  return e2 ? traduzirErro(e2) : null;
}

export async function salvarPrevisto(_, fd) {
  const supabase = await supabaseServer();
  const { data: eu } = await supabase.rpc('ra_eu');
  const membro = uuid(fd.get('membro'));
  // Pai e Mãe definem para todos; o adulto acompanhado ("Outro usuário") define o próprio (Raio-X S27).
  if (eu?.papel !== 'gestor' && !(lancaCombinado(eu) && membro === eu?.id)) return { erro: 'Só os responsáveis podem fazer isso' };
  // Celular e Computador: o total é a soma; o aparelho em 0h00 não conta (fica vazio no previsto).
  const formato = 'aparelho';
  const m = lerMinutos(fd, formato); if (m.erro) return m;
  if (!m.min_celular) m.min_celular = null;
  if (!m.min_computador) m.min_computador = null;
  if (m.min_celular == null && m.min_computador == null) return { erro: 'Coloque o tempo do celular ou do computador.' };
  const umDia = fd.get('modo') === 'dia';
  const hoje = hojeISO();
  const inicio = data(fd.get('inicio')) || hoje;
  if (inicio < hoje) return { erro: 'Escolha hoje ou um dia depois' };
  let dias, fim = null;
  if (umDia) {
    dias = [new Date(inicio + 'T12:00:00Z').getUTCDay()]; fim = inicio;
  } else {
    dias = [...new Set(fd.getAll('dias').map(Number).filter((n) => n >= 0 && n <= 6))];
    if (!dias.length) return { erro: 'Escolha os dias da semana' };
    fim = data(fd.get('fim'));
    if (fim && fim < inicio) return { erro: 'O fim deve ser depois do início' };
  }
  const { error } = await supabase.from('ra_tela_previsto').insert({
    familia_id: eu.familia_id, membro_id: membro, formato, dias_semana: dias, vigencia_inicio: inicio, vigencia_fim: fim,
    fixado: !umDia && !fim, ...m, criado_por: eu.id,
  });
  if (error) return traduzirErro(error);
  await trocarPrevistosAntigos(supabase, eu, membro, { umDia, dias, inicio, substitui: uuid(fd.get('substitui')) });
  if (!umDia) await ajustarDiasTela(supabase, membro);
  // Os horários vão junto no "Lançar tempo previsto" e só valem para os responsáveis.
  if (eu.papel === 'gestor') { const falha = await gravarHorariosTela(supabase, eu, membro, fd); if (falha) return falha; }
  if (eu.papel === 'gestor' && fd.get('tela_regras') === '1') { const falha = await gravarRegrasTela(supabase, eu, membro, fd, false); if (falha) return falha; }
  revalidar();
  return { ok: true };
}

// O previsto novo substitui o antigo nos mesmos dias (Raio-X S14). O antigo para na véspera
// (ou some, se ainda nem tinha começado); os dias que sobram dele continuam valendo.
// Editando (substitui), o previsto editado sai inteiro. Os dias que já passaram ficam nos relatórios.
async function trocarPrevistosAntigos(supabase, eu, membro, { umDia, dias, inicio, substitui }) {
  const hoje = hojeISO();
  const { data: regras } = await supabase.from('ra_tela_previsto').select('*').eq('membro_id', membro)
    .or(`vigencia_fim.is.null,vigencia_fim.gte.${hoje}`).order('criado_em', { ascending: false });
  const [nova, ...antigas] = regras || [];
  if (!nova) return;
  const vespera = addDias(inicio, -1);
  for (const r of antigas) {
    const soUmDia = r.vigencia_fim != null && r.vigencia_fim === r.vigencia_inicio;
    const editada = r.id === substitui;
    if (umDia) {
      // "Só um dia" novo troca só o "só um dia" antigo da mesma data (ou o que está sendo editado).
      if (editada || (soUmDia && r.vigencia_inicio === inicio)) await supabase.from('ra_tela_previsto').delete().eq('id', r.id);
      continue;
    }
    if (soUmDia && !editada) continue;
    const comuns = r.dias_semana.filter((d) => dias.includes(d));
    if (!editada && !comuns.length) continue;
    if (r.vigencia_fim && r.vigencia_fim < inicio) continue;
    if (r.vigencia_inicio < inicio) await supabase.from('ra_tela_previsto').update({ vigencia_fim: vespera, fixado: false }).eq('id', r.id);
    else await supabase.from('ra_tela_previsto').delete().eq('id', r.id);
    const resto = editada ? [] : r.dias_semana.filter((d) => !dias.includes(d));
    if (resto.length) {
      await supabase.from('ra_tela_previsto').insert({
        familia_id: r.familia_id, membro_id: r.membro_id, formato: r.formato, dias_semana: resto,
        vigencia_inicio: r.vigencia_inicio > inicio ? r.vigencia_inicio : inicio, vigencia_fim: r.vigencia_fim, fixado: r.fixado,
        min_celular: r.min_celular, min_computador: r.min_computador, min_total: r.min_total, origem: r.origem, criado_por: eu.id,
      });
    }
  }
}

// Soma 1 hora a 'HH:MM' (fim padrão do "Lançar de" e "Até"); passando de 23:59 fica 23:59.
const maisUmaHoraHHMM = (h) => { const [a, b] = h.split(':').map(Number); const t = Math.min(a * 60 + b + 60, 1439); return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; };

// Horário da tarefa "Lançar tempo de tela" (hora_inicio = "Lançar de"; hora_fim = "Até"; os dois obrigatórios, Thomas 30/11).
// Vem dentro do "Lançar tempo previsto" (sem SQL: ra_tarefas já tem hora_inicio e hora_fim).
// Vale também para as próximas pendentes. Devolve { erro } ou null.
async function gravarHorariosTela(supabase, eu, membroId, fd) {
  if (!fd.has('tela_hora') && !fd.has('tela_ate')) return null;
  const buscar = () => supabase.from('ra_tarefas').select('id, hora_inicio, hora_fim').eq('responsavel_id', membroId).eq('especial', 'tela').eq('ativa', true).maybeSingle();
  let { data: t, error } = await buscar();
  if (error) return traduzirErro(error);
  // @cuidado 30/11: a tarefa pode não existir (ex.: limpeza de tarefas). Se o tempo de tela da pessoa está ligado, recria na hora.
  if (!t) {
    const { data: m } = await supabase.from('ra_membros').select('tela_ativo').eq('id', membroId).maybeSingle();
    if (!m?.tela_ativo) return { erro: 'Ligue o tempo de tela desta pessoa primeiro.' };
    const falha = await sincronizarTarefaTela(supabase, eu, membroId, true);
    if (falha) return { erro: falha };
    ({ data: t, error } = await buscar());
    if (error) return traduzirErro(error);
    if (!t) return { erro: 'Não consegui criar a tarefa de lançar o tempo de tela.' };
  }
  const patch = {};
  if (fd.has('tela_hora')) { const h = hora(fd.get('tela_hora')); if (!h) return { erro: 'Escolha de que horas pode lançar o tempo de tela' }; patch.hora_inicio = h; }
  if (fd.has('tela_ate')) { const f = hora(fd.get('tela_ate')); if (!f) return { erro: 'Escolha até que horas pode lançar o tempo de tela' }; patch.hora_fim = f; }
  const ini = (patch.hora_inicio ?? t.hora_inicio)?.slice(0, 5), fim = ('hora_fim' in patch ? patch.hora_fim : t.hora_fim)?.slice(0, 5);
  if (ini && fim && fim <= ini) return { erro: 'O horário final deve ser depois do inicial' };
  const { error: e2 } = await supabase.from('ra_tarefas').update(patch).eq('id', t.id);
  if (e2) return traduzirErro(e2);
  await supabase.from('ra_ocorrencias').update(patch).eq('tarefa_id', t.id).eq('status', 'pendente').gte('data', hojeISO());
  return null;
}

// Engrenagem › regras de outra pessoa: "Pode adiar" e "Exige justificativa". Salva sozinho ao mudar (Raio-X S9).
// Ainda aceita o horário (tela_hora/tela_ate) para quem mandar junto.
export async function salvarLancamentoTela(_, fd) {
  const supabase = await supabaseServer();
  const { data: eu } = await supabase.rpc('ra_eu');
  if (eu?.papel !== 'gestor') return { erro: 'Só os responsáveis podem fazer isso' };
  const membroId = uuid(fd.get('membro'));
  const falha = await gravarHorariosTela(supabase, eu, membroId, fd);
  if (falha) return falha;
  if (fd.get('tela_regras') === '1') {
    const falha2 = await gravarRegrasTela(supabase, eu, membroId, fd, true);
    if (falha2) return falha2;
  }
  revalidar();
  return { ok: true };
}

export async function encerrarPrevisto(fd) {
  const supabase = await supabaseServer();
  const ontem = new Date(Date.now() - 86400000 - 3 * 3600000).toISOString().slice(0, 10);
  const { data: r } = await supabase.from('ra_tela_previsto').select('id, membro_id, vigencia_inicio').eq('id', uuid(fd.get('id'))).maybeSingle();
  if (!r) return;
  // Ainda nem começou: some de vez. Já valeu algum dia: para ontem (os relatórios continuam iguais).
  if (r.vigencia_inicio > ontem) await supabase.from('ra_tela_previsto').delete().eq('id', r.id);
  else await supabase.from('ra_tela_previsto').update({ vigencia_fim: ontem }).eq('id', r.id);
  await ajustarDiasTela(supabase, r.membro_id);
  revalidar();
}

export async function salvarTelaReal(_, fd) {
  const supabase = await supabaseServer();
  const { data: eu } = await supabase.rpc('ra_eu');
  const formato = fd.get('formato') === 'total' ? 'total' : 'aparelho';
  const m = lerMinutos(fd, formato); if (m.erro) return m;
  // @regra pode lançar só celular, só computador ou os dois; só não pode deixar os dois vazios (Thomas 27/11).
  if (formato === 'aparelho' && m.min_celular == null && m.min_computador == null) return { erro: 'Preencha o tempo do celular ou do computador. Pelo menos um deles.' };
  if (formato === 'total' && m.min_total == null) return { erro: 'Preencha o tempo total.' };
  if (formato === 'aparelho') m.min_total = (m.min_celular || 0) + (m.min_computador || 0);
  const d = data(fd.get('data')); if (!d) return { erro: 'Data inválida' };
  const membro = eu.papel === 'gestor' ? uuid(fd.get('membro')) : eu.id;
  // @regra 30/11 Thomas (só Acompanhado): 1) só lança de hora_inicio em diante ("Lançar de" e "Até"; depois de hora_fim
  // o lançamento vale, mas fica como atrasado pela hora_fim da tarefa); 2) print/foto feito até 1 hora antes. Tom positivo, sem culpa.
  // @cuidado a hora do print vem do aparelho (EXIF ou data do arquivo); a regra desencoraja, não é à prova de fraude.
  // @regra T10 (testes de 03/12): o banco repete estas regras (gatilho ra_tg_tela_real, SQL 0047) e ainda fecha os dias antigos:
  //        só o dia de ontem e só depois da hora combinada; dia mais antigo só com justificativa esperando resposta.
  //        Mudou aqui, mude lá. A tela confere antes só para responder com a frase certa (components/Tarefa.js avisa antes de preencher).
  if (ehAcompanhado(eu)) {
    const { data: t } = await supabase.from('ra_tarefas').select('hora_inicio').eq('responsavel_id', eu.id).eq('especial', 'tela').eq('ativa', true).maybeSingle();
    const h = t?.hora_inicio?.slice(0, 5);
    if (h) {
      const [a, b] = h.split(':').map(Number), abre = a * 60 + b;
      const [na, nb] = agoraHHMM().split(':').map(Number), hoje = hojeISO(), diaLanc = addDias(d, 1);
      if (diaLanc > hoje || (diaLanc === hoje && na * 60 + nb < abre)) {
        const f = `${String(Math.floor(abre / 60)).padStart(2, '0')}h${String(abre % 60).padStart(2, '0')}`;
        return { erro: `Ainda não é a hora de lançar. Volte a partir das ${f}, combinado?` };
      }
    }
    // @decisao D2 (testes de 03/12, Thomas): para o Acompanhado a foto é obrigatória em cada aparelho lançado
    //          (antes dava para lançar sem foto, e quem tinha a foto recusada por ser antiga salvava sem nenhuma). O banco repete (SQL 0047).
    const semFoto = (campo) => !caminhoFoto(fd.get(campo));
    const falta = formato === 'total' ? (semFoto('foto_celular') && semFoto('foto_computador') ? 'do tempo de tela' : null)
      : m.min_celular != null && semFoto('foto_celular') ? 'do celular'
      : m.min_computador != null && semFoto('foto_computador') ? 'do computador' : null;
    if (falta) return { erro: `Falta a foto ${falta}. Toque na câmera ou na galeria.` };
    for (const campo of ['foto_celular', 'foto_computador']) {
      if (!caminhoFoto(fd.get(campo))) continue;
      const em = new Date(String(fd.get(`${campo}_em`) || ''));
      if (Number.isNaN(em.getTime()) || Date.now() - em.getTime() > 60 * 60e3 || em.getTime() > Date.now() + 15 * 60e3) {
        const hh = Number.isNaN(em.getTime()) ? '' : ` às ${em.toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' }).replace(':', 'h')}`;
        return { erro: `Essa foto foi feita${hh || ' há mais de uma hora'}. Faça uma nova agora, é rapidinho!` };
      }
    }
  }
  const { error } = await supabase.from('ra_tela_real').upsert({
    familia_id: eu.familia_id, membro_id: membro, data: d, ...m,
    foto_celular: caminhoFoto(fd.get('foto_celular')), foto_computador: caminhoFoto(fd.get('foto_computador')), obs: txt(fd, 'obs', 300),
  }, { onConflict: 'membro_id,data' });
  if (error) return traduzirErro(error);
  revalidar();
  return { ok: true };
}

export async function proporTela(_, fd) {
  const formato = fd.get('formato') === 'total' ? 'total' : 'aparelho';
  const m = lerMinutos(fd, formato); if (m.erro) return m;
  const d = data(fd.get('data')); if (!d) return { erro: 'Escolha o dia' };
  return rpc('ra_propor_tela', { p_data: d, p_cel: m.min_celular, p_pc: m.min_computador, p_total: m.min_total, p_motivo: txt(fd, 'motivo') });
}
export async function responderTela(_, fd) { return rpc('ra_responder_tela', { p_id: uuid(fd.get('id')), p_aprovar: fd.get('aprovar') === '1' }); }

// ═══ SEÇÃO: Avisos dentro do app ════════════════════════════════════════

export async function marcarLidas() {
  const supabase = await supabaseServer();
  await supabase.from('ra_notificacoes').update({ lida: true }).eq('lida', false);
  revalidar();
}


// ===== Cadastros =====
const caminhoAvatar = (v) => (/^([0-9a-f-]{36}\/[0-9a-z-]{6,36}\/avatar-\d+\.jpg|preset:k\d{2})$/.test(String(v || '')) ? String(v) : null);


// ═══ SEÇÃO: Meu perfil: dados, jeito de ver, idade, avisos no celular ═══

// ===== Perfil =====
export async function salvarPerfil(_, fd) {
  // Quem é acompanhado escolhe a própria cor em Meu perfil (SQL 0014).
  if (fd.has('cor')) {
    const cor = String(fd.get('cor') || '');
    if (!/^#[0-9a-f]{6}$/i.test(cor)) return { erro: 'Cor inválida' };
    const r = await rpc('ra_minha_cor', { p_cor: cor });
    if (r.erro) return r;
  }
  if (!fd.has('avatar')) return { ok: true };
  const a = String(fd.get('avatar') || '');
  if (a && !caminhoAvatar(a)) return { erro: 'Imagem inválida' };
  const r = await rpc('ra_meu_avatar', { p_caminho: a || null });
  // Avatar de criança: "Avatar salvo."; foto ou imagem: "Foto salva." (texto padrão do formulário).
  return r?.ok && a.startsWith('preset:') ? { ok: true, msg: 'Avatar salvo.' } : r;
}

// Meu perfil: a própria pessoa (no modo criança) escolhe o jeito de ver o beelo.
export async function salvarJeito(_, fd) {
  const j = String(fd.get('jeito') || '');
  if (!jeitoValido(j)) return { erro: 'Escolha um jeito' };
  return rpc('ra_meu_jeito', { p_jeito: j });
}

// Painel: Pai ou Mãe contam a idade (o app guarda só o ano aproximado). Sem jeito escolhido ainda,
// começa pelo da idade: até 9 anos Divertido, de 10 a 12 Calmo, 13 ou mais Como os adultos.
export async function salvarIdade(_, fd) {
  const supabase = await supabaseServer();
  const { data: eu } = await supabase.rpc('ra_eu');
  if (eu?.papel !== 'gestor') return { erro: 'Só os responsáveis podem fazer isso' };
  const id = uuid(fd.get('membro'));
  const idade = Number(fd.get('idade'));
  if (!id || !Number.isInteger(idade) || idade < 3 || idade > 17) return { erro: 'Escolha a idade' };
  const { data: m, error: e1 } = await supabase.from('ra_membros').select('id, jeito').eq('id', id).eq('familia_id', eu.familia_id).maybeSingle();
  if (e1) return traduzirErro(e1);
  if (!m) return { erro: 'Pessoa não encontrada' };
  const reg = { idade_ano: anoAgora() - idade, premios_ate8: idade <= 8 };
  if (!m.jeito) reg.jeito = jeitoPorIdade(idade);
  const { error } = await supabase.from('ra_membros').update(reg).eq('id', id).eq('familia_id', eu.familia_id);
  if (error) return traduzirErro(error);
  revalidar();
  return { ok: true, msg: 'Idade salva.' };
}

export async function salvarAvisos(_, fd) {
  const concluir = fd.get('concluir') === '1';
  return rpc('ra_minhas_notif', { p_prefs: {
    concluida: !concluir ? 'nenhuma' : fd.get('sem_foto') === '1' ? 'todas' : 'com_foto',
    justificativa: fd.get('justificativa') === '1', adiamento: fd.get('adiamento') === '1',
    tela: fd.get('tela') === '1', tarefa_filho: fd.get('tarefa_filho') === '1', chegada: fd.get('chegada') === '1',
  } });
}

// ===== Avisos no celular =====
// Devolve também quem ligou (eu = id da pessoa): o aparelho guarda, para os avisos voltarem sozinhos quando ela entrar de novo (T7).
export async function salvarAparelho(sub, aparelho) {
  const chaves = sub?.keys || {};
  if (!sub?.endpoint || !chaves.p256dh || !chaves.auth) return { erro: 'Aparelho inválido' };
  const supabase = await supabaseServer();
  const { error } = await supabase.rpc('ra_push_inscrever', { p_endpoint: String(sub.endpoint), p_p256dh: String(chaves.p256dh), p_auth: String(chaves.auth), p_aparelho: String(aparelho || '').slice(0, 80) });
  if (error) return traduzirErro(error);
  const { data: eu } = await supabase.rpc('ra_meu_id');
  revalidar();
  return { ok: true, eu: eu || null };
}
// @rpc ra_push_conferir (SQL 0045) · @regra T7: de quem é este aparelho no servidor? estado = meu | outro | livre.
// dono = quem ligou os avisos neste aparelho (guardado no aparelho). Se o cadastro sumiu e quem entrou é o próprio dono, os avisos voltam sozinhos.
// tirar = o cadastro de OUTRA pessoa neste aparelho sai (ela não está mais aqui). Com contas de teste guardadas vem desligado.
// @cuidado não chama revalidar(): roda sozinho ao abrir o app e não pode fazer a tela piscar.
export async function conferirAparelho(sub, aparelho, dono, tirar) {
  const supabase = await supabaseServer();
  const { data: eu } = await supabase.rpc('ra_meu_id');
  if (!eu || !sub?.endpoint) return { estado: null, eu: eu || null };
  const { data, error } = await supabase.rpc('ra_push_conferir', { p_endpoint: String(sub.endpoint), p_tirar: !!tirar });
  // Banco ainda sem o SQL 0045 (função não existe): vale o que o aparelho diz, como era antes. Outra falha: sem resposta agora.
  if (error) return { estado: /PGRST202|could not find the function/i.test(`${error.code || ''} ${error.message || ''}`) ? 'antigo' : null, eu };
  let estado = data;
  const chaves = sub.keys || {};
  if (estado === 'livre' && dono === eu && chaves.p256dh && chaves.auth) {
    const r = await supabase.rpc('ra_push_inscrever', { p_endpoint: String(sub.endpoint), p_p256dh: String(chaves.p256dh), p_auth: String(chaves.auth), p_aparelho: String(aparelho || '').slice(0, 80) });
    if (!r.error) estado = 'meu';
  }
  return { estado, eu };
}
export async function removerAparelho(endpoint) { return rpc('ra_push_cancelar', { p_endpoint: String(endpoint || '') }); }
export async function enviarTeste() { return rpc('ra_push_teste', {}); }

// ═══ SEÇÃO: Criar grupo e administração do beelo (super admin) ══════════

// ===== Famílias =====
export async function criarFamilia(_, fd) {
  // Versão beta: grupos novos só pelo administrador (Cadastros > Famílias e grupos), salvo se CADASTRO_ABERTO=1.
  if (process.env.CADASTRO_ABERTO !== '1') return { erro: 'Na versão beta, os grupos novos são criados pela equipe do beelo. Fale com a gente para participar.' };
  const supabase = await supabaseServer();
  const { error } = await supabase.rpc('ra_criar_familia', { p_nome: txt(fd, 'familia', 60), p_meu_nome: txt(fd, 'nome', 60) });
  if (error) return traduzirErro(error);
  revalidar();
  redirect('/config?nova=1');
}

// @regra T17 (testes de 03/12): ao criar o grupo, o convite do Responsável sai sozinho por e-mail.
// @cuidado o grupo fica criado mesmo se o e-mail falhar: a lista avisa e a tela do grupo tem o botão "Enviar convite".
export async function adminCriarFamilia(_, fd) {
  const v = validarEmail(txt(fd, 'email', 120));
  if (!v.ok) return { erro: v.msg || 'Informe o e-mail do responsável' };
  const grupo = txt(fd, 'familia', 60), nome = txt(fd, 'nome', 60);
  const supabase = await supabaseServer();
  const { error } = await supabase.rpc('ra_admin_criar_familia', { p_nome: grupo, p_gestor_nome: nome, p_gestor_email: v.email });
  if (error) return traduzirErro(error);
  revalidar();
  const { data: eu } = await supabase.rpc('ra_eu');
  const c = await enviarConvite({ email: v.email, nome: nome || 'Responsável', grupo, quem: eu?.nome || 'A equipe do beelo', ja: false, papel: 'Responsável' });
  redirect(`/config/familias?aviso=${c.ok ? 'convite' : 'semconvite'}`);
}

export async function adminAtivarFamilia(fd) {
  const supabase = await supabaseServer();
  await supabase.rpc('ra_admin_ativar_familia', { p_id: uuid(fd.get('id')), p_ativa: fd.get('ativa') === '1' });
  revalidar();
}

// Administrador geral: muda o andamento de um relato (novo, visto, resolvido).
// @rpc ra_relato_status (SQL 0033)
export async function mudarRelato(fd) {
  const st = ['novo', 'visto', 'resolvido'].includes(fd.get('status')) ? fd.get('status') : null;
  if (!st) return { erro: 'Andamento inválido' };
  return rpc('ra_relato_status', { p_id: uuid(fd.get('id')), p_status: st });
}
