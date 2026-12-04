// @arquivo  e2e-10-offline.mjs: roteiro 10: sem internet e internet lenta.
// @tipo     teste
// @usa      h/lib/t.mjs e o ambiente local (montar-ambiente.sh)
// @usado-por h/r.sh, h/bateria.sh e h/cadeia.sh
// Sem internet e internet lenta, no ambiente real (banco local + app do PR 156), com o serviço de fundo ligado.
// Refaz os 3 casos que os testes antigos não conseguem mais conferir e mede o achado A13 (tela guardada).
// uso: node e2e-10-offline.mjs   (SO=O01,O02 roda só esses)
import * as t from './lib/t.mjs';
const { APP, caso, nota, conferir, sql, um, foto, hojeBR, dormir } = t;
t.definirSuite('10-offline');
const SO = process.env.SO ? process.env.SO.split(',') : null;
const c = async (id, titulo, fn) => { if (SO && !SO.includes(id)) return true; return caso(id, titulo, fn); };
const FAM = (await um(`select id from ra_familias where nome='Família Teste Colmeia'`)).id;
const M = Object.fromEntries((await sql(`select nome, id from ra_membros where familia_id=$1`, [FAM])).map((r) => [r.nome, r.id]));
const HOJE = hojeBR();
// cenário: tarefas só deste teste, para o Caio, hoje (criadas direto na cópia local; criar tarefa já foi testado na 04a)
const NOMES = ['Offline A', 'Offline B', 'Offline C', 'Offline D', 'Offline E'];
await sql(`update ra_tarefas set ativa=false where familia_id=$1 and titulo like 'Offline %'`, [FAM]);
for (const n of NOMES) {
  const atras = n === 'Offline C';
  await sql(`insert into ra_tarefas (familia_id, titulo, responsavel_id, tipo, data_inicio, criada_por, hora_inicio, hora_fim, exige_justificativa) values ($1,$2,$3,'pontual',$4,$5,$6,$7,$8)`, [FAM, n, M['Caio'], HOJE, M['Pai Teste'], atras ? '08:00' : null, atras ? '09:00' : null, atras]);
}
const oc = (titulo) => um(`select o.* from ra_ocorrencias o join ra_tarefas t on t.id=o.tarefa_id where t.familia_id=$1 and t.titulo=$2 and t.ativa and o.data=$3`, [FAM, titulo, HOJE]);

const caio = await t.abrirComo('caio', { sw: true, etiqueta: 'caio-sw' });
const p = caio.page;
const cartao = (titulo) => p.locator('.tarefa', { has: p.locator('.tt', { hasText: titulo }) }).first();
const fecharFesta = async () => { const b = p.locator('button.btn', { hasText: /^Ok$/ }).first(); if (await b.count()) { await b.click().catch(() => {}); await p.waitForTimeout(300); } };
const preparar = async () => {
  await caio.ctx.setOffline(false);
  await p.goto(`${APP}/hoje`); await p.waitForLoadState('networkidle').catch(() => {});
  await p.evaluate(async () => { if ('serviceWorker' in navigator) await Promise.race([navigator.serviceWorker.ready, new Promise((r) => setTimeout(r, 4000))]); });
  await p.waitForTimeout(1200); await fecharFesta();
};
await preparar();
await p.reload(); await p.waitForLoadState('networkidle').catch(() => {}); await p.waitForTimeout(2600); await fecharFesta();
const temSW = await p.evaluate(() => !!navigator.serviceWorker?.controller);
nota('O00', 'Serviço de fundo ativo nesta tela', String(temSW));
const faixa = async () => (await p.locator('.sem-rede, [class*=conexao], [role=status]').allInnerTexts().catch(() => [])).join(' | ').replace(/\s+/g, ' ').slice(0, 300);

