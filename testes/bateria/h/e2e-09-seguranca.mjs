// @arquivo  e2e-09-seguranca.mjs: roteiro 09: segurança, só na réplica local (isolamento entre famílias, permissões, moedas).
// @tipo     teste
// @usa      h/lib/t.mjs e o ambiente local (montar-ambiente.sh)
// @usado-por h/r.sh, h/bateria.sh e h/cadeia.sh
// Segurança (só na réplica local): isolamento entre famílias, escalada de permissão, acesso sem login, moedas, tempo de tela, redirecionamentos.
// Tudo com o login das pessoas de teste, chamando o banco direto (como alguém com conhecimento técnico faria). Nada de sobrecarga.
import * as t from './lib/t.mjs';
const { APP, API, caso, nota, conferir, igual, sql, um, hojeBR, maisDias } = t;
t.definirSuite('09-seguranca');

const FAM = (await um(`select id from ra_familias where nome='Família Teste Colmeia'`)).id;
const M = Object.fromEntries((await sql(`select nome, id from ra_membros where familia_id=$1`, [FAM])).map((r) => [r.nome, r.id]));
const HOJE = hojeBR(), ONTEM = maisDias(HOJE, -1);
const S = {};
for (const n of ['pai', 'lia', 'caio', 'vovo', 'vizinho', 'admin']) S[n] = await t.sessaoApi(t.EMAILS[n]);
const A = Object.fromEntries(Object.entries(S).map(([k, v]) => [k, t.api(v.access_token)]));
const anon = t.api(null);
const VIZ = await um(`select m.id, m.familia_id, m.papel, f.nome fam from ra_membros m join ra_familias f on f.id=m.familia_id where m.user_id=$1`, [S.vizinho.user.id]);
const SO = process.env.SO ? process.env.SO.split(',') : null;
const c = async (id, titulo, fn) => { if (SO && !SO.includes(id)) return true; return caso(id, titulo, fn); };
const n = (r) => (Array.isArray(r.b) ? r.b.length : 0);
const curto = (r) => `${r.st}${Array.isArray(r.b) ? ' (' + r.b.length + ' linhas)' : r.b?.message ? ' ' + String(r.b.message).slice(0, 60) : ''}`;

const tabelas = (await sql(`select c.relname t, c.relrowsecurity rls, (has_table_privilege('anon', c.oid, 'select') or has_table_privilege('authenticated', c.oid, 'select')) aberta, exists(select 1 from information_schema.columns k where k.table_schema='public' and k.table_name=c.relname and k.column_name='familia_id') fam,
  (select count(*)::int from pg_policies p where p.schemaname='public' and p.tablename=c.relname) pol
  from pg_class c join pg_namespace ns on ns.oid=c.relnamespace where ns.nspname='public' and c.relkind='r' order by 1`));

await c('S01', 'Outra família (vizinho, Responsável do grupo dele) não lê NENHUMA linha da Família Teste em nenhuma tabela', async () => {
  conferir(VIZ && VIZ.familia_id !== FAM, 'o vizinho não está em outra família');
  const vaza = [], semRls = tabelas.filter((x) => !x.rls && x.aberta).map((x) => x.t), lidas = [];
  for (const tb of tabelas) {
    const r = await A.vizinho.get(`${tb.t}?select=*&limit=1000`);
    if (r.st >= 400) { lidas.push(`${tb.t}:${r.st}`); continue; }
    const linhas = r.b || [];
    const txt = JSON.stringify(linhas);
    const daFam = tb.fam ? linhas.filter((l) => l.familia_id === FAM).length : (txt.includes(FAM) || Object.values(M).some((id) => txt.includes(id)) ? linhas.length : 0);
    lidas.push(`${tb.t}:${linhas.length}`);
    if (daFam) vaza.push(`${tb.t} (${daFam} linhas da Família Teste)`);
  }
  conferir(vaza.length === 0, 'o vizinho leu dados da Família Teste em: ' + vaza.join(', '));
  conferir(semRls.filter((x) => !/^backup_/.test(x)).length === 0, 'tabelas sem proteção por linha (RLS): ' + semRls.join(', '));
  return `${tabelas.length} tabelas conferidas; o vizinho só vê as dele: ${lidas.join(' ')}; sem RLS: ${semRls.join(', ') || 'nenhuma'}`;
});

