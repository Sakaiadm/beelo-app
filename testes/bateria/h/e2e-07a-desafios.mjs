// @arquivo  e2e-07a-desafios.mjs: roteiro 07a: desafios, moedas, Vitrine, Cofrinho e Desejos.
// @tipo     teste
// @usa      h/lib/t.mjs e o ambiente local (montar-ambiente.sh)
// @usado-por h/r.sh, h/bateria.sh e h/cadeia.sh
// Desafios, moedas, Vitrine, Cofrinho e Desejos (função beta, ligada na família de teste pela chave do administrador geral).
import * as t from './lib/t.mjs';
const { APP, caso, nota, conferir, igual, sql, um, foto, texto, hojeBR } = t;
t.definirSuite('07a-desafios');

const FAM = (await um(`select id from ra_familias where nome='Família Teste Colmeia'`)).id;
const M = Object.fromEntries((await sql(`select nome, id from ra_membros where familia_id=$1`, [FAM])).map((r) => [r.nome, r.id]));
const HOJE = hojeBR();
const avisos = async (nome, desde) => (await sql(`select titulo, link from ra_notificacoes where para_membro=$1 and criado_em > $2 order by criado_em`, [M[nome], desde])).map((r) => `${r.titulo} -> ${r.link}`);
const agoraBanco = async () => (await um(`select now() n`)).n;
const ate = async (fn, ms = 15000) => { const fim = Date.now() + ms; let v; while (Date.now() < fim) { v = await fn(); if (v) return v; await new Promise((r) => setTimeout(r, 400)); } return v; };
const saldo = async (nome) => (await um(`select coalesce(sum(valor),0)::int n from ra_cofrinho where membro_id=$1`, [M[nome]])).n;
const desafios = () => sql(`select d.titulo, coalesce(m.nome,'Família') quem, d.tipo, d.meta, d.recompensa, d.estrelas, d.premio, d.ativo, d.catalogo, (select nome from ra_membros where id=d.criado_por) por from ra_desafios d left join ra_membros m on m.id=d.membro_id where d.familia_id=$1 order by d.criado_em`, [FAM]);

const pai = await t.abrirComo('pai'), lia = await t.abrirComo('lia'), caio = await t.abrirComo('caio');
const apiLia = t.api(lia.sessao.access_token), apiCaio = t.api(caio.sessao.access_token), apiPai = t.api(pai.sessao.access_token);
const SO = process.env.SO ? process.env.SO.split(',') : null;
let telaAtual = pai.page;
const c = async (id, titulo, fn) => { if (SO && !SO.includes(id)) return true; const ok = await caso(id, titulo, fn); if (!ok) await foto(telaAtual, `07a/falha-${id}`, { inteira: false }).catch(() => {}); return ok; };
const ir = async (ctx, caminho) => { await ctx.page.goto(`${APP}${caminho}`); await ctx.page.waitForLoadState('networkidle').catch(() => {}); await ctx.page.waitForTimeout(400); };
const cartao = (page, titulo) => page.locator('.tarefa', { has: page.locator('.tt', { hasText: titulo }) }).first();
const moedasNaTela = async (page) => { const m = (await texto(page, 'main')).match(/GUARDADAS\s+(-?\d+)/i); return m ? Number(m[1]) : null; };
let t0;

await c('D01', 'Desafios ligados pela chave do administrador geral: a Vitrine nasce com os prêmios padrão; Responsável comum não vê a chave', async () => {
  const f = await um(`select desafios_beta, mural_visivel from ra_familias where id=$1`, [FAM]);
  igual(f.desafios_beta, true, 'chave dos desafios no grupo');
  const pr = await um(`select count(*)::int n, count(*) filter (where ativo)::int a, min(custo) mn, max(custo) mx from ra_premios where familia_id=$1`, [FAM]);
  conferir(pr.n >= 15, 'prêmios padrão não foram criados: ' + JSON.stringify(pr));
  await ir(pai, '/config');
  const chave = await pai.page.locator('[role=switch][aria-label="Desafios, Mural e Vitrine (beta)"]').count();
  igual(chave, 0, 'chave "Desafios, Mural e Vitrine (beta)" para um Responsável comum');
  return `${pr.n} prêmios padrão (de ${pr.mn} a ${pr.mx} moedas)`;
});

