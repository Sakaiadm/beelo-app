// @arquivo  t.mjs: utilidades comuns dos roteiros (banco, API como usuário, navegador e registro dos resultados).
// @tipo     teste
// @usa      pg, playwright, $W/segredos.env
// @usado-por todos os roteiros de h/
// Utilidades comuns dos testes: banco (visão de administrador, só para preparar e conferir), API como usuário,
// navegador (Playwright) e registro dos resultados.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import pg from 'pg';

const require = createRequire(import.meta.url);
// O Playwright vem do ambiente (não é dependência do app): primeiro o que o Node achar, depois a pasta PW_ROOT.
let pw; try { pw = require('playwright'); } catch { pw = createRequire((process.env.PW_ROOT || '/opt/node-tools') + '/')('playwright'); }
export const { chromium, devices } = pw;

// H = pasta dos roteiros (testes/bateria/h, dentro do repositório). W = pasta de trabalho, FORA do repositório
// (resultados, logins guardados, segredos de teste): vem do env.sh; sem ele, é o mesmo lugar fixo de lá.
export const H = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
export const W = process.env.W || '/var/tmp/beelo-teste';
// O app é aberto por um proxy que junta a resposta inteira antes de entregar (como o nginx do servidor de verdade).
// APP_DIRETO repassa aos pedaços (como o Caddy): usado só para medir o botão que fica girando.
export const APP = 'http://localhost:3201';
export const APP_DIRETO = 'http://localhost:3202';
export const API = 'http://127.0.0.1:54321';
export const OUT = `${W}/out`;
const seg = Object.fromEntries(fs.readFileSync(`${W}/segredos.env`, 'utf8').split('\n').filter(Boolean).map((l) => l.replace(/^export /, '').split(/=(.*)/s).slice(0, 2)));
export const ANON = seg.ANON_KEY;
export const SEGREDOS = seg;
fs.mkdirSync(`${OUT}/telas`, { recursive: true });
fs.mkdirSync(`${W}/run/estados`, { recursive: true });

// ───────── banco (como postgres: só para preparar cenário e conferir o resultado) ─────────
pg.types.setTypeParser(20, (v) => Number(v));
pg.types.setTypeParser(1082, (v) => v); // date como texto
export const pool = new pg.Pool({ host: '127.0.0.1', port: 54329, user: 'postgres', database: 'ra', max: 4 });
pool.on('error', (e) => console.error('conexão do banco caiu: ' + e.message));
export const sql = async (q, p = []) => (await pool.query(q, p)).rows;
export const um = async (q, p = []) => (await pool.query(q, p)).rows[0];