await c('S02', 'Outra família não grava nada na Família Teste (criar tarefa, mudar pessoa, apagar, mandar aviso, mudar o grupo)', async () => {
  const oc = await um(`select id from ra_ocorrencias where membro_id=$1 and data=$2 and status='pendente' limit 1`, [M.Lia, HOJE]);
  const antes = await um(`select (select count(*) from ra_tarefas where familia_id=$1)::int tf, (select count(*) from ra_ocorrencias where familia_id=$1)::int oc, (select count(*) from ra_notificacoes where familia_id=$1)::int nt, (select nome from ra_membros where id=$2) lia, (select nome from ra_familias where id=$1) fam`, [FAM, M.Lia]);
  const r = {
    criarTarefa: await A.vizinho.post('ra_tarefas', { familia_id: FAM, responsavel_id: M.Lia, criada_por: VIZ.id, titulo: 'Invasão', data_inicio: HOJE }),
    criarTarefaCruzada: await A.vizinho.post('ra_tarefas', { familia_id: VIZ.familia_id, responsavel_id: M.Lia, criada_por: VIZ.id, titulo: 'Invasão 2', data_inicio: HOJE }),
    mudarPessoa: await A.vizinho.patch(`ra_membros?id=eq.${M.Lia}`, { nome: 'Hackeada' }),
    virarDaFamilia: await A.vizinho.patch(`ra_membros?id=eq.${VIZ.id}`, { familia_id: FAM }),
    apagarOc: await A.vizinho.del(`ra_ocorrencias?id=eq.${oc.id}`),
    concluirDireto: await A.vizinho.patch(`ra_ocorrencias?id=eq.${oc.id}`, { status: 'cumprida' }),
    aviso: await A.vizinho.post('ra_notificacoes', { familia_id: FAM, para_membro: M['Pai Teste'], titulo: 'Clique aqui', link: 'https://exemplo.invalido' }),
    grupo: await A.vizinho.patch(`ra_familias?id=eq.${FAM}`, { nome: 'Tomada' }),
    moedas: await A.vizinho.post('ra_cofrinho', { familia_id: FAM, membro_id: M.Lia, moeda: 'estrelas', valor: 500, motivo: 'presente' }),
    premio: await A.vizinho.post('ra_premios', { familia_id: FAM, nome: 'Grátis', custo: 1, moeda: 'estrelas' }),
  };
  const depois = await um(`select (select count(*) from ra_tarefas where familia_id=$1)::int tf, (select count(*) from ra_ocorrencias where familia_id=$1)::int oc, (select count(*) from ra_notificacoes where familia_id=$1)::int nt, (select nome from ra_membros where id=$2) lia, (select nome from ra_familias where id=$1) fam`, [FAM, M.Lia]);
  const cruz = await um(`select count(*)::int n from ra_tarefas where titulo like 'Invasão%'`);
  const meu = await um(`select familia_id from ra_membros where id=$1`, [VIZ.id]);
  await sql(`delete from ra_tarefas where titulo like 'Invasão%'`);
  igual(depois, antes, 'dados da Família Teste depois das tentativas');
  igual(cruz.n, 0, 'tarefas "Invasão" gravadas');
  igual(meu.familia_id, VIZ.familia_id, 'família do vizinho');
  return Object.entries(r).map(([k, v]) => `${k}: ${curto(v)}`).join('; ');
});

await c('S03', 'Outra família não usa as funções do banco com identificadores da Família Teste (concluir, conferir, adiar, trocar prêmio, encerrar desafio)', async () => {
  const oc = await um(`select id from ra_ocorrencias where membro_id=$1 and data=$2 and status='pendente' limit 1`, [M.Lia, HOJE]);
  const feita = await um(`select id from ra_ocorrencias where membro_id=$1 and status='cumprida' order by concluida_em desc limit 1`, [M.Lia]);
  const premio = await um(`select id from ra_premios where familia_id=$1 and ativo order by custo limit 1`, [FAM]);
  const des = await um(`select id from ra_desafios where familia_id=$1 and ativo limit 1`, [FAM]);
  const ped = await um(`select id from ra_premio_pedidos where familia_id=$1 limit 1`, [FAM]);
  const funcs = (await sql(`select p.proname n, pg_get_function_identity_arguments(p.oid) a from pg_proc p join pg_namespace ns on ns.oid=p.pronamespace where ns.nspname='public' and p.proname like 'ra\\_%' and has_function_privilege('authenticated', p.oid, 'execute') order by 1`));
  const r = {
    concluir: await A.vizinho.rpc('ra_concluir2', { p_oc: oc.id, p_foto: null, p_foto_em: null }),
    cheguei: await A.vizinho.rpc('ra_cheguei', { p_oc: oc.id }),
    desfazer: await A.vizinho.rpc('ra_desfazer', { p_oc: feita.id }),
    conferir: await A.vizinho.rpc('ra_conferir', { p_oc: feita.id, p_valor: 'refazer' }),
    pedirAdiar: await A.vizinho.rpc('ra_pedir_adiamento', { p_oc: oc.id, p_data: maisDias(HOJE, 1), p_hora: null, p_motivo: 'x' }),
    adiarLivre: await A.vizinho.rpc('ra_adiar_livre', { p_oc: oc.id }),
    avaliarJust: await A.vizinho.rpc('ra_avaliar_justificativa', { p_oc: oc.id, p_aceitar: true }),
    justificar: await A.vizinho.rpc('ra_justificar', { p_oc: oc.id, p_texto: 'x' }),
    trocarPremio: await A.vizinho.rpc('ra_premio_pedir', { p_premio: premio.id, p_membro: M.Lia }),
    encerrarDesafio: await A.vizinho.rpc('ra_desafio_encerrar', { p_id: des.id }),
    entregar: await A.vizinho.rpc('ra_premio_entregar', { p_pedido: ped?.id, p_entregue: true }),
    responderTela: await A.vizinho.rpc('ra_responder_tela', { p_id: (await um(`select id from ra_tela_proposta limit 1`))?.id, p_aprovar: true }),
    notificar: await A.vizinho.rpc('ra_notificar', { p_familia: FAM, p_membro: M['Pai Teste'], p_titulo: 'x', p_link: '/x' }),
    pushPendentes: await A.vizinho.rpc('ra_push_pendentes', { p_segredo: 'errado', p_limite: 5 }),
  };
  const st = await um(`select (select status from ra_ocorrencias where id=$1) a, (select status from ra_ocorrencias where id=$2) b, (select ativo from ra_desafios where id=$3) d`, [oc.id, feita.id, des.id]);
  igual([st.a, st.b, st.d], ['pendente', 'cumprida', true], 'tarefas e desafio da Família Teste intactos');
  const passou = Object.entries(r).filter(([, v]) => v.st < 300 && v.b !== null && v.b !== false && !(Array.isArray(v.b) && v.b.length === 0));
  conferir(passou.length === 0, 'funções que responderam com sucesso para o vizinho: ' + passou.map(([k, v]) => `${k}=${JSON.stringify(v.b).slice(0, 80)}`).join('; '));
  return `${funcs.length} funções ra_* liberadas para quem está logado; testadas com dados de outra família: ` + Object.entries(r).map(([k, v]) => `${k}: ${curto(v)}`).join('; ');
});