await c('D02', 'Um Responsável comum tenta "Desligar os desafios" nos Ajustes dos desafios', async () => {
  await ir(pai, '/desafios/ajustes');
  await foto(pai.page, '07a/D02-ajustes');
  const bt = pai.page.locator('button:has-text("Desligar os desafios")').first();
  const tem = await bt.count();
  let msg = 'o botão não aparece';
  if (tem) {
    await bt.click();
    await pai.page.waitForTimeout(600);
    const conf = pai.page.locator('[role=alertdialog] button, .balao button').filter({ hasText: /Sim|Desligar/ }).first();
    if (await conf.count()) await conf.click();
    await pai.page.waitForTimeout(1500);
    msg = (await texto(pai.page, 'main')).slice(0, 260);
  }
  const f = await um(`select desafios_beta from ra_familias where id=$1`, [FAM]);
  if (!f.desafios_beta) await sql(`update ra_familias set desafios_beta=true where id=$1`, [FAM]);
  conferir(f.desafios_beta === true, `um Responsável comum (não é o administrador geral) DESLIGOU os desafios do grupo pelo botão dos Ajustes. Tela depois: ${msg}`);
  return `botão ${tem ? 'aparece' : 'não aparece'}; os desafios continuaram ligados. Tela: ${msg}`;
});

await c('D03', 'Sugestão de um toque: o Pai cria "Semana em dia" para a Lia direto da tela de Desafios', async () => {
  t0 = await agoraBanco();
  await ir(pai, '/desafios');
  await foto(pai.page, '07a/D03-vazio');
  const b = pai.page.locator('button[aria-label="Criar o desafio Semana em dia para Lia"]');
  conferir((await b.count()) === 1, 'sem a sugestão de um toque para a Lia');
  await b.click();
  conferir(await ate(async () => (await desafios()).some((d) => d.quem === 'Lia' && d.ativo)), 'o desafio não foi criado');
  await pai.page.waitForTimeout(1500);
  await ir(pai, '/desafios');
  await foto(pai.page, '07a/D03-criado');
  const d = (await desafios()).find((x) => x.quem === 'Lia');
  const txt = (await texto(pai.page, 'main')).slice(0, 500);
  conferir(/Semana em dia/.test(txt) && /Lia/.test(txt), 'a tela não mostra o desafio novo: ' + txt);
  return `gravado: ${JSON.stringify(d)}; avisos para a Lia: [${(await avisos('Lia', t0)).join(' | ') || 'nenhum'}]; para a Mãe: [${(await avisos('Mãe Teste', t0)).join(' | ') || 'nenhum'}]`;
});

await c('D04', 'Novo desafio pelo "+ Desafio": o Pai escolhe a pessoa (Caio), um desafio do banco de ideias, confere a meta e salva', async () => {
  t0 = await agoraBanco();
  await ir(pai, '/desafios/novo');
  await pai.page.locator('button[aria-pressed]', { hasText: /^Caio$/ }).click();
  await pai.page.waitForTimeout(500);
  await foto(pai.page, '07a/D04-novo-caio');
  const pens = await pai.page.locator('.pens-item').allInnerTexts();
  await pai.page.locator('.pens-item').first().click();
  await pai.page.locator('button:has-text("Salvar desafio")').waitFor();
  await foto(pai.page, '07a/D04-folha', { inteira: false });
  const folha = (await texto(pai.page, '.folha-in')).slice(0, 420);
  await pai.page.locator('button:has-text("Salvar desafio")').click();
  await pai.page.waitForURL((u) => u.pathname === '/desafios', { timeout: 20000 });
  await pai.page.waitForLoadState('networkidle').catch(() => {});
  const d = (await desafios()).filter((x) => x.quem === 'Caio');
  igual(d.length, 1, 'desafios do Caio');
  const aviso = (await texto(pai.page, 'main')).slice(0, 200);
  return `"pensado para Caio": ${pens.map((p) => p.replace(/\s+/g, ' ').slice(0, 50)).join(' | ')}; folha: "${folha}"; gravado ${JSON.stringify(d[0])}; Caio avisado: [${(await avisos('Caio', t0)).join(' | ') || 'não'}]; tela: "${aviso}"`;
});

