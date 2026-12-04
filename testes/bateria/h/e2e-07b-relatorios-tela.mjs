// @arquivo  e2e-07b-relatorios-tela.mjs: roteiro 07b: Relatórios e Tempo de tela.
// @tipo     teste
// @usa      h/lib/t.mjs e o ambiente local (montar-ambiente.sh)
// @usado-por h/r.sh, h/bateria.sh e h/cadeia.sh
// Relatórios (Responsável, Acompanhado e pessoa "Outro") e Tempo de tela (combinado, lançar, pedir mais tempo).
import fs from 'node:fs';
import { execSync } from 'node:child_process';
import * as t from './lib/t.mjs';
const { APP, caso, nota, conferir, igual, sql, um, foto, texto, hojeBR, maisDias } = t;
t.definirSuite('07b-relatorios-tela');

const FAM = (await um(`select id from ra_familias where nome='Família Teste Colmeia'`)).id;
const M = Object.fromEntries((await sql(`select nome, id from ra_membros where familia_id=$1`, [FAM])).map((r) => [r.nome, r.id]));
const HOJE = hojeBR(), ONTEM = maisDias(HOJE, -1);
const br = (iso) => iso.split('-').reverse().join('/');
const avisos = async (nome, desde) => (await sql(`select titulo, link from ra_notificacoes where para_membro=$1 and criado_em > $2 order by criado_em`, [M[nome], desde])).map((r) => `${r.titulo} -> ${r.link}`);
const agoraBanco = async () => (await um(`select now() n`)).n;
const ate = async (fn, ms = 15000) => { const fim = Date.now() + ms; let v; while (Date.now() < fim) { v = await fn(); if (v) return v; await new Promise((r) => setTimeout(r, 400)); } return v; };

const pai = await t.abrirComo('pai'), lia = await t.abrirComo('lia'), caio = await t.abrirComo('caio'), vovo = await t.abrirComo('vovo');
const apiLia = t.api(lia.sessao.access_token), apiCaio = t.api(caio.sessao.access_token);
const SO = process.env.SO ? process.env.SO.split(',') : null;
let telaAtual = pai.page;
const c = async (id, titulo, fn) => { if (SO && !SO.includes(id)) return true; const ok = await caso(id, titulo, fn); if (!ok) await foto(telaAtual, `07b/falha-${id}`, { inteira: false }).catch(() => {}); return ok; };
const ir = async (ctx, caminho) => { await ctx.page.goto(`${APP}${caminho}`); await ctx.page.waitForLoadState('networkidle').catch(() => {}); await ctx.page.waitForTimeout(400); };
const fecharFesta = async (page) => { const ok = page.locator('button.btn', { hasText: /^Ok$/ }).first(); if (await ok.waitFor({ timeout: 3200 }).then(() => true).catch(() => false)) { await ok.click().catch(() => {}); await page.waitForTimeout(400); } };

// Conta por conta própria, direto do banco, o que o relatório deveria mostrar (mesmas regras escritas na tela).
async function esperado(ids, de, ateD) {
  const agora = (await um(`select to_char(now() at time zone 'America/Sao_Paulo','HH24:MI') h`)).h;
  const linhas = await sql(`select o.status, o.data::text d, to_char(o.hora_inicio,'HH24:MI') hi, to_char(o.hora_fim,'HH24:MI') hf, o.concluida_em, o.justificativa, o.justificativa_status js, tf.especial, tf.recorrencia
    from ra_ocorrencias o join ra_tarefas tf on tf.id=o.tarefa_id where o.membro_id = any($1) and o.data between $2 and $3 and o.status <> 'cancelada'`, [ids, de, ateD]);
  let feitas = 0, validas = 0, noDia = 0, total = 0;
  for (const o of linhas) {
    const limite = o.hf || o.hi || '23:59';
    let st;
    if (o.status === 'cumprida') { const prazo = new Date(`${o.d}T${limite}:59-03:00`); st = o.especial !== 'chegada' && o.concluida_em && new Date(o.concluida_em) > prazo ? 'cumprida_atraso' : 'cumprida'; }
    else if (o.status === 'adiamento_pedido' || o.status === 'adiada') st = o.status;
    else if (o.especial === 'chegada') st = o.d < HOJE ? 'cancelada' : 'pendente';
    else if (!(o.d < HOJE || (o.d === HOJE && agora > limite))) st = 'pendente';
    else st = 'vencida';
    if (st === 'cancelada') continue;
    total++;
    if (['adiada', 'adiamento_pedido', 'pendente'].includes(st)) continue;
    validas++;
    if (st.startsWith('cumprida')) feitas++;
    if (st === 'cumprida') noDia++;
  }
  return { feitas, validas, noDia, total };
}
const kpis = async (page) => {
  const tx = await texto(page, 'main');
  const m = tx.match(/FEITAS\s+(\d+)%\s+(\d+) de (\d+) tarefas?/i);
  const d = tx.match(/NO DIA CERTO\s+(\d+)/i);
  const tot = tx.match(/Todas as tarefas\s+(\d+)/i);
  const per = tx.match(/De (\d\d\/\d\d\/\d{4}) a (\d\d\/\d\d\/\d{4})/);
  return { pct: m && +m[1], feitas: m && +m[2], validas: m && +m[3], noDia: d && +d[1], total: tot && +tot[1], de: per?.[1], ate: per?.[2], tx };
};
const ativos = (await sql(`select id from ra_membros where familia_id=$1 and (ativo or papel='filho')`, [FAM])).map((r) => r.id);

await c('R01', 'Relatórios do Pai (mês, todas as pessoas): os números da tela batem com a contagem feita direto no banco', async () => {
  await ir(pai, '/relatorios');
  await foto(pai.page, '07b/R01-relatorios-mes');
  const k = await kpis(pai.page);
  const e = await esperado(ativos, HOJE.slice(0, 8) + '01', HOJE);
  igual([k.feitas, k.validas], [e.feitas, e.validas], 'FEITAS "x de y" (tela x banco)');
  igual(k.pct, Math.round((e.feitas / e.validas) * 100), 'porcentagem de feitas');
  igual(k.noDia, e.noDia, 'NO DIA CERTO');
  igual(k.total, e.total, 'Todas as tarefas (contador da seção)');
  igual([k.de, k.ate], [br(HOJE.slice(0, 8) + '01'), br(HOJE)], 'período mostrado');
  return `feitas ${k.feitas} de ${k.validas} (${k.pct}%), no dia certo ${k.noDia}, lista com ${k.total}`;
});

