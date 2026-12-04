// @arquivo  ponte.mjs: "Supabase local" só para teste, em cima do Postgres local com as migrações reais.
// @tipo     teste
// @usa      pg, banco local (porta 54329)
// @usado-por h/srv.sh
// ponte.mjs: "Supabase local" só para teste. Fala os três dialetos que o app usa (REST estilo PostgREST,
// login estilo GoTrue e arquivos estilo Storage) em cima de um Postgres local com as migrações reais do beelo.
// A segurança é a do próprio banco: cada pedido roda numa transação com SET LOCAL ROLE (anon/authenticated)
// e request.jwt.claims, igual ao PostgREST. Nada aqui toca na produção.
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';

const PORTA = Number(process.env.PONTE_PORTA || 54321);
const SEGREDO = process.env.JWT_SECRET;
const SITE = (process.env.SITE_URL || 'http://127.0.0.1:3100').replace(/\/$/, '');
const DIR = process.env.PONTE_DIR;
const LOG = process.env.PONTE_LOG;
if (!SEGREDO || !DIR) { console.error('faltam JWT_SECRET e PONTE_DIR'); process.exit(1); }
fs.mkdirSync(path.join(DIR, 'arquivos'), { recursive: true });
const CORREIO = path.join(DIR, 'correio.jsonl');
const cfg = { otpIntervaloSeg: Number(process.env.OTP_INTERVALO_S ?? 60), tokenSeg: 3600 };

pg.types.setTypeParser(20, (v) => v); // bigint como texto
const base = { host: '127.0.0.1', port: 54329, database: 'ra' };
const poolApi = new pg.Pool({ ...base, user: 'authenticator', max: 30 });
const poolAdm = new pg.Pool({ ...base, user: 'postgres', max: 5 });
// @cuidado  Sem estes dois ouvintes, recriar o banco (db-reset.sh derruba as conexões abertas) derrubava a ponte inteira.
poolApi.on('error', (e) => console.error('conexão do banco caiu (api): ' + e.message));
poolAdm.on('error', (e) => console.error('conexão do banco caiu (adm): ' + e.message));

// ───────────── JWT (HS256) ─────────────
const b64u = (x) => Buffer.from(x).toString('base64url');
export function assinar(payload) {
  const h = b64u(JSON.stringify({ alg: 'HS256', typ: 'JWT' })), p = b64u(JSON.stringify(payload));
  return `${h}.${p}.${crypto.createHmac('sha256', SEGREDO).update(`${h}.${p}`).digest('base64url')}`;
}
function conferir(tok) {
  const [h, p, s] = String(tok || '').split('.');
  if (!h || !p || !s) throw Object.assign(new Error('JWSError (CompactDecodeError Invalid number of parts)'), { jwt: true });
  const esperado = crypto.createHmac('sha256', SEGREDO).update(`${h}.${p}`).digest();
  const veio = Buffer.from(s, 'base64url');
  if (veio.length !== esperado.length || !crypto.timingSafeEqual(veio, esperado)) throw Object.assign(new Error('JWSError JWSInvalidSignature'), { jwt: true });
  let c; try { c = JSON.parse(Buffer.from(p, 'base64url').toString()); } catch { throw Object.assign(new Error('JWSError'), { jwt: true }); }
  if (c.exp && c.exp < Date.now() / 1000) throw Object.assign(new Error('JWT expired'), { jwt: true, expirado: true });
  return c;
}

// ───────────── cache do esquema ─────────────
let ESQ = null;
async function carregarEsquema() {
  const cols = (await poolAdm.query(`select c.relname t, a.attname c, format_type(a.atttypid, a.atttypmod) ty from pg_class c join pg_namespace n on n.oid=c.relnamespace
    join pg_attribute a on a.attrelid=c.oid and a.attnum>0 and not a.attisdropped where n.nspname='public' and c.relkind in ('r','v') order by 1, a.attnum`)).rows;
  const fks = (await poolAdm.query(`select o.conname nome, c.relname t, (select array_agg(a.attname::text order by k.i) from unnest(o.conkey) with ordinality k(n,i) join pg_attribute a on a.attrelid=o.conrelid and a.attnum=k.n) cols,
    f.relname rt, (select array_agg(a.attname::text order by k.i) from unnest(o.confkey) with ordinality k(n,i) join pg_attribute a on a.attrelid=o.confrelid and a.attnum=k.n) rcols
    from pg_constraint o join pg_class c on c.oid=o.conrelid join pg_namespace n on n.oid=c.relnamespace join pg_class f on f.oid=o.confrelid where o.contype='f' and n.nspname='public'`)).rows;
  const fns = (await poolAdm.query(`select p.proname nome, p.proretset setof, p.prorettype::regtype::text ret, t.typtype tt, p.pronargdefaults ndef, p.pronargs nargs,
    coalesce(p.proargnames, '{}') nomes, coalesce(p.proargmodes::text[], '{}') modos,
    (select array_agg(format_type(x, null) order by i) from unnest(coalesce(p.proallargtypes, p.proargtypes::oid[])) with ordinality u(x,i)) tipos
    from pg_proc p join pg_namespace n on n.oid=p.pronamespace join pg_type t on t.oid=p.prorettype where n.nspname='public' and p.prokind='f'`)).rows;
  const tabelas = {};
  for (const r of cols) (tabelas[r.t] ||= {})[r.c] = r.ty;
  const funcoes = {};
  for (const f of fns) {
    const ent = [];
    (f.tipos || []).forEach((ty, i) => { const modo = f.modos[i] || 'i'; if (modo === 'i' || modo === 'b' || modo === 'v') ent.push({ nome: f.nomes[i] || `arg${i + 1}`, tipo: ty }); });
    const temOut = f.modos.some((m) => m === 't' || m === 'o' || m === 'b');
    (funcoes[f.nome] ||= []).push({ ...f, ent, obrig: ent.slice(0, ent.length - f.ndef).map((a) => a.nome), composto: f.tt === 'c' || (f.ret === 'record' && temOut) });
  }
  ESQ = { tabelas, fks, funcoes };
}