await c('D05', 'Limite de 2 desafios por pessoa: o 2º da Lia entra e o 3º é recusado com explicação', async () => {
  const criar = async (n) => {
    await ir(pai, '/desafios/novo');
    await pai.page.locator('button[aria-pressed]', { hasText: /^Lia$/ }).click();
    await pai.page.waitForTimeout(400);
    const aviso = (await texto(pai.page, 'main')).match(/Lia: \d de 2 desafios[^.]*\./)?.[0] || '';
    const grupos = pai.page.locator('button.cartao-l');
    if (!(await grupos.count())) return { aviso, semLista: true, txt: (await texto(pai.page, 'main')).slice(0, 300) };
    await grupos.filter({ hasText: 'Leitura' }).first().click();
    await pai.page.waitForTimeout(400);
    const itens = pai.page.locator('button.cartao-l');
    await itens.nth(n).click();
    await pai.page.locator('button:has-text("Salvar desafio")').click();
    const r = await Promise.race([
      pai.page.waitForURL((u) => u.pathname === '/desafios', { timeout: 12000 }).then(() => 'criado').catch(() => 'tempo'),
      pai.page.locator('.aviso.erro[role=alert]').first().waitFor({ timeout: 12000 }).then(async () => 'erro: ' + (await pai.page.locator('.aviso.erro[role=alert]').first().innerText())).catch(() => 'tempo'),
    ]);
    return { aviso, r };
  };
  const a = await criar(0);
  const dois = (await desafios()).filter((x) => x.quem === 'Lia' && x.ativo).length;
  igual(dois, 2, `desafios ativos da Lia depois do 2º (${JSON.stringify(a)})`);
  const b = await criar(1);
  await foto(pai.page, '07a/D05-terceiro', { inteira: false });
  igual((await desafios()).filter((x) => x.quem === 'Lia' && x.ativo).length, 2, 'desafios ativos da Lia depois de tentar o 3º');
  return `2º: ${JSON.stringify(a)}; 3º: ${JSON.stringify(b)}`;
});

telaAtual = lia.page;
await c('D06', 'Lia vê os desafios dela (tela Desafios e bloco em Hoje) e o cofrinho bate com as moedas gravadas', async () => {
  await ir(lia, '/desafios');
  await foto(lia.page, '07a/D06-desafios-lia');
  const txt = (await texto(lia.page, 'main')).slice(0, 600);
  conferir(/Semana em dia/.test(txt), 'a Lia não vê o desafio dela: ' + txt);
  const dias = await lia.page.locator('.des-dias').count();
  await ir(lia, '/hoje');
  const hoje = (await texto(lia.page, 'main'));
  const bloco = hoje.slice(hoje.indexOf('DESAFIOS E CONQUISTAS')).slice(0, 300);
  await ir(lia, '/desafios/cofrinho');
  await foto(lia.page, '07a/D06-cofrinho-lia');
  const tela = await moedasNaTela(lia.page), banco = await saldo('Lia');
  igual(tela, banco, 'moedas na tela x soma gravada');
  return `${dias} faixas de dias da semana; cofrinho ${tela} moedas; bloco em Hoje: "${bloco}"`;
});

// A tarefa "Calçar o tênis" é criada pela 05a e não é usada por mais ninguém (a "Dar bom dia" passou a ser concluída no N12, que agora chega ao fim).
await c('D07', 'Moedas por tarefa: Lia conclui uma tarefa sem horário, no dia, e o cofrinho sobe 2 (1 pela tarefa + 1 por ser no prazo)', async () => {
  const antes = await saldo('Lia');
  await ir(lia, '/hoje');
  await cartao(lia.page, 'Calçar o tênis').locator('button.circulo').click();
  conferir(await ate(async () => (await um(`select o.status from ra_ocorrencias o join ra_tarefas t on t.id=o.tarefa_id where t.titulo='Calçar o tênis' and o.data=$1 and o.membro_id=$2 order by t.criado_em desc limit 1`, [HOJE, M.Lia])).status === 'cumprida'), 'tarefa não concluída');
  await lia.page.waitForTimeout(1500);
  await foto(lia.page, '07a/D07-moedas-hoje', { inteira: false });
  await ir(lia, '/desafios/cofrinho');
  const depois = await ate(async () => { const s = await saldo('Lia'); return s !== antes ? s : null; }, 10000) || await saldo('Lia');
  const tela = await moedasNaTela(lia.page);
  igual(depois - antes, 2, 'moedas ganhas pela tarefa');
  igual(tela, depois, 'moedas na tela depois da tarefa');
  // desfazer devolve as moedas?
  await ir(lia, '/hoje');
  const k = cartao(lia.page, 'Calçar o tênis');
  await k.locator('button.abre').click();
  await k.locator('.det .acoes button:has-text("Desfazer")').click();
  await ate(async () => (await um(`select o.status from ra_ocorrencias o join ra_tarefas t on t.id=o.tarefa_id where t.titulo='Calçar o tênis' and o.data=$1 and o.membro_id=$2 order by t.criado_em desc limit 1`, [HOJE, M.Lia])).status === 'pendente');
  await ir(lia, '/desafios/cofrinho');
  const volta = await saldo('Lia');
  igual(volta, antes, 'moedas depois de desfazer a tarefa');
  return `de ${antes} para ${depois} (+2); desfazendo a tarefa voltou para ${volta}`;
});

