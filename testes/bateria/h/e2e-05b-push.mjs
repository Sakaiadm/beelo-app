// @arquivo  e2e-05b-push.mjs: roteiro 05b: avisos, parte B: aviso no celular com aparelhos simulados.
// @tipo     teste
// @usa      h/lib/t.mjs e o ambiente local (montar-ambiente.sh)
// @usado-por h/r.sh, h/bateria.sh e h/cadeia.sh
// Avisos, parte B: aviso no celular (push) com aparelhos SIMULADOS (um serviço de push falso, local, guarda o que o app
// mandaria para o celular e o teste decifra), celular compartilhado, textos de cada situação do aparelho e "Reportar ou sugerir".
import fs from 'node:fs';
import * as t from './lib/t.mjs';
import { novoAparelho, decifrar } from './lib/push.mjs';
const { APP, W, caso, nota, conferir, igual, sql, um, foto, texto, novaTarefa, hojeBR } = t;
t.definirSuite('05b-push');

const FAM = (await um(`select id from ra_familias where nome='Família Teste Colmeia'`)).id;
const M = Object.fromEntries((await sql(`select nome, id from ra_membros where familia_id=$1`, [FAM])).map((r) => [r.nome, r.id]));
const HOJE = hojeBR();
const oc = (titulo, data = HOJE) => um(`select o.*, t.titulo from ra_ocorrencias o join ra_tarefas t on t.id=o.tarefa_id where o.familia_id=$1 and t.titulo=$2 and o.data=$3 and t.ativa order by t.criado_em desc limit 1`, [FAM, titulo, data]);
const agoraBanco = async () => (await um(`select now() n`)).n;
const ate = async (fn, ms = 15000) => { const fim = Date.now() + ms; let v; while (Date.now() < fim) { v = await fn(); if (v) return v; await new Promise((r) => setTimeout(r, 400)); } return v; };
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const naoLidas = async (id) => (await um(`select count(*) n from ra_notificacoes where para_membro=$1 and not lida`, [id])).n;
// Cria um aviso direto no banco (só na cópia local): "Enviar um teste" do app cria no máximo 1 por minuto (SQL 0045).
const avisoDireto = (membro, titulo) => sql(`insert into ra_notificacoes(familia_id, para_membro, titulo, link) select familia_id, id, $2, '/notificacoes' from ra_membros where id=$1`, [membro, titulo]);
const ultimoAviso = async (id, desde, re) => (await sql(`select id, titulo, link, push_em, criado_em from ra_notificacoes where para_membro=$1 and criado_em > $2 order by criado_em`, [id, desde])).filter((r) => re.test(r.titulo)).pop();