await c('R02', 'Filtro por pessoa (Lia) e por período (Semana): números batem com o banco e a faixa de pessoas marca a escolhida', async () => {
  await ir(pai, `/relatorios?per=semana&m=${M.Lia}`);
  await foto(pai.page, '07b/R02-lia-semana');
  const k = await kpis(pai.page);
  // D1 (decisão de 03/12): a semana começa na SEGUNDA em tudo (antes os Relatórios contavam a partir do domingo).
  const dow = new Date(HOJE + 'T12:00:00Z').getUTCDay();
  const ini = maisDias(HOJE, -((dow + 6) % 7));
  igual([k.de, k.ate], [br(ini), br(HOJE)], 'D1: período da Semana (segunda até hoje)');
  const e = await esperado([M.Lia], ini, HOJE);
  igual([k.feitas, k.validas, k.noDia, k.total], [e.feitas, e.validas, e.noDia, e.total], 'números da Lia na semana');
  const marcada = await pai.page.evaluate(() => [...document.querySelectorAll('main a[aria-current], main a.on, main a.ativo')].map((a) => a.textContent.trim()).join(', '));
  conferir(/Lia/.test(marcada) && /Semana/.test(marcada), 'pessoa/período escolhidos não ficam marcados: ' + marcada);
  return `semana de ${k.de} a ${k.ate} (começa na segunda): ${k.feitas} de ${k.validas}; marcados: ${marcada}`;
});

await c('R03', '"Mais filtros": Situação = feitas mostra só tarefas feitas; seções abrem e a lista tem o mesmo número do contador', async () => {
  await ir(pai, '/relatorios');
  await pai.page.locator('summary:has-text("Mais filtros")').click();
  await pai.page.waitForTimeout(300);
  const opcoes = await pai.page.evaluate(() => Object.fromEntries(['cat', 'st', 'origem', 'hor'].map((id) => [id, [...document.querySelectorAll(`#${id} option`)].map((o) => `${o.value}=${o.textContent}`)])));
  await foto(pai.page, '07b/R03-mais-filtros', { inteira: false });
  await pai.page.selectOption('#st', 'cumprida');
  const bt = pai.page.locator('form:has(#st) button').first();
  const rotBt = (await bt.count()) ? await bt.innerText() : '(sem botão: vale ao escolher)';
  if (await bt.count()) await bt.click();
  await pai.page.waitForURL((u) => u.searchParams.get('st') === 'cumprida', { timeout: 10000 });
  await pai.page.waitForLoadState('networkidle').catch(() => {});
  const k = await kpis(pai.page);
  igual(k.feitas, k.validas, 'com o filtro "feitas", feitas = total');
  await pai.page.locator('main :is(summary, button)', { hasText: /^Todas as tarefas/ }).first().click();
  await pai.page.waitForTimeout(500);
  const linhas = await pai.page.evaluate(() => { const sec = [...document.querySelectorAll('main section, main .card, main details')].filter((s) => /Todas as tarefas/.test(s.textContent)).pop(); if (!sec) return null; const tr = sec.querySelectorAll('tbody tr').length; const li = sec.querySelectorAll('li, .linha-rel, .rel-linha').length; return { tr, li, txt: sec.innerText.replace(/\s+/g, ' ').slice(0, 300) }; });
  await foto(pai.page, '07b/R03-lista');
  conferir(linhas && (linhas.tr === k.total || linhas.li === k.total), `a lista aberta não tem ${k.total} linhas: ${JSON.stringify(linhas)}`);
  conferir(!/Atrasada|Não feita|Pendente/.test(linhas.txt), 'a lista filtrada por "feitas" mostra outra situação: ' + linhas.txt);
  return `botão "${rotBt}"; opções: ${JSON.stringify(opcoes).slice(0, 420)}; filtradas ${k.total}; começo da lista: "${linhas.txt.slice(0, 160)}"`;
});

await c('R04', 'Período "Outro": escolhe as datas (só ontem), mostra o período certo; intervalo gigante é limitado a 62 dias', async () => {
  await ir(pai, '/relatorios?per=livre');
  await pai.page.locator('#de').fill(ONTEM);
  await pai.page.locator('#ate').fill(ONTEM);
  await foto(pai.page, '07b/R04-outro', { inteira: false });
  await pai.page.locator('form.datas-livre button:has-text("Ver")').click();
  await pai.page.waitForURL((u) => u.searchParams.get('de') === ONTEM, { timeout: 10000 });
  await pai.page.waitForLoadState('networkidle').catch(() => {});
  const k = await kpis(pai.page);
  igual([k.de, k.ate], [br(ONTEM), br(ONTEM)], 'período mostrado');
  const e = await esperado(ativos, ONTEM, ONTEM);
  igual([k.feitas, k.validas], [e.feitas, e.validas], 'números de ontem');
  await ir(pai, '/relatorios?per=livre&de=2020-01-01&ate=' + HOJE);
  const g = await kpis(pai.page);
  igual(g.de, br(maisDias(HOJE, -62)), 'início depois de limitar a 62 dias');
  await ir(pai, `/relatorios?per=livre&de=${HOJE}&ate=${ONTEM}`);
  const inv = await kpis(pai.page);
  igual([inv.de, inv.ate], [br(ONTEM), br(HOJE)], 'datas invertidas são arrumadas');
  // D13 (decisão de 03/12): com o fim do período no futuro, a conta vai só até hoje e o título diz "até hoje".
  await ir(pai, `/relatorios?per=livre&de=${ONTEM}&ate=${maisDias(HOJE, 5)}`);
  const fut = await kpis(pai.page);
  const titulo = (fut.tx.match(/De \d\d\/\d\d\/\d{4} (?:até hoje|a \d\d\/\d\d\/\d{4})/) || ['(sem período)'])[0];
  await foto(pai.page, '07b/R04-ate-hoje', { inteira: false });
  igual(titulo, `De ${br(ONTEM)} até hoje`, 'D13: título do período com fim no futuro');
  const eFut = await esperado(ativos, ONTEM, HOJE);
  igual([fut.feitas, fut.validas], [eFut.feitas, eFut.validas], 'D13: a conta vai de ontem até hoje');
  // período inteiro no futuro: nada para contar, e o título mostra as duas datas como antes
  await ir(pai, `/relatorios?per=livre&de=${maisDias(HOJE, 2)}&ate=${maisDias(HOJE, 5)}`);
  const so = await kpis(pai.page);
  igual([so.de, so.ate], [br(maisDias(HOJE, 2)), br(maisDias(HOJE, 5))], 'período todo no futuro mostra as duas datas');
  return `ontem: ${k.feitas} de ${k.validas}; pedido desde 2020 virou ${g.de} a ${g.ate}; com fim no futuro mostra "${titulo}" e ${fut.feitas} de ${fut.validas}`;
});