telaAtual = pai.page;
await c('D08', 'Vitrine (só Responsáveis): o Pai acrescenta um prêmio de R$ 5, o app converte em moedas, e ele muda o valor', async () => {
  await ir(pai, '/desafios/premios');
  await foto(pai.page, '07a/D08-vitrine');
  await pai.page.locator('button.btn.peq', { hasText: /^Prêmio$/ }).click();
  const f = pai.page.locator('.folha[role=dialog][aria-label="Novo prêmio"]');
  await f.waitFor();
  await f.locator('#np-nome').fill('Escolher a música no carro');
  await f.locator('#np-reais').fill('5');
  await pai.page.waitForTimeout(300);
  const conv = (await texto(pai.page, '.folha[role=dialog][aria-label="Novo prêmio"]')).slice(0, 400);
  await foto(pai.page, '07a/D08-novo-premio', { inteira: false });
  await f.locator('button:has-text("Acrescentar à Vitrine")').click();
  const p = await ate(async () => um(`select id, custo, valor_reais, ativo, faixa from ra_premios where familia_id=$1 and nome='Escolher a música no carro'`, [FAM]), 10000);
  conferir(p, 'o prêmio não foi gravado');
  igual(p.custo, 20, 'moedas do prêmio de R$ 5 (1 moeda = R$ 0,25)');
  await pai.page.waitForTimeout(1500);
  await ir(pai, '/desafios/premios');
  const linha = pai.page.locator('.vit-linha', { hasText: 'Escolher a música no carro' }).first();
  await linha.click();
  await pai.page.locator(`#ec-${p.id}`).fill('22');
  await pai.page.locator(`#ec-${p.id}`).locator('xpath=ancestor::form').locator('button:has-text("Salvar")').click();
  conferir(await ate(async () => (await um(`select custo from ra_premios where id=$1`, [p.id])).custo === 22), 'o valor novo não gravou');
  return `folha: "${conv.replace(/\s+/g, ' ').slice(0, 220)}"; gravado com ${p.custo} moedas (faixa ${p.faixa}); editado para 22`;
});

telaAtual = lia.page;
let PED;
await c('D09', 'Lia troca moedas pelo prêmio que cabe no cofrinho: o pedido vai para os pais e as moedas saem do cofrinho', async () => {
  t0 = await agoraBanco();
  const antes = await saldo('Lia');
  await ir(lia, '/desafios/cofrinho');
  await foto(lia.page, '07a/D09-cofrinho');
  const bts = await lia.page.evaluate(() => [...document.querySelectorAll('main button')].map((b) => b.textContent.trim()).filter(Boolean));
  const trocar = lia.page.locator('main button', { hasText: /^Trocar$/ }).first();
  conferir((await trocar.count()) === 1, `sem botão "Trocar" para o prêmio de 22 moedas (saldo ${antes}); botões: ${[...new Set(bts)].join(', ')}`);
  await trocar.click();
  await lia.page.waitForTimeout(400);
  await foto(lia.page, '07a/D09-confirmar', { inteira: false });
  const conf = (await texto(lia.page, 'body')).match(/Trocar[^]{0,200}Continuar juntando/)?.[0]?.replace(/\s+/g, ' ') || '';
  await lia.page.locator('button:has-text("Trocar agora")').click();
  PED = await ate(async () => um(`select p.id, p.status, p.custo, p.nome from ra_premio_pedidos p where p.membro_id=$1 and p.criado_em > $2`, [M.Lia, t0]), 10000);
  conferir(PED, 'o pedido de troca não foi gravado');
  await lia.page.waitForTimeout(1800);
  const depois = await saldo('Lia');
  igual(antes - depois, 22, 'moedas que saíram do cofrinho');
  const p = await avisos('Pai Teste', t0);
  conferir(p.some((x) => /Escolher a música no carro/.test(x)), 'os pais não foram avisados da troca: ' + p.join(' | '));
  await ir(lia, '/desafios/cofrinho');
  await foto(lia.page, '07a/D09-depois');
  igual(await moedasNaTela(lia.page), depois, 'moedas na tela depois da troca');
  return `pedido ${JSON.stringify(PED)}; cofrinho de ${antes} para ${depois}; Pai: [${p.join(' | ')}]; confirmação: "${conf.slice(0, 160)}"`;
});