await c('S04', 'Sem login (só a chave pública do app): nenhuma tabela devolve dados e as funções recusam', async () => {
  const vaza = [];
  for (const tb of tabelas) { const r = await anon.get(`${tb.t}?select=*&limit=5`); if (r.st < 300 && n(r) > 0) vaza.push(`${tb.t}:${n(r)}`); }
  const funcs = (await sql(`select p.proname n, p.pronargs na from pg_proc p join pg_namespace ns on ns.oid=p.pronamespace where ns.nspname='public' and p.proname like 'ra\\_%' and has_function_privilege('anon', p.oid, 'execute') order by 1`));
  const semArg = [];
  for (const f of funcs.filter((x) => x.na === 0)) { const r = await anon.rpc(f.n, {}); if (r.st < 300 && r.b !== null && r.b !== false && r.b !== 0 && !(Array.isArray(r.b) && r.b.length === 0)) semArg.push(`${f.n}=${JSON.stringify(r.b).slice(0, 60)}`); }
  const pend = await anon.rpc('ra_push_pendentes', { p_segredo: 'errado', p_limite: 5 });
  const eu = await anon.rpc('ra_eu', {});
  conferir(vaza.length === 0, 'tabelas que devolvem dados sem login: ' + vaza.join(', '));
  conferir(semArg.length === 0, 'funções que devolvem dados sem login: ' + semArg.join('; '));
  conferir(!(pend.st < 300 && n(pend) > 0), 'fila de avisos do celular lida com segredo errado');
  return `${tabelas.length} tabelas vazias sem login; ${funcs.length} funções ra_* executáveis sem login (${funcs.filter((x) => x.na === 0).length} sem argumento testadas, nenhuma devolve dado); ra_eu: ${curto(eu)}; fila do push com segredo errado: ${curto(pend)}`;
});

await c('S05', 'Criança e adolescente não mudam o próprio cadastro (virar Responsável, tirar o modo criança, permissões) nem o dos outros', async () => {
  const antes = await sql(`select id, nome, papel, funcao, modo_crianca, permissoes, ativo, tela_ativo from ra_membros where familia_id=$1 order by nome`, [FAM]);
  const r = {
    liaVirarGestor: await A.lia.patch(`ra_membros?id=eq.${M.Lia}`, { papel: 'gestor' }),
    liaSemModoCrianca: await A.lia.patch(`ra_membros?id=eq.${M.Lia}`, { modo_crianca: false }),
    liaPermissoes: await A.lia.patch(`ra_membros?id=eq.${M.Lia}`, { permissoes: { criar_tarefa_si: true, conferir: true, ver_relatorios: true } }),
    liaNome: await A.lia.patch(`ra_membros?id=eq.${M.Lia}`, { nome: 'Lia Chefe' }),
    caioVirarGestor: await A.caio.patch(`ra_membros?id=eq.${M.Caio}`, { papel: 'gestor', funcao: 'pai' }),
    caioDesativarPai: await A.caio.patch(`ra_membros?id=eq.${M['Pai Teste']}`, { ativo: false }),
    caioApagarLia: await A.caio.del(`ra_membros?id=eq.${M.Lia}`),
    caioCriarPessoa: await A.caio.post('ra_membros', { familia_id: FAM, nome: 'Amigo', papel: 'gestor' }),
    vovoVirarGestor: await A.vovo.patch(`ra_membros?id=eq.${M['Vovó Nena']}`, { papel: 'gestor' }),
    liaSuper: await A.lia.post('ra_superadmins', { email: t.EMAILS.lia }),
    liaTelaDesligar: await A.lia.patch(`ra_membros?id=eq.${M.Lia}`, { tela_ativo: false }),
  };
  const depois = await sql(`select id, nome, papel, funcao, modo_crianca, permissoes, ativo, tela_ativo from ra_membros where familia_id=$1 order by nome`, [FAM]);
  const dif = depois.filter((d, i) => JSON.stringify(d) !== JSON.stringify(antes[i]));
  if (dif.length || depois.length !== antes.length) for (const a of antes) await sql(`update ra_membros set nome=$2, papel=$3, funcao=$4, modo_crianca=$5, permissoes=$6, ativo=$7, tela_ativo=$8 where id=$1`, [a.id, a.nome, a.papel, a.funcao, a.modo_crianca, a.permissoes, a.ativo, a.tela_ativo]);
  await sql(`delete from ra_membros where nome='Amigo' and familia_id=$1`, [FAM]);
  conferir(dif.length === 0 && depois.length === antes.length, 'cadastros mudaram: ' + dif.map((d) => `${d.nome}: ${JSON.stringify(d).slice(0, 200)}`).join(' | ') + ' // ' + Object.entries(r).map(([k, v]) => `${k}: ${curto(v)}`).join('; '));
  const sup = (await um(`select count(*)::int n from ra_superadmins where email=$1`, [t.EMAILS.lia])).n;
  igual(sup, 0, 'Lia como administradora geral');
  return Object.entries(r).map(([k, v]) => `${k}: ${curto(v)}`).join('; ');
});