await c('O01', 'Sem internet: concluir e desfazer se anulam (nada é enviado quando a internet volta)', async () => {
  await preparar(); conferir((await oc('Offline A'))?.status === 'pendente', 'cenário: A deveria estar pendente');
  await caio.ctx.setOffline(true);
  await p.locator('button[aria-label="Concluir Offline A"]').click();
  await cartao('Offline A').getByText('Vai enviar').waitFor({ timeout: 6000 });
  const corpo = await t.texto(p);
  // A faixa mel diz: "Sem internet. 1 ação guardada: enviamos quando voltar." (tela 23 da prévia, 04/12).
  conferir(/1 ação guardada/.test(corpo), 'não avisou que a ação ficou guardada: ' + corpo.slice(0, 200));
  await foto(p, '10/O01-aguardando', { inteira: false });
  // Desfazer fica dentro dos detalhes do cartão
  let des = cartao('Offline A').locator('button', { hasText: /^Desfazer$/ });
  if (!(await des.count()) || !(await des.first().isVisible())) { await cartao('Offline A').locator('button.abre').first().click(); await p.waitForTimeout(400); des = cartao('Offline A').locator('button', { hasText: /^Desfazer$/ }); }
  conferir(await des.count(), 'não há botão Desfazer para a ação guardada (nem dentro dos detalhes)');
  await des.first().click(); await p.waitForTimeout(900);
  conferir(!(await cartao('Offline A').getByText('Vai enviar').count()), 'o selo "Vai enviar" continuou depois de desfazer');
  await caio.ctx.setOffline(false); await dormir(7000);
  const d = await oc('Offline A');
  conferir(d.status === 'pendente' && !d.concluida_em, `algo foi enviado: status ${d.status}`);
});

await c('O02', 'Sem internet: tarefa concluída fica guardada e é enviada sozinha quando a internet volta', async () => {
  await preparar();
  await caio.ctx.setOffline(true);
  await p.locator('button[aria-label="Concluir Offline B"]').click();
  await cartao('Offline B').getByText('Vai enviar').waitFor({ timeout: 6000 });
  conferir((await oc('Offline B')).status === 'pendente', 'foi enviada mesmo sem internet?');
  await caio.ctx.setOffline(false);
  let d; const t0 = Date.now();
  for (let i = 0; i < 30; i++) { d = await oc('Offline B'); if (d.concluida_em) break; await dormir(1000); }
  conferir(d.concluida_em, 'não foi enviada em 30 s depois de a internet voltar');
  nota('O02t', 'Tempo até a ação guardada chegar ao banco depois de a internet voltar', `${Math.round((Date.now() - t0) / 1000)} s`);
  await p.waitForTimeout(1500);
  conferir(!(await cartao('Offline B').getByText('Vai enviar').count()), 'o selo "Vai enviar" não saiu depois do envio');
});

await c('O03', 'Sem internet: justificativa (motivo pronto) não se perde e chega aos Responsáveis depois', async () => {
  await preparar();
  const antes = (await um(`select count(*)::int n from ra_notificacoes where para_membro=$1 and titulo ilike '%justific%Offline C%'`, [M['Pai Teste']])).n;
  await caio.ctx.setOffline(true);
  const car = cartao('Offline C');
  let j = car.locator('button', { hasText: /^Justificar$/ });
  if (!(await j.count()) || !(await j.first().isVisible())) { await car.locator('button.abre').first().click(); await p.waitForTimeout(400); j = car.locator('button', { hasText: /^Justificar$/ }); }
  await j.first().click();
  await car.locator('[role=radio]', { hasText: 'Tenho prova' }).click();
  await car.locator('button', { hasText: 'Enviar justificativa' }).click();
  await p.waitForTimeout(1200);
  const txt = await t.texto(p);
  conferir(/Vai enviar|ação guardada|Salvo no aparelho/.test(txt), 'não mostrou que a justificativa ficou guardada: ' + txt.slice(0, 260));
  await foto(p, '10/O03-justificativa-guardada', { inteira: false });
  await caio.ctx.setOffline(false);
  let d; for (let i = 0; i < 30; i++) { d = await oc('Offline C'); if (d.justificativa) break; await dormir(1000); }
  conferir(d.justificativa === 'Tenho prova', `justificativa no banco: ${d.justificativa}`);
  await dormir(1500);
  const depois = (await um(`select count(*)::int n from ra_notificacoes where para_membro=$1 and titulo ilike '%justific%Offline C%'`, [M['Pai Teste']])).n;
  conferir(depois === antes + 1, `aviso ao Pai: antes ${antes}, depois ${depois}`);
});