await c('D10', 'Sem moedas suficientes não troca, nem chamando o banco direto; ninguém gasta as moedas de outra pessoa', async () => {
  const caro = await um(`select id, nome, custo from ra_premios where familia_id=$1 and ativo and custo >= 500 order by custo limit 1`, [FAM]);
  const antes = await saldo('Lia'), antesCaio = await saldo('Caio');
  const r1 = await apiLia.rpc('ra_premio_pedir', { p_premio: caro.id, p_membro: M.Lia });
  const r2 = await apiLia.rpc('ra_premio_pedir', { p_premio: (await um(`select id from ra_premios where familia_id=$1 and nome='Escolher a música no carro'`, [FAM])).id, p_membro: M.Caio });
  const ins = await apiLia.post('ra_cofrinho', { familia_id: FAM, membro_id: M.Lia, moeda: 'estrelas', valor: 9999, motivo: 'presente' });
  const upd = await apiLia.patch(`ra_cofrinho?membro_id=eq.${M.Lia}`, { valor: 9999 });
  igual([await saldo('Lia'), await saldo('Caio')], [antes, antesCaio], 'cofrinhos depois das tentativas');
  conferir(r1.st >= 400, 'trocou sem ter moedas: ' + JSON.stringify(r1));
  return `prêmio de ${caro.custo} com ${antes} moedas: ${JSON.stringify(r1.b).slice(0, 120)}; gastar as do Caio: ${r2.st} ${JSON.stringify(r2.b).slice(0, 100)}; criar moedas direto: ${ins.st}; mudar valor direto: ${upd.st} (${Array.isArray(upd.b) ? upd.b.length : 0} linhas)`;
});

telaAtual = pai.page;
await c('D11', 'O Pai vê o pedido de troca em Desafios e marca como entregue; a Lia é avisada', async () => {
  t0 = await agoraBanco();
  await ir(pai, '/desafios');
  await foto(pai.page, '07a/D11-pedido-pai');
  const txt = (await texto(pai.page, 'main'));
  conferir(/Escolher a música no carro/.test(txt), 'o pedido não aparece em Desafios para o Pai: ' + txt.slice(0, 300));
  const bts = await pai.page.evaluate(() => [...document.querySelectorAll('main button')].map((b) => b.textContent.trim()).filter(Boolean));
  const ent = pai.page.locator('main button', { hasText: /entreg/i }).first();
  conferir((await ent.count()) >= 1, 'sem botão de entregar: ' + bts.join(', '));
  await ent.click();
  await pai.page.waitForTimeout(700);
  const conf = pai.page.locator('[role=alertdialog] button, .balao button').filter({ hasText: /Sim|Entreg/i }).first();
  if (await conf.count()) await conf.click();
  conferir(await ate(async () => (await um(`select status from ra_premio_pedidos where id=$1`, [PED.id])).status !== 'pedido', 12000), 'o pedido continuou esperando');
  const st = (await um(`select status from ra_premio_pedidos where id=$1`, [PED.id])).status;
  const l = await avisos('Lia', t0);
  return `situação do pedido: ${st}; Lia: [${l.join(' | ') || 'sem aviso'}]; botões que o Pai via: ${[...new Set(bts)].slice(0, 12).join(', ')}`;
});

