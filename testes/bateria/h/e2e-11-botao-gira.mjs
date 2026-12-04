// @arquivo  e2e-11-botao-gira.mjs: roteiro 11: mede o tempo do botão que fica "girando" (T4).
// @tipo     teste
// @usa      h/lib/t.mjs e o ambiente local (montar-ambiente.sh)
// @usado-por h/r.sh, h/bateria.sh e h/cadeia.sh
// Mede o achado A1 (botão "girando"): tempo entre o toque em Salvar/Concluir e a tela mudar, por tipo de ação,
// com a resposta do servidor chegando INTEIRA (como o nginx padrão) e AOS PEDAÇOS (como Caddy ou acesso direto).
// uso: N=4 node e2e-11-botao-gira.mjs
import * as t from './lib/t.mjs';
const { sql, um, dormir, hojeBR } = t;
t.definirSuite('11-botao-gira');
const N = Number(process.env.N || 4);
const QUAIS = (process.env.ACOES || 'pessoa,tarefa,concluir').split(',');
const FAM = (await um(`select id from ra_familias where nome='Família Teste Colmeia'`)).id;
const M = Object.fromEntries((await sql(`select nome, id from ra_membros where familia_id=$1`, [FAM])).map((r) => [r.nome, r.id]));
const HOJE = hojeBR();
const BASES = [['inteira (nginx padrão)', t.APP], ['aos pedaços (Caddy ou direto)', t.APP_DIRETO]];
const res = {};
const anota = (base, acao, ms) => { ((res[base] = res[base] || {})[acao] = res[base][acao] || []).push(ms); process.stdout.write(`${acao.slice(0, 3)}:${Math.round(ms / 100) / 10}s `); };
const fecharFesta = async (p) => { const b = p.locator('button.btn', { hasText: /^Ok$/ }).first(); if (await b.count()) { await b.click().catch(() => {}); await p.waitForTimeout(300); } };