telaAtual = lia.page;
await c('R05', 'Acompanhada (Lia) vê só a própria "Minha evolução"; forçar o endereço com a pessoa do irmão não mostra nada dele', async () => {
  await ir(lia, '/relatorios?per=semana');
  await fecharFesta(lia.page);
  await foto(lia.page, '07b/R05-evolucao-lia');
  const tx = await texto(lia.page, 'main');
  const m = tx.match(/(\d+) tarefas? feitas? de (\d+)/);
  const dow = new Date(HOJE + 'T12:00:00Z').getUTCDay();
  const e = await esperado([M.Lia], maisDias(HOJE, -((dow + 6) % 7)), HOJE);   // D1: semana a partir da segunda
  igual([+m[1], +m[2]], [e.feitas, e.validas], 'feitas da Lia na semana');
  await ir(lia, `/relatorios?per=semana&m=${M.Caio}`);
  const tx2 = await texto(lia.page, 'main');
  const m2 = tx2.match(/(\d+) tarefas? feitas? de (\d+)/);
  igual([+m2[1], +m2[2]], [e.feitas, e.validas], 'com ?m=Caio continua mostrando só a Lia');
  conferir(!/Caio/.test(tx2), 'aparece o nome do Caio na evolução da Lia');
  const filtros = await lia.page.locator('#st, #cat, button.pdf3, button:has-text("Exportar PDF")').count();
  igual(filtros, 0, 'filtros e exportar na tela da criança');
  return `"${tx.replace(/\s+/g, ' ').slice(0, 230)}"`;
});

telaAtual = caio.page;
await c('R06', 'Adolescente (Caio): "Evolução" com os números dele, em linguagem de adolescente', async () => {
  await ir(caio, '/relatorios?per=mes');
  await fecharFesta(caio.page);
  await foto(caio.page, '07b/R06-evolucao-caio');
  const tx = await texto(caio.page, 'main');
  const m = tx.match(/(\d+) de (\d+) tarefas? feitas?/);
  const e = await esperado([M.Caio], HOJE.slice(0, 8) + '01', HOJE);
  conferir(m, 'sem a frase "N de M tarefas feitas": ' + tx.slice(0, 200));
  igual([+m[1], +m[2]], [e.feitas, e.validas], 'feitas do Caio no mês');
  return `"${tx.replace(/\s+/g, ' ').slice(0, 300)}"`;
});

telaAtual = vovo.page;
await c('R07', 'Vovó (pessoa "Outro") com a permissão "ver relatórios" vê os relatórios; sem a permissão, não vê os dos outros', async () => {
  await ir(vovo, '/relatorios');
  const com = await kpis(vovo.page);
  conferir(com.validas > 0, 'com a permissão, a Vovó não vê os números');
  const menuCom = await vovo.page.evaluate(() => [...document.querySelectorAll('nav.menu a')].map((a) => a.textContent.trim()).join(' | '));
  const mudar = async (ligar) => { await pai.page.goto(`${APP}/config/pessoas/${M['Vovó Nena']}`); await pai.page.waitForSelector('#p-nome'); await t.chave(pai.page, 'Vê relatórios', ligar); await pai.page.click('.salvar-fixo button.btn.bloco'); await t.okForm(pai.page); };
  await mudar(false);
  try {
    await ir(vovo, '/relatorios');
    await foto(vovo.page, '07b/R07-vovo-sem-permissao');
    const tx = await texto(vovo.page, 'main');
    const url = new URL(vovo.page.url()).pathname;
    const menuSem = await vovo.page.evaluate(() => [...document.querySelectorAll('nav.menu a')].map((a) => a.textContent.trim()).join(' | '));
    const s = await t.sessaoApi(t.EMAILS.vovo);
    const direto = await t.api(s.access_token).get(`ra_ocorrencias?select=id&membro_id=eq.${M.Caio}&limit=5`);
    conferir(!/Caio|Lia/.test(tx) || url !== '/relatorios', 'sem a permissão, a Vovó continua vendo o relatório dos outros: ' + tx.slice(0, 200));
    return `com permissão: ${com.feitas} de ${com.validas}, menu "${menuCom}"; sem permissão: abre ${url} ("${tx.replace(/\s+/g, ' ').slice(0, 120)}"), menu "${menuSem}"; tarefas do Caio direto pelo banco: ${direto.st} com ${Array.isArray(direto.b) ? direto.b.length : '?'} linhas`;
  } finally {
    await mudar(true);
  }
});

telaAtual = pai.page;
await c('R08', 'O botão "PDF" chama a impressão; na versão impressa somem menu, filtros e botões', async () => {
  await ir(pai, '/relatorios');
  await pai.page.evaluate(() => { window.__imprimiu = 0; window.print = () => { window.__imprimiu++; }; });
  // Desde 04/12 (layout novo dos Relatórios) o botão fica no cabeçalho azul e se chama só "PDF". No layout Atual é "Exportar PDF".
  await pai.page.locator('button.pdf3, button:has-text("Exportar PDF")').first().click();
  await pai.page.waitForTimeout(800);
  igual(await pai.page.evaluate(() => window.__imprimiu), 1, 'chamadas de impressão');
  await pai.page.emulateMedia({ media: 'print' });
  await pai.page.waitForTimeout(300);
  const vis = await pai.page.evaluate(() => { const v = (s) => [...document.querySelectorAll(s)].some((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; }); return { menu: v('nav.menu'), topo: v('header.topo'), filtros: v('#st'), exportar: v('button.btn'), rodape: v('nav.barra-baixo, .barra-inferior, nav.menu-baixo'), kpi: /FEITAS/i.test(document.querySelector('main').innerText), secoes: [...document.querySelectorAll('main h2')].map((h) => h.textContent) }; });
  await foto(pai.page, '07b/R08-impressao');
  await pai.page.emulateMedia({ media: 'screen' });
  conferir(!vis.menu && !vis.filtros, 'na impressão ainda aparecem menu ou filtros: ' + JSON.stringify(vis));
  conferir(vis.kpi, 'na impressão os números somem');
  return JSON.stringify(vis);
});