// ───────────── utilidades ─────────────
const q = (id) => '"' + String(id).replace(/"/g, '""') + '"';
class Erro extends Error { constructor(status, corpo) { super(corpo.message || corpo.msg || 'erro'); this.status = status; this.corpo = corpo; } }
const nao = (status, code, message, details = null, hint = null) => new Erro(status, { code, details, hint, message });

function partir(s, sep = ',') { // separa no nível de cima, respeitando parênteses e aspas
  const out = []; let d = 0, asp = false, cur = '';
  for (const ch of s) {
    if (ch === '"') asp = !asp;
    if (!asp && ch === '(') d++;
    if (!asp && ch === ')') d--;
    if (!asp && d === 0 && ch === sep) { out.push(cur); cur = ''; } else cur += ch;
  }
  if (cur !== '' || out.length) out.push(cur);
  return out;
}
function lerSelect(s) {
  return partir(s || '*').map((raw) => {
    const it = raw.trim();
    if (it === '*') return { tipo: 'tudo' };
    const m = /^(?:([\w]+):)?([\w]+)(?:!([\w]+))?\((.*)\)$/s.exec(it);
    if (m) return { tipo: 'emb', apelido: m[1], rel: m[2], dica: m[3], itens: lerSelect(m[4]) };
    const c = /^(?:([\w]+):)?([\w]+)((?:->>?[\w]+)*)(?:::([\w ]+))?$/.exec(it);
    if (!c) throw nao(400, 'PGRST100', `"failed to parse select parameter (${s})"`);
    return { tipo: 'col', apelido: c[1], nome: c[2], seta: c[3] || '', cast: c[4] };
  });
}
function relacao(tabela, rel, dica) {
  const m2o = ESQ.fks.filter((f) => f.t === tabela && f.rt === rel && (!dica || f.nome === dica || f.cols.includes(dica)));
  const o2m = ESQ.fks.filter((f) => f.rt === tabela && f.t === rel && (!dica || f.nome === dica || f.cols.includes(dica)));
  const todas = [...m2o.map((f) => ({ ...f, tipo: 'm2o' })), ...o2m.map((f) => ({ ...f, tipo: 'o2m' }))];
  if (!todas.length) throw nao(400, 'PGRST200', `Could not find a relationship between '${tabela}' and '${rel}' in the schema cache`);
  if (todas.length > 1) throw nao(300, 'PGRST201', `Could not embed because more than one relationship was found for '${tabela}' and '${rel}'`);
  return todas[0];
}
let seq = 0;
function montarColunas(tabela, itens, al) {
  if (!ESQ.tabelas[tabela]) throw nao(404, 'PGRST205', `Could not find the table 'public.${tabela}' in the schema cache`);
  return itens.map((it) => {
    if (it.tipo === 'tudo') return `${al}.*`;
    if (it.tipo === 'col') {
      if (!ESQ.tabelas[tabela][it.nome]) throw nao(400, '42703', `column ${tabela}.${it.nome} does not exist`);
      const ref = `${al}.${q(it.nome)}${it.seta.replace(/(->>?)(\w+)/g, (_, s, k) => `${s}'${k}'`)}${it.cast ? `::${it.cast}` : ''}`;
      const nome = it.apelido || (it.seta ? it.seta.split(/->>?/).pop() : it.nome);
      return `${ref} AS ${q(nome)}`;
    }
    const r = relacao(tabela, it.rel, it.dica);
    const a2 = `e${++seq}`;
    const sub = montarColunas(it.rel, it.itens, a2).join(', ');
    const nome = q(it.apelido || it.rel);
    if (r.tipo === 'm2o') {
      const on = r.cols.map((c, i) => `${a2}.${q(r.rcols[i])} = ${al}.${q(c)}`).join(' AND ');
      return `(SELECT row_to_json(x) FROM (SELECT ${sub} FROM public.${q(it.rel)} ${a2} WHERE ${on}) x) AS ${nome}`;
    }
    const on = r.cols.map((c, i) => `${a2}.${q(c)} = ${al}.${q(r.rcols[i])}`).join(' AND ');
    return `COALESCE((SELECT json_agg(x) FROM (SELECT ${sub} FROM public.${q(it.rel)} ${a2} WHERE ${on}) x), '[]'::json) AS ${nome}`;
  });
}
function colunasDeRetorno(tabela, itens) { // colunas da própria tabela que o RETURNING precisa
  const set = new Set();
  for (const it of itens) {
    if (it.tipo === 'tudo') return null;
    if (it.tipo === 'col') set.add(it.nome);
    else { const r = relacao(tabela, it.rel, it.dica); (r.tipo === 'm2o' ? r.cols : r.rcols).forEach((c) => set.add(c)); }
  }
  return [...set];
}
const RESERVADOS = new Set(['select', 'order', 'limit', 'offset', 'columns', 'on_conflict', 'apikey']);
function lerLista(v) { // (a,b,"c d")
  const dentro = v.replace(/^\(/, '').replace(/\)$/, '');
  return partir(dentro).map((x) => x.replace(/^"(.*)"$/, '$1'));
}
function umaCondicao(tabela, al, col, expr, P) {
  const m = /^([\w]+)((?:->>?[\w]+)*)$/.exec(col);
  if (!m || !ESQ.tabelas[tabela][m[1]]) throw nao(400, '42703', `column ${tabela}.${col} does not exist`);
  const ref = `${al}.${q(m[1])}${m[2].replace(/(->>?)(\w+)/g, (_, s, k) => `${s}'${k}'`)}`;
  let s = expr, neg = false;
  if (s.startsWith('not.')) { neg = true; s = s.slice(4); }
  const i = s.indexOf('.'); const op = i < 0 ? s : s.slice(0, i); const val = i < 0 ? '' : s.slice(i + 1);
  const p = (x) => { P.push(x); return `$${P.length}`; };
  let sql;
  const bin = { eq: '=', neq: '<>', gt: '>', gte: '>=', lt: '<', lte: '<=' };
  if (bin[op]) sql = `${ref} ${bin[op]} ${p(val)}`;
  else if (op === 'in') { const l = lerLista(val); sql = l.length ? `${ref} IN (${l.map(p).join(', ')})` : 'false'; }
  else if (op === 'is') { if (!/^(null|true|false|unknown)$/i.test(val)) throw nao(400, 'PGRST100', 'unexpected is value'); sql = `${ref} IS ${val.toUpperCase()}`; }
  else if (op === 'like' || op === 'ilike') sql = `${ref} ${op.toUpperCase()} ${p(val.replace(/\*/g, '%'))}`;
  else if (op === 'cs') sql = `${ref} @> ${p(val)}`;
  else if (op === 'cd') sql = `${ref} <@ ${p(val)}`;
  else if (op === 'ov') sql = `${ref} && ${p(val)}`;
  else throw nao(400, 'PGRST100', `unexpected operator "${op}"`);
  return neg ? `NOT (${sql})` : sql;
}
function arvore(tabela, al, expr, juncao, P) { // or=(a.eq.1,and(b.gt.2,c.is.null))
  const partes = partir(expr.replace(/^\(/, '').replace(/\)$/, '')).map((t) => {
    const g = /^(not\.)?(and|or)(\(.*\))$/s.exec(t.trim());
    if (g) { const s = arvore(tabela, al, g[3], g[2].toUpperCase(), P); return g[1] ? `NOT ${s}` : s; }
    const m = /^([^.]+)\.(.*)$/s.exec(t.trim());
    if (!m) throw nao(400, 'PGRST100', 'failed to parse logic tree');
    return umaCondicao(tabela, al, m[1], m[2], P);
  });
  return `(${partes.join(` ${juncao} `)})`;
}
function montarFiltros(tabela, al, params, P) {
  const conds = [];
  for (const [k, v] of params) {
    if (RESERVADOS.has(k)) continue;
    if (k === 'or' || k === 'and') conds.push(arvore(tabela, al, v, k.toUpperCase(), P));
    else if (k === 'not.or' || k === 'not.and') conds.push('NOT ' + arvore(tabela, al, v, k.slice(4).toUpperCase(), P));
    else conds.push(umaCondicao(tabela, al, k, v, P));
  }
  return conds;
}
function montarOrdem(tabela, al, s) {
  if (!s) return '';
  return ' ORDER BY ' + partir(s).map((t) => {
    const [c, ...mods] = t.split('.');
    if (!ESQ.tabelas[tabela][c]) throw nao(400, '42703', `column ${tabela}.${c} does not exist`);
    return `${al}.${q(c)}${mods.includes('desc') ? ' DESC' : ' ASC'}${mods.includes('nullsfirst') ? ' NULLS FIRST' : mods.includes('nullslast') ? ' NULLS LAST' : ''}`;
  }).join(', ');
}

// Roda fn dentro de uma transação com o papel e as claims do pedido (igual ao PostgREST).
async function comoPapel(papel, claims, fn) {
  const c = await poolApi.connect();
  try {
    await c.query('BEGIN');
    await c.query(`SET LOCAL ROLE ${q(papel)}`);
    await c.query(`SELECT set_config('request.jwt.claims', $1, true), set_config('search_path', 'public, extensions', true), set_config('statement_timeout', $2, true)`, [JSON.stringify(claims), papel === 'anon' ? '3s' : '8s']);
    const r = await fn(c);
    await c.query('COMMIT');
    return r;
  } catch (e) { try { await c.query('ROLLBACK'); } catch {} throw e; } finally { c.release(); }
}
function dePg(e, papel) {
  if (e instanceof Erro) return e;
  const code = e.code || 'XX000';
  let st = 400;
  if (code === '42501') st = papel === 'anon' ? 401 : 403;
  else if (code === '23505' || code === '23503') st = 409;
  else if (code === '42883' || code === '42P01') st = 404;
  else if (code === '57014' || code.startsWith('XX') || code.startsWith('08') || code.startsWith('53')) st = 500;
  return new Erro(st, { code, details: e.detail || null, hint: e.hint || null, message: e.message });
}

// ───────────── REST ─────────────
function papelDoPedido(req, url) {
  const apikey = req.headers.apikey || url.searchParams.get('apikey');
  if (!apikey) throw new Erro(401, { message: 'No API key found in request', hint: 'No `apikey` request header or url param was found.' });
  try { conferir(apikey); } catch { throw new Erro(401, { message: 'Invalid API key', hint: 'Double check your Supabase `anon` or `service_role` API key.' }); }
  const aut = req.headers.authorization;
  let claims;
  try { claims = conferir(aut ? aut.replace(/^Bearer\s+/i, '') : apikey); } catch (e) { throw nao(401, 'PGRST301', e.expirado ? 'JWT expired' : e.message); }
  const papel = ['anon', 'authenticated', 'service_role'].includes(claims.role) ? claims.role : 'anon';
  return { papel, claims };
}
async function rest(req, res, url, corpo) {
  const { papel, claims } = papelDoPedido(req, url);
  req._papel = papel; req._sub = claims.sub;
  const resto = url.pathname.replace(/^\/rest\/v1\/?/, '');
  const prefer = String(req.headers.prefer || '');
  const objeto = /vnd\.pgrst\.object/.test(String(req.headers.accept || ''));
  try {
    if (resto.startsWith('rpc/')) return await rpc(req, res, resto.slice(4), corpo, papel, claims, objeto);
    const tabela = resto;
    if (!ESQ.tabelas[tabela]) throw nao(404, 'PGRST205', `Could not find the table 'public.${tabela}' in the schema cache`);
    const params = [...url.searchParams];
    const sel = url.searchParams.get('select');
    const P = [];
    const al = q(tabela);
    const metodo = req.method;
    if (metodo === 'GET' || metodo === 'HEAD') {
      const itens = lerSelect(sel);
      const cols = montarColunas(tabela, itens, al).join(', ');
      const conds = montarFiltros(tabela, al, params, P);
      const onde = conds.length ? ' WHERE ' + conds.join(' AND ') : '';
      const lim = url.searchParams.get('limit'), off = url.searchParams.get('offset');
      const fim = `${montarOrdem(tabela, al, url.searchParams.get('order'))}${lim ? ` LIMIT ${Number(lim) | 0}` : ''}${off ? ` OFFSET ${Number(off) | 0}` : ''}`;
      const r = await comoPapel(papel, claims, async (c) => {
        const total = /count=exact/.test(prefer) ? (await c.query(`SELECT count(*)::int n FROM public.${al}${onde}`, P)).rows[0].n : null;
        if (metodo === 'HEAD') {
          if (total === null) await c.query(`SELECT 1 FROM public.${al}${onde} LIMIT 1`, P);
          return { total, txt: '', n: total ?? 0 };
        }
        const x = (await c.query(`SELECT coalesce(json_agg(r), '[]'::json)::text t, count(*)::int n FROM (SELECT ${cols} FROM public.${al}${onde}${fim}) r`, P)).rows[0];
        return { total, txt: x.t, n: x.n };
      });
      const extra = { 'Content-Range': `${r.n ? `0-${r.n - 1}` : '*'}/${r.total ?? '*'}` };
      if (metodo === 'HEAD') return enviar(res, 200, '', extra);
      if (objeto) return umSo(res, r.txt, r.n, extra);
      return enviar(res, 200, r.txt, extra);
    }
    const representa = /return=representation/.test(prefer);
    const itens = representa ? lerSelect(sel) : null;
    const ret = representa ? (colunasDeRetorno(tabela, itens) || ['*']).map((c) => (c === '*' ? `${al}.*` : `${al}.${q(c)}`)).join(', ') : null;
    let sql;
    if (metodo === 'POST') {
      const linhas = Array.isArray(corpo) ? corpo : [corpo || {}];
      const colsParam = url.searchParams.get('columns');
      const cols = colsParam ? partir(colsParam).map((x) => x.trim().replace(/^"(.*)"$/, '$1')) : Object.keys(linhas[0] || {});
      for (const c of cols) if (!ESQ.tabelas[tabela][c]) throw nao(400, 'PGRST204', `Could not find the '${c}' column of '${tabela}' in the schema cache`);
      const lista = cols.map(q).join(', ');
      let conflito = '';
      if (/resolution=merge-duplicates/.test(prefer)) {
        const oc = url.searchParams.get('on_conflict');
        const alvo = oc ? partir(oc).map((x) => q(x.trim())).join(', ') : (await poolAdm.query(`select string_agg(quote_ident(a.attname), ', ') l from pg_index i join pg_attribute a on a.attrelid=i.indrelid and a.attnum=any(i.indkey) where i.indrelid=$1::regclass and i.indisprimary`, [`public.${tabela}`])).rows[0].l;
        conflito = ` ON CONFLICT (${alvo}) DO UPDATE SET ${cols.map((c) => `${q(c)} = EXCLUDED.${q(c)}`).join(', ')}`;
      } else if (/resolution=ignore-duplicates/.test(prefer)) conflito = ' ON CONFLICT DO NOTHING';
      P.push(JSON.stringify(linhas));
      sql = cols.length ? `INSERT INTO public.${al} (${lista}) SELECT ${lista} FROM json_populate_recordset(null::public.${al}, $1::json)${conflito}` : `INSERT INTO public.${al} DEFAULT VALUES`;
      if (!cols.length) P.pop();
    } else if (metodo === 'PATCH') {
      const cols = Object.keys(corpo || {});
      for (const c of cols) if (!ESQ.tabelas[tabela][c]) throw nao(400, 'PGRST204', `Could not find the '${c}' column of '${tabela}' in the schema cache`);
      P.push(JSON.stringify(corpo || {}));
      const conds = montarFiltros(tabela, al, params, P);
      if (!conds.length) throw nao(400, '21000', 'UPDATE requires a WHERE clause');
      if (!cols.length) return enviar(res, representa ? 200 : 204, representa ? '[]' : '');
      sql = `UPDATE public.${al} SET ${cols.map((c) => `${q(c)} = pgrst_body.${q(c)}`).join(', ')} FROM (SELECT * FROM json_populate_record(null::public.${al}, $1::json)) pgrst_body WHERE ${conds.join(' AND ')}`;
    } else if (metodo === 'DELETE') {
      const conds = montarFiltros(tabela, al, params, P);
      if (!conds.length) throw nao(400, '21000', 'DELETE requires a WHERE clause');
      sql = `DELETE FROM public.${al} WHERE ${conds.join(' AND ')}`;
    } else throw nao(405, 'PGRST117', 'Unsupported HTTP method');
    const r = await comoPapel(papel, claims, async (c) => {
      if (!representa) { const x = await c.query(sql, P); return { n: x.rowCount, txt: '' }; }
      const colsFora = montarColunas(tabela, itens, 'pgrst_source').join(', ');
      const x = (await c.query(`WITH pgrst_source AS (${sql} RETURNING ${ret}) SELECT coalesce(json_agg(r), '[]'::json)::text t, count(*)::int n FROM (SELECT ${colsFora} FROM pgrst_source) r`, P)).rows[0];
      return { n: x.n, txt: x.t };
    });
    const st = metodo === 'POST' ? 201 : representa ? 200 : 204;
    if (!representa) return enviar(res, st, '');
    if (objeto) return umSo(res, r.txt, r.n, {}, st);
    return enviar(res, st, r.txt);
  } catch (e) { throw dePg(e, papel); }
}
function umSo(res, txt, n, extra = {}, st = 200) {
  if (n !== 1) return enviar(res, 406, JSON.stringify({ code: 'PGRST116', details: `The result contains ${n} rows`, hint: null, message: 'Cannot coerce the result to a single JSON object' }), extra);
  return enviar(res, st, JSON.stringify(JSON.parse(txt)[0]), extra);
}
async function rpc(req, res, nome, corpo, papel, claims, objeto) {
  const args = corpo && typeof corpo === 'object' && !Array.isArray(corpo) ? corpo : {};
  const chaves = Object.keys(args);
  const f = (ESQ.funcoes[nome] || []).find((c) => chaves.every((k) => c.ent.some((a) => a.nome === k)) && c.obrig.every((k) => chaves.includes(k)));
  if (!f) throw nao(404, 'PGRST202', `Could not find the function public.${nome}${chaves.length ? `(${[...chaves].sort().join(', ')})` : ' without parameters'} in the schema cache`, `Searched for the function public.${nome}, but no matches were found in the schema cache.`);
  const usados = f.ent.filter((a) => chaves.includes(a.nome));
  const com = usados.length ? `WITH pgrst_args AS (SELECT * FROM json_to_record($1::json) AS _(${usados.map((a) => `${q(a.nome)} ${a.tipo}`).join(', ')})) ` : '';
  const chamada = `public.${q(nome)}(${usados.map((a) => `${q(a.nome)} := (SELECT ${q(a.nome)} FROM pgrst_args)`).join(', ')})`;
  const P = usados.length ? [JSON.stringify(args)] : [];
  let sql, modo;
  if (f.ret === 'void') { sql = `${com}SELECT ${chamada}`; modo = 'vazio'; }
  else if (f.setof && f.composto) { sql = `${com}SELECT coalesce(json_agg(r), '[]'::json)::text t, count(*)::int n FROM ${chamada} r`; modo = 'lista'; }
  else if (f.setof) { sql = `${com}SELECT coalesce(json_agg(r.v), '[]'::json)::text t, count(*)::int n FROM ${chamada} r(v)`; modo = 'lista'; }
  else if (f.composto) { sql = `${com}SELECT row_to_json(r)::text t FROM ${chamada} r`; modo = 'um'; }
  else { sql = `${com}SELECT to_json(${chamada})::text t`; modo = 'um'; }
  const r = await comoPapel(papel, claims, async (c) => (await c.query(sql, P)).rows[0]);
  if (modo === 'vazio') return enviar(res, 204, '');
  if (modo === 'lista' && objeto) return umSo(res, r.t, r.n);
  return enviar(res, 200, r?.t ?? 'null');
}

// ───────────── Login (estilo GoTrue) ─────────────
const agoraIso = () => new Date().toISOString();
function usuarioJson(u) {
  return { id: u.id, aud: 'authenticated', role: 'authenticated', email: u.email, email_confirmed_at: u.email_confirmed_at, phone: '', confirmed_at: u.email_confirmed_at, last_sign_in_at: u.last_sign_in_at,
    app_metadata: u.raw_app_meta_data || { provider: 'email', providers: ['email'] }, user_metadata: { email: u.email, email_verified: true, phone_verified: false, sub: u.id }, identities: [], created_at: u.created_at, updated_at: u.updated_at, is_anonymous: false };
}
async function novaSessao(u) {
  const agora = Math.floor(Date.now() / 1000);
  const refresh = crypto.randomBytes(9).toString('base64url');
  await poolAdm.query('insert into auth.x_refresh(token, user_id) values ($1, $2)', [refresh, u.id]);
  const access_token = assinar({ iss: `${SITE}/auth/v1`, sub: u.id, aud: 'authenticated', exp: agora + cfg.tokenSeg, iat: agora, email: u.email, phone: '', app_metadata: { provider: 'email', providers: ['email'] },
    user_metadata: { email: u.email, email_verified: true, phone_verified: false, sub: u.id }, role: 'authenticated', aal: 'aal1', amr: [{ method: 'otp', timestamp: agora }], session_id: crypto.randomUUID(), is_anonymous: false });
  return { access_token, token_type: 'bearer', expires_in: cfg.tokenSeg, expires_at: agora + cfg.tokenSeg, refresh_token: refresh, user: usuarioJson(u) };
}
const erroAuth = (st, error_code, msg) => new Erro(st, { code: st, error_code, msg });
async function auth(req, res, url, corpo) {
  const rota = url.pathname.replace(/^\/auth\/v1/, '');
  if (!(req.headers.apikey || url.searchParams.get('apikey'))) throw new Erro(401, { message: 'No API key found in request' });
  if (rota === '/settings') return enviar(res, 200, JSON.stringify({ external: { email: true, google: true }, disable_signup: false, mailer_autoconfirm: false }));
  if (rota === '/otp' && req.method === 'POST') {
    const email = String(corpo?.email || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw erroAuth(400, 'validation_failed', 'Unable to validate email address: invalid format');
    let u = (await poolAdm.query('select * from auth.users where email=$1', [email])).rows[0];
    if (!u && corpo?.create_user === false) throw erroAuth(422, 'otp_disabled', 'Signups not allowed for otp');
    const ult = (await poolAdm.query('select extract(epoch from now()-max(criado)) s from auth.x_otp where email=$1', [email])).rows[0].s;
    if (ult !== null && Number(ult) < cfg.otpIntervaloSeg) throw erroAuth(429, 'over_email_send_rate_limit', `For security purposes, you can only request this after ${Math.ceil(cfg.otpIntervaloSeg - Number(ult))} seconds.`);
    if (!u) u = (await poolAdm.query(`insert into auth.users(instance_id, id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at) values ('00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated', $1, '{"provider":"email","providers":["email"]}', '{}', now(), now()) returning *`, [email])).rows[0];
    const hash = crypto.randomBytes(28).toString('hex');
    await poolAdm.query('insert into auth.x_otp(token_hash, user_id, email) values ($1,$2,$3)', [hash, u.id, email]);
    fs.appendFileSync(CORREIO, JSON.stringify({ quando: agoraIso(), para: email, assunto: 'Seu link de entrada no beelo', link: `${SITE}/auth/confirm?token_hash=${hash}&type=email` }) + '\n');
    return enviar(res, 200, '{}');
  }
  if (rota === '/verify' && req.method === 'POST') {
    const t = (await poolAdm.query(`update auth.x_otp set usado=true where token_hash=$1 and not usado and criado > now() - interval '1 hour' returning *`, [String(corpo?.token_hash || '')])).rows[0];
    if (!t) throw erroAuth(403, 'otp_expired', 'Email link is invalid or has expired');
    const u = (await poolAdm.query('update auth.users set email_confirmed_at=coalesce(email_confirmed_at, now()), confirmed_at=coalesce(confirmed_at, now()), last_sign_in_at=now(), updated_at=now() where id=$1 returning *', [t.user_id])).rows[0];
    if (!u) throw erroAuth(403, 'otp_expired', 'Email link is invalid or has expired');
    return enviar(res, 200, JSON.stringify(await novaSessao(u)));
  }
  if (rota === '/token' && req.method === 'POST' && url.searchParams.get('grant_type') === 'refresh_token') {
    const t = (await poolAdm.query('update auth.x_refresh set revogado=true where token=$1 and not revogado returning *', [String(corpo?.refresh_token || '')])).rows[0];
    if (!t) throw erroAuth(400, 'refresh_token_not_found', 'Invalid Refresh Token: Refresh Token Not Found');
    const u = (await poolAdm.query('select * from auth.users where id=$1', [t.user_id])).rows[0];
    if (!u) throw erroAuth(400, 'refresh_token_not_found', 'Invalid Refresh Token: Refresh Token Not Found');
    return enviar(res, 200, JSON.stringify(await novaSessao(u)));
  }
  let claims = null;
  try { claims = conferir(String(req.headers.authorization || '').replace(/^Bearer\s+/i, '')); } catch (e) { throw erroAuth(e.expirado ? 403 : 401, 'bad_jwt', e.expirado ? 'invalid JWT: unable to parse or verify signature, token has invalid claims: token is expired' : 'invalid JWT'); }
  if (!claims.sub) throw erroAuth(403, 'bad_jwt', 'invalid claim: missing sub claim');
  if (rota === '/user' && req.method === 'GET') {
    const u = (await poolAdm.query('select * from auth.users where id=$1', [claims.sub])).rows[0];
    if (!u) throw erroAuth(403, 'user_not_found', 'User from sub claim in JWT does not exist');
    return enviar(res, 200, JSON.stringify(usuarioJson(u)));
  }
  if (rota === '/logout' && req.method === 'POST') {
    await poolAdm.query('update auth.x_refresh set revogado=true where user_id=$1', [claims.sub]);
    return enviar(res, 204, '');
  }
  throw erroAuth(404, 'not_found', 'rota de login não emulada: ' + rota);
}

// ───────────── Arquivos (estilo Storage) ─────────────
const eStorage = (statusCode, error, message) => new Erro(400, { statusCode: String(statusCode), error, message });
function partesMultipart(buf, tipo) {
  const m = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(tipo || ''); if (!m) return null;
  const sep = Buffer.from('--' + (m[1] || m[2]));
  const partes = []; let i = buf.indexOf(sep);
  while (i >= 0) {
    const j = buf.indexOf(sep, i + sep.length); if (j < 0) break;
    const bloco = buf.subarray(i + sep.length + 2, j - 2);
    const fimCab = bloco.indexOf('\r\n\r\n');
    if (fimCab >= 0) { const cab = bloco.subarray(0, fimCab).toString(); partes.push({ cab, nome: /name="([^"]*)"/.exec(cab)?.[1], arquivo: /filename="/.test(cab), tipo: /content-type:\s*([^\r\n]+)/i.exec(cab)?.[1], dados: bloco.subarray(fimCab + 4) }); }
    i = j;
  }
  return partes;
}
const arq = (bucket, nome) => path.join(DIR, 'arquivos', crypto.createHash('sha1').update(`${bucket}/${nome}`).digest('hex'));
async function storage(req, res, url, corpo, bruto) {
  // link assinado: quem vale é o token do próprio link (uma <img> não manda apikey), igual ao Supabase de verdade
  const assinado = req.method === 'GET' && /^\/storage\/v1\/object\/sign\//.test(url.pathname);
  const { papel, claims } = assinado ? { papel: 'anon', claims: {} } : papelDoPedido(req, url);
  req._papel = papel; req._sub = claims.sub;
  const partes = url.pathname.replace(/^\/storage\/v1\//, '').split('/').map(decodeURIComponent);
  try {
    if (partes[0] !== 'object') throw eStorage(404, 'not_found', 'rota de arquivos não emulada');
    // servir link assinado
    if (partes[1] === 'sign' && req.method === 'GET') {
      const [, , bucket, ...p] = partes; const nome = p.join('/');
      let t; try { t = conferir(url.searchParams.get('token')); } catch { throw eStorage(400, 'InvalidJWT', 'jwt expired or invalid'); }
      if (t.url !== `${bucket}/${nome}`) throw eStorage(400, 'InvalidSignature', 'The signature does not match');
      const o = (await poolAdm.query('select metadata from storage.objects where bucket_id=$1 and name=$2', [bucket, nome])).rows[0];
      if (!o || !fs.existsSync(arq(bucket, nome))) throw eStorage(404, 'not_found', 'Object not found');
      res.writeHead(200, { ...cors(req), 'Content-Type': o.metadata?.mimetype || 'application/octet-stream', 'Cache-Control': 'max-age=3600' });
      return res.end(fs.readFileSync(arq(bucket, nome)));
    }
    if (partes[1] === 'sign' && req.method === 'POST') {
      const [, , bucket, ...p] = partes;
      const lista = p.length ? [p.join('/')] : (corpo?.paths || []);
      const visiveis = await comoPapel(papel, claims, async (c) => (await c.query('select name from storage.objects where bucket_id=$1 and name = any($2)', [bucket, lista])).rows.map((r) => r.name));
      const exp = Math.floor(Date.now() / 1000) + Number(corpo?.expiresIn || 60);
      const um = (nome) => (visiveis.includes(nome) ? { error: null, path: nome, signedURL: `/object/sign/${bucket}/${nome.split('/').map(encodeURIComponent).join('/')}?token=${assinar({ url: `${bucket}/${nome}`, exp })}` } : { error: 'Either the object does not exist or you do not have access to it', path: nome, signedURL: null });
      if (p.length) { const r = um(lista[0]); if (r.error) throw eStorage(404, 'not_found', 'Object not found'); return enviar(res, 200, JSON.stringify({ signedURL: r.signedURL })); }
      return enviar(res, 200, JSON.stringify(lista.map(um)));
    }
    if (partes[1] === 'list' && req.method === 'POST') {
      const bucket = partes[2]; const pre = String(corpo?.prefix || '').replace(/\/$/, '');
      const linhas = await comoPapel(papel, claims, async (c) => (await c.query(`select id, name, created_at, updated_at, last_accessed_at, metadata from storage.objects where bucket_id=$1 and name like $2 order by name`, [bucket, (pre ? pre.replace(/[%_\\]/g, '\\$&') + '/' : '') + '%'])).rows);
      const vistos = new Map();
      for (const o of linhas) {
        const resto = pre ? o.name.slice(pre.length + 1) : o.name; const [seg, ...mais] = resto.split('/');
        if (mais.length) { if (!vistos.has(seg)) vistos.set(seg, { name: seg, id: null, updated_at: null, created_at: null, last_accessed_at: null, metadata: null }); }
        else vistos.set(seg, { name: seg, id: o.id, updated_at: o.updated_at, created_at: o.created_at, last_accessed_at: o.last_accessed_at, metadata: o.metadata });
      }
      const lim = Number(corpo?.limit || 100), off = Number(corpo?.offset || 0);
      return enviar(res, 200, JSON.stringify([...vistos.values()].slice(off, off + lim)));
    }
    const bucket = partes[1] === 'authenticated' || partes[1] === 'public' ? partes[2] : partes[1];
    const nome = (partes[1] === 'authenticated' || partes[1] === 'public' ? partes.slice(3) : partes.slice(2)).join('/');
    if (req.method === 'DELETE') {
      const lista = nome ? [nome] : (corpo?.prefixes || []);
      const apagados = await comoPapel(papel, claims, async (c) => (await c.query('delete from storage.objects where bucket_id=$1 and name = any($2) returning id, name, bucket_id, owner, created_at, updated_at, metadata', [bucket, lista])).rows);
      apagados.forEach((o) => { try { fs.unlinkSync(arq(bucket, o.name)); } catch {} });
      return enviar(res, 200, JSON.stringify(nome ? { message: 'Successfully deleted' } : apagados));
    }
    if (req.method === 'GET') {
      const o = await comoPapel(papel, claims, async (c) => (await c.query('select metadata from storage.objects where bucket_id=$1 and name=$2', [bucket, nome])).rows[0]);
      if (!o || !fs.existsSync(arq(bucket, nome))) throw eStorage(404, 'not_found', 'Object not found');
      res.writeHead(200, { ...cors(req), 'Content-Type': o.metadata?.mimetype || 'application/octet-stream' });
      return res.end(fs.readFileSync(arq(bucket, nome)));
    }
    if (req.method === 'POST' || req.method === 'PUT') {
      const b = (await poolAdm.query('select * from storage.buckets where id=$1', [bucket])).rows[0];
      if (!b) throw eStorage(404, 'Bucket not found', 'Bucket not found');
      let dados = bruto, mime = String(req.headers['content-type'] || 'application/octet-stream');
      const mp = /multipart\/form-data/i.test(mime) ? partesMultipart(bruto, mime) : null;
      if (mp) { const f = mp.find((x) => x.arquivo) || mp[mp.length - 1]; dados = f.dados; mime = f.tipo || 'application/octet-stream'; }
      mime = mime.split(';')[0].trim();
      if (b.file_size_limit && dados.length > Number(b.file_size_limit)) throw eStorage(413, 'Payload too large', 'The object exceeded the maximum allowed size');
      if (b.allowed_mime_types?.length && !b.allowed_mime_types.includes(mime)) throw eStorage(415, 'invalid_mime_type', `mime type ${mime} is not supported`);
      const upsert = String(req.headers['x-upsert'] || '') === 'true' || req.method === 'PUT';
      const meta = JSON.stringify({ size: dados.length, mimetype: mime, cacheControl: 'max-age=3600' });
      let id;
      try {
        id = await comoPapel(papel, claims, async (c) => {
          const sqlIns = `insert into storage.objects(bucket_id, name, owner, owner_id, metadata) values ($1, $2, auth.uid(), auth.uid()::text, $3::jsonb)`;
          const x = await c.query(upsert ? `${sqlIns} on conflict (bucket_id, name) do update set metadata=excluded.metadata, updated_at=now() returning id` : `${sqlIns} returning id`, [bucket, nome, meta]);
          return x.rows[0].id;
        });
      } catch (e) {
        if (e.code === '23505') throw eStorage(409, 'Duplicate', 'The resource already exists');
        if (e.code === '42501') throw eStorage(403, 'Unauthorized', 'new row violates row-level security policy');
        throw e;
      }
      fs.writeFileSync(arq(bucket, nome), dados);
      return enviar(res, 200, JSON.stringify({ Key: `${bucket}/${nome}`, Id: id }));
    }
    throw eStorage(404, 'not_found', 'rota de arquivos não emulada');
  } catch (e) { if (e instanceof Erro) throw e; throw eStorage(e.code === '42501' ? 403 : 500, e.code === '42501' ? 'Unauthorized' : 'DatabaseError', e.message); }
}

// ───────────── servidor ─────────────
const cors = (req) => ({ 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,HEAD,OPTIONS', 'Access-Control-Allow-Headers': req.headers['access-control-request-headers'] || '*', 'Access-Control-Expose-Headers': 'Content-Range, Content-Location, Content-Encoding, X-Total-Count', 'Access-Control-Max-Age': '3600' });
function enviar(res, st, txt, extra = {}) {
  res._st = st;
  res.writeHead(st, { ...cors(res._req), 'Content-Type': 'application/json; charset=utf-8', ...extra });
  res.end(st === 204 || res._req.method === 'HEAD' ? undefined : txt);
}
const servidor = http.createServer(async (req, res) => {
  const t0 = Date.now();
  res._req = req;
  const url = new URL(req.url, `http://${req.headers.host}`);
  if (req.method === 'OPTIONS') { res.writeHead(204, cors(req)); return res.end(); }
  const pedacos = []; for await (const p of req) pedacos.push(p);
  const bruto = Buffer.concat(pedacos);
  let corpo = null;
  if (bruto.length && /json/i.test(String(req.headers['content-type'] || ''))) { try { corpo = JSON.parse(bruto.toString()); } catch { corpo = null; } }
  let erro = null;
  try {
    if (url.pathname.startsWith('/rest/v1')) await rest(req, res, url, corpo);
    else if (url.pathname.startsWith('/auth/v1/authorize')) { res._st = 200; res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end('<meta charset="utf-8"><h1>Login com Google (emulado)</h1><p>Neste ambiente de teste o login com Google não existe. Use o link por e-mail.</p>'); }
    else if (url.pathname.startsWith('/auth/v1')) await auth(req, res, url, corpo);
    else if (url.pathname.startsWith('/storage/v1')) await storage(req, res, url, corpo, bruto);
    else if (url.pathname === '/x/correio') enviar(res, 200, JSON.stringify(fs.existsSync(CORREIO) ? fs.readFileSync(CORREIO, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []));
    else if (url.pathname === '/x/config') { Object.assign(cfg, corpo || {}); enviar(res, 200, JSON.stringify(cfg)); }
    else if (url.pathname === '/x/recarregar') { await carregarEsquema(); enviar(res, 200, '{"ok":true}'); }
    else enviar(res, 404, JSON.stringify({ message: 'rota não emulada' }));
  } catch (e0) {
    const e = e0 instanceof Erro ? e0 : new Erro(500, { code: e0.code || 'XX000', message: e0.message });
    erro = e.corpo;
    if (!res.headersSent) enviar(res, e.status, JSON.stringify(e.corpo)); else res.end();
  }
  if (LOG && !url.pathname.startsWith('/x/')) fs.appendFile(LOG, JSON.stringify({ t: new Date().toISOString(), m: req.method, p: url.pathname + (url.search.length > 300 ? url.search.slice(0, 300) + '…' : url.search), papel: req._papel, sub: req._sub, st: res._st, ms: Date.now() - t0, ...(erro ? { erro } : {}) }) + '\n', () => {});
});
await carregarEsquema();
servidor.listen(PORTA, '127.0.0.1', () => console.log(`ponte pronta em http://127.0.0.1:${PORTA} (${Object.keys(ESQ.tabelas).length} tabelas, ${Object.keys(ESQ.funcoes).length} funções)`));