// ───────── registro ─────────
const ARQ = `${OUT}/resultados.jsonl`;
let suite = 'geral';
export const definirSuite = (s) => { suite = s; };
export function registrar(r) {
  const linha = { t: new Date().toISOString(), suite, ...r };
  fs.appendFileSync(ARQ, JSON.stringify(linha) + '\n');
  const marca = r.ok === true ? '✓' : r.ok === false ? '✗' : '•';
  console.log(`${marca} [${suite}] ${r.id || ''} ${r.titulo}${r.detalhe ? ' :: ' + String(r.detalhe).slice(0, 300) : ''}`);
}
// Um caso de teste: passa se fn não lançar erro. O que fn devolver vira detalhe.
export async function caso(id, titulo, fn, extra = {}) {
  try {
    const d = await fn();
    registrar({ id, titulo, ok: true, detalhe: d === undefined ? undefined : typeof d === 'string' ? d : JSON.stringify(d), ...extra });
    return true;
  } catch (e) {
    registrar({ id, titulo, ok: false, detalhe: String(e?.message || e).split('\n').slice(0, 6).join(' | '), ...extra });
    return false;
  }
}
export const nota = (id, titulo, detalhe, extra = {}) => registrar({ id, titulo, detalhe, ok: null, ...extra });
export function conferir(cond, msg) { if (!cond) throw new Error(msg); }
export const igual = (a, b, msg = '') => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${msg} esperado ${JSON.stringify(b)}, veio ${JSON.stringify(a)}`); };
export const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

// ───────── login direto na API (para os testes de API e para montar cookies) ─────────
export async function correio() { return (await fetch(`${API}/x/correio`)).json(); }
export async function ultimoLink(email) {
  const todos = (await correio()).filter((m) => m.para === email.toLowerCase());
  return todos.length ? todos[todos.length - 1].link : null;
}
export async function sessaoApi(email) {
  const h = { apikey: ANON, 'Content-Type': 'application/json' };
  let r = await fetch(`${API}/auth/v1/otp`, { method: 'POST', headers: h, body: JSON.stringify({ email, create_user: true }) });
  if (!r.ok) throw new Error(`otp ${r.status} ${await r.text()}`);
  const link = await ultimoLink(email);
  const token_hash = new URL(link).searchParams.get('token_hash');
  r = await fetch(`${API}/auth/v1/verify`, { method: 'POST', headers: h, body: JSON.stringify({ type: 'email', token_hash }) });
  if (!r.ok) throw new Error(`verify ${r.status} ${await r.text()}`);
  return r.json();
}
// Cliente da API como um usuário (ou anônimo, sem token).
export function api(token) {
  const cab = (extra = {}) => ({ apikey: ANON, ...(token ? { Authorization: `Bearer ${token}` } : {}), 'Content-Type': 'application/json', ...extra });
  const ler = async (r) => { const t = await r.text(); let b = null; try { b = t ? JSON.parse(t) : null; } catch { b = t; } return { st: r.status, b, cr: r.headers.get('content-range') }; };
  return {
    get: async (caminho, extra) => ler(await fetch(`${API}/rest/v1/${caminho}`, { headers: cab(extra) })),
    post: async (caminho, corpo, prefer = 'return=representation') => ler(await fetch(`${API}/rest/v1/${caminho}`, { method: 'POST', headers: cab({ Prefer: prefer }), body: JSON.stringify(corpo) })),
    patch: async (caminho, corpo, prefer = 'return=representation') => ler(await fetch(`${API}/rest/v1/${caminho}`, { method: 'PATCH', headers: cab({ Prefer: prefer }), body: JSON.stringify(corpo) })),
    del: async (caminho, prefer = 'return=representation') => ler(await fetch(`${API}/rest/v1/${caminho}`, { method: 'DELETE', headers: cab({ Prefer: prefer }) })),
    rpc: async (nome, args = {}) => ler(await fetch(`${API}/rest/v1/rpc/${nome}`, { method: 'POST', headers: cab(), body: JSON.stringify(args) })),
    arq: async (metodo, caminho, corpo, tipo) => ler(await fetch(`${API}/storage/v1/${caminho}`, { method: metodo, headers: { apikey: ANON, ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(tipo ? { 'Content-Type': tipo } : {}) }, body: corpo })),
  };
}

// ───────── navegador ─────────
let _nav = null;
export async function navegador() { if (!_nav) _nav = await chromium.launch(); return _nav; }
export async function fechar() { if (_nav) await _nav.close(); _nav = null; await pool.end().catch(() => {}); }

export const CELULAR = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36' };
export const PEQUENO = { ...CELULAR, viewport: { width: 320, height: 640 } };
export const PC = { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 };

// Cookie de login no formato do @supabase/ssr (para abrir o app já logado, sem repetir o link por e-mail em todo teste).
export function cookiesDeSessao(s) {
  const valor = 'base64-' + Buffer.from(JSON.stringify(s)).toString('base64url');
  const TAM = 3180, nome = 'sb-127-auth-token';
  const base = { domain: 'localhost', path: '/', httpOnly: false, secure: false, sameSite: 'Lax', expires: Math.floor(Date.now() / 1000) + 400 * 86400 };
  if (valor.length <= TAM) return [{ name: nome, value: valor, ...base }];
  const out = []; for (let i = 0; i * TAM < valor.length; i++) out.push({ name: `${nome}.${i}`, value: valor.slice(i * TAM, (i + 1) * TAM), ...base });
  return out;
}
const LOGNAV = `${OUT}/navegador.jsonl`;
// Abre um contexto (aparelho) e uma página. opcoes: { sessao, tema: 'claro'|'escuro', aparelho, etiqueta, cookies }
// sw: false (padrão) desliga o serviço de fundo do app neste "aparelho", para a tela vir sempre do servidor
// (o serviço de fundo mostra a cópia guardada de Hoje/Painel; isso é testado à parte, com sw: true).
export async function abrir({ sessao, tema = 'claro', aparelho = CELULAR, etiqueta = '', cookies = [], estado, sw = false } = {}) {
  const nav = await navegador();
  const ctx = await nav.newContext({ ...aparelho, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo', colorScheme: tema === 'escuro' ? 'dark' : 'light', serviceWorkers: sw ? 'allow' : 'block', ...(estado ? { storageState: estado } : {}) });
  const cks = [{ name: 'tema', value: tema, domain: 'localhost', path: '/' }, ...cookies];
  if (sessao) cks.push(...cookiesDeSessao(sessao));
  await ctx.addCookies(cks);
  const page = await ctx.newPage();
  page.setDefaultTimeout(12000);
  const anotar = (tipo, txt) => fs.appendFileSync(LOGNAV, JSON.stringify({ t: new Date().toISOString(), suite, etiqueta, url: page.url(), tipo, txt: String(txt).slice(0, 600) }) + '\n');
  page.on('console', (m) => { if (m.type() === 'error') anotar('console', m.text()); });
  page.on('pageerror', (e) => anotar('erro-js', e.message));
  page.on('requestfailed', (r) => { const f = r.failure()?.errorText || ''; if (!/ERR_ABORTED/.test(f)) anotar('pedido-falhou', `${r.method()} ${r.url()} ${f}`); });
  page.on('response', (r) => { if (r.status() >= 400 && !/favicon/.test(r.url())) anotar('http', `${r.status()} ${r.request().method()} ${r.url()}`); });
  return { ctx, page };
}
// @cuidado  Desde 04/12 a tela Entrar tem duas abas: "Google" (a que abre) e "Link por e-mail". O campo do e-mail só existe
//           na segunda. Quem chega por convite, com e-mail no endereço ou com link vencido já cai nela.
//           O toque na aba é repetido porque, logo que a tela abre, ela ainda pode não responder ao toque.
export async function abaEmail(page) {
  for (let i = 0; i < 24 && !(await page.locator('#email').count()); i++) {
    await page.getByRole('tab', { name: 'Link por e-mail' }).click({ timeout: 2000 }).catch(() => {});
    await page.waitForTimeout(250);
  }
  await page.waitForSelector('#email');
}
// Entrar pela tela de verdade: digita o e-mail, pede o link e abre o link "do e-mail".
export async function entrarPelaTela(page, email) {
  await page.goto(`${APP}/login`);
  await abaEmail(page);
  await page.fill('#email', email);
  await page.click('button:has-text("Receber link de entrada por e-mail")');
  await page.waitForSelector('text=Abra seu e-mail');
  const link = await ultimoLink(email);
  await page.goto(link);
  await page.waitForLoadState('networkidle').catch(() => {});
  return link;
}
export async function foto(page, nome, opcoes = {}) {
  const arq = `${OUT}/telas/${nome}.png`;
  fs.mkdirSync(path.dirname(arq), { recursive: true });
  await page.screenshot({ path: arq, fullPage: opcoes.inteira !== false, animations: 'disabled', ...opcoes.pw });
  return arq;
}
export const texto = async (page, sel = 'body') => (await page.locator(sel).first().innerText()).replace(/\s+/g, ' ').trim();
export async function esperarTexto(page, t, ms = 12000) { await page.getByText(t, { exact: false }).first().waitFor({ timeout: ms }); }
// A página terminou de enviar uma ação (server action do Next): espera os formulários saírem do "enviando".
export async function assentar(page, ms = 600) { await page.waitForLoadState('networkidle').catch(() => {}); await page.waitForFunction(() => !document.querySelector('form[aria-busy="true"]'), null, { timeout: 15000 }).catch(() => {}); await page.waitForTimeout(ms); }

// ───────── e-mails de convite (servidor de e-mail falso do próprio repositório) ─────────
function decodQP(s) {
  const t = s.replace(/=\r?\n/g, '');
  const bytes = [];
  for (let i = 0; i < t.length; i++) {
    if (t[i] === '=' && /^[0-9A-Fa-f]{2}$/.test(t.substr(i + 1, 2))) { bytes.push(parseInt(t.substr(i + 1, 2), 16)); i += 2; } else bytes.push(...Buffer.from(t[i], 'utf8'));
  }
  return Buffer.from(bytes).toString('utf8');
}
const decodCab = (v) => String(v || '').replace(/=\?([^?]+)\?([QBqb])\?([^?]*)\?=(\s+(?==\?))?/g, (_, cs, enc, txt) => (enc.toUpperCase() === 'B' ? Buffer.from(txt, 'base64').toString('utf8') : decodQP(txt.replace(/_/g, ' '))));
const lerCab = (t) => { const c = {}; for (const l of t.replace(/\n[ \t]+/g, ' ').split('\n')) { const i = l.indexOf(':'); if (i > 0) c[l.slice(0, i).toLowerCase()] = l.slice(i + 1).trim(); } return c; };
export function emailsEnviados() {
  let todos = [];
  try { todos = JSON.parse(fs.readFileSync('/tmp/emails-teste.json', 'utf8')); } catch {}
  return todos.map((m) => {
    const i = m.corpo.indexOf('\n\n');
    const cab = lerCab(m.corpo.slice(0, i)); const corpo = m.corpo.slice(i + 2);
    const partes = {};
    const ler = (c, t) => { const tipo = (c['content-type'] || 'text/plain').split(';')[0].trim(); const cte = (c['content-transfer-encoding'] || '').toLowerCase(); partes[tipo] = cte === 'base64' ? Buffer.from(t.replace(/\s+/g, ''), 'base64').toString('utf8') : cte === 'quoted-printable' ? decodQP(t) : t; };
    const b = (cab['content-type'] || '').match(/boundary="?([^";]+)"?/);
    if (b) for (const p of corpo.split('--' + b[1])) { const j = p.indexOf('\n\n'); if (j >= 0) ler(lerCab(p.slice(0, j).trim()), p.slice(j + 2)); } else ler(cab, corpo);
    const texto = partes['text/plain'] || '';
    return { para: ((m.para[0] || '').match(/<([^>]+)>/)?.[1] || '').toLowerCase(), de: decodCab(cab.from), assunto: decodCab(cab.subject), texto, html: partes['text/html'] || '', link: (texto.match(/Abra: (\S+)/) || [])[1] || null };
  });
}
export const emailsPara = (email) => emailsEnviados().filter((m) => m.para === email.toLowerCase());
export const ultimoConvite = (email) => { const t = emailsPara(email); return t.length ? t[t.length - 1] : null; };

// ───────── atalhos de tela ─────────
export const erroForm = async (page, ms = 8000) => { const l = page.locator('.aviso.erro[role=alert]').first(); await l.waitFor({ timeout: ms }); return (await l.innerText()).trim(); };
export const okForm = async (page, ms = 8000) => { const l = page.locator('.aviso.ok[role=status]').first(); await l.waitFor({ timeout: ms }); return (await l.innerText()).trim(); };
// @cuidado  Desde 04/12 desligar algumas chaves pergunta antes, no balão padrão das confirmações (ex.: "Tirar o acesso?").
//           Quando o balão aparece, o atalho confirma no botão vermelho ("Sim, ...").
export async function simDoBalao(page, ms = 800) {
  const sim = page.locator('.balao button.btn.perigo').first();
  if (!(await sim.waitFor({ state: 'visible', timeout: ms }).then(() => true).catch(() => false))) return false;
  await sim.click();
  await page.locator('.balao').first().waitFor({ state: 'detached', timeout: 6000 }).catch(() => {});
  return true;
}
export async function chave(page, rotulo, ligar) {
  const c = () => page.locator(`[role=switch][aria-label="${rotulo}"]`).first();
  await c().waitFor();
  if (((await c().getAttribute('aria-checked')) === 'true') !== ligar) { await c().click(); await simDoBalao(page); }
  return (await c().getAttribute('aria-checked')) === 'true';
}
export const salvarEstado = async (ctx, nome) => { const arq = `${W}/run/estados/${nome}.json`; await ctx.storageState({ path: arq }); return arq; };
export const estadoDe = (nome) => `${W}/run/estados/${nome}.json`;
// Abre o app como uma das pessoas de teste, com um login NOVO (o login guardado em arquivo vence em 1 hora e a
// renovação dele só vale uma vez). Mantém do arquivo o que não é login (tema, tela inicial, dados guardados no aparelho).
export const EMAILS = { pai: 'pai.teste@beelo.test', mae: 'mae.teste@beelo.test', lia: 'lia.teste@beelo.test', caio: 'caio.teste@beelo.test', vovo: 'vovo.teste@beelo.test', admin: 'admin.teste@beelo.test', vizinho: 'vizinho.teste@beelo.test' };
export async function abrirComo(nome, opcoes = {}) {
  const sessao = await sessaoApi(EMAILS[nome]);
  let estado;
  try { estado = JSON.parse(fs.readFileSync(estadoDe(nome), 'utf8')); estado.cookies = estado.cookies.filter((c) => !c.name.startsWith('sb-') && c.name !== 'tema'); } catch { estado = undefined; }
  const r = await abrir({ ...opcoes, sessao, estado, etiqueta: opcoes.etiqueta || nome });
  r.sessao = sessao;
  return r;
}
// Convidado entra pela primeira vez: abre o link do convite, pede o link de entrada, aceita os termos.
export async function entrarComoConvidado(page, email, { aceitar = true } = {}) {
  const c = ultimoConvite(email);
  if (!c?.link) throw new Error('sem e-mail de convite para ' + email);
  await page.goto(c.link);
  await abaEmail(page);
  const banner = await texto(page);
  await page.click('button:has-text("Receber link de entrada por e-mail")');
  await page.waitForSelector('text=Abra seu e-mail');
  await page.goto(await ultimoLink(email));
  await page.waitForURL((u) => u.pathname !== '/' && !u.pathname.startsWith('/auth'), { timeout: 20000 }).catch(() => {});
  await page.waitForLoadState('networkidle').catch(() => {});
  if (aceitar && /\/aceite/.test(page.url())) {
    for (const cx of await page.locator('form input[type=checkbox]').all()) await cx.check();
    await page.click('button:has-text("Continuar")');
    await page.waitForURL((u) => !/^\/(aceite)?$/.test(u.pathname), { timeout: 20000 });
    await page.waitForLoadState('networkidle').catch(() => {});
  }
  return banner;
}

// ───────── tarefas (atalhos de tela) ─────────
// Preenche e salva o formulário "Nova tarefa" como a pessoa faria. Devolve a URL para onde o app levou.
export async function novaTarefa(page, o) {
  await page.goto(`${APP}/tarefas/nova?volta=${encodeURIComponent(o.volta || '/painel')}${o.d ? `&d=${o.d}` : ''}`);
  await page.waitForSelector('#titulo');
  if (o.chegada) await page.click('[role=radiogroup][aria-label=Tipo] button:has-text("Chegada")');
  await page.fill('#titulo', o.titulo);
  if (o.para) await page.selectOption('#responsavel', { label: o.para });
  if (o.repetir) await escolherRepetir(page, o.repetir, o.dias);
  if (o.hora) await porHorario(page, '#horario', o.hora, o.fim);
  if (o.cat) { await page.click('#categoria'); await page.locator('.cat-painel button[role=radio]', { hasText: o.cat }).first().click(); }
  if (o.inicio) await page.fill('#data_inicio', o.inicio);
  if (o.termina) { await page.click('#fim_data'); await page.fill('input#fim_data', o.termina); }
  for (const [k, n] of [['foto', 'exige_foto'], ['adiar', 'permite_adiar'], ['livre', 'adiar_livre'], ['justif', 'exige_justificativa'], ['prio', 'prioritaria']]) if (o[k]) await page.locator(`input[name=${n}]`).check();
  if (o.lembrete) await page.locator('[role=radiogroup][aria-label="Lembrete extra"] button', { hasText: o.lembrete }).click();
  if (o.chegada && o.lembrarPessoa === false) await page.locator('input[name=chegada_lembrar]').uncheck();
  if (o.chegada && o.avisarPais) await page.locator('input[name=chegada_avisar_pais]').check();
  if (o.detalhes) await page.fill('#descricao', o.detalhes);
  if (o.antesDeSalvar) await o.antesDeSalvar();
  await page.click('button:has-text("Salvar tarefa")');
  if (o.esperaErro) return erroForm(page);
  await page.waitForURL((u) => !u.pathname.startsWith('/tarefas/nova'), { timeout: 20000 });
  await page.waitForLoadState('networkidle').catch(() => {});
  return page.url();
}
export async function escolherRepetir(page, repetir, dias) {
  await page.click('#repetir');
  const f = page.locator('.folha[role=dialog]');
  await f.waitFor();
  if (repetir === 'Personalizar') {
    await f.locator('.folha-lista button', { hasText: 'Personalizar' }).click();
    const nomes = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
    // marca primeiro os que faltam e depois desmarca os que sobram (o último dia não desmarca)
    for (const liga of [true, false]) for (let i = 0; i < 7; i++) {
      const b = f.locator('button[role=checkbox]', { hasText: nomes[i] });
      const on = (await b.getAttribute('aria-checked')) === 'true';
      if (liga && dias.includes(i) && !on) await b.click();
      if (!liga && !dias.includes(i) && on) await b.click();
    }
    await f.locator('.folha-volta').click();
    await f.locator('.folha-volta').click();
  } else await f.locator('.folha-lista button', { hasText: repetir }).first().click();
  await f.waitFor({ state: 'detached' });
}
export async function digitarHora(page, f, hhmm) {
  const [h, m] = hhmm.split(':');
  await f.locator('input[aria-label="Hora"]').click(); await page.keyboard.type(h, { delay: 40 }); await page.waitForTimeout(150);
  const noMin = await page.evaluate(() => document.activeElement?.getAttribute('aria-label') === 'Minutos');
  if (!noMin) await f.locator('input[aria-label="Minutos"]').click();
  await page.keyboard.press('Control+A'); await page.keyboard.type(m, { delay: 40 }); await page.waitForTimeout(180);
}
export async function porHorario(page, sel, hora, fim) {
  await page.click(sel);
  const f = page.locator('.folha[role=dialog]');
  await f.waitFor();
  // digita como no celular: toca na hora e digita os 4 números em seguida (com 2 números na hora o app pula sozinho para os minutos)
  const digitar = async (hhmm) => { await digitarHora(page, f, hhmm); };
  await digitar(hora);
  if (fim) { await f.locator('button:has-text("Com intervalo")').click(); await f.locator('.hs-abas button').nth(1).click(); await page.waitForTimeout(150); await digitar(fim); }
  await f.locator('button', { hasText: /^Pronto$/ }).click();
  await f.waitFor({ state: 'detached' });
}
// A tela cabe na largura do celular? (sem rolagem para o lado)
export const estouro = (page) => page.evaluate(() => ({ larg: document.documentElement.scrollWidth, tela: innerWidth, sobra: document.documentElement.scrollWidth - innerWidth }));
// Acerta a data de um arquivo pela hora de TESTE (o arquivo nasce com a hora de verdade do sistema, que é outra: ver env.sh).
// Sem isso, uma foto "de agora" parece de outro dia para o app. minAtras: quantos minutos antes de agora.
export const tocar = (p, minAtras = 0) => { const d = new Date(Date.now() - minAtras * 60000); fs.utimesSync(p, d, d); return p; };
export const hojeBR = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
export const agoraBR = () => new Date().toLocaleTimeString('en-GB', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' });
export const maisDias = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