// ───────────── Tempo de tela ─────────────
let t0;
await c('T01', 'Pai combina o tempo de tela do Caio (2h celular + 1h computador, todo dia) e muda a janela de lançar', async () => {
  t0 = await agoraBanco();
  await ir(pai, `/tela?m=${M.Caio}`);
  await foto(pai.page, '07b/T01-tela-pai');
  const cel = pai.page.locator(`#pc-${M.Caio}`), pc = pai.page.locator(`#pp-${M.Caio}`);
  await cel.fill('2h'); await pc.fill('1h');
  await pai.page.waitForTimeout(300);
  const total = (await texto(pai.page, 'main')).match(/Total do dia: ([0-9h]+)/)?.[1];
  await pai.page.locator('button:has-text("Salvar combinado")').click();
  const p = await ate(async () => um(`select formato, dias_semana, min_celular, min_computador, min_total, vigencia_inicio::text vi, vigencia_fim, origem from ra_tela_previsto where membro_id=$1`, [M.Caio]), 10000);
  conferir(p, 'o combinado não foi gravado');
  igual([p.min_celular, p.min_computador], [120, 60], 'minutos gravados');
  await sql(`update ra_tela_previsto set vigencia_inicio=$2 where membro_id=$1`, [M.Caio, ONTEM]); // cenário: como se o combinado já valesse ontem
  // cenário: como se o tempo de tela do Caio e da Lia tivesse sido ligado anteontem (quem liga hoje só lança a partir de amanhã).
  // Sem isto a tarefa "Lançar tempo de tela" não existe no dia do teste. Na bateria de 03/12 as pessoas já existiam de véspera.
  await sql(`update ra_tarefas set data_inicio=$2 where especial='tela' and ativa and responsavel_id = any($1)`, [[M.Caio, M.Lia], maisDias(HOJE, -1)]);
  await sql(`insert into ra_ocorrencias(tarefa_id, familia_id, membro_id, data, hora_inicio, hora_fim)
    select tf.id, tf.familia_id, tf.responsavel_id, d::date, tf.hora_inicio, tf.hora_fim from ra_tarefas tf, unnest($2::text[]) d
     where tf.especial='tela' and tf.ativa and tf.responsavel_id = any($1) on conflict (tarefa_id, data) do nothing`, [[M.Caio, M.Lia], [ONTEM, HOJE]]);
  await pai.page.waitForTimeout(1500);
  await ir(pai, `/tela?m=${M.Caio}`);
  await foto(pai.page, '07b/T01-combinado-salvo');
  const tx = (await texto(pai.page, 'main'));
  const vigor = tx.slice(tx.indexOf('Combinados em vigor')).slice(0, 220);
  return `total na tela "${total}"; gravado ${JSON.stringify(p)}; lista: "${vigor}"; Caio avisado: [${(await avisos('Caio', t0)).join(' | ') || 'não'}]`;
});

await c('T02', 'Combinado zerado não salva; "90" vale 90 minutos, "1:30" vale 1h30, mais de 24h e "abc" são recusados com clareza (T8)', async () => {
  await ir(pai, `/tela?m=${M.Lia}`);
  const cel = pai.page.locator(`#pc-${M.Lia}`), pc = pai.page.locator(`#pp-${M.Lia}`);
  const bt = pai.page.locator('button:has-text("Salvar combinado")');
  await cel.fill('0'); await pc.fill('0'); await pai.page.waitForTimeout(250);
  const travado = await bt.isDisabled();
  const lidos = {};
  const dica = {};
  for (const v of ['90', '45', '12', '13', '1:30', '1h30', '2', '25h', 'abc']) {
    await cel.fill(v); await pc.fill(''); await pai.page.waitForTimeout(250);
    lidos[v] = (await texto(pai.page, 'main')).match(/Total do dia: ([^\s]+)/)?.[1] || '(sem total)';
    dica[v] = (await pai.page.locator('.tempo-entende').allInnerTexts()).join(' / ');
  }
  // T8: número sozinho maior que 12 vale como minutos; até 12 vale como horas. O app mostra ao lado como entendeu.
  igual([lidos['90'], lidos['45'], lidos['13'], lidos['12'], lidos['2'], lidos['1:30'], lidos['1h30']], ['1h30', '45min', '13min', '12h00', '2h00', '1h30', '1h30'], 'T8: como o app leu cada valor (total do dia)');
  igual([dica['90'], dica['45'], dica['13'], dica['12'], dica['2'], dica['1:30'], dica['1h30'], dica['abc']], ['= 1h30', '= 0h45', '= 0h13', '= 12h00', '= 2h00', '= 1h30', '', ''], 'T8: dica "= 0h45" ao lado do campo (só quando o texto digitado é diferente)');
  igual(dica['25h'], 'O máximo é 24h. Escreva, por exemplo, 45min.', 'T8: frase de quando passa de 24h');
  await cel.fill('abc'); await pai.page.waitForTimeout(200);
  let msg = 'botão travado';
  if (!(await bt.isDisabled())) { await bt.click(); await pai.page.waitForTimeout(1500); msg = (await pai.page.locator('.aviso.erro, [role=alert]').allInnerTexts()).join(' / ') || '(sem mensagem)'; }
  const gravou = await um(`select count(*)::int n from ra_tela_previsto where membro_id=$1`, [M.Lia]);
  igual(gravou.n, 0, 'combinados da Lia gravados com valor inválido');
  conferir(travado, 'com tudo zerado o botão Salvar fica liberado');
  // Mais de 24h: o app responde com a frase certa e não grava.
  await ir(pai, `/tela?m=${M.Lia}`);
  await pai.page.locator(`#pc-${M.Lia}`).fill('25h'); await pai.page.locator(`#pp-${M.Lia}`).fill(''); await pai.page.waitForTimeout(250);
  await foto(pai.page, '07b/T02-vinte-e-cinco-horas', { inteira: false });
  await pai.page.locator('button:has-text("Salvar combinado")').click();
  const msg25 = await ate(async () => (await pai.page.locator('.aviso.erro').allInnerTexts()).join(' / ') || null, 8000);
  igual((await um(`select count(*)::int n from ra_tela_previsto where membro_id=$1`, [M.Lia])).n, 0, 'combinado de 25h gravado');
  igual(msg25, 'O máximo é 24h. Escreva, por exemplo, 45min.', 'T8: resposta ao salvar mais de 24h');
  // "90" (90 minutos) agora vira 1h30 e salva certo.
  await ir(pai, `/tela?m=${M.Lia}`);
  await pai.page.locator(`#pc-${M.Lia}`).fill('90'); await pai.page.locator(`#pp-${M.Lia}`).fill(''); await pai.page.waitForTimeout(250);
  await foto(pai.page, '07b/T02-noventa', { inteira: false });
  await pai.page.locator('button:has-text("Salvar combinado")').click();
  const g90 = await ate(async () => um(`select min_celular from ra_tela_previsto where membro_id=$1`, [M.Lia]), 8000);
  const msg90 = (await pai.page.locator('.aviso.erro, [role=alert]').allInnerTexts()).join(' / ');
  await sql(`delete from ra_tela_previsto where membro_id=$1`, [M.Lia]);
  igual(g90?.min_celular, 90, 'T8: "90" no Celular grava 90 minutos');
  return `zerado: botão travado; como o app leu: ${JSON.stringify(lidos)}; dicas: ${JSON.stringify(dica)}; "abc": ${msg}; "25h": ${msg25}; "90": gravou ${g90?.min_celular} min ${msg90}`;
});