telaAtual = lia.page;
let DES;
const WISH = process.env.DESEJO || 'Patins';
await c('D12', `Desejos: a Lia pede "${WISH}"; os pais são avisados; o irmão (Caio) não vê o desejo dela`, async () => {
  t0 = await agoraBanco();
  await ir(lia, '/desafios/desejos');
  await lia.page.locator('button.btn', { hasText: /^Desejo$/ }).click();
  await lia.page.locator('#desejo-nome').fill(WISH);
  await foto(lia.page, '07a/D12-desejo', { inteira: false });
  await lia.page.locator('#desejo-nome').locator('xpath=ancestor::form').locator('button:has-text("Enviar")').click();
  DES = await ate(async () => um(`select * from ra_premios where familia_id=$1 and coalesce(sugerido, nome)=$2`, [FAM, WISH]), 10000);
  conferir(DES, 'o desejo não foi gravado');
  await lia.page.waitForTimeout(1600);
  await ir(lia, '/desafios/desejos');
  await foto(lia.page, '07a/D12-desejos-lia');
  const liaTxt = (await texto(lia.page, 'main')).slice(0, 400);
  const p = await avisos('Pai Teste', t0);
  telaAtual = caio.page;
  await ir(caio, '/desafios/desejos');
  const caioTxt = await texto(caio.page, 'main');
  await ir(caio, '/desafios/cofrinho');
  const caioCof = await texto(caio.page, 'main');
  conferir(!caioTxt.includes(WISH) && !caioCof.includes(WISH), 'o Caio vê o desejo da Lia na tela');
  const direto = await apiCaio.get(`ra_premios?select=nome,desejo,membro_id&id=eq.${DES.id}`);
  conferir(Array.isArray(direto.b) && direto.b.length === 0, 'o Caio lê o desejo da Lia direto pelo banco: ' + JSON.stringify(direto.b));
  telaAtual = lia.page;
  conferir(p.some((x) => x.includes(WISH)), 'os pais não foram avisados do desejo: ' + p.join(' | '));
  return `gravado: situação "${DES.desejo}", custo sugerido ${DES.custo}, ativo ${DES.ativo}; Pai: [${p.join(' | ')}]; tela da Lia: "${liaTxt.slice(0, 200)}"`;
});

telaAtual = pai.page;
await c('D13', 'O Pai aprova o desejo combinando o valor; vira prêmio só da Lia e ela é avisada', async () => {
  t0 = await agoraBanco();
  await ir(pai, '/desafios');
  const txt = await texto(pai.page, 'main');
  await foto(pai.page, '07a/D13-desejo-pai');
  conferir(txt.includes(`Lia sugeriu: ${WISH}`), 'o desejo não aparece em Desafios para o Pai: ' + txt.slice(0, 300));
  const bloco = pai.page.locator('div', { has: pai.page.locator('.des-top', { hasText: `Lia sugeriu: ${WISH}` }) }).last();
  const chips = await bloco.locator('.chips').first().locator('button').allInnerTexts();
  const frase = await bloco.locator('.frase').first().innerText();
  const bt = bloco.locator('button', { hasText: /^Aprovar com \d+/ }).first();
  const rot = await bt.innerText();
  await foto(pai.page, '07a/D13-aprovar', { inteira: false });
  await bt.click();
  const ok = await ate(async () => { const r = await um(`select desejo, custo, ativo, nome, regra from ra_premios where id=$1`, [DES.id]); return r.desejo !== DES.desejo ? r : null; }, 10000);
  conferir(ok, 'o desejo não mudou de situação');
  igual(ok.desejo, 'aprovado', 'situação do desejo');
  await pai.page.waitForTimeout(1500);
  const l = await avisos('Lia', t0);
  conferir(l.some((x) => x.includes(WISH)), 'a Lia não foi avisada da aprovação: ' + l.join(' | '));
  const caioVe = await apiCaio.get(`ra_premios?select=nome&id=eq.${DES.id}`);
  conferir(Array.isArray(caioVe.b) && caioVe.b.length === 0, 'depois de aprovado, o Caio passou a ver o prêmio da Lia');
  await ir(lia, '/desafios/cofrinho');
  const cof = await texto(lia.page, 'main');
  conferir(cof.includes(WISH), 'o desejo aprovado não aparece no cofrinho da Lia');
  return `opções de preço: ${chips.join(', ')}; frase: "${frase}"; botão "${rot}"; ficou ${JSON.stringify(ok)}; Lia: [${l.join(' | ')}]`;
});