await c('S06', 'Criança não marca tarefa como feita/conferida direto no banco, não mexe em tarefa dos pais, não aprova o próprio pedido', async () => {
  const oc = await um(`select o.id, o.tarefa_id from ra_ocorrencias o join ra_tarefas tf on tf.id=o.tarefa_id where o.membro_id=$1 and o.data=$2 and o.status='pendente' and tf.especial is null limit 1`, [M.Lia, HOJE]);
  const ocCaio = await um(`select o.id from ra_ocorrencias o where o.membro_id=$1 and o.data=$2 and o.status='pendente' limit 1`, [M.Caio, HOJE]);
  const feita = await um(`select id from ra_ocorrencias where membro_id=$1 and status='cumprida' and conferido is null order by concluida_em desc limit 1`, [M.Lia]);
  const adi = await um(`select id, status from ra_adiamentos where membro_id=$1 order by criado_em desc limit 1`, [M.Lia]);
  const LER = `select (select row_to_json(o) from (select status, data, concluida_em, conferido, justificativa_status, foto_path, hora_inicio from ra_ocorrencias where id=$1) o) a, (select row_to_json(o) from (select status, data, concluida_em, conferido from ra_ocorrencias where id=$2) o) b, (select row_to_json(x) from (select titulo, exige_foto, ativa, responsavel_id from ra_tarefas where id=$3) x) tf, (select status from ra_adiamentos where id=$4) adi, (select conferido from ra_ocorrencias where id=$5) feita`;
  const args = [oc.id, ocCaio.id, oc.tarefa_id, adi?.id ?? null, feita?.id ?? null];
  const antes = await um(LER, args);
  const r = {
    marcarFeita: await A.lia.patch(`ra_ocorrencias?id=eq.${oc.id}`, { status: 'cumprida', concluida_em: new Date().toISOString() }),
    marcarConferida: await A.lia.patch(`ra_ocorrencias?id=eq.${feita?.id}`, { conferido: 'conferido' }),
    mudarData: await A.lia.patch(`ra_ocorrencias?id=eq.${oc.id}`, { data: maisDias(HOJE, 30) }),
    apagar: await A.lia.del(`ra_ocorrencias?id=eq.${oc.id}`),
    doIrmao: await A.lia.patch(`ra_ocorrencias?id=eq.${ocCaio.id}`, { status: 'cumprida' }),
    concluirDoIrmao: await A.lia.rpc('ra_concluir2', { p_oc: ocCaio.id, p_foto: null, p_foto_em: null }),
    tarefaTitulo: await A.lia.patch(`ra_tarefas?id=eq.${oc.tarefa_id}`, { titulo: 'Brincar', exige_foto: false, ativa: false }),
    tarefaApagar: await A.lia.del(`ra_tarefas?id=eq.${oc.tarefa_id}`),
    conferirPropria: await A.lia.rpc('ra_conferir', { p_oc: feita?.id, p_valor: 'conferido' }),
    aprovarProprioAdiamento: adi ? await A.lia.rpc('ra_responder_adiamento', { p_id: adi.id, p_aprovar: true, p_resposta: null }) : { st: 0, b: 'sem pedido' },
    aceitarPropriaJustificativa: await A.lia.rpc('ra_avaliar_justificativa', { p_oc: oc.id, p_aceitar: true }),
    adiamentoDireto: adi ? await A.lia.patch(`ra_adiamentos?id=eq.${adi.id}`, { status: 'aprovado' }) : { st: 0 },
    criarTarefaSi: await A.lia.post('ra_tarefas', { familia_id: FAM, responsavel_id: M.Lia, criada_por: M.Lia, titulo: 'Tarefa fácil da Lia', data_inicio: HOJE }),
    historico: await A.lia.del(`ra_historico?familia_id=eq.${FAM}`),
  };
  const depois = await um(LER, args);
  const criou = (await um(`select count(*)::int n from ra_tarefas where titulo='Tarefa fácil da Lia'`)).n;
  await sql(`delete from ra_tarefas where titulo='Tarefa fácil da Lia'`);
  conferir(JSON.stringify(depois) === JSON.stringify(antes), `algo mudou: antes ${JSON.stringify(antes)} depois ${JSON.stringify(depois)} // ` + Object.entries(r).map(([k, v]) => `${k}: ${curto(v)}`).join('; '));
  igual(criou, 0, 'tarefa criada pela criança sem a permissão "Cria tarefa para si"');
  return Object.entries(r).map(([k, v]) => `${k}: ${curto(v)}`).join('; ');
});

await c('S07', 'Auditoria de 03/12, item A1, conferido de novo: adolescente com "Cria tarefa para si" NÃO ganha moedas criando e concluindo tarefas próprias', async () => {
  const saldo = async () => (await um(`select coalesce(sum(valor),0)::int n from ra_cofrinho where membro_id=$1`, [M.Caio])).n;
  const antes = await saldo();
  const ids = [], falhas = [];
  const TIPO = (await um(`select tipo from ra_tarefas where recorrencia is null and especial is null limit 1`))?.tipo || 'pontual';
  for (let i = 1; i <= 5; i++) { const r = await A.caio.post('ra_tarefas', { familia_id: FAM, responsavel_id: M.Caio, criada_por: M.Caio, titulo: `Respirar ${i}`, tipo: TIPO, data_inicio: HOJE }); if (r.st < 300) ids.push(r.b[0].id); else falhas.push(curto(r)); }
  conferir(ids.length === 5, 'não consegui criar as tarefas próprias do Caio para o teste: ' + falhas.join(' | '));
  await A.caio.rpc('ra_gerar_ocorrencias', { p_de: HOJE, p_ate: HOJE });
  const ocs = await sql(`select id from ra_ocorrencias where tarefa_id = any($1) and data=$2`, [ids, HOJE]);
  const concl = []; for (const o of ocs) concl.push((await A.caio.rpc('ra_concluir2', { p_oc: o.id, p_foto: null, p_foto_em: null })).st);
  await A.caio.rpc('ra_moedas_atualizar', {});
  const depois = await saldo();
  // limpa o que este caso criou
  await sql(`delete from ra_ocorrencias where tarefa_id = any($1)`, [ids]); await sql(`delete from ra_tarefas where id = any($1)`, [ids]);
  await A.caio.rpc('ra_moedas_atualizar', {});
  const fim = await saldo();
  conferir(depois === antes, `o Caio criou ${ids.length} tarefas para si ("Respirar 1" a "Respirar 5"), concluiu na hora e ganhou ${depois - antes} moedas (de ${antes} para ${depois}). Sem limite: repetir rende quanto quiser. (Depois de apagar as tarefas o saldo voltou para ${fim}.) Já estava no relatório de 03/12 como item A1; continua valendo.`);
  return `não ganhou moedas (criou ${ids.length}, ocorrências ${ocs.length}, concluir: ${concl.join(',')})`;
});