telaAtual = caio.page;
const cartaoTela = (page) => page.locator('.tarefa', { has: page.locator('.tt', { hasText: 'Lançar tempo de tela' }) }).first();
const abrirTela = async (ctx) => { await ir(ctx, '/hoje'); await fecharFesta(ctx.page); const k = cartaoTela(ctx.page); await k.locator('button[aria-label="Lançar tempo de tela"]').first().click(); await ctx.page.waitForTimeout(700); return k; };
const fotoArq = (nome, idadeMin) => { const p = `${t.W}/run/${nome}`; fs.copyFileSync(`${t.W}/run/foto-hoje.jpg`, p); return t.tocar(p, idadeMin || 0); };

await c('T03', 'Caio abre "Lançar tempo de tela" (tempo de ontem): campos Celular e Computador mostram o combinado', async () => {
  const k = await abrirTela(caio);
  await foto(caio.page, '07b/T03-lancar-caio', { inteira: false });
  const tx = (await k.innerText()).replace(/\s+/g, ' ');
  const campos = await k.evaluate((e) => [...e.querySelectorAll('input:not([type=hidden])')].map((i) => `${i.type}#${i.id} name=${i.name} ${i.getAttribute('aria-label') || ''} ${i.accept || ''}`));
  conferir(/Celular/.test(tx) && /Computador/.test(tx), 'faltam os campos: ' + tx);
  conferir(/de 2h/.test(tx) && /de 1h/.test(tx), 'não mostra o combinado ao lado: ' + tx);
  return `"${tx.slice(0, 320)}"; campos: ${campos.join(' | ')}`;
});

await c('T04', 'Print antigo (feito há 3 horas) é recusado na hora, com mensagem gentil, e não fica anexado', async () => {
  const k = await abrirTela(caio);
  await k.locator(`#rc-${ONTEM}`).fill('1h30');
  await k.locator('input[type=file]').first().setInputFiles(fotoArq('print-velho.jpg', 180));
  const msg = await ate(async () => { const tx = (await k.innerText()).replace(/\s+/g, ' '); return tx.match(/Essa foto foi feita[^!]*!|Essa foto é de[^.]*\./)?.[0] || null; }, 8000);
  await foto(caio.page, '07b/T04-foto-velha', { inteira: false });
  conferir(msg, 'o print antigo não foi recusado: ' + (await k.innerText()).replace(/\s+/g, ' ').slice(0, 300));
  igual(await k.locator('img').count(), 0, 'prévia de foto anexada');
  return msg;
});

await c('T04b', 'Lançar SEM print nenhum não é aceito: a foto é obrigatória para o Acompanhado (D2)', async () => {
  const k = await abrirTela(caio);
  await k.locator(`#rc-${ONTEM}`).fill('1h30');
  await k.locator('button.btn.bloco:has-text("Salvar")').click();
  const msg = await ate(async () => (await k.locator('.aviso.erro').allInnerTexts().catch(() => [])).join(' / ') || null, 8000);
  await foto(caio.page, '07b/T04b-sem-foto', { inteira: false });
  const r = await um(`select min_celular, foto_celular from ra_tela_real where membro_id=$1`, [M.Caio]);
  if (r) { await sql(`delete from ra_tela_real where membro_id=$1`, [M.Caio]); await sql(`update ra_ocorrencias set status='pendente', concluida_em=null where membro_id=$1 and data=$2 and tarefa_id in (select id from ra_tarefas where especial='tela')`, [M.Caio, HOJE]); await caio.page.waitForTimeout(31000); }
  conferir(!r, `aceito sem print (gravou ${r?.min_celular} min, foto vazia)`);
  igual(msg, 'Falta a foto do celular. Toque na câmera ou na galeria.', 'D2: resposta ao salvar sem foto');
  // com celular e computador preenchidos e só a foto do celular: pede a do computador
  await k.locator(`#rp-${ONTEM}`).fill('0h45');
  await k.locator('input[type=file]').first().setInputFiles(fotoArq('print-cel.jpg', 0));
  await caio.page.waitForTimeout(2500);
  await k.locator('button.btn.bloco:has-text("Salvar")').click();
  const msg2 = await ate(async () => { const m = (await k.locator('.aviso.erro').allInnerTexts().catch(() => [])).join(' / '); return m && m !== msg ? m : null; }, 8000);
  igual(msg2, 'Falta a foto do computador. Toque na câmera ou na galeria.', 'D2: cada aparelho pede a sua foto');
  igual((await um(`select count(*)::int n from ra_tela_real where membro_id=$1`, [M.Caio])).n, 0, 'lançamentos gravados sem todas as fotos');
  return `sem foto: "${msg}"; só com a do celular: "${msg2}"`;
});

await c('T05a', 'Digitar só o número de minutos ("45") em Lançar tempo de tela: o app entende 45 minutos e mostra "= 0h45" (T8)', async () => {
  const k = await abrirTela(caio);
  await k.locator(`#rc-${ONTEM}`).fill('45');
  await caio.page.waitForTimeout(300);
  const mostrado = await k.locator(`#rc-${ONTEM}`).inputValue();
  const dica = (await k.locator('.tempo-entende').allInnerTexts()).join(' / ');
  await foto(caio.page, '07b/T05a-quarenta-e-cinco', { inteira: false });
  igual(dica, '= 0h45', 'T8: como o app entendeu, ao lado do campo');
  await k.locator('input[type=file]').first().setInputFiles(fotoArq('print-45.jpg', 0));   // D2: a foto agora é obrigatória
  await caio.page.waitForTimeout(2500);
  await k.locator('button.btn.bloco:has-text("Salvar")').click();
  const fim = await ate(async () => { const r = await um(`select min_celular from ra_tela_real where membro_id=$1`, [M.Caio]); if (r) return { gravou: r.min_celular }; const m = (await k.locator('.aviso.erro, [role=alert]').allInnerTexts()).join(' / '); return m ? { msg: m } : null; }, 10000);
  await foto(caio.page, '07b/T05a-resposta', { inteira: false });
  if (fim?.gravou != null) { await sql(`delete from ra_tela_real where membro_id=$1`, [M.Caio]); await sql(`update ra_ocorrencias set status='pendente', concluida_em=null where membro_id=$1 and data=$2 and tarefa_id in (select id from ra_tarefas where especial='tela')`, [M.Caio, HOJE]); await caio.page.waitForTimeout(31000); }
  igual(fim?.gravou, 45, `T8: "45" grava 45 minutos (resposta: ${fim?.msg || 'gravou'}; campo "${mostrado}")`);
  return JSON.stringify(fim) + `; dica "${dica}"`;
});