// ───────── serviço de push falso ─────────
const PUSHLOG = `${W}/run/push/recebidos.jsonl`;
const ARQ_AP = `${W}/run/push/aparelhos.json`;
const AP = fs.existsSync(ARQ_AP) ? JSON.parse(fs.readFileSync(ARQ_AP, 'utf8')) : {};
const lerPush = () => fs.readFileSync(PUSHLOG, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
const marca = () => lerPush().length;
// O que chegou num aparelho desde a marca (já decifrado, como o celular veria).
const chegou = (desde, id) => lerPush().slice(desde).filter((l) => l.url.split('/')[2] === id).map((l) => { let j; try { j = JSON.parse(decifrar(l.corpo, AP[id])); } catch (e) { j = { erro: String(e.message) }; } return { t: l.t, st: l.st, cab: l.cab, j }; });
const registrar = async (cli, id, tipo = 'push', nome = 'Android · Chrome') => {
  const a = novoAparelho(id, tipo); AP[id] = a; fs.writeFileSync(ARQ_AP, JSON.stringify(AP));
  return cli.rpc('ra_push_inscrever', { p_endpoint: a.endpoint, p_p256dh: a.p256dh, p_auth: a.auth, p_aparelho: nome });
};

const pai = await t.abrirComo('pai'), lia = await t.abrirComo('lia'), caio = await t.abrirComo('caio');
const apiPai = t.api(pai.sessao.access_token), apiLia = t.api(lia.sessao.access_token), apiCaio = t.api(caio.sessao.access_token);
const apiViz = t.api((await t.sessaoApi(t.EMAILS.vizinho)).access_token), apiAnon = t.api(null);
const SO = process.env.SO ? process.env.SO.split(',') : null;
let telaAtual = pai.page;
const c = async (id, titulo, fn) => { if (SO && !SO.includes(id)) return true; const ok = await caso(id, titulo, fn); if (!ok) await foto(telaAtual, `05b/falha-${id}`, { inteira: false }).catch(() => {}); return ok; };
const cartao = (page, titulo) => page.locator('.tarefa', { has: page.locator('.tt', { hasText: titulo }) }).first();
const ir = async (ctx, caminho) => { await ctx.page.goto(`${APP}${caminho}`); await ctx.page.waitForLoadState('networkidle').catch(() => {}); };
async function liaConclui(titulo) {
  await ir(lia, '/hoje');
  await cartao(lia.page, titulo).locator('button.circulo').click();
  conferir(await ate(async () => (await oc(titulo)).status === 'cumprida', 20000), `"${titulo}" não ficou concluída no banco`);
  await lia.page.waitForTimeout(500);
}
let t0, m0;

await c('B00', 'Preparação: tarefas novas da Lia e nenhum aparelho cadastrado', async () => {
  await sql(`delete from ra_push_inscricoes`);
  for (const tt of ['Guardar o casaco', 'Levar o prato para a pia', 'Apagar a luz do quarto', 'Dobrar a roupa']) await novaTarefa(pai.page, { titulo: tt, para: 'Lia', repetir: 'Uma vez' });
  // deixa a fila de envio vazia antes de começar
  await dormir(11000);
  return `fila de envio: ${(await um(`select count(*) n from ra_notificacoes where push_em is null`)).n} avisos esperando`;
});

await c('B01', 'Cadastro do aparelho: só quem está logado, só endereço https; cada pessoa vê só os próprios aparelhos', async () => {
  const anon = await registrar(apiAnon, 'anon-x');
  // 04/12 (SQL 0045): quem não entrou é barrado antes mesmo de chegar na função (resposta 401, "permission denied").
  conferir(anon.st >= 400 && /Sem acesso|permission denied/.test(JSON.stringify(anon.b)), 'visitante sem login conseguiu cadastrar aparelho: ' + JSON.stringify(anon));
  igual((await um(`select count(*) n from ra_push_inscricoes`)).n, 0, 'aparelhos cadastrados pelo visitante');
  const http = await apiPai.rpc('ra_push_inscrever', { p_endpoint: 'http://127.0.0.1:9/x', p_p256dh: 'a', p_auth: 'b', p_aparelho: 'x' });
  conferir(http.st >= 400 && /Aparelho inválido/.test(JSON.stringify(http.b)), 'aceitou endereço sem https: ' + JSON.stringify(http));
  const vazio = await apiPai.rpc('ra_push_inscrever', { p_endpoint: 'https://127.0.0.1:8443/push/v', p_p256dh: '', p_auth: '', p_aparelho: 'x' });
  conferir(vazio.st >= 400, 'aceitou aparelho sem chaves: ' + JSON.stringify(vazio));
  // T3 (SQL 0045): só entram endereços dos serviços oficiais de aviso (Google, Apple, Mozilla, Microsoft). Aqui, só o serviço falso da cópia local.
  for (const fora of ['https://push.exemplo.invalid/x/1', 'https://fcm.googleapis.com.exemplo.invalid/fcm/send/1', 'https://usuario@127.0.0.1:8443/push/x', 'https://127.0.0.1:9443/push/x']) {
    const r = await apiPai.rpc('ra_push_inscrever', { p_endpoint: fora, p_p256dh: 'a', p_auth: 'b', p_aparelho: 'x' });
    conferir(r.st >= 400 && /ainda não recebe os avisos do beelo/.test(JSON.stringify(r.b)), `aceitou endereço fora da lista oficial (${fora}): ${JSON.stringify(r)}`);
  }
  // Os serviços oficiais são conferidos pela regra do banco, sem cadastrar aparelho (para o envio nunca tentar um endereço de verdade).
  for (const oficial of ['https://fcm.googleapis.com/fcm/send/teste-e2e-1', 'https://web.push.apple.com/teste-e2e-2', 'https://updates.push.services.mozilla.com/wpush/v2/teste-e2e-3', 'https://wns2-by3p.notify.windows.com/w/?token=teste-e2e-4']) {
    igual((await um(`select public.ra_push_host_ok($1) ok`, [oficial])).ok, true, `serviço oficial aceito (${oficial})`);
  }
  for (const [cli, id] of [[apiPai, 'pai-a'], [apiPai, 'pai-b'], [apiCaio, 'caio-a'], [apiLia, 'lia-a']]) { const r = await registrar(cli, id); conferir(r.st < 300, `cadastro de ${id} falhou: ${JSON.stringify(r)}`); }
  const banco = await sql(`select m.nome, count(*) n from ra_push_inscricoes i join ra_membros m on m.id=i.membro_id group by 1 order by 1`);
  igual(banco.map((r) => `${r.nome}=${r.n}`), ['Caio=1', 'Lia=1', 'Pai Teste=2'], 'aparelhos no banco');
  const vePai = await apiPai.get('ra_push_inscricoes?select=endpoint,membro_id'), veCaio = await apiCaio.get('ra_push_inscricoes?select=endpoint,membro_id'), veAnon = await apiAnon.get('ra_push_inscricoes?select=endpoint');
  conferir(vePai.b.length === 2 && vePai.b.every((r) => r.membro_id === M['Pai Teste']), 'o Pai vê aparelho de outra pessoa: ' + JSON.stringify(vePai.b));
  conferir(veCaio.b.length === 1 && veCaio.b[0].membro_id === M.Caio, 'o Caio vê aparelho de outra pessoa');
  conferir(!Array.isArray(veAnon.b) || veAnon.b.length === 0, 'visitante sem login vê aparelhos: ' + JSON.stringify(veAnon.b));
  const apaga = await apiCaio.rpc('ra_push_cancelar', { p_endpoint: AP['pai-a'].endpoint });
  igual((await um(`select count(*) n from ra_push_inscricoes where endpoint=$1`, [AP['pai-a'].endpoint])).n, 1, 'o Caio conseguiu apagar o aparelho do Pai (rpc ' + apaga.st + ')');
  return 'visitante barrado; http: "Aparelho inválido"; endereço fora da lista oficial: recusado com aviso claro; os 4 serviços oficiais entram; cada um vê só os seus; ninguém apaga o aparelho do outro';
});

await c('B02', 'Lia conclui uma tarefa: os 2 celulares do Pai recebem o aviso, com título "beelo", o texto certo e o número de não lidos', async () => {
  t0 = await agoraBanco(); m0 = marca();
  await liaConclui('Guardar o casaco');
  const n = await ate(async () => { const x = await ultimoAviso(M['Pai Teste'], t0, /^Lia concluiu: Guardar o casaco/); return x?.push_em ? x : null; }, 25000);
  conferir(n, 'o aviso do Pai não foi marcado como enviado em 25 s');
  const a = chegou(m0, 'pai-a'), b = chegou(m0, 'pai-b');
  igual([a.length, b.length], [1, 1], 'quantidade de avisos em cada celular do Pai');
  const j = a[0].j;
  igual([j.titulo, j.corpo, j.url, j.tag], ['beelo', 'Lia concluiu: Guardar o casaco', `/notificacoes/abrir?id=${n.id}`, n.id], 'conteúdo do aviso (título, texto, link, etiqueta)');
  igual(j.badge, await naoLidas(M['Pai Teste']), 'número de não lidos que vai no ícone do app');
  igual([a[0].st, a[0].cab.ttl, a[0].cab.urgency, a[0].cab.enc], [201, '86400', 'normal', 'aes128gcm'], 'envio (resposta, validade de 24 h, urgência, cifra)');
  conferir(/^vapid /i.test(a[0].cab.aut || ''), 'envio sem a assinatura do servidor (VAPID): ' + a[0].cab.aut);
  igual([chegou(m0, 'lia-a').length, chegou(m0, 'caio-a').length], [0, 0], 'avisos nos celulares da Lia e do Caio (não era para eles)');
  const mae = await ultimoAviso(M['Mãe Teste'], t0, /^Lia concluiu: Guardar o casaco/);
  conferir(mae?.push_em, 'aviso da Mãe (sem celular cadastrado) deveria sair da fila');
  const seg = Math.round((new Date(a[0].t) - new Date(n.criado_em)) / 1000);
  return `chegou ${seg} s depois (aqui o envio roda a cada 10 s; no servidor de verdade, a cada 60 s); conteúdo ${JSON.stringify(j)}`;
});

await c('B03', 'Tocar no aviso do celular: abre o app no assunto (Painel) e o aviso deixa de ser novo', async () => {
  const j = chegou(m0, 'pai-a')[0].j;
  const antes = await naoLidas(M['Pai Teste']);
  await pai.page.goto(`${APP}${j.url}`);
  await pai.page.waitForURL((u) => u.pathname === '/painel', { timeout: 15000 });
  igual((await um(`select lida from ra_notificacoes where id=$1`, [j.tag])).lida, true, 'aviso lido');
  igual(await naoLidas(M['Pai Teste']), antes - 1, 'não lidos');
  return `${j.url} → /painel`;
});

await c('B04', 'Acompanhados: o Pai cria tarefa para o Caio e para a Lia e cada um recebe o aviso no próprio celular; o toque leva para Hoje', async () => {
  t0 = await agoraBanco(); m0 = marca();
  await novaTarefa(pai.page, { titulo: 'Separar o uniforme', para: 'Caio', repetir: 'Uma vez' });
  await novaTarefa(pai.page, { titulo: 'Regar a hortinha', para: 'Lia', repetir: 'Uma vez' });
  const ok = await ate(async () => chegou(m0, 'caio-a').length >= 1 && chegou(m0, 'lia-a').length >= 1, 30000);
  const cc = chegou(m0, 'caio-a'), ll = chegou(m0, 'lia-a');
  conferir(ok, `não chegou: Caio ${cc.length}, Lia ${ll.length}`);
  igual([cc.length, cc[0].j.corpo, ll.length, ll[0].j.corpo], [1, 'Nova tarefa: Separar o uniforme', 1, 'Nova tarefa: Regar a hortinha'], 'avisos dos Acompanhados');
  igual(ll[0].j.badge, await naoLidas(M.Lia), 'número de não lidos da Lia');
  igual([chegou(m0, 'pai-a').length, chegou(m0, 'pai-b').length], [0, 0], 'aviso da própria ação voltando para o Pai');
  telaAtual = caio.page;
  await caio.page.goto(`${APP}${cc[0].j.url}`);
  await caio.page.waitForURL((u) => u.pathname === '/hoje', { timeout: 15000 });
  telaAtual = pai.page;
  return `Caio: "${cc[0].j.corpo}" → /hoje; Lia: "${ll[0].j.corpo}" (ícone com ${ll[0].j.badge})`;
});

await c('B05', 'Celular que não existe mais (resposta 410): sai do cadastro sozinho e os outros continuam recebendo', async () => {
  await registrar(apiPai, 'pai-c', 'morto');
  t0 = await agoraBanco(); m0 = marca();
  const r = await apiPai.rpc('ra_push_teste');
  conferir(r.st < 300, 'aviso de teste falhou: ' + JSON.stringify(r));
  const n = await ate(async () => { const x = await ultimoAviso(M['Pai Teste'], t0, /^Teste: /); return x?.push_em ? x : null; }, 25000);
  conferir(n, 'o aviso de teste não saiu da fila');
  igual([chegou(m0, 'pai-a').length, chegou(m0, 'pai-b').length, chegou(m0, 'pai-c').length], [1, 1, 1], 'tentativas de envio (2 celulares bons e o que não existe)');
  igual((await um(`select count(*) n from ra_push_inscricoes where endpoint=$1`, [AP['pai-c'].endpoint])).n, 0, 'o celular morto continua cadastrado');
  igual((await um(`select count(*) n from ra_push_inscricoes where membro_id=$1`, [M['Pai Teste']])).n, 2, 'celulares do Pai que sobraram');
  // T3 (SQL 0045): "Enviar um teste" cria no máximo 1 aviso por minuto (tocar várias vezes não enche a fila).
  for (let i = 0; i < 5; i++) await apiPai.rpc('ra_push_teste');
  igual((await um(`select count(*) n from ra_notificacoes where para_membro=$1 and criado_em > $2 and titulo like 'Teste: %'`, [M['Pai Teste'], t0])).n, 1, 'avisos de teste criados com 6 toques em menos de 1 minuto');
  return `texto do teste: "${chegou(m0, 'pai-a')[0].j.corpo}"; 6 toques seguidos criaram 1 aviso só`;
});

await c('B06', 'Um dos celulares da pessoa com falha passageira (erro 500): o outro celular dela recebe o MESMO aviso uma vez só', async () => {
  await registrar(apiPai, 'pai-d', 'erro');
  t0 = await agoraBanco(); m0 = marca();
  await avisoDireto(M['Pai Teste'], 'Teste: aviso do caso B06');
  await dormir(46000);
  const n = await ultimoAviso(M['Pai Teste'], t0, /^Teste: /);
  const a = chegou(m0, 'pai-a').filter((x) => x.j.tag === n.id), d = chegou(m0, 'pai-d');
  // tira o aparelho com defeito para não atrapalhar os próximos casos
  await apiPai.rpc('ra_push_cancelar', { p_endpoint: AP['pai-d'].endpoint });
  await dormir(12000);
  const fim = chegou(m0, 'pai-a').filter((x) => x.j.tag === n.id).length;
  conferir(a.length === 1, `em 46 s o celular bom recebeu o mesmo aviso ${a.length} vezes (${a.map((x) => x.t.slice(11, 19)).join(', ')}); o celular com falha foi tentado ${d.length} vezes; o aviso seguia na fila (enviado: ${n.push_em ? 'sim' : 'não'}). Depois de tirar o celular com falha, total de ${fim} envios`);
  igual(fim, 1, 'envios para o celular bom depois de tirar o celular com falha');
  // T3: o aparelho com falha espera (2, 4, 8 e 15 minutos) em vez de ser tentado em toda volta.
  conferir(d.length >= 1 && d.length <= 2, `o celular com falha foi tentado ${d.length} vezes em 46 s (o certo é 1: depois da falha ele espera 2 minutos)`);
  return `o celular bom recebeu 1 vez; o celular com falha foi tentado ${d.length} vez e ficou esperando`;
});

await c('B07', 'Fila de envio: muitos avisos presos de UMA pessoa (celular com erro) não podem segurar os avisos das OUTRAS famílias', async () => {
  // Só na cópia local: a Família Vizinha tem um celular que sempre dá erro e 45 avisos esperando.
  await registrar(apiViz, 'viz-x', 'erro', 'Aparelho com defeito');
  const viz = await um(`select m.id from ra_membros m join ra_push_inscricoes i on i.membro_id=m.id where i.endpoint=$1`, [AP['viz-x'].endpoint]);
  for (let i = 0; i < 45; i++) await avisoDireto(viz.id, `Teste: aviso preso ${i + 1}`);
  await dormir(1500);
  t0 = await agoraBanco(); m0 = marca();
  await liaConclui('Levar o prato para a pia');
  await dormir(36000);
  const n = await ultimoAviso(M['Pai Teste'], t0, /^Lia concluiu: Levar o prato/);
  const a = chegou(m0, 'pai-a').filter((x) => x.j.tag === n.id);
  const tentViz = chegou(m0, 'viz-x').length;
  // desfaz o cenário e mede quando o aviso do Pai finalmente sai
  const tSolta = Date.now();
  await apiViz.rpc('ra_push_cancelar', { p_endpoint: AP['viz-x'].endpoint });
  const depois = await ate(async () => chegou(m0, 'pai-a').filter((x) => x.j.tag === n.id).length >= 1, 30000);
  const seg = Math.round((Date.now() - tSolta) / 1000);
  conferir(a.length >= 1, `em 36 s (3 voltas de envio) o aviso "${n.titulo}" NÃO chegou ao celular do Pai: a fila ficou ocupada com os 45 avisos da outra família (${tentViz} tentativas no celular com defeito). Só saiu ${depois ? seg + ' s depois' : 'NUNCA, mesmo depois'} de tirar o celular com defeito`);
  igual(a.length, 1, 'vezes que o aviso chegou ao celular do Pai');
  conferir(tentViz <= 2, `o celular com defeito da outra família foi tentado ${tentViz} vezes em 36 s (o certo é 1: depois da falha ele espera)`);
  await sql(`delete from ra_notificacoes where titulo like 'Teste: aviso preso %'`);
  return `chegou normalmente (${a.length} vez); o celular com defeito da outra família foi tentado ${tentViz} vez e ficou esperando`;
});

// ───────── celular compartilhado: liga os avisos numa conta, sai, entra com outra ─────────
const mk = (ap) => `(() => {
  const K = 'teste_sub', NOVA = ${JSON.stringify({ endpoint: ap.endpoint, expirationTime: null, keys: { p256dh: ap.p256dh, auth: ap.auth } })};
  const ler = () => { try { return JSON.parse(localStorage.getItem(K)); } catch { return null; } };
  const sub = (d) => d && ({ endpoint: d.endpoint, toJSON: () => d, unsubscribe: async () => { localStorage.removeItem(K); return true; } });
  const pm = { getSubscription: async () => sub(ler()), subscribe: async () => { localStorage.setItem(K, JSON.stringify(NOVA)); return sub(NOVA); } };
  const reg = { pushManager: pm, scope: '/', update: async () => {}, addEventListener() {}, removeEventListener() {}, active: null, waiting: null, installing: null };
  const sw = { register: async () => reg, getRegistration: async () => reg, getRegistrations: async () => [reg], ready: Promise.resolve(reg), addEventListener() {}, removeEventListener() {}, controller: null };
  try { Object.defineProperty(Navigator.prototype, 'serviceWorker', { get: () => sw, configurable: true }); } catch (e) {}
  if (!window.PushManager) window.PushManager = function PushManager() {};
  const N = function Notification() {}; N.permission = 'granted'; N.requestPermission = async () => 'granted';
  Object.defineProperty(window, 'Notification', { value: N, configurable: true, writable: true });
})();`;
const estadoChave = async (page) => { const s = page.locator('[role=switch][aria-label="Receber avisos neste aparelho"]'); await s.waitFor({ timeout: 15000 }); return { ligado: (await s.getAttribute('aria-checked')) === 'true', txt: (await s.locator('xpath=..').innerText()).replace(/\s+/g, ' ') }; };

let comp;
const donoComp = () => sql(`select m.nome from ra_push_inscricoes i join ra_membros m on m.id=i.membro_id where i.endpoint=$1`, [AP.compartilhado.endpoint]);
// Sai do app pelo menu do usuário (o caminho de verdade: é o menu que manda o endereço de avisos do aparelho junto com o Sair).
async function sairPeloMenu(x) {
  await x.page.locator('button:has(.usuario-nome)').click();
  await x.page.locator('.usuario-menu button.sair').click();
  await x.page.locator('.usuario-menu .sair-conf button:has-text("Sim, sair")').click();
  await x.page.waitForURL((u) => u.pathname === '/login', { timeout: 15000 });
}
await c('B08', 'Celular compartilhado: a Mãe liga os avisos neste aparelho pela tela "Meu perfil" e o aviso dela chega nele', async () => {
  const ap = novoAparelho('compartilhado'); AP.compartilhado = ap; fs.writeFileSync(ARQ_AP, JSON.stringify(AP));
  comp = await t.abrirComo('mae', { etiqueta: 'celular-compartilhado' });
  await comp.ctx.addInitScript(mk(ap));
  telaAtual = comp.page;
  await ir(comp, '/perfil');
  const antes = await estadoChave(comp.page);
  igual(antes.ligado, false, 'chave antes de ligar');
  await comp.page.locator('[role=switch][aria-label="Receber avisos neste aparelho"]').click();
  conferir(await ate(async () => (await um(`select count(*) n from ra_push_inscricoes where endpoint=$1 and membro_id=$2`, [ap.endpoint, M['Mãe Teste']])).n === 1), 'o aparelho não foi cadastrado para a Mãe');
  await comp.page.waitForTimeout(600);
  const depois = await estadoChave(comp.page);
  const msg = await comp.page.locator('.card:has(h2:text-is("Avisos")) [role=status]').first().innerText().catch(() => '');
  await foto(comp.page, '05b/B08-avisos-ligados', { inteira: false });
  igual(depois.ligado, true, 'chave depois de ligar');
  t0 = await agoraBanco(); m0 = marca();
  await liaConclui('Apagar a luz do quarto');
  conferir(await ate(async () => chegou(m0, 'compartilhado').length >= 1, 25000), 'o aviso da Mãe não chegou no aparelho');
  const nome = (await um(`select aparelho from ra_push_inscricoes where endpoint=$1`, [ap.endpoint])).aparelho;
  return `antes: "${antes.txt}"; depois: "${depois.txt}"; mensagem "${msg}"; aparelho gravado como "${nome}"; chegou "${chegou(m0, 'compartilhado')[0].j.corpo}"`;
});

await c('B09', 'A Mãe sai do app neste celular: os avisos dela deveriam parar de chegar aqui', async () => {
  await sairPeloMenu(comp);
  const dono = await donoComp();
  t0 = await agoraBanco(); m0 = marca();
  await liaConclui('Dobrar a roupa');
  await ate(async () => { const x = await ultimoAviso(M['Mãe Teste'], t0, /^Lia concluiu: Dobrar a roupa/); return x?.push_em; }, 25000);
  const veio = chegou(m0, 'compartilhado');
  conferir(dono.length === 0 && veio.length === 0, `depois de "Sair", o aparelho continua cadastrado para ${dono.map((d) => d.nome).join(', ') || 'ninguém'} e recebeu ${veio.length} aviso(s) dela: ${veio.map((v) => `"${v.j.corpo}"`).join(', ')}`);
  return 'aparelho saiu do cadastro e não recebeu mais nada';
});

// T7 (corrigido em 04/12, SQL 0045): o aparelho guarda quem ligou os avisos nele. Se a MESMA pessoa entra de novo, os avisos voltam
// sozinhos. Se entra OUTRA pessoa, a chave aparece desligada (a verdade) e nada chega até ela ligar.
await c('B09b', 'A Mãe entra de novo no mesmo celular: os avisos dela voltam sozinhos, sem tocar em nada; ao sair de novo, param', async () => {
  await comp.ctx.addCookies(t.cookiesDeSessao(await t.sessaoApi(t.EMAILS.mae)));
  await ir(comp, '/painel');
  conferir(/\/painel/.test(comp.page.url()), 'a Mãe não conseguiu entrar: ' + comp.page.url());
  const voltou = await ate(async () => { const d = await donoComp(); return d.length === 1 && d[0].nome === 'Mãe Teste'; }, 15000);
  conferir(voltou, `o aparelho não voltou sozinho para a Mãe (cadastrado para: ${(await donoComp()).map((d) => d.nome).join(', ') || 'ninguém'})`);
  await ir(comp, '/perfil');
  const st = await estadoChave(comp.page);
  igual(st.ligado, true, 'chave "Receber avisos neste aparelho" na conta da Mãe');
  t0 = await agoraBanco(); m0 = marca();
  await avisoDireto(M['Mãe Teste'], 'Teste: aviso do caso B09b');
  conferir(await ate(async () => chegou(m0, 'compartilhado').length === 1, 25000), `o aviso da Mãe não chegou no aparelho (chegaram ${chegou(m0, 'compartilhado').length})`);
  await sairPeloMenu(comp);
  igual((await donoComp()).length, 0, 'aparelho cadastrado depois de a Mãe sair de novo');
  return 'ao entrar de novo, o aparelho voltou para a Mãe em segundos e o aviso chegou; ao sair, saiu do cadastro';
});

await c('B10', 'A Lia entra no mesmo celular: a tela mostra a verdade (para ela os avisos estão desligados aqui) e nenhum aviso chega neste aparelho', async () => {
  await comp.ctx.addCookies(t.cookiesDeSessao(await t.sessaoApi(t.EMAILS.lia)));
  await ir(comp, '/perfil');
  conferir(/\/perfil/.test(comp.page.url()), 'a Lia não conseguiu entrar: ' + comp.page.url());
  const st = await estadoChave(comp.page);
  await foto(comp.page, '05b/B10-lia-no-celular-da-mae', { inteira: false });
  await comp.page.waitForTimeout(2500); // a conferência do aparelho roda sozinha 1,5 s depois de o app abrir
  const dono = await donoComp();
  t0 = await agoraBanco(); m0 = marca();
  await novaTarefa(pai.page, { titulo: 'Guardar os lápis', para: 'Lia', repetir: 'Uma vez' });
  await avisoDireto(M['Mãe Teste'], 'Teste: aviso do caso B10');
  await ate(async () => chegou(m0, 'lia-a').length >= 1, 25000);
  await dormir(1500);
  const noComp = chegou(m0, 'compartilhado');
  conferir(!st.ligado && dono.length === 0 && noComp.length === 0, `na conta da Lia a chave aparece ${st.ligado ? 'LIGADA' : 'desligada'} ("${st.txt}"); o aparelho está cadastrado para ${dono.map((d) => d.nome).join(', ') || 'ninguém'}; o que chegou aqui: ${noComp.map((v) => `"${v.j.corpo}"`).join(', ') || 'nada'}`);
  igual(chegou(m0, 'lia-a').filter((x) => /Nova tarefa: Guardar os lápis/.test(x.j.corpo)).length, 1, 'aviso da Lia no celular dela');
  return `chave desligada ("${st.txt}"); aparelho sem dono; nem o aviso da Lia nem o da Mãe chegaram aqui; o da Lia foi para o celular dela`;
});

await c('B11', 'A Lia liga a chave neste celular: o aparelho passa a ser dela e os avisos dela chegam aqui', async () => {
  const s = comp.page.locator('[role=switch][aria-label="Receber avisos neste aparelho"]');
  if ((await s.getAttribute('aria-checked')) === 'true') { await s.click(); await comp.page.waitForFunction(() => document.querySelector('[role=switch][aria-label="Receber avisos neste aparelho"]')?.getAttribute('aria-checked') === 'false', null, { timeout: 10000 }); }
  await s.click();
  const ok = await ate(async () => (await um(`select count(*) n from ra_push_inscricoes where endpoint=$1 and membro_id=$2`, [AP.compartilhado.endpoint, M.Lia])).n === 1, 12000);
  conferir(ok, 'o aparelho não passou para a Lia');
  t0 = await agoraBanco(); m0 = marca();
  await novaTarefa(pai.page, { titulo: 'Guardar os livros', para: 'Lia', repetir: 'Uma vez' });
  await avisoDireto(M['Mãe Teste'], 'Teste: aviso do caso B11');
  conferir(await ate(async () => chegou(m0, 'compartilhado').length >= 1, 25000), 'o aviso da Lia não chegou neste aparelho');
  await dormir(1500);
  igual(chegou(m0, 'compartilhado').map((x) => x.j.corpo), ['Nova tarefa: Guardar os livros'], 'o que chegou neste aparelho (só o aviso da Lia)');
  return 'ao ligar a chave, o aparelho passou para a Lia e só o aviso dela chegou aqui';
});

// ───────── o que a tela diz em cada situação do aparelho ─────────
await c('B12', 'Meu perfil > Avisos em 3 situações: avisos bloqueados, iPhone sem o app na tela inicial e navegador que não recebe avisos', async () => {
  const saida = [];
  const casos = [
    ['bloqueado', {}, null, /bloqueados neste aparelho/],
    ['iphone', { aparelho: { ...t.CELULAR, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1' } }, null, /No iPhone, primeiro coloque o app na tela inicial/],
    ['sem-suporte', {}, `try { delete window.PushManager; } catch (e) {}`, /não recebe avisos no celular/],
  ];
  for (const [nome, op, script, re] of casos) {
    const x = await t.abrirComo('caio', { ...op, etiqueta: 'avisos-' + nome });
    if (script) await x.ctx.addInitScript(script);
    await ir(x, '/perfil');
    const card = x.page.locator('.card:has(h2:text-is("Avisos"))');
    await card.waitFor();
    await x.page.waitForFunction(() => !/Verificando este aparelho/.test(document.body.innerText), null, { timeout: 10000 }).catch(() => {});
    const txt = (await card.innerText()).replace(/\s+/g, ' ');
    await card.screenshot({ path: `${t.OUT}/telas/05b/B12-${nome}.png` });
    saida.push(`${nome}: "${txt.slice(0, 170)}"`);
    conferir(re.test(txt), `situação "${nome}": texto inesperado: ${txt}`);
    conferir(!/Rotina Ativa/i.test(txt), 'apareceu o nome antigo do app');
    await x.ctx.close();
  }
  return saida.join(' || ');
});

// ───────── Reportar ou sugerir ─────────
telaAtual = caio.page;
await c('B13', 'Caio usa "Reportar ou sugerir" (menu do usuário): manda uma ideia com o print da tela e vê a confirmação', async () => {
  t0 = await agoraBanco();
  await ir(caio, '/hoje');
  await caio.page.locator('button:has(.usuario-nome)').click();
  const itens = await caio.page.locator('.usuario-menu [role=menuitem]').allInnerTexts();
  await caio.page.locator('.usuario-menu button:has-text("Reportar ou sugerir")').click();
  const f = caio.page.locator('.folha[role=dialog][aria-label="Reportar problema ou sugestão"]');
  await f.waitFor({ timeout: 25000 });
  const comPrint = (await f.locator('img[alt="Imagem do relato"]').count()) === 1;
  conferir(await f.locator('button:has-text("Enviar")').isDisabled(), 'com o texto vazio o botão Enviar deveria ficar travado');
  await f.locator('button[role=tab]:has-text("Tenho uma ideia")').click();
  await f.locator('textarea').fill('Queria escolher a cor do meu perfil pelo celular.');
  await foto(caio.page, '05b/B13-reportar', { inteira: false });
  await f.locator('button:has-text("Enviar")').click();
  const okTxt = await f.locator('.aviso.ok').innerText({ timeout: 20000 });
  const r = await um(`select tipo, texto, tela, papel, aparelho, foto_path, status, membro_id from ra_relatos where criado_em > $1 order by criado_em desc limit 1`, [t0]);
  conferir(r, 'o relato não foi gravado');
  igual([r.tipo, r.texto, r.status, r.membro_id], ['sugestao', 'Queria escolher a cor do meu perfil pelo celular.', 'novo', M.Caio], 'relato gravado');
  conferir(/^Hoje \(\/hoje\)$/.test(r.tela) && /Android · Chrome · no navegador · 390×844/.test(r.aparelho), `tela/aparelho gravados errado: ${r.tela} / ${r.aparelho}`);
  conferir(comPrint === !!r.foto_path, `print na folha: ${comPrint}; imagem gravada: ${r.foto_path}`);
  await f.locator('button:has-text("Fechar")').click();
  return `menu: [${itens.map((i) => i.replace(/\s+/g, ' ').trim()).join(', ')}]; print da tela: ${comPrint ? 'sim' : 'NÃO (o app não conseguiu tirar o print neste navegador)'}; confirmação "${okTxt}"; gravado como ${r.papel} em "${r.tela}", ${r.aparelho}`;
});

await c('B14', 'O administrador geral recebe o aviso do relato, abre a lista e vê texto, pessoa, tela e imagem; quem não é administrador não entra', async () => {
  const adm = await t.abrirComo('admin');
  telaAtual = adm.page;
  const admId = (await um(`select id from ra_membros where lower(email)=lower($1)`, [t.EMAILS.admin])).id;
  const av = await ultimoAviso(admId, t0, /^Nova sugestão de Caio$/);
  conferir(av && av.link === '/config/relatos', 'o administrador não recebeu o aviso certo: ' + JSON.stringify(av));
  await adm.page.goto(`${APP}/notificacoes/abrir?id=${av.id}`);
  await adm.page.waitForURL((u) => u.pathname === '/config/relatos', { timeout: 15000 });
  await adm.page.waitForLoadState('networkidle').catch(() => {});
  await adm.page.waitForTimeout(800);
  await foto(adm.page, '05b/B14-relatos-admin');
  const txt = await texto(adm.page, 'main');
  conferir(/Queria escolher a cor do meu perfil pelo celular\./.test(txt) && /Caio/.test(txt) && /Hoje \(\/hoje\)/.test(txt), 'a lista não mostra o relato completo: ' + txt.slice(0, 300));
  const imgs = await adm.page.evaluate(() => [...document.querySelectorAll('main img')].map((i) => ({ ok: i.complete && i.naturalWidth > 0, w: i.naturalWidth })));
  await ir(pai, '/config/relatos');
  const paiUrl = new URL(pai.page.url()).pathname;
  conferir(paiUrl !== '/config/relatos', 'um Responsável comum abriu a lista de relatos de todos os grupos');
  const direto = await apiPai.rpc('ra_relatos_lista');
  conferir(direto.st >= 400 || (Array.isArray(direto.b) && direto.b.length === 0), 'um Responsável comum leu os relatos direto pelo banco: ' + JSON.stringify(direto.b).slice(0, 200));
  const tabela = await apiPai.get('ra_relatos?select=texto');
  conferir(!Array.isArray(tabela.b) || tabela.b.every((r) => false) || tabela.b.length === 0, 'um Responsável comum leu a tabela de relatos: ' + JSON.stringify(tabela.b).slice(0, 200));
  await adm.ctx.close();
  telaAtual = pai.page;
  return `imagens na lista: ${imgs.length} (${imgs.filter((i) => i.ok).length} carregaram); Responsável comum foi levado para ${paiUrl}; leitura direta: rpc ${direto.st}, tabela ${tabela.st} (${Array.isArray(tabela.b) ? tabela.b.length : '-'} linhas)`;
});

// arruma a casa: ficam só os aparelhos bons de cada pessoa, para as próximas baterias
await sql(`delete from ra_push_inscricoes where endpoint not in ($1,$2,$3)`, [AP['pai-a'].endpoint, AP['lia-a'].endpoint, AP['caio-a'].endpoint]);
await sql(`update ra_notificacoes set push_em=now() where push_em is null`);
nota('B99', 'Resumo 05b', `aparelhos que ficaram: ${(await sql(`select m.nome from ra_push_inscricoes i join ra_membros m on m.id=i.membro_id order by 1`)).map((r) => r.nome).join(', ')}; avisos enviados ao serviço falso nesta bateria: ${lerPush().length}`);
await t.fechar();