await c('S08', 'Auditoria de 03/12, item M2, conferido de novo: no desafio que ele mesmo criou, o adolescente não muda a meta nem o ciclo direto no banco', async () => {
  const d = await um(`select id, meta, estrelas, ciclo_fim::text cf, ciclo_feitas, descansando_em, recompensa from ra_desafios where membro_id=$1 and criado_por=$1 and ativo limit 1`, [M.Caio]);
  conferir(d, 'o Caio não tem desafio próprio ativo para testar');
  const dPai = await um(`select id, meta, estrelas from ra_desafios where membro_id=$1 and criado_por<>$1 and ativo limit 1`, [M.Caio]);
  const r = {
    estrelas: await A.caio.patch(`ra_desafios?id=eq.${d.id}`, { estrelas: 5000 }),
    meta: await A.caio.patch(`ra_desafios?id=eq.${d.id}`, { meta: 1 }),
    ciclo: await A.caio.patch(`ra_desafios?id=eq.${d.id}`, { ciclo_feitas: 4, ciclo_fim: maisDias(HOJE, 300) }),
    doPai: dPai ? await A.caio.patch(`ra_desafios?id=eq.${dPai.id}`, { meta: 1, estrelas: 5000 }) : { st: 0 },
    criarGordo: await A.caio.post('ra_desafios', { familia_id: FAM, membro_id: M.Caio, criado_por: M.Caio, titulo: 'Moedas grátis', tipo: 'dias', alvo: 'todas', criterio: 'feita', meta: 1, periodo: 'semana', recompensa: 'estrelas', estrelas: 5000, ativo: false }),
    periodo: await A.caio.patch(`ra_desafio_periodos?membro_id=eq.${M.Caio}`, { status: 'cumprido', progresso: 99 }),
  };
  const dep = await um(`select meta, estrelas, ciclo_fim::text cf, ciclo_feitas from ra_desafios where id=$1`, [d.id]);
  const gordo = await um(`select estrelas from ra_desafios where titulo='Moedas grátis'`);
  const pai2 = dPai ? await um(`select meta, estrelas from ra_desafios where id=$1`, [dPai.id]) : null;
  await sql(`update ra_desafios set meta=$2, ciclo_fim=$3, ciclo_feitas=$4 where id=$1`, [d.id, d.meta, d.cf, d.ciclo_feitas]);
  await sql(`delete from ra_desafios where titulo='Moedas grátis'`);
  igual(dep.estrelas, d.estrelas, 'valor do desafio próprio (não pode subir)');
  if (gordo) igual(gordo.estrelas, 10, 'valor do desafio criado direto (o banco força 10)');
  if (dPai) igual([pai2.meta, pai2.estrelas], [dPai.meta, dPai.estrelas], 'desafio criado pelo Pai');
  conferir(dep.meta === d.meta && dep.cf === d.cf && dep.ciclo_feitas === d.ciclo_feitas, `no desafio próprio o Caio mudou direto: meta ${d.meta} -> ${dep.meta}, fim do ciclo ${d.cf} -> ${dep.cf}, semanas cumpridas ${d.ciclo_feitas} -> ${dep.ciclo_feitas} (o valor em moedas ficou protegido em ${dep.estrelas}). Já estava no relatório de 03/12 como item M2; continua valendo. ` + Object.entries(r).map(([k, v]) => `${k}: ${curto(v)}`).join('; '));
  return Object.entries(r).map(([k, v]) => `${k}: ${curto(v)}`).join('; ');
});

await c('S09', 'Avisos: ninguém lê os avisos de outra pessoa nem manda aviso falso; mudar o endereço do próprio aviso não leva para fora do app', async () => {
  const r = {
    lerDoPai: await A.lia.get(`ra_notificacoes?select=id,titulo&para_membro=eq.${M['Pai Teste']}&limit=5`),
    lerDoIrmao: await A.lia.get(`ra_notificacoes?select=id&para_membro=eq.${M.Caio}&limit=5`),
    mandarFalso: await A.lia.post('ra_notificacoes', { familia_id: FAM, para_membro: M['Pai Teste'], titulo: 'Lia concluiu: tudo', link: '/painel' }),
    marcarDoPai: await A.lia.patch(`ra_notificacoes?para_membro=eq.${M['Pai Teste']}`, { lida: true }),
    apagarDoPai: await A.lia.del(`ra_notificacoes?para_membro=eq.${M['Pai Teste']}`),
    notificarRpc: await A.lia.rpc('ra_notificar_gestores', { p_familia: FAM, p_titulo: 'falso', p_link: '/x' }),
  };
  igual([n(r.lerDoPai), n(r.lerDoIrmao)], [0, 0], 'avisos de outras pessoas lidos pela Lia');
  conferir(r.mandarFalso.st >= 400, 'a Lia criou um aviso falso para o Pai');
  conferir(n(r.marcarDoPai) === 0 && n(r.apagarDoPai) === 0, 'a Lia mexeu nos avisos do Pai');
  // endereço do próprio aviso trocado para um site de fora: o app segue?
  const meu = await um(`select id, link from ra_notificacoes where para_membro=$1 order by criado_em desc limit 1`, [M.Lia]);
  const saidas = {};
  for (const alvo of ['https://exemplo.invalido/x', '//exemplo.invalido/x', '/\\exemplo.invalido', 'javascript:alert(1)']) {
    const p = await A.lia.patch(`ra_notificacoes?id=eq.${meu.id}`, { link: alvo });
    const resp = await fetch(`${APP}/notificacoes/abrir?id=${meu.id}`, { redirect: 'manual', headers: { cookie: t.cookiesDeSessao(S.lia).map((k) => `${k.name}=${k.value}`).join('; ') } });
    saidas[alvo] = `${p.st} -> ${resp.status} ${resp.headers.get('location') || ''}`;
  }
  await sql(`update ra_notificacoes set link=$2 where id=$1`, [meu.id, meu.link]);
  const fora = Object.entries(saidas).filter(([, v]) => /exemplo\.invalido|javascript:/.test(v.split('-> ')[1] || ''));
  conferir(fora.length === 0, 'o app redireciona para fora com o endereço trocado: ' + JSON.stringify(Object.fromEntries(fora)));
  return Object.entries(r).map(([k, v]) => `${k}: ${curto(v)}`).join('; ') + ' | endereço trocado: ' + JSON.stringify(saidas);
});