await c('T05', 'Caio lança 1h30 de celular e 0h45 de computador com print novo: grava o dia de ONTEM, conclui a tarefa e mostra dentro do combinado', async () => {
  t0 = await agoraBanco();
  const k = await abrirTela(caio);
  await k.locator(`#rc-${ONTEM}`).fill('1h30');
  await k.locator(`#rp-${ONTEM}`).fill('0h45');
  await k.locator('input[type=file]').first().setInputFiles(fotoArq('print-novo.jpg', 0));
  await caio.page.waitForTimeout(2500);
  // D2: cada aparelho lançado pede a sua foto. Cada campo tem dois botões (câmera e galeria): o do computador é o terceiro.
  await k.locator('input[type=file]').nth(2).setInputFiles(fotoArq('print-novo-pc.jpg', 0));
  await caio.page.waitForTimeout(2500);
  await foto(caio.page, '07b/T05-preenchido', { inteira: false });
  await k.locator('button.btn.bloco:has-text("Salvar")').click();
  const r = await ate(async () => um(`select data::text d, min_celular, min_computador, min_total, foto_celular, foto_computador from ra_tela_real where membro_id=$1`, [M.Caio]), 12000);
  conferir(r, 'o lançamento não foi gravado: ' + (await k.locator('.aviso.erro, [role=alert]').allInnerTexts()).join(' / '));
  igual([r.d, r.min_celular, r.min_computador, r.min_total], [ONTEM, 90, 45, 135], 'lançamento gravado');
  conferir(r.foto_celular && r.foto_computador, 'as duas fotos não ficaram guardadas: ' + JSON.stringify(r));
  await caio.page.waitForTimeout(2000);
  const oc = await um(`select o.status, o.conferido from ra_ocorrencias o join ra_tarefas tf on tf.id=o.tarefa_id where tf.especial='tela' and o.membro_id=$1 and o.data=$2`, [M.Caio, HOJE]);
  await ir(caio, '/hoje'); await fecharFesta(caio.page);
  const tx = (await cartaoTela(caio.page).innerText()).replace(/\s+/g, ' ');
  await foto(caio.page, '07b/T05-depois');
  igual(oc.status, 'cumprida', 'tarefa "Lançar tempo de tela" depois de lançar');
  return `gravado ${JSON.stringify(r).slice(0, 200)}; tarefa: ${JSON.stringify(oc)}; cartão: "${tx}"; Pai avisado: [${(await avisos('Pai Teste', t0)).join(' | ') || 'não'}]`;
});

await c('T06', 'Antes da hora de lançar, o app avisa assim que a pessoa abre o lançamento, antes de preencher (D11; regra só do Acompanhado)', async () => {
  // cenário: a janela passa a abrir às 23:58 (só no banco de teste) e o lançamento de hoje é apagado
  await sql(`delete from ra_tela_real where membro_id=$1`, [M.Lia]);
  await sql(`update ra_tarefas set hora_inicio='23:58', hora_fim='23:59' where especial='tela' and responsavel_id=$1`, [M.Lia]);
  await sql(`update ra_ocorrencias set hora_inicio='23:58', hora_fim='23:59' where status='pendente' and tarefa_id in (select id from ra_tarefas where especial='tela' and responsavel_id=$1)`, [M.Lia]);
  await sql(`insert into ra_tela_previsto(familia_id, membro_id, formato, dias_semana, vigencia_inicio, min_celular, min_computador, min_total, origem, criado_por) values ($1,$2,'aparelho','{0,1,2,3,4,5,6}',$3,60,null,null,'pais',$4)`, [FAM, M.Lia, ONTEM, M['Pai Teste']]).catch((e) => nota('T06x', 'preparo', e.message));
  telaAtual = lia.page;
  await ir(lia, '/hoje'); await fecharFesta(lia.page);
  const k = cartaoTela(lia.page);
  const cartao = (await k.innerText()).replace(/\s+/g, ' ');
  await k.locator('button[aria-label="Lançar tempo de tela"]').first().click().catch(() => {});
  await lia.page.waitForTimeout(700);
  await foto(lia.page, '07b/T06-lia-cedo', { inteira: false });
  const tx = (await k.innerText()).replace(/\s+/g, ' ');
  const campo = k.locator(`#rc-${ONTEM}, #rt-${ONTEM}`).first();
  let msg = '(o formulário nem abre antes da hora)';
  if (await campo.count()) {
    await campo.fill('30');
    await k.locator('button.btn.bloco:has-text("Salvar")').click();
    msg = await ate(async () => (await k.locator('.aviso.erro, [role=alert]').allInnerTexts()).join(' / ') || null, 8000);
  }
  const n = (await um(`select count(*)::int n from ra_tela_real where membro_id=$1`, [M.Lia])).n;
  igual(n, 0, 'lançamentos gravados antes da hora');
  // D11: o aviso aparece no lugar do formulário, sem nada para preencher.
  igual(await campo.count(), 0, 'D11: campos para preencher antes da hora');
  const aviso = (await k.locator('.painel-acao .aviso.info').allInnerTexts()).join(' / ');
  igual(aviso, 'Ainda não é a hora de lançar. Volte a partir das 23h58, combinado?', 'D11: aviso ao abrir antes da hora');
  // Quando a hora chega, o mesmo toque abre o formulário (a hora de lançar da Lia volta para 08:00).
  await sql(`update ra_tarefas set hora_inicio='08:00', hora_fim='09:00' where especial='tela' and responsavel_id=$1`, [M.Lia]);
  await sql(`update ra_ocorrencias set hora_inicio='08:00', hora_fim='09:00' where status='pendente' and tarefa_id in (select id from ra_tarefas where especial='tela' and responsavel_id=$1)`, [M.Lia]);
  await lia.page.waitForTimeout(31000); // o app guarda os dados da pessoa por 30 s
  await ir(lia, '/hoje'); await fecharFesta(lia.page);
  const k2 = cartaoTela(lia.page);
  await k2.locator('button[aria-label="Lançar tempo de tela"]').first().click();
  await lia.page.waitForTimeout(700);
  await foto(lia.page, '07b/T06-lia-na-hora', { inteira: false });
  conferir(await k2.locator(`#rc-${ONTEM}, #rt-${ONTEM}`).count() > 0, 'D11: depois da hora o formulário deveria abrir: ' + (await k2.innerText()).replace(/\s+/g, ' ').slice(0, 200));
  await sql(`update ra_tarefas set hora_inicio='23:58', hora_fim='23:59' where especial='tela' and responsavel_id=$1`, [M.Lia]);   // o T07 conta com a hora ainda fechada
  return `cartão: "${cartao}"; aberto antes da hora: "${aviso}"; depois da hora o formulário abre`;
});