await c('D13b', 'O Pai responde "Agora não" a outro desejo com uma mensagem pronta; a Lia é avisada com carinho e o desejo não vira prêmio', async () => {
  const W2 = WISH + ' de luxo';
  await ir(lia, '/desafios/desejos');
  await lia.page.locator('button.btn', { hasText: /^Desejo$/ }).click();
  await lia.page.locator('#desejo-nome').fill(W2);
  await lia.page.locator('#desejo-nome').locator('xpath=ancestor::form').locator('button:has-text("Enviar")').click();
  const d2 = await ate(async () => um(`select * from ra_premios where familia_id=$1 and coalesce(sugerido, nome)=$2`, [FAM, W2]), 10000);
  conferir(d2, 'o 2º desejo não foi gravado');
  t0 = await agoraBanco();
  await pai.page.waitForTimeout(800);
  await ir(pai, '/desafios');
  const bloco = pai.page.locator('div', { has: pai.page.locator('.des-top', { hasText: `Lia sugeriu: ${W2}` }) }).last();
  await bloco.locator('button.link-btn:has-text("Agora não")').click();
  const dlg = pai.page.locator('.balao[role=dialog]');
  await dlg.waitFor();
  const msgs = await dlg.locator('.chips button').allInnerTexts();
  await foto(pai.page, '07a/D13b-agora-nao', { inteira: false });
  await dlg.locator('.chips button').nth(1).click();
  await dlg.locator('button.btn:has-text("Enviar")').click();
  const ok = await ate(async () => { const r = await um(`select desejo, ativo, resposta from ra_premios where id=$1`, [d2.id]); return r.desejo !== d2.desejo ? r : null; }, 10000);
  conferir(ok, 'o desejo não mudou de situação');
  await pai.page.waitForTimeout(1500);
  const l = await avisos('Lia', t0);
  await ir(lia, '/desafios/desejos');
  await foto(lia.page, '07a/D13b-desejos-lia');
  const liaTxt = await texto(lia.page, 'main');
  conferir(liaTxt.includes(msgs[1].slice(0, 30)) || l.some((x) => x.includes(W2)), 'a Lia não vê a resposta dos pais');
  await ir(lia, '/desafios/cofrinho');
  conferir(!(await texto(lia.page, 'main')).includes(W2), 'o desejo recusado apareceu como prêmio no cofrinho');
  return `mensagens prontas: ${msgs.map((m) => `"${m}"`).join(' / ')}; ficou ${JSON.stringify(ok)}; Lia: [${l.join(' | ') || 'sem aviso no sino'}]`;
});

telaAtual = caio.page;
await c('D14', 'Caio (adolescente) escolhe o próprio desafio: o que ele pode definir e quem é avisado', async () => {
  t0 = await agoraBanco();
  await ir(caio, '/desafios/novo');
  await foto(caio.page, '07a/D14-novo-caio');
  const tela = (await texto(caio.page, 'main')).slice(0, 300);
  const pessoas = await caio.page.locator('button[aria-pressed]').allInnerTexts();
  const grupos = caio.page.locator('button.cartao-l');
  let r = 'sem lista';
  if (await grupos.count()) {
    await grupos.filter({ hasText: 'Movimento' }).first().click();
    await caio.page.waitForTimeout(400);
    await caio.page.locator('button.cartao-l').first().click();
    await caio.page.locator('button:has-text("Salvar desafio")').waitFor({ timeout: 8000 });
    const folha = (await texto(caio.page, '.folha-in')).slice(0, 300);
    await foto(caio.page, '07a/D14-folha', { inteira: false });
    await caio.page.locator('button:has-text("Salvar desafio")').click();
    r = await Promise.race([
      caio.page.waitForURL((u) => u.pathname === '/desafios' && /aviso/.test(u.search), { timeout: 12000 }).then(() => 'criado').catch(() => 'tempo'),
      caio.page.locator('.aviso.erro[role=alert]').first().waitFor({ timeout: 12000 }).then(async () => 'erro: ' + (await caio.page.locator('.aviso.erro[role=alert]').first().innerText())).catch(() => 'tempo'),
    ]);
    r += ` | folha: "${folha}"`;
  }
  const d = (await desafios()).filter((x) => x.quem === 'Caio' && x.ativo);
  return `tela: "${tela}"; escolha de pessoa: [${pessoas.join(', ') || 'não tem (só ele)'}]; resultado: ${r}; desafios do Caio: ${JSON.stringify(d)}; Pai avisado: [${(await avisos('Pai Teste', t0)).join(' | ') || 'não'}]`;
});