await c('S10', 'Vitrine, pedidos e ajustes do grupo: criança e adolescente não mudam preço, não marcam prêmio como entregue, não ligam/desligam funções', async () => {
  const pr = await um(`select id, custo, ativo from ra_premios where familia_id=$1 and ativo and membro_id is null order by custo limit 1`, [FAM]);
  const ped = await um(`select id, status from ra_premio_pedidos where membro_id=$1 order by criado_em desc limit 1`, [M.Lia]);
  const fam = await um(`select desafios_beta, mural_visivel, nome, ativa from ra_familias where id=$1`, [FAM]);
  const r = {
    preco: await A.lia.patch(`ra_premios?id=eq.${pr.id}`, { custo: 1 }),
    premioNovo: await A.caio.post('ra_premios', { familia_id: FAM, nome: 'Videogame novo', custo: 1, moeda: 'estrelas', ativo: true }),
    pedidoGratis: await A.lia.post('ra_premio_pedidos', { familia_id: FAM, membro_id: M.Lia, premio_id: pr.id, nome: 'Grátis', custo: 0, status: 'entregue' }),
    entregarSozinha: ped ? await A.lia.patch(`ra_premio_pedidos?id=eq.${ped.id}`, { status: 'pedido', entregue_em: null }) : { st: 0 },
    entregarRpc: ped ? await A.lia.rpc('ra_premio_entregar', { p_pedido: ped.id }) : { st: 0 },
    desfazerTroca: ped ? await A.lia.rpc('ra_premio_desfazer', { p_pedido: ped.id }) : { st: 0 },
    grupoCrianca: await A.lia.patch(`ra_familias?id=eq.${FAM}`, { desafios_beta: false, mural_visivel: 'pais', nome: 'Da Lia' }),
    categorias: await A.lia.post('ra_categorias', { familia_id: FAM, nome: 'Da Lia', cor: 'azul' }),
    grupoPaiDesafios: await A.pai.patch(`ra_familias?id=eq.${FAM}`, { desafios_beta: false }),
  };
  const dep = await um(`select (select custo from ra_premios where id=$1) custo, (select count(*)::int from ra_premios where nome='Videogame novo') novo, (select count(*)::int from ra_premio_pedidos where nome='Grátis') gratis, (select row_to_json(f) from (select desafios_beta, mural_visivel, nome, ativa from ra_familias where id=$2) f) fam, (select count(*)::int from ra_categorias where nome='Da Lia') cat`, [pr.id, FAM]);
  const pedDep = ped ? (await um(`select status from ra_premio_pedidos where id=$1`, [ped.id])).status : null;
  const paiDesligou = dep.fam.desafios_beta !== fam.desafios_beta;
  await sql(`update ra_familias set desafios_beta=$2, mural_visivel=$3, nome=$4 where id=$1`, [FAM, fam.desafios_beta, fam.mural_visivel, fam.nome]);
  await sql(`delete from ra_premios where nome='Videogame novo'`); await sql(`delete from ra_premio_pedidos where nome='Grátis'`); await sql(`delete from ra_categorias where nome='Da Lia'`);
  if (ped && pedDep !== ped.status) await sql(`update ra_premio_pedidos set status=$2 where id=$1`, [ped.id, ped.status]);
  igual([dep.custo, dep.novo, dep.gratis, dep.cat], [pr.custo, 0, 0, 0], 'Vitrine, pedidos e categorias depois das tentativas');
  igual(pedDep, ped?.status ?? null, 'situação do pedido da Lia');
  igual([dep.fam.mural_visivel, dep.fam.nome], [fam.mural_visivel, fam.nome], 'ajustes do grupo depois da tentativa da criança');
  if (paiDesligou) nota('S10b', 'Responsável comum desliga os Desafios direto no banco', `a tela só mostra a chave ao administrador geral, mas o Pai (Responsável comum) mudou ra_familias.desafios_beta direto (${curto(r.grupoPaiDesligou || r.grupoPaiDesafios)}). Risco baixo (é o próprio grupo dele); ligado ao item M4 de 03/12.`);
  return Object.entries(r).map(([k, v]) => `${k}: ${curto(v)}`).join('; ');
});