await c('T07', 'As regras de dia, hora e foto valem também no banco: indo direto, a Lia não grava dia futuro, dia antigo nem ontem antes da hora (T10)', async () => {
  const fut = maisDias(HOJE, 3), velho = maisDias(HOJE, -10);
  const r1 = await apiLia.post('ra_tela_real', { familia_id: FAM, membro_id: M.Lia, data: ONTEM, min_celular: 5, min_computador: 0, min_total: 5 });
  const r2 = await apiLia.post('ra_tela_real', { familia_id: FAM, membro_id: M.Lia, data: fut, min_celular: 1, min_total: 1 });
  const r3 = await apiLia.post('ra_tela_real', { familia_id: FAM, membro_id: M.Lia, data: velho, min_celular: 1, min_total: 1, foto_celular: 'qualquer/coisa.jpg' });
  const r4 = await apiLia.post('ra_tela_real', { familia_id: FAM, membro_id: M.Caio, data: velho, min_celular: 1, min_total: 1 });
  const r5 = await apiLia.patch(`ra_tela_real?membro_id=eq.${M.Caio}`, { min_total: 1 });
  const gravadas = await sql(`select data::text d, min_total from ra_tela_real where membro_id=$1 order by data`, [M.Lia]);
  const caioIntacto = (await um(`select min_total from ra_tela_real where membro_id=$1 and data=$2`, [M.Caio, ONTEM])).min_total;
  await sql(`delete from ra_tela_real where membro_id=$1`, [M.Lia]);
  igual(caioIntacto, 135, 'lançamento do Caio depois da tentativa da Lia');
  conferir(r4.st >= 400, 'a Lia gravou tempo de tela em nome do Caio');
  conferir(gravadas.length === 0, `sem passar pela tela, a Lia gravou ${gravadas.length} lançamentos: ${JSON.stringify(gravadas)} (ontem antes da hora: ${r1.st}; dia futuro: ${r2.st}; 10 dias atrás com foto inventada: ${r3.st}). As regras "só depois da hora" e "foto de no máximo 1 hora" existem só na tela do app.`);
  const frase = (r) => r.b?.message || JSON.stringify(r.b);
  igual([frase(r1), frase(r2), frase(r3)], ['Ainda não é a hora de lançar. Volte a partir das 23h58, combinado?', 'Só dá para lançar o tempo de tela de ontem.', 'Só dá para lançar o tempo de tela de ontem.'], 'T10: resposta do banco em cada tentativa');
  // Com a hora aberta, ontem sem foto também é recusado (D2), e com foto de outra pessoa também.
  await sql(`update ra_tarefas set hora_inicio='08:00', hora_fim='09:00' where especial='tela' and responsavel_id=$1`, [M.Lia]);
  const r6 = await apiLia.post('ra_tela_real', { familia_id: FAM, membro_id: M.Lia, data: ONTEM, min_celular: 5, min_total: 5 });
  const r7 = await apiLia.post('ra_tela_real', { familia_id: FAM, membro_id: M.Lia, data: ONTEM, min_celular: 5, min_total: 5, foto_celular: `${FAM}/${M.Caio}/foto-do-irmao.jpg` });
  igual([frase(r6), /^Foto inválida/.test(frase(r7))], ['Falta a foto do celular. Toque na câmera ou na galeria.', true], 'D2: resposta do banco sem foto e com foto de outra pessoa');
  igual((await um(`select count(*)::int n from ra_tela_real where membro_id=$1`, [M.Lia])).n, 0, 'lançamentos da Lia gravados direto no banco');
  return `tudo recusado (${r1.st}, ${r2.st}, ${r3.st}); sem foto: ${r6.st}; foto de outra pessoa: ${r7.st}; em nome do Caio: ${r4.st}; alterar o do Caio: ${r5.st}`;
});

await c('T07b', 'Dia que já passou: o app avisa antes de preencher; com a justificativa esperando resposta, o lançamento abre (T10)', async () => {
  telaAtual = lia.page;
  // A tarefa "Lançar tempo de tela" de ONTEM da Lia ficou sem fazer (cenário criado no T01).
  await lia.page.waitForTimeout(31000); // o app guarda os dados da pessoa por 30 s (a hora de lançar acabou de mudar)
  await ir(lia, `/agenda?v=dia&d=${ONTEM}`); await fecharFesta(lia.page);
  const k = cartaoTela(lia.page);
  const cartao = (await k.innerText()).replace(/\s+/g, ' ');
  await k.locator('button[aria-label="Lançar tempo de tela"]').first().click();
  await lia.page.waitForTimeout(700);
  await foto(lia.page, '07b/T07b-dia-passou', { inteira: false });
  const aviso = (await k.locator('.painel-acao .aviso.info').allInnerTexts()).join(' / ');
  igual(aviso, 'Esse dia já passou. Justifique o atraso para poder lançar.', 'T10: aviso ao abrir o lançamento de um dia que já passou');
  igual(await k.locator('.painel-acao input:not([type=hidden])').count(), 0, 'T10: campos para preencher num dia que já passou');
  // Com a justificativa enviada (esperando resposta), o mesmo toque abre o formulário, como em "Ficou de outro dia".
  await sql(`update ra_ocorrencias set justificativa='Esqueci de lançar', justificativa_status='pendente', justificada_em=now() where membro_id=$1 and data=$2 and tarefa_id in (select id from ra_tarefas where especial='tela')`, [M.Lia, ONTEM]);
  await ir(lia, '/hoje'); await fecharFesta(lia.page);
  const outro = (await texto(lia.page, 'main')).includes('Ficou de outro dia');
  const k2 = cartaoTela(lia.page);
  await k2.locator('button[aria-label="Lançar tempo de tela"]').first().click();
  await lia.page.waitForTimeout(700);
  await foto(lia.page, '07b/T07b-ficou-de-outro-dia', { inteira: false });
  const anteontem = maisDias(HOJE, -2);
  conferir(await k2.locator(`#rc-${anteontem}, #rt-${anteontem}`).count() > 0, 'com a justificativa esperando resposta o formulário deveria abrir: ' + (await k2.innerText()).replace(/\s+/g, ' ').slice(0, 240));
  await sql(`update ra_ocorrencias set justificativa=null, justificativa_status=null, justificada_em=null where membro_id=$1 and data=$2 and tarefa_id in (select id from ra_tarefas where especial='tela')`, [M.Lia, ONTEM]);
  return `cartão de ontem: "${cartao.slice(0, 120)}"; aviso: "${aviso}"; "Ficou de outro dia" no Hoje: ${outro ? 'sim' : 'não'}, com o formulário de ${br(anteontem)} aberto`;
});

