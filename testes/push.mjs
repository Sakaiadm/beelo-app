// @arquivo  push.mjs: testa a fila e o envio de avisos no celular (criptografia real) e o service worker.
// @tipo     teste
// @usa      lib/despachante.js (parte A, sem navegador nem banco); app no ar em 127.0.0.1:3100 + Playwright (parte B)
// @cuidado  a parte A usa um banco de mentira na porta 54399 que só anota o que o app pede. As regras do banco de verdade
//           (fila por aparelho, espera depois de falha) são conferidas em supabase/testes/trilha_correcoes_0312.sql.
// Uso: node testes/push.mjs            (A e B; a B precisa de PW_ROOT=<pasta com playwright> e do app no ar)
//      SO=A node testes/push.mjs       (só a fila e o envio)
import http from 'node:http'; import crypto from 'node:crypto'; import { createRequire } from 'node:module';
import webpush from 'web-push';
import { processarFila } from '../lib/despachante.js';
let falhas = 0; const linhas = [];
const ok = (c, nome, extra = '') => { if (!c) falhas++; linhas.push(`${c ? 'OK   ' : 'FALHA'} ${nome}${c ? '' : ' | ' + extra}`); };

// ---------- A. fila + envio ----------
// @regra T6 e T3 (testes de 03/12): cada linha da fila é UM aviso para UM aparelho. O que chegou é contado por aparelho,
//        o aparelho que falha espera e não segura os avisos dos outros.
const vapid = webpush.generateVAPIDKeys();
webpush.setVapidDetails('https://beeloapp.com', vapid.publicKey, vapid.privateKey);
const aparelho = () => { const e = crypto.createECDH('prime256v1'); e.generateKeys(); return { p256dh: e.getPublicKey().toString('base64url'), auth: crypto.randomBytes(16).toString('base64url') }; };
const A = aparelho(), B = aparelho(), C = aparelho(), D = aparelho();
const N = (x) => `00000000-0000-0000-0000-0000000000${x}`;
const BOM = N('b1'), MORTO = N('b2'), INSTAVEL = N('b3'), RECUSA = N('b4');
const fila = [
  // O mesmo aviso (a1) vai para dois aparelhos da mesma pessoa: um bom e um instável.
  { notif_id: N('a1'), inscricao_id: BOM, titulo: 'Eduardo concluiu: Arrumar quarto (com foto)', link: '/painel', endpoint: 'https://fcm.googleapis.com/fcm/send/ok', ...A, nao_lidas: 3 },
  { notif_id: N('a1'), inscricao_id: INSTAVEL, titulo: 'Eduardo concluiu: Arrumar quarto (com foto)', link: '/painel', endpoint: 'https://fcm.googleapis.com/fcm/send/instavel', ...C, nao_lidas: 3 },
  { notif_id: N('a2'), inscricao_id: MORTO, titulo: 'Aviso para aparelho morto', link: '/painel', endpoint: 'https://fcm.googleapis.com/fcm/send/morto', ...B, nao_lidas: 1 },
  { notif_id: N('a3'), inscricao_id: INSTAVEL, titulo: 'Segundo aviso do aparelho instável', link: '/painel', endpoint: 'https://fcm.googleapis.com/fcm/send/instavel', ...C, nao_lidas: 3 },
  { notif_id: N('a4'), inscricao_id: RECUSA, titulo: 'Aviso recusado de vez', link: '/painel', endpoint: 'https://fcm.googleapis.com/fcm/send/recusa', ...D, nao_lidas: 1 },
  { notif_id: N('a5'), inscricao_id: BOM, titulo: 'Segundo aviso do aparelho bom', link: '/agenda', endpoint: 'https://fcm.googleapis.com/fcm/send/ok', ...A, nao_lidas: 3 },
];
// Banco de mentira: `semFilaNova` imita o banco que ainda não recebeu o SQL 0045 (função não existe = 404).
let semFilaNova = false;
const chamadas = [];
const srv = http.createServer((req, res) => { let b = ''; req.on('data', (c) => (b += c)); req.on('end', () => {
  const nome = req.url.split('/').pop(); chamadas.push({ nome, corpo: JSON.parse(b || '{}'), apikey: req.headers.apikey });
  if (nome === 'ra_push_fila' && semFilaNova) { res.writeHead(404, { 'content-type': 'application/json' }); res.end(JSON.stringify({ code: 'PGRST202', message: 'Could not find the function public.ra_push_fila' })); return; }
  res.writeHead(200, { 'content-type': 'application/json' });
  res.end(nome === 'ra_push_fila' ? JSON.stringify(fila) : nome === 'ra_push_pendentes' ? JSON.stringify(fila.slice(0, 3).map(({ inscricao_id, ...l }) => l)) : '');
}); });
await new Promise((ok2) => srv.listen(54399, '127.0.0.1', ok2));
const detalhes = []; const tentativas = [];
const enviar = async (sub, texto, opcoes) => {
  tentativas.push(sub.endpoint.split('/').pop());
  if (sub.endpoint.endsWith('/morto')) throw Object.assign(new Error('gone'), { statusCode: 410 });
  if (sub.endpoint.endsWith('/instavel')) throw Object.assign(new Error('x'), { statusCode: 503 });
  if (sub.endpoint.endsWith('/recusa')) throw Object.assign(new Error('x'), { statusCode: 403 });
  const d = await webpush.generateRequestDetails(sub, texto, opcoes);   // criptografa de verdade
  detalhes.push({ d, texto, opcoes });
};
const base = { url: 'http://127.0.0.1:54399', chave: 'anon', segredo: 'segredo-de-teste', enviar, log: { warn() {} } };
const r = await processarFila(base);
const concl = chamadas.find((c) => c.nome === 'ra_push_concluir2')?.corpo;
const par = (n, i) => !!concl?.p_enviados?.some((x) => x.n === n && x.i === i);
ok(chamadas[0]?.nome === 'ra_push_fila' && chamadas[0].corpo.p_segredo === 'segredo-de-teste' && chamadas[0].apikey === 'anon', 'A1 Pede a fila ao banco com o segredo e a chave pública');
ok(r.enviados === 2 && detalhes.length === 2, 'A2 Envia os avisos para o aparelho bom', JSON.stringify(r));
const texto = JSON.parse(detalhes[0]?.texto || '{}');
ok(texto.corpo === fila[0].titulo && texto.badge === 3 && texto.url === '/notificacoes/abrir?id=' + fila[0].notif_id, 'A3 Mensagem leva o texto, o número do ícone e o link que marca como lida', detalhes[0]?.texto);
ok(/^vapid /i.test(detalhes[0]?.d.headers.Authorization || '') && Buffer.isBuffer(detalhes[0]?.d.body) && detalhes[0].d.headers['Content-Encoding'] === 'aes128gcm', 'A4 Mensagem sai assinada (VAPID) e criptografada', JSON.stringify(detalhes[0]?.d.headers));
ok(concl && concl.p_mortos.length === 1 && concl.p_mortos[0] === MORTO, 'A5 Aparelho que não existe mais (410) é mandado remover', JSON.stringify(concl));
ok(concl && concl.p_falhas.length === 1 && concl.p_falhas[0] === INSTAVEL && !par(N('a1'), INSTAVEL) && !par(N('a3'), INSTAVEL), 'A6 Falha passageira (503): o aparelho vai para a lista de espera e os avisos dele continuam guardados', JSON.stringify(concl));
ok(par(N('a1'), BOM) && par(N('a5'), BOM), 'A7 O mesmo aviso em dois aparelhos: o que chegou no aparelho bom é anotado, mesmo com o outro falhando', JSON.stringify(concl?.p_enviados));
ok(tentativas.filter((t) => t === 'instavel').length === 1, 'A8 Aparelho que falhou não é tentado de novo na mesma volta (não segura os outros)', tentativas.join(','));
ok(par(N('a4'), RECUSA) && !concl.p_falhas.includes(RECUSA) && !concl.p_mortos.includes(RECUSA), 'A9 Recusa definitiva (403) não fica repetindo: o aviso é dado como entregue para aquele aparelho', JSON.stringify(concl));
ok(detalhes.every((x) => x.opcoes?.timeout === 10000) && r.mortos === 1 && r.falhas === 1, 'A10 Cada envio tem limite de 10 s, e a volta conta 1 aparelho removido e 1 em espera', JSON.stringify(r));
// Banco ainda sem o SQL 0045: o app continua enviando pelo caminho antigo.
semFilaNova = true; chamadas.length = 0; detalhes.length = 0;
const r2 = await processarFila(base);
const antiga = chamadas.find((c) => c.nome === 'ra_push_concluir')?.corpo;
ok(chamadas.map((c) => c.nome).join(',') === 'ra_push_fila,ra_push_pendentes,ra_push_concluir' && r2.enviados === 1
  && antiga?.p_notif_ids?.includes(N('a2')) && !antiga.p_notif_ids.includes(N('a1')) && antiga.p_mortos?.[0]?.endsWith('/morto'),
  'A11 Banco ainda sem a fila nova: o envio segue pelo caminho antigo, sem parar', JSON.stringify({ nomes: chamadas.map((c) => c.nome), r2, antiga }));