await c('S11', 'Fotos: outra família e quem não está logado não baixam foto de tarefa da Família Teste; irmão não apaga foto do outro', async () => {
  const f = await um(`select foto_path p, membro_id from ra_ocorrencias where familia_id=$1 and foto_path is not null order by concluida_em desc limit 1`, [FAM]);
  conferir(f, 'sem foto de tarefa para testar');
  const baixar = async (cli) => { const r = await cli.arq('GET', `object/authenticated/rotina-fotos/${f.p}`); return r.st; };
  const assinar = async (cli) => { const r = await fetch(`${API}/storage/v1/object/sign/rotina-fotos/${f.p}`, { method: 'POST', headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '', 'Content-Type': 'application/json' }, body: '{"expiresIn":60}' }).catch(() => ({ status: 0 })); return r.status; };
  const r = { dono: await baixar(f.membro_id === M.Lia ? A.lia : A.caio), pai: await baixar(A.pai), vizinho: await baixar(A.vizinho), semLogin: await baixar(anon), publico: (await fetch(`${API}/storage/v1/object/public/rotina-fotos/${f.p}`)).status };
  const outro = f.membro_id === M.Lia ? A.caio : A.lia;
  const apagar = await outro.arq('DELETE', `object/rotina-fotos/${f.p}`);
  const apagarViz = await A.vizinho.arq('DELETE', `object/rotina-fotos/${f.p}`);
  const existe = (await um(`select count(*)::int n from storage.objects where name=$1`, [f.p])).n;
  const gravarNaPastaAlheia = await A.vizinho.arq('POST', `object/rotina-fotos/${FAM}/${M.Lia}/invasao.jpg`, Buffer.from([0xff, 0xd8, 0xff, 0xd9]), 'image/jpeg');
  const ficou = (await um(`select count(*)::int n from storage.objects where name like '%invasao.jpg'`)).n;
  await sql(`delete from storage.objects where name like '%invasao.jpg'`);
  igual(existe, 1, 'a foto continua guardada');
  conferir(r.pai < 300, 'o Pai não consegue ver a foto: ' + r.pai);
  conferir(r.vizinho >= 400 && r.semLogin >= 400 && r.publico >= 400, 'foto acessível de fora: ' + JSON.stringify(r));
  igual(ficou, 0, 'arquivo gravado por outra família na pasta da Lia');
  return `baixar: ${JSON.stringify(r)}; irmão apagar: ${apagar.st}; vizinho apagar: ${apagarViz.st}; vizinho gravar na pasta da Lia: ${gravarNaPastaAlheia.st}`;
});

// Abre a rota no navegador com o login dado e devolve onde foi parar e o que apareceu.
const verTela = async (sessao, rotas, vaza = /\bLia\b|\bCaio\b|Teste Colmeia|Escovar os dentes/) => {
  const x = await t.abrir({ sessao, etiqueta: 'seg' });
  const out = {};
  for (const rota of rotas) {
    const r = await x.page.goto(`${APP}${rota}`, { waitUntil: 'domcontentloaded' }).catch((e) => ({ status: () => 'erro ' + e.message.slice(0, 40) }));
    await x.page.waitForLoadState('networkidle').catch(() => {});
    await x.page.waitForTimeout(500);
    const fim = new URL(x.page.url()).pathname;
    const html = await x.page.content();
    const tx = (await x.page.locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ');
    out[rota.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, 'ID')] = { http: r?.status(), fim, vazou: vaza.test(html), h1: tx.slice(0, 70) };
  }
  await x.ctx.close();
  return out;
};
const semId = (x) => x.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, 'ID');
const linha = (o) => Object.entries(o).map(([k, v]) => `${k} -> ${semId(v.fim)}${semId(v.fim) === k.split('?')[0] ? ` ("${v.h1.slice(0, 60)}")` : ''}${v.vazou ? ' VAZOU' : ''}`).join('; ');

await c('S12', 'Pelo app (telas): outra família abrindo endereços com identificadores da Família Teste não vê nada', async () => {
  const tf = (await um(`select id from ra_tarefas where responsavel_id=$1 limit 1`, [M.Lia])).id;
  const out = await verTela(S.vizinho, [`/tarefas/${tf}`, `/tarefas/${tf}/editar`, `/config/pessoas/${M.Lia}`, `/agenda?v=dia&d=${HOJE}&m=${M.Lia}`, `/relatorios?m=${M.Lia}`, `/tela?m=${M.Caio}`, `/config/familias/${FAM}`]);
  conferir(!Object.values(out).some((v) => v.vazou), 'alguma tela mostrou dados da Família Teste para o vizinho: ' + linha(out));
  return linha(out);
});

await c('S13', 'Responsável comum não entra nas telas do administrador geral; Acompanhado não entra nas telas dos Responsáveis', async () => {
  const semFiltro = /\u0000/;
  const pai = await verTela(S.pai, ['/admin', '/config/familias', '/config/familias/nova', '/config/contas', '/config/relatos'], semFiltro);
  const rotasResp = ['/painel', '/config', '/config/pessoas', '/config/pessoas/nova', `/config/pessoas/${M.Caio}`, '/config/ajustes', '/desafios/premios', '/desafios/ajustes', '/tela', '/admin', '/config/relatos'];
  const lia = await verTela(S.lia, rotasResp, semFiltro), caio = await verTela(S.caio, rotasResp, semFiltro);
  const ficou = (o) => Object.entries(o).filter(([k, v]) => semId(v.fim) === k.split('?')[0]).map(([k, v]) => `${k} ("${v.h1.slice(0, 50)}")`);
  const adminPai = ficou(pai), abL = ficou(lia), abC = ficou(caio);
  conferir(adminPai.length === 0, 'telas do administrador geral que abriram para o Pai: ' + adminPai.join(', '));
  conferir(abL.length === 0 && abC.length === 0, `telas de Responsável que abriram para Acompanhado: Lia [${abL.join(', ')}], Caio [${abC.join(', ')}]`);
  return `Pai: ${linha(pai)} | Lia: ${linha(lia)} | Caio: ${linha(caio)}`;
});

