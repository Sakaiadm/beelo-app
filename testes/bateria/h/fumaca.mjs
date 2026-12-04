// @arquivo  fumaca.mjs: conferência rápida do ambiente montado (banco, ponte, app, e-mail, push e navegador).
// @tipo     teste
// @usa      h/lib/t.mjs e o ambiente local (montar-ambiente.sh)
// @usado-por montar-ambiente.sh
// Conferência rápida do ambiente montado: banco, "Supabase" de teste, app pelos dois proxies, e-mail falso, push falso e navegador.
// Não grava nada nos resultados. uso: node fumaca.mjs
import fs from 'node:fs';
import net from 'node:net';
import https from 'node:https';
import * as t from './lib/t.mjs';
let falhas = 0;
const ok = (nome, cond, det = '') => { if (!cond) falhas++; console.log(`${cond ? '✓' : '✗'} ${nome}${det ? ' :: ' + det : ''}`); };
const tenta = async (nome, fn) => { try { const [c, d] = await fn(); ok(nome, c, d); } catch (e) { ok(nome, false, String(e.message).slice(0, 160)); } };

await tenta('banco local (54329)', async () => {
  const r = await t.um(`select (select count(*)::int from pg_tables where schemaname='public' and tablename like 'ra\\_%') tabelas, (select count(*)::int from public.ra_familias) grupos`);
  return [r.tabelas > 0, `${r.tabelas} tabelas ra_, ${r.grupos} grupo(s)`];
});
await tenta('"Supabase" de teste (54321)', async () => {
  const a = await fetch(`${t.API}/auth/v1/settings`, { headers: { apikey: t.ANON } });
  const b = await fetch(`${t.API}/rest/v1/ra_familias?select=id`, { headers: { apikey: t.ANON, Authorization: `Bearer ${t.ANON}` } });
  // sem login a leitura tem de ser recusada, como em produção
  return [a.status === 200 && b.status === 401, `login ${a.status}; leitura sem login ${b.status} (esperado 401)`];
});
for (const [nome, base] of [['app pelo proxy que junta a resposta (3201)', t.APP], ['app pelo proxy que repassa aos pedaços (3202)', t.APP_DIRETO]]) {
  await tenta(nome, async () => { const r = await fetch(`${base}/login`); return [r.status === 200, `/login ${r.status}`]; });
}
await tenta('e-mail falso (2525)', () => new Promise((res) => {
  const s = net.connect(2525, '127.0.0.1'); const fim = (c, d) => { s.destroy(); res([c, d]); };
  s.once('data', (d) => fim(String(d).startsWith('220'), String(d).trim().slice(0, 40))); s.once('error', (e) => fim(false, e.message)); setTimeout(() => fim(false, 'sem resposta'), 4000);
}));
await tenta('push falso (https 8443, com o certificado de teste)', () => new Promise((res) => {
  const ca = fs.readFileSync(`${t.W}/cert/ca-junto.crt`);
  const r = https.request({ host: '127.0.0.1', port: 8443, path: '/push/fumaca', method: 'POST', ca }, (x) => { x.resume(); res([x.statusCode === 201, `resposta ${x.statusCode}`]); });
  r.on('error', (e) => res([false, e.message])); r.end();
}));
await tenta('navegador abre a tela de entrada', async () => {
  const { ctx, page } = await t.abrir({ etiqueta: 'fumaca' });
  await page.goto(`${t.APP}/login`); await page.waitForLoadState('networkidle').catch(() => {});
  const txt = await t.texto(page); await ctx.close();
  // A tela Entrar abre na aba "Google" (a do e-mail é a segunda aba).
  return [/Entrar com Google/.test(txt) && /Link por e-mail/.test(txt), txt.replace(/\s+/g, ' ').slice(0, 70)];
});
console.log(falhas ? `\n${falhas} conferência(s) falharam` : '\nambiente pronto');
await t.fechar();
process.exit(falhas ? 1 : 0);