await c('O04', 'Internet muito lenta: o botão para de girar em até 30 s e explica o que houve', async () => {
  await preparar();
  let seguro = 0;
  await caio.ctx.route('**/hoje**', async (rota) => { if (rota.request().method() === 'POST') { seguro++; await dormir(40000); return rota.abort().catch(() => {}); } return rota.continue(); });
  const t0 = Date.now();
  await p.locator('button[aria-label="Concluir Offline D"]').click();
  await p.waitForTimeout(1500);
  const girando = await p.locator('form[aria-busy="true"]').count();
  let msg = '';
  for (let i = 0; i < 34; i++) { msg = (await p.locator('.aviso.erro, [role=alert]').allInnerTexts().catch(() => [])).join(' | ').trim(); if (msg) break; await dormir(1000); }
  const seg = Math.round((Date.now() - t0) / 1000);
  await foto(p, '10/O04-lento', { inteira: false });
  await caio.ctx.unroute('**/hoje**');
  nota('O04m', 'Mensagem de internet lenta', `${seg} s: "${msg}" (pedidos segurados: ${seguro}; girando no início: ${girando})`);
  conferir(seguro > 0, 'o toque não gerou pedido ao servidor');
  conferir(msg && seg <= 30, `sem explicação em ${seg} s`);
  conferir(!(await p.locator('form[aria-busy="true"]').count()), 'o botão continuou girando');
  conferir(!/error|failed|fetch/i.test(msg), 'mensagem em inglês: ' + msg);
});

await c('O05', 'Abrir o app sem internet mostra a última tela guardada, com a faixa "Sem internet"', async () => {
  await preparar();
  await caio.ctx.setOffline(true);
  await p.goto(`${APP}/hoje`, { waitUntil: 'load' }).catch(() => {});
  await p.waitForTimeout(2500);
  const txt = await t.texto(p);
  await foto(p, '10/O05-abrir-sem-internet', { inteira: false });
  await caio.ctx.setOffline(false);
  conferir(/Sem internet/.test(txt), 'sem a faixa "Sem internet": ' + txt.slice(0, 200));
  conferir(/Olá, Caio|Offline/.test(txt), 'não mostrou a tela guardada: ' + txt.slice(0, 200));
  conferir(!/ERR_|This site|Application error/i.test(txt), 'erro técnico na tela');
});

await c('O06', 'A13: voltar para Hoje logo depois de concluir mostra a tarefa como feita (não a cópia antiga)', async () => {
  await preparar();
  await p.locator('button[aria-label="Concluir Offline E"]').click();
  for (let i = 0; i < 20; i++) { if ((await oc('Offline E')).concluida_em) break; await dormir(500); }
  conferir((await oc('Offline E')).concluida_em, 'não concluiu');
  const estado = async () => { const car = cartao('Offline E'); const feitaBtn = await p.locator('button[aria-label="Concluir Offline E"]').count(); return feitaBtn ? 'pendente na tela' : 'feita na tela'; };
  const leituras = [];
  await p.goto(`${APP}/perfil`); await p.waitForTimeout(600);
  await p.goto(`${APP}/hoje`, { waitUntil: 'load' }); await p.waitForTimeout(700); await fecharFesta();
  leituras.push('logo ao voltar: ' + await estado());
  await p.waitForTimeout(4000); leituras.push('4 s depois: ' + await estado());
  await p.waitForTimeout(9000); leituras.push('13 s depois: ' + await estado());
  nota('O06l', 'Leituras da tela de Hoje depois de concluir e voltar por navegação completa', leituras.join(' · '));
  conferir(!leituras[1].includes('pendente'), leituras.join(' · '));
});

await sql(`update ra_tarefas set ativa=false where familia_id=$1 and titulo like 'Offline %'`, [FAM]);
await caio.ctx.close(); await t.fechar();