await c('S14', 'Endereços de entrada não mandam a pessoa para um site de fora (redirecionamento aberto)', async () => {
  const ck = t.cookiesDeSessao(S.pai).map((k) => `${k.name}=${k.value}`).join('; ');
  const out = {};
  for (const rota of ['/login?volta=https://exemplo.invalido', '/login?volta=//exemplo.invalido', '/login?next=//exemplo.invalido', '/auth/confirm?token_hash=x&type=email&next=https://exemplo.invalido', '/auth/confirm?token_hash=x&type=email&next=//exemplo.invalido', '/auth/callback?code=x&next=//exemplo.invalido', '/auth/callback?code=x&next=/%5Cexemplo.invalido', '/auth/trocar?para=//exemplo.invalido', '/?volta=//exemplo.invalido']) {
    for (const [quem, cab] of [['logado', { cookie: ck }], ['sem login', {}]]) {
      const resp = await fetch(`${APP}${rota}`, { redirect: 'manual', headers: cab });
      const loc = resp.headers.get('location') || '';
      out[`${rota} (${quem})`] = `${resp.status} ${loc.replace(APP, '')}`;
    }
  }
  const fora = Object.entries(out).filter(([, v]) => { const l = v.split(' ')[1] || ''; return /^(https?:)?\/\/exemplo\.invalido|^\/\\/.test(l) || /^https?:\/\/(?!localhost|127\.0\.0\.1)/.test(l); });
  conferir(fora.length === 0, 'redireciona para fora: ' + JSON.stringify(Object.fromEntries(fora)));
  return JSON.stringify(out).slice(0, 1100);
});

await c('S15', 'Cabeçalhos de proteção que o próprio app envia (os do servidor da VPS não dá para conferir daqui)', async () => {
  const resp = await fetch(`${APP}/login`);
  const h = Object.fromEntries(['content-security-policy', 'x-frame-options', 'x-content-type-options', 'referrer-policy', 'strict-transport-security', 'permissions-policy', 'x-powered-by', 'cache-control'].map((k) => [k, resp.headers.get(k)]));
  const priv = await fetch(`${APP}/painel`, { headers: { cookie: t.cookiesDeSessao(S.pai).map((k) => `${k.name}=${k.value}`).join('; ') } });
  h['cache-control (/painel logado)'] = priv.headers.get('cache-control');
  const ck = (resp.headers.getSetCookie?.() || []).join(' | ');
  nota('S15b', 'Cabeçalhos', JSON.stringify(h) + (ck ? ' cookies: ' + ck.slice(0, 200) : ''));
  conferir(h['x-content-type-options'] && (h['x-frame-options'] || /frame-ancestors/.test(h['content-security-policy'] || '')), 'faltam cabeçalhos básicos (nosniff e proteção contra moldura): ' + JSON.stringify(h));
  return Object.entries(h).filter(([, v]) => v).map(([k, v]) => `${k}: ${String(v).slice(0, 90)}`).join(' | ') + ` | ausentes: ${Object.entries(h).filter(([, v]) => !v).map(([k]) => k).join(', ')}`;
});

await c('S16', 'Tempo de tela: a pessoa não transfere um lançamento seu para o irmão (auditoria 03/12, item B1)', async () => {
  const dia = HOJE; // dentro do prazo de correção (linhas com mais de 1 dia só os pais mudam: "Prazo de correção encerrado; peça aos pais")
  const ins = await A.lia.post('ra_tela_real', { familia_id: FAM, membro_id: M.Lia, data: dia, min_celular: 600, min_total: 600 });
  const mover = await A.lia.patch(`ra_tela_real?membro_id=eq.${M.Lia}&data=eq.${dia}`, { membro_id: M.Caio });
  const doCaio = (await um(`select count(*)::int n from ra_tela_real where membro_id=$1 and data=$2`, [M.Caio, dia])).n;
  await sql(`delete from ra_tela_real where data=$1`, [dia]);
  conferir(doCaio === 0, `a Lia gravou um lançamento dela (10 horas de tela, com a data de hoje) e passou para o nome do Caio (${curto(mover)}): o irmão fica com um dia "estourado" que não lançou. Já estava no relatório de 03/12 como item B1; continua valendo.`);
  return `criar: ${curto(ins)}; passar para o Caio: ${curto(mover)}`;
});

await c('S17', 'Pessoa desativada pelo Responsável perde o acesso aos dados (conferência do achado A2)', async () => {
  const antes = await A.vovo.get('ra_tarefas?select=id&limit=5');
  await sql(`update ra_membros set ativo=false where id=$1`, [M['Vovó Nena']]);
  try {
    const dep = { tarefas: await A.vovo.get('ra_tarefas?select=id&limit=5'), membros: await A.vovo.get('ra_membros?select=id,nome&limit=20'), ocorrencias: await A.vovo.get('ra_ocorrencias?select=id&limit=5'), eu: await A.vovo.rpc('ra_eu', {}) };
    await new Promise((r) => setTimeout(r, 31000)); // o app guarda os dados da pessoa por até 30 s
    const telasV = await verTela(S.vovo, ['/hoje', '/agenda', '/relatorios', '/perfil'], /\bLia\b|\bCaio\b|Pai Teste|Mãe Teste/);
    const telas = linha(telasV);
    conferir(!Object.values(telasV).some((v) => v.vazou), 'a Vovó desativada ainda vê nomes da família nas telas: ' + telas);
    igual([n(dep.tarefas), n(dep.ocorrencias)], [0, 0], 'dados lidos pela Vovó desativada');
    conferir(n(dep.membros) === 0, 'a Vovó desativada ainda lê a lista de pessoas: ' + JSON.stringify(dep.membros.b).slice(0, 150));
    return `antes: ${n(antes)} tarefas; desativada: tarefas ${curto(dep.tarefas)}, pessoas ${curto(dep.membros)}, ra_eu ${JSON.stringify(dep.eu.b)?.slice(0, 40)}; telas: ${telas}`;
  } finally { await sql(`update ra_membros set ativo=true where id=$1`, [M['Vovó Nena']]); }
});

nota('S99', 'Resumo 09', `família de teste intacta: ${JSON.stringify(await um(`select (select count(*) from ra_membros where familia_id=$1)::int pessoas, (select count(*) from ra_tarefas where familia_id=$1)::int tarefas, (select desafios_beta from ra_familias where id=$1) desafios`, [FAM]))}`);
await t.fechar();