telaAtual = caio.page;
await c('T08', 'O Acompanhado tem onde pedir mais tempo de tela (os Responsáveis têm o aviso "Quando propor tempo de tela")', async () => {
  const onde = [];
  for (const rota of ['/hoje', '/agenda', '/tela', '/perfil', '/desafios']) {
    await ir(caio, rota); await fecharFesta(caio.page);
    const n = await caio.page.locator('button, a', { hasText: /Pedir mais tempo|mais tempo de tela|propor/i }).count();
    if (n) onde.push(rota);
  }
  await ir(caio, '/hoje'); await fecharFesta(caio.page);
  const k = cartaoTela(caio.page); await k.locator('button.abre').click(); await caio.page.waitForTimeout(600);
  const det = (await k.innerText()).replace(/\s+/g, ' ');
  await foto(caio.page, '07b/T08-detalhes-tela', { inteira: false });
  if (/mais tempo/i.test(det)) onde.push('detalhes da tarefa');
  conferir(onde.length > 0, `não existe botão para pedir mais tempo de tela em nenhuma tela do Acompanhado (procurei em Hoje, Agenda, /tela, Perfil, Desafios e nos detalhes da tarefa "Lançar tempo de tela": "${det.slice(0, 200)}"). O formulário "Pedir mais tempo" existe no código (components/TelaForms.js, PropostaForm) mas nenhuma tela usa; a parte dos Responsáveis (aviso, Painel, Notificações) continua pronta.`);
  return 'achei em: ' + onde.join(', ');
});

await c('T08b', 'Pedido de mais tempo (criado direto, já que não há botão): o Pai é avisado, aprova pela notificação e o Caio recebe a resposta', async () => {
  t0 = await agoraBanco();
  const r = await apiCaio.rpc('ra_propor_tela', { p_data: HOJE, p_cel: 180, p_pc: 60, p_total: null, p_motivo: 'Trabalho da escola' });
  conferir(r.st < 300, 'o pedido foi recusado: ' + JSON.stringify(r.b));
  const p = await ate(async () => { const a = await avisos('Pai Teste', t0); return a.length ? a : null; }, 8000);
  conferir(p, 'o Pai não foi avisado do pedido de mais tempo');
  telaAtual = pai.page;
  await ir(pai, '/painel');
  await foto(pai.page, '07b/T08b-painel');
  const noPainel = /tela/i.test((await texto(pai.page, 'main')).match(/.{0,60}Trabalho da escola.{0,60}/)?.[0] || '');
  await ir(pai, '/notificacoes');
  await foto(pai.page, '07b/T08b-pai-notificacao', { inteira: false });
  const item = pai.page.locator('.not-item', { hasText: /tela/i }).first();
  const txItem = (await item.innerText()).replace(/\s+/g, ' ');
  const cont = pai.page.locator('.not-item, li, div').filter({ has: item }).last();
  const aprovar = pai.page.locator('.not-resp .responder .acoes button, .responder button', { hasText: /Aprovar/ }).first();
  conferir(await aprovar.count(), 'sem botão Aprovar na notificação');
  await aprovar.click();
  await pai.page.waitForTimeout(6500); // 5 s de "Desfazer"
  const l = await ate(async () => { const a = await avisos('Caio', t0); return a.length ? a : null; }, 8000);
  const prop = await sql(`select status, data::text d, min_celular, min_computador, motivo from ra_tela_proposta where membro_id=$1 order by criado_em`, [M.Caio]);
  const dia = await sql(`select formato, dias_semana, vigencia_inicio::text vi, vigencia_fim::text vf, min_celular, min_computador, origem from ra_tela_previsto where membro_id=$1 order by criado_em`, [M.Caio]);
  conferir(l, 'o Caio não foi avisado da resposta');
  igual(prop.at(-1).status, 'aprovado', 'situação do pedido');
  return `Pai: [${p.join(' | ')}]; aparece no Painel: ${noPainel ? 'sim' : 'não'}; item: "${txItem.slice(0, 140)}"; Caio: [${l.join(' | ')}]; combinados agora: ${JSON.stringify(dia)}`;
});

telaAtual = pai.page;
await c('T09', 'Relatório mostra o tempo de tela do Caio (lançado x combinado)', async () => {
  await ir(pai, `/relatorios?per=semana&m=${M.Caio}`);
  for (const s of ['Por pessoa', 'Tempo de tela']) { const b = pai.page.locator('main :is(summary, button)', { hasText: new RegExp('^' + s) }).first(); if (await b.count()) { await b.click(); await pai.page.waitForTimeout(300); } }
  await foto(pai.page, '07b/T09-relatorio-tela');
  const tx = await texto(pai.page, 'main');
  const trecho = tx.match(/.{0,120}(2h15|135 min|tela).{0,200}/i)?.[0];
  conferir(/2h15/.test(tx), 'o relatório do Caio não mostra as 2h15 lançadas: ' + (trecho || tx.slice(0, 300)));
  return `"${(trecho || '').replace(/\s+/g, ' ')}"`;
});

nota('T99', 'Resumo 07b', `combinados: ${JSON.stringify(await sql(`select (select nome from ra_membros where id=p.membro_id) quem, min_total, origem, vigencia_inicio::text vi, vigencia_fim::text vf from ra_tela_previsto p order by criado_em`))}; lançamentos: ${JSON.stringify(await sql(`select (select nome from ra_membros where id=r.membro_id) quem, data::text d, min_total from ra_tela_real r`))}`);
await t.fechar();