// Outro erro do banco (ex.: fora do ar) NÃO cai no caminho antigo: a volta falha e tenta de novo na próxima.
srv.close(); await new Promise((ok2) => setTimeout(ok2, 100));
let erro = null; try { await processarFila(base); } catch (e) { erro = e; }
ok(!!erro, 'A12 Banco fora do ar: a volta dá erro e nada é dado como enviado');
if (process.env.SO === 'A') { console.log(linhas.join('\n') + `\n\nPush (só a fila): ${linhas.length}  Falhas: ${falhas}`); process.exit(falhas ? 1 : 0); }

// ---------- B. serviço de fundo no navegador ----------
const { chromium } = createRequire((process.env.PW_ROOT || process.cwd()) + '/')('playwright');
const BASE = 'http://127.0.0.1:3100';
const sess = (t) => 'base64-' + Buffer.from(JSON.stringify({ access_token: t, token_type: 'bearer', expires_in: 3600, expires_at: 4102444800, refresh_token: 'r', user: { id: 'x' } })).toString('base64url');
const browser = await chromium.launch({ channel: 'chromium' });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
await ctx.grantPermissions(['notifications'], { origin: BASE });
await ctx.addCookies([{ name: 'sb-127-auth-token', value: sess('tok-pai'), url: BASE }]);
const page = await ctx.newPage();
const erros = []; page.on('pageerror', (e) => erros.push(e.message));
await page.goto(BASE + '/perfil', { waitUntil: 'networkidle' });
// O cartão "Avisos" do perfil tem a chave "Receber avisos neste aparelho" (antes era o botão "Ativar avisos neste aparelho").
const chaveAvisos = page.getByRole('switch', { name: 'Receber avisos neste aparelho' });
await chaveAvisos.or(page.getByText('ainda não foram ligados no servidor')).first().waitFor({ timeout: 4000 }).catch(() => {});
ok(await page.getByRole('heading', { name: 'Avisos', exact: true }).count() > 0, 'B1 Cartão "Avisos" aparece no perfil');
ok(await chaveAvisos.count() === 1 || await page.getByText('ainda não foram ligados no servidor').count() === 1, 'B2 Mostra a chave "Receber avisos neste aparelho" (ou avisa que o servidor ainda não tem as chaves)');
const man = await (await page.request.get(BASE + '/manifest.json')).json();
const imgs = await Promise.all(['/icone-192.png', '/icone-512.png', '/apple-touch-icon.png'].map(async (u) => (await page.request.get(BASE + u)).status()));
ok(man.display === 'standalone' && man.icons.some((i) => i.sizes === '512x512' && i.type === 'image/png') && imgs.every((s) => s === 200), 'B3 App instalável: manifesto e ícones PNG no ar', JSON.stringify(imgs));
const swResp = await page.request.get(BASE + '/sw.js');
ok(swResp.status() === 200 && /javascript/.test(swResp.headers()['content-type'] || ''), 'B4 Serviço de fundo (sw.js) é servido');
const cdp = await ctx.newCDPSession(page);
await cdp.send('ServiceWorker.enable');
let regId; cdp.on('ServiceWorker.workerRegistrationUpdated', (e) => { if (e.registrations?.[0]) regId = e.registrations[0].registrationId; });
await page.evaluate(async () => { await navigator.serviceWorker.register('/sw.js', { scope: '/' }); await navigator.serviceWorker.ready; });
await page.waitForTimeout(1500);
await cdp.send('ServiceWorker.deliverPushMessage', { origin: BASE, registrationId: regId, data: JSON.stringify({ titulo: 'beelo', corpo: 'Eduardo concluiu: Arrumar quarto', url: '/notificacoes/abrir?id=x', badge: 4, tag: 't1' }) });
const p2 = await ctx.newPage(); await p2.goto(BASE + '/privacidade', { waitUntil: 'networkidle' });
let notifs = [];
for (let i = 0; i < 10 && !notifs.length; i++) {
  await p2.waitForTimeout(500);
  notifs = await p2.evaluate(async () => (await (await navigator.serviceWorker.getRegistration('/'))?.getNotifications() || []).map((n) => ({ t: n.title, b: n.body, tag: n.tag, url: n.data?.url })));
}
ok(notifs.length === 1 && notifs[0].b === 'Eduardo concluiu: Arrumar quarto' && notifs[0].url === '/notificacoes/abrir?id=x', 'B5 Chegou o push: o celular mostra o aviso com título e texto', JSON.stringify(notifs));
ok(erros.length === 0, 'B6 Sem erros na tela', erros.join(';'));
await browser.close();
console.log(linhas.join('\n') + `\n\nPush: ${linhas.length}  Falhas: ${falhas}`);
process.exit(0);