for (const [nome, base] of BASES) {
  console.log(`\n── resposta ${nome}`);
  const pai = await t.abrirComo('pai', { etiqueta: 'gira-pai' });
  const caio = await t.abrirComo('caio', { etiqueta: 'gira-caio' });
  for (let i = 0; i < N; i++) {
    // 1. nova pessoa (sem e-mail)
    if (QUAIS.includes('pessoa')) try {
      await pai.page.goto(`${base}/config/pessoas/nova`); await pai.page.waitForSelector('#p-nome');
      await pai.page.fill('#p-nome', `Gira ${nome.slice(0, 3)} ${i}`);
      await pai.page.selectOption('#p-papel', { label: 'Outro' });
      const t0 = Date.now();
      await pai.page.click('form.card button.btn.bloco');
      await pai.page.waitForURL((u) => !u.pathname.endsWith('/nova'), { timeout: 32000 }).catch(() => {});
      anota(nome, 'pessoa nova', Date.now() - t0);
    } catch (e) { console.log('erro pessoa: ' + String(e.message).slice(0, 120)); }
    // 2. nova tarefa
    if (QUAIS.includes('tarefa')) try {
      await pai.page.goto(`${base}/tarefas/nova?volta=%2Fpainel`); await pai.page.waitForSelector('#titulo');
      await pai.page.fill('#titulo', `Gira tarefa ${nome.slice(0, 3)} ${i}`);
      await pai.page.selectOption('#responsavel', { label: 'Caio' }).catch(() => {});
      const t0 = Date.now();
      await pai.page.click('button:has-text("Salvar tarefa")');
      await pai.page.waitForURL((u) => !u.pathname.startsWith('/tarefas/nova'), { timeout: 32000 }).catch(() => {});
      anota(nome, 'tarefa nova', Date.now() - t0);
    } catch (e) { console.log('erro tarefa: ' + String(e.message).slice(0, 120)); }
    // 3. concluir (Caio conclui a tarefa recém-criada)
    if (QUAIS.includes('concluir')) try {
      await caio.page.goto(`${base}/hoje`); await caio.page.waitForLoadState('networkidle').catch(() => {}); await caio.page.waitForTimeout(2700); await fecharFesta(caio.page);
      const b = caio.page.locator(`button[aria-label="Concluir Gira tarefa ${nome.slice(0, 3)} ${i}"]`);
      if (await b.count()) {
        const t0 = Date.now();
        await b.click();
        await b.waitFor({ state: 'detached', timeout: 32000 }).catch(() => {});
        await caio.page.waitForFunction(() => !document.querySelector('form[aria-busy="true"]'), null, { timeout: 32000 }).catch(() => {});
        anota(nome, 'concluir', Date.now() - t0);
        await fecharFesta(caio.page);
      } else console.log('(sem tarefa para concluir)');
    } catch (e) { console.log('erro concluir: ' + String(e.message).slice(0, 120)); }
    // 4. Responsável confere (tem 5 s de 'desfazer' por desenho; só mede se pedido)
    if (QUAIS.includes('conferir')) try {
      await pai.page.goto(`${base}/agenda?v=dia&d=${HOJE}&m=${M['Caio']}`); await pai.page.waitForLoadState('networkidle').catch(() => {}); await pai.page.waitForTimeout(600);
      const car = pai.page.locator('.tarefa', { has: pai.page.locator('.tt', { hasText: `Gira tarefa ${nome.slice(0, 3)} ${i}` }) }).first();
      let conf = car.locator('button', { hasText: /^Conferido$/ });
      if (!(await conf.count()) || !(await conf.first().isVisible())) { await car.locator('button.abre').first().click().catch(() => {}); await pai.page.waitForTimeout(400); conf = car.locator('button', { hasText: /^Conferido$/ }); }
      if (await conf.count()) {
        const t0 = Date.now();
        await conf.first().click();
        for (let k = 0; k < 64; k++) { const d = await um(`select o.conferido from ra_ocorrencias o join ra_tarefas x on x.id=o.tarefa_id where x.familia_id=$1 and x.titulo=$2 and o.data=$3`, [FAM, `Gira tarefa ${nome.slice(0, 3)} ${i}`, HOJE]); if (d?.conferido) break; await dormir(250); }
        await pai.page.waitForFunction(() => !document.querySelector('form[aria-busy="true"], button[aria-busy="true"]'), null, { timeout: 32000 }).catch(() => {});
        anota(nome, 'conferir', Date.now() - t0);
      } else console.log('(sem botão Conferido)');
    } catch (e) { console.log('erro conferir: ' + String(e.message).slice(0, 120)); }
  }
  await pai.ctx.close(); await caio.ctx.close();
}
console.log('\n\nRESUMO (segundos; "presa" = mais de 5 s)');
for (const [b, a] of Object.entries(res)) for (const [acao, ms] of Object.entries(a)) {
  const presas = ms.filter((m) => m > 5000).length;
  console.log(`${b.padEnd(30)} ${acao.padEnd(12)} ${ms.map((m) => (m / 1000).toFixed(1)).join('  ')}   presas: ${presas} de ${ms.length}`);
  t.nota(`G-${b.slice(0, 3)}-${acao.replace(/\s/g, '')}`, `Tempo do botão: ${acao}, resposta ${b}`, `${ms.map((m) => (m / 1000).toFixed(1)).join(' ')} s; presas ${presas} de ${ms.length}`);
}
// limpeza do que este teste criou
const ids = (await sql(`select id from ra_membros where familia_id=$1 and nome like 'Gira %'`, [FAM])).map((r) => r.id);
await sql(`update ra_tarefas set ativa=false where familia_id=$1 and titulo like 'Gira tarefa %'`, [FAM]);
if (ids.length) await sql(`delete from ra_membros where id = any($1)`, [ids]).catch((e) => console.log('limpeza de pessoas: ' + e.message.slice(0, 120)));
await t.fechar();