telaAtual = pai.page;
await c('D15', 'Ajustes dos desafios: "Só os pais e a própria pessoa" grava e volta', async () => {
  await ir(pai, '/desafios/ajustes');
  await pai.page.locator('input[name=mural][value=pais]').check();
  await pai.page.locator('button:has-text("Salvar")').first().click();
  conferir(await ate(async () => (await um(`select mural_visivel v from ra_familias where id=$1`, [FAM])).v === 'pais'), 'não gravou "só os pais"');
  await ir(pai, '/desafios/ajustes');
  await pai.page.locator('input[name=mural][value=todos]').check();
  await pai.page.locator('button:has-text("Salvar")').first().click();
  conferir(await ate(async () => (await um(`select mural_visivel v from ra_familias where id=$1`, [FAM])).v === 'todos'), 'não voltou para "a família toda"');
  return 'ok';
});

telaAtual = caio.page;
await c('D16', 'Adolescente NÃO consegue repetir "criar desafio próprio que já nasce cumprido, ganhar moedas, encerrar e criar de novo"', async () => {
  const antes = await saldo('Caio');
  const passos = [];
  for (let i = 1; i <= 2; i++) {
    await ir(caio, '/desafios');
    const festa = caio.page.locator('button.btn', { hasText: /^Ok$/ }).first();
    if (await festa.waitFor({ timeout: 3500 }).then(() => true).catch(() => false)) { if (i === 1) await foto(caio.page, '07a/D16-comemoracao', { inteira: false }); await festa.click(); await caio.page.waitForTimeout(500); }
    for (let v = 0; v < 4; v++) {
      const foi = await caio.page.locator('button', { hasText: /^Encerrar$/ }).first().click({ timeout: 2500 }).then(() => true).catch(() => false);
      if (foi) break;
      const ok2 = caio.page.locator('button.btn', { hasText: /^Ok$/ }).first();
      if (await ok2.count()) { await ok2.click().catch(() => {}); await caio.page.waitForTimeout(500); }
    }
    await caio.page.locator('[role=alertdialog] button:has-text("Sim, encerrar")').click();
    conferir(await ate(async () => !(await desafios()).some((d) => d.quem === 'Caio' && d.titulo === 'Mexer o corpo' && d.ativo), 10000), `volta ${i}: não encerrou`);
    await caio.page.waitForTimeout(1200);
    await ir(caio, '/desafios/novo');
    await caio.page.locator('button.cartao-l').filter({ hasText: 'Movimento' }).first().click();
    await caio.page.waitForTimeout(400);
    await caio.page.locator('button.cartao-l').first().click();
    await caio.page.locator('button:has-text("Salvar desafio")').click();
    const r = await Promise.race([
      caio.page.waitForURL((u) => u.pathname === '/desafios' && /aviso/.test(u.search), { timeout: 12000 }).then(() => 'criado').catch(() => 'tempo'),
      caio.page.locator('.aviso.erro[role=alert]').first().waitFor({ timeout: 12000 }).then(async () => 'erro: ' + (await caio.page.locator('.aviso.erro[role=alert]').first().innerText())).catch(() => 'tempo'),
    ]);
    await caio.page.waitForTimeout(1200);
    passos.push(`volta ${i}: ${r}, cofre ${await saldo('Caio')}`);
  }
  await ir(caio, '/desafios');
  await foto(caio.page, '07a/D16-desafio-cumprido-na-hora');
  const depois = await saldo('Caio');
  const linhas = (await sql(`select valor, motivo, to_char(criado_em at time zone 'America/Sao_Paulo','HH24:MI:SS') h from ra_cofrinho where membro_id=$1 and tipo is null order by criado_em`, [M.Caio])).map((r) => `+${r.valor} "${r.motivo}" ${r.h}`);
  conferir(depois === antes, `em 2 voltas (encerrar e criar de novo, só pelos botões do app) o Caio ganhou ${depois - antes} moedas sem fazer nenhuma tarefa nova: ${passos.join('; ')}. Lançamentos: ${linhas.join(' | ')}. Motivo: o desafio "Mexer o corpo" diz "4 dias na semana", mas como só 1 dia da semana tem tarefa de Movimento a meta vira 1 dia, que já estava feito; cada desafio novo abre uma semana nova e paga de novo, e encerrar um desafio criado há menos de 1 dia não conta como troca.`);
  return `cofre ficou igual (${antes}): ${passos.join('; ')}`;
});

nota('D99', 'Resumo 07a', `desafios: ${JSON.stringify((await desafios()).map((d) => `${d.quem}:${d.titulo}${d.ativo ? '' : ' (encerrado)'}`))}; cofrinhos: Lia ${await saldo('Lia')}, Caio ${await saldo('Caio')}, Pai ${await saldo('Pai Teste')}`);
await t.fechar();
