// @arquivo  ver.mjs: explorador: abre telas como uma pessoa de teste e mostra o que há nelas, com foto.
// @tipo     teste
// @usa      h/lib/t.mjs e o ambiente local (montar-ambiente.sh)
// @usado-por quem está investigando uma tela
// Explorador: abre uma ou mais telas como uma pessoa e mostra o que há nelas (texto, botões, links, campos), com foto.
// uso: node ver.mjs <pessoa> <rota> [<rota> ...]   (variáveis: TEMA=escuro, AP=pequeno|pc, CLIQUE="seletor" para tocar antes de ler)
import * as t from './lib/t.mjs';
const [, , quem, ...rotas] = process.argv;
const ap = process.env.AP === 'pequeno' ? t.PEQUENO : process.env.AP === 'pc' ? t.PC : t.CELULAR;
const x = await t.abrirComo(quem, { tema: process.env.TEMA || 'claro', aparelho: ap, etiqueta: 'ver-' + quem });
for (const rota of rotas) {
  const r = await x.page.goto(`${t.APP}${rota}`);
  await x.page.waitForLoadState('networkidle').catch(() => {});
  await x.page.waitForTimeout(600);
  if (process.env.CLIQUE) { for (const s of process.env.CLIQUE.split(' >> ')) { await x.page.locator(s).first().click().catch((e) => console.log('  (clique falhou: ' + s + ')')); await x.page.waitForTimeout(500); } }
  const nome = `ver/${quem}${rota.replace(/[^a-z0-9]+/gi, '_')}${process.env.TEMA === 'escuro' ? '-escuro' : ''}`;
  await t.foto(x.page, nome);
  const d = await x.page.evaluate(() => {
    const vis = (e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
    const rot = (e) => (e.innerText || e.getAttribute('aria-label') || e.value || e.title || '').replace(/\s+/g, ' ').trim().slice(0, 60);
    const m = document.querySelector('main') || document.body;
    return {
      titulo: document.title, h: [...m.querySelectorAll('h1,h2,h3')].filter(vis).map((e) => `${e.tagName}:${rot(e)}`),
      botoes: [...m.querySelectorAll('button, [role=button], [role=switch], [role=tab], [role=radio], summary')].filter(vis).map((e) => `${rot(e)}${e.disabled ? ' (travado)' : ''}${e.getAttribute('aria-checked') ? '=' + e.getAttribute('aria-checked') : ''}${e.getAttribute('aria-selected') === 'true' ? ' [sel]' : ''}`),
      links: [...m.querySelectorAll('a[href]')].filter(vis).map((e) => `${rot(e)} → ${e.getAttribute('href')}`),
      campos: [...m.querySelectorAll('input:not([type=hidden]), select, textarea')].filter(vis).map((e) => `${e.tagName.toLowerCase()}${e.type ? '[' + e.type + ']' : ''} #${e.id || ''} name=${e.name || ''}`),
      texto: m.innerText.replace(/\s+/g, ' ').trim().slice(0, Number(new URLSearchParams(location.search).get('_n')) || 900),
      sobra: document.documentElement.scrollWidth - innerWidth,
    };
  });
  console.log(`\n══ ${quem} ${rota} → ${new URL(x.page.url()).pathname + new URL(x.page.url()).search} (HTTP ${r?.status()}) foto ${nome}.png${d.sobra > 1 ? ' ⚠ passa da largura ' + d.sobra + 'px' : ''}`);
  console.log('títulos:', d.h.join(' | '));
  console.log('botões:', d.botoes.join(' | '));
  console.log('links:', d.links.join(' | '));
  if (d.campos.length) console.log('campos:', d.campos.join(' | '));
  console.log('texto:', d.texto);
}
await x.ctx.close(); await t.fechar();
