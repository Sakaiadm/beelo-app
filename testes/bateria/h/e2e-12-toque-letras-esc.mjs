// @arquivo  e2e-12-toque-letras-esc.mjs: roteiro 12: área de toque, letras em tela estreita e tecla Esc (T35, T36, T37).
// @tipo     teste
// @usa      h/lib/t.mjs e o ambiente local (montar-ambiente.sh)
// @usado-por h/r.sh, h/bateria.sh e h/cadeia.sh
// Toque, letras e teclado (testes de 03/12: T35, T36, T37). Só leitura: abre telas, mede e fecha; não grava nada.
// T35: mede a área de toque DE VERDADE (onde o toque cai, não o tamanho do desenho) e confere que ninguém rouba o toque do vizinho.
// T36: letras do menu de baixo e da Agenda Semana em tela estreita (320) e o nome da pessoa, que quebra em vez de ser cortado.
// T37: no computador, Esc fecha as folhas (Sugestões, Repetir, Personalizar, Horário) e não fecha a folha quando há um balão por cima.
// uso: bash h/r.sh e2e-12-toque-letras-esc.mjs      |      SO=X04,X09 bash h/r.sh e2e-12-toque-letras-esc.mjs
import * as t from './lib/t.mjs';
const { APP, caso, nota, conferir, igual, sql, um, foto, hojeBR } = t;
t.definirSuite('12-toque-letras-esc');

const FAM = (await um(`select id from ra_familias where nome='Família Teste Colmeia'`)).id;
const M = Object.fromEntries((await sql(`select nome, id from ra_membros where familia_id=$1`, [FAM])).map((r) => [r.nome, r.id]));
const HOJE = hojeBR();
const SO = process.env.SO ? process.env.SO.split(',') : null;
let telaAtual = null;
const c = async (id, titulo, fn) => { if (SO && !SO.includes(id)) return true; const ok = await caso(id, titulo, fn); if (!ok && telaAtual) await foto(telaAtual, `12/falha-${id}`, { inteira: false }).catch(() => {}); return ok; };
const ir = async (x, caminho) => { telaAtual = x.page; await x.page.goto(`${APP}${caminho}`, { waitUntil: 'domcontentloaded' }); await x.page.waitForLoadState('networkidle').catch(() => {}); await x.page.waitForTimeout(500); };
const MINIMO = 12.5, DEDO = 44;

// Roda dentro da página. Para cada elemento (ou o "dono" do toque: a etiqueta <label> de uma opção de marcar), leva o elemento
// para o meio da tela e anda a partir do centro, ponto a ponto, até o toque deixar de cair nele.
const TOQUE = (sel) => [...document.querySelectorAll(sel)].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; }).map((e) => {
  const dono = e.closest('label') || e;
  dono.scrollIntoView({ block: 'center', inline: 'nearest' });
  const r = dono.getBoundingClientRect(); const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  const meu = (x, y) => { const h = document.elementFromPoint(x, y); return !!h && (h === dono || dono.contains(h)); };
  let up = 0, dn = 0, le = 0, ri = 0;
  while (up < 80 && meu(cx, cy - up - 1)) up++;
  while (dn < 80 && meu(cx, cy + dn + 1)) dn++;
  while (le < 500 && meu(cx - le - 1, cy)) le++;
  while (ri < 500 && meu(cx + ri + 1, cy)) ri++;
  // os quatro cantos do desenho (um pouco para dentro) continuam sendo dele?
  const pts = [[r.left + r.width * .15, r.top + 2], [r.left + r.width * .85, r.top + 2], [r.left + r.width * .15, r.bottom - 2], [r.left + r.width * .85, r.bottom - 2]];
  const proprio = pts.every(([x, y]) => meu(x, y));
  return { txt: (dono.innerText || dono.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 40), desenho: [Math.round(r.width), Math.round(r.height)], toque: [le + ri + 1, up + dn + 1], cima: up, baixo: dn, proprio };
});
const resumo = (l) => l.map((m) => `“${m.txt}” desenho ${m.desenho.join('x')}, toque ${m.toque.join('x')}`).join('; ');
// O centro do desenho de cada vizinho continua sendo do próprio vizinho (ninguém rouba toque).
const CENTROS = (sel) => [...document.querySelectorAll(sel)].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; }).map((e) => {
  e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect();
  const pts = [[r.left + r.width / 2, r.top + r.height / 2], [r.left + r.width / 2, r.top + 3], [r.left + r.width / 2, r.bottom - 3]];
  return { txt: (e.innerText || e.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 30), ok: pts.map(([x, y]) => { const h = document.elementFromPoint(x, y); return !!h && (h === e || e.contains(h)); }) };
});

// ───────── T36: letras e nomes em tela estreita ─────────
const paiP = await t.abrirComo('pai', { aparelho: t.PEQUENO });
const liaP = await t.abrirComo('lia', { aparelho: t.PEQUENO });

await c('X01', 'Menu de baixo em tela de 320: a letra fica no mínimo do app (12,5) e as palavras aparecem inteiras, sem sobra de largura (T36)', async () => {
  const achados = [];
  for (const [quem, x, rota] of [['pai', paiP, '/painel'], ['lia', liaP, '/hoje']]) {
    await ir(x, rota);
    const m = await x.page.evaluate(() => { const nav = document.querySelector('nav.navbaixo'); const rg = document.createRange();
      return { sobraNav: nav.scrollWidth - nav.clientWidth, sobraTela: document.documentElement.scrollWidth - innerWidth, larg: innerWidth,
        itens: [...nav.querySelectorAll('a')].map((a) => { rg.selectNodeContents(a); const tx = [...a.childNodes].filter((n) => n.nodeType === 3).map((n) => { rg.selectNode(n); return rg.getBoundingClientRect().width; }).reduce((s, v) => s + v, 0); const r = a.getBoundingClientRect();
          return { t: a.textContent.trim(), px: parseFloat(getComputedStyle(a).fontSize), col: +r.width.toFixed(1), texto: +tx.toFixed(1), corta: a.scrollWidth > a.clientWidth + 1, alt: Math.round(r.height) }; }) }; });
    igual(m.larg, 320, `${quem}: largura da tela`);
    for (const i of m.itens) { conferir(i.px >= MINIMO, `${quem}: “${i.t}” está com letra de ${i.px}`); conferir(!i.corta && i.texto <= i.col + 0.5, `${quem}: “${i.t}” não cabe na coluna (${i.texto} em ${i.col})`); conferir(i.alt >= DEDO, `${quem}: “${i.t}” ficou com ${i.alt} de altura`); }
    conferir(m.sobraNav <= 1 && m.sobraTela <= 1, `${quem}: sobra de largura (menu ${m.sobraNav}, tela ${m.sobraTela})`);
    achados.push(`${quem}: ${m.itens.map((i) => `${i.t} ${i.px}px/${i.texto}→${i.col}`).join(', ')}`);
    await foto(x.page, `12/X01-menu-320-${quem}`, { inteira: false });
  }
  return achados.join(' | ');
});

await c('X02', 'Agenda Semana em tela de 320: hora, nome da pessoa, contador do dia e legenda com letra de 12,5 ou mais; o topo de cada dia continua em uma linha (T36)', async () => {
  await ir(paiP, `/agenda?v=semana&d=${HOJE}`);
  const m = await paiP.page.evaluate(() => {
    const px = (e) => parseFloat(getComputedStyle(e).fontSize);
    const pequenas = []; const tw = document.createTreeWalker(document.querySelector('.agn') || document.body, NodeFilter.SHOW_TEXT); let n;
    while ((n = tw.nextNode())) { const tx = n.nodeValue.replace(/\s+/g, ' ').trim(); if (tx.length < 2) continue; const e = n.parentElement; const r = e.getBoundingClientRect(); if (!r.width || !r.height) continue; if (px(e) < 12.5) pequenas.push(`${tx.slice(0, 24)} (${px(e)})`); }
    const h3 = [...document.querySelectorAll('.agn .semana .dia h3')].map((h) => ({ t: h.innerText.replace(/\s+/g, ' '), alt: Math.round(h.getBoundingClientRect().height), sobra: h.scrollWidth - h.clientWidth }));
    return { pequenas: [...new Set(pequenas)], h3, contador: [...document.querySelectorAll('.agn .semana .dia h3 small')].map(px), hora: [...document.querySelectorAll('.agn .mini2 strong')].slice(0, 30).map(px), quem: [...document.querySelectorAll('.agn .mini2 small')].slice(0, 30).map(px), minis: document.querySelectorAll('.agn .mini2').length };
  });
  conferir(m.minis > 0 && m.h3.length === 7, `a Semana não abriu como esperado (${m.h3.length} dias, ${m.minis} tarefas)`);
  igual(m.pequenas, [], 'textos da Agenda Semana abaixo de 12,5:');
  conferir([...m.contador, ...m.hora, ...m.quem].every((v) => v >= MINIMO), `letra abaixo do mínimo: contador ${[...new Set(m.contador)]}, hora ${[...new Set(m.hora)]}, nome ${[...new Set(m.quem)]}`);
  const altos = m.h3.filter((h) => h.alt > 40 || h.sobra > 1);
  conferir(!altos.length, `topo de dia quebrou em duas linhas ou sobrou: ${JSON.stringify(altos)}`);
  await foto(paiP.page, '12/X02-semana-320', { inteira: false });
  return `contador ${[...new Set(m.contador)]}px, hora ${[...new Set(m.hora)]}px, nome ${[...new Set(m.quem)]}px; topos: ${m.h3.map((h) => `${h.t} (${h.alt})`).join(', ')}; nenhum texto da Semana abaixo de 12,5 (legenda incluída)`;
});

await c('X03', 'Nome da pessoa em tela de 320 (Agenda Dia, Tarefas e Painel): aparece inteiro, quebrando de linha, sem reticências e sem sobra de largura (T36)', async () => {
  const achados = [];
  for (const rota of [`/agenda?v=dia&d=${HOJE}`, '/tarefas', '/painel']) {
    await ir(paiP, rota);
    const m = await paiP.page.evaluate(() => ({ sobra: document.documentElement.scrollWidth - innerWidth,
      nomes: [...document.querySelectorAll('.atn2 .acc2 b')].map((b) => { const rg = document.createRange(); rg.selectNodeContents(b); const r = b.getBoundingClientRect(), tr = rg.getBoundingClientRect(); const cs = getComputedStyle(b);
        return { t: b.textContent.trim(), cortado: b.scrollWidth > b.clientWidth + 1 || tr.width > r.width + 1, retic: cs.textOverflow === 'ellipsis' && cs.whiteSpace === 'nowrap', linhas: Math.round(r.height / parseFloat(cs.lineHeight)), faixa: Math.round(b.closest('.acc2').getBoundingClientRect().height) }; }) }));
    if (rota !== '/painel') conferir(m.nomes.some((n) => n.t === 'Vovó Nena'), `${rota}: não achei a faixa da Vovó Nena (${m.nomes.map((n) => n.t).join(', ')})`);
    const ruins = m.nomes.filter((n) => n.cortado || n.retic);
    conferir(!ruins.length, `${rota}: nome cortado: ${JSON.stringify(ruins)}`);
    conferir(m.sobra <= 1, `${rota}: sobra de largura de ${m.sobra}`);
    achados.push(`${rota.split('?')[0]}: ${m.nomes.map((n) => `${n.t} (${n.linhas} linha${n.linhas > 1 ? 's' : ''}, faixa ${n.faixa})`).join(', ') || 'sem faixas'}`);
    await foto(paiP.page, `12/X03-nomes-320-${rota.split('?')[0].replace(/\W+/g, '')}`, { inteira: false });
  }
  return achados.join(' | ');
});
await paiP.ctx.close(); await liaP.ctx.close();

// ───────── T35: área de toque ─────────
const pai = await t.abrirComo('pai'), lia = await t.abrirComo('lia'), caio = await t.abrirComo('caio');

await c('X04', 'A palavra explicada dos desafios (“dia de estrela”, “dia conquistado”): o toque pega em 44 de altura e abre a explicação mesmo tocando um pouco acima da palavra (T35)', async () => {
  const achados = [];
  for (const [quem, x] of [['lia', lia], ['caio', caio]]) {
    for (const rota of ['/desafios', '/desafios/cofrinho']) {
      await ir(x, rota);
      const med = await x.page.evaluate(TOQUE, 'button.termo');
      if (!med.length) continue;
      for (const m of med) conferir(m.toque[0] >= DEDO && m.toque[1] >= DEDO && m.proprio, `${quem} ${rota}: “${m.txt}” com toque de ${m.toque.join('x')} (desenho ${m.desenho.join('x')})`);
      // tocar 15 pontos acima do meio da palavra (fora do desenho, dentro da área) abre o balão
      const termo = x.page.locator('button.termo').first(); await termo.scrollIntoViewIfNeeded(); const b = await termo.boundingBox();
      await x.page.mouse.click(b.x + b.width / 2, b.y + b.height / 2 - 15);
      await x.page.locator('.balao[role=dialog]').first().waitFor({ timeout: 4000 });
      const tit = await t.texto(x.page, '.balao h2');
      await x.page.locator('.balao .btn', { hasText: 'Entendi' }).click(); await x.page.locator('.balao').first().waitFor({ state: 'detached', timeout: 4000 });
      achados.push(`${quem} ${rota}: ${resumo(med)}; abriu “${tit}”`);
      if (quem === 'lia' && rota === '/desafios') await foto(x.page, '12/X04-dia-de-estrela', { inteira: false });
    }
  }
  conferir(achados.length > 0, 'não achei nenhuma palavra explicada (button.termo) nos Desafios da Lia nem do Caio');
  return achados.join(' | ');
});

await c('X05', 'Painel, “Ver o dia de Fulano”: o toque pega em 44 de altura e os vizinhos (a linha de cima e a faixa da pessoa de baixo) continuam respondendo no próprio desenho (T35)', async () => {
  await ir(pai, '/painel');
  // abre a primeira faixa de pessoa que tiver (se nenhuma estiver aberta)
  const abertas = await pai.page.locator('.atn2 .pes2.on').count();
  if (!abertas) { const f = pai.page.locator('.atn2 .pes2 > button.acc2').first(); conferir(await f.count(), 'o Painel não tem nenhuma faixa de pessoa em “Precisa da sua atenção”'); await f.click(); await pai.page.waitForTimeout(300); }
  const med = await pai.page.evaluate(TOQUE, '.atn2 a.dia2');
  conferir(med.length > 0, 'não achei o link “Ver o dia de …” na faixa aberta');
  for (const m of med) conferir(m.toque[0] >= DEDO && m.toque[1] >= DEDO && m.proprio, `“${m.txt}” com toque de ${m.toque.join('x')} (desenho ${m.desenho.join('x')})`);
  const viz = await pai.page.evaluate(CENTROS, '.atn2 .pes2.on .rw2 .g2, .atn2 .pes2 > button.acc2');
  const roubados = viz.filter((v) => !v.ok[0]);
  conferir(!roubados.length, `o meio de um vizinho não responde mais por ele: ${JSON.stringify(roubados)}`);
  await foto(pai.page, '12/X05-ver-o-dia', { inteira: false });
  return `${resumo(med)}; ${viz.length} vizinhos conferidos (meio de cada um continua dele); beiradas que encostam no link: ${viz.filter((v) => v.ok.includes(false)).map((v) => v.txt).join(', ') || 'nenhuma'}`;
});

await c('X06', 'Tela de entrada, links do rodapé (Privacidade, Termos de uso, Relatar um problema): área de toque maior, e tocar em cima de um link abre sempre aquele link (T35)', async () => {
  const achados = [];
  for (const [nome, ap] of [['celular', t.CELULAR], ['pequeno', t.PEQUENO], ['computador', t.PC]]) {
    const x = await t.abrir({ aparelho: ap, etiqueta: 'anon' }); telaAtual = x.page;
    await x.page.goto(`${APP}/login`, { waitUntil: 'domcontentloaded' }); await x.page.waitForLoadState('networkidle').catch(() => {});
    const med = await x.page.evaluate(TOQUE, '.entrada-beta nav a');
    igual(med.length, 3, `${nome}: links do rodapé`);
    for (const m of med) { conferir(m.proprio, `${nome}: o desenho de “${m.txt}” não responde por ele`); conferir(m.toque[0] >= DEDO && m.toque[1] >= 32, `${nome}: “${m.txt}” com toque de ${m.toque.join('x')}`); }
    if (nome === 'computador') for (const m of med) conferir(m.toque[1] >= DEDO, `${nome} (links numa linha só): “${m.txt}” com ${m.toque[1]} de altura`);
    // tocar 8 pontos acima da primeira linha abre o link de cima; tocar 8 abaixo da última abre o de baixo
    const l1 = await x.page.locator('.entrada-beta nav a').first().boundingBox();
    await Promise.all([x.page.waitForURL(/\/privacidade/, { timeout: 8000 }), x.page.mouse.click(l1.x + l1.width / 2, l1.y - 8)]);
    await x.page.goto(`${APP}/login`, { waitUntil: 'domcontentloaded' }); await x.page.waitForLoadState('networkidle').catch(() => {});
    const l3 = await x.page.locator('.entrada-beta nav a').nth(2).boundingBox();
    await Promise.all([x.page.waitForURL(/\/termos/, { timeout: 8000 }), x.page.mouse.click(l3.x + l3.width / 2, l3.y + l3.height + 8)]);
    achados.push(`${nome}: ${resumo(med)}`);
    await x.ctx.close();
  }
  return achados.join(' | ');
});

await c('X07', 'Opções de marcar pequenas (Ajustes dos desafios): cada opção pega o toque em 44 de altura, sem uma invadir a outra; tocar acima da primeira marca a primeira e abaixo da última marca a última (T35)', async () => {
  await ir(pai, '/desafios/ajustes');
  const med = await pai.page.evaluate(TOQUE, '.toque-grupo input[type=radio]');
  igual(med.length, 2, 'opções do mural');
  for (const m of med) conferir(m.toque[0] >= DEDO && m.toque[1] >= DEDO && m.proprio, `“${m.txt}” com toque de ${m.toque.join('x')} (desenho ${m.desenho.join('x')})`);
  const antes = await pai.page.evaluate(() => document.querySelector('.toque-grupo input:checked')?.value);
  const r = pai.page.locator('.toque-grupo label');
  const b2 = await r.nth(1).boundingBox(); await pai.page.mouse.click(b2.x + 60, b2.y + b2.height + 15);
  const depois2 = await pai.page.evaluate(() => document.querySelector('.toque-grupo input:checked')?.value);
  const b1 = await r.nth(0).boundingBox(); await pai.page.mouse.click(b1.x + 60, b1.y - 15);
  const depois1 = await pai.page.evaluate(() => document.querySelector('.toque-grupo input:checked')?.value);
  igual([depois2, depois1], ['pais', 'todos'], 'toque fora do desenho (abaixo da última, acima da primeira):');
  // deixa como estava e NÃO salva
  if (antes && antes !== depois1) await pai.page.locator(`.toque-grupo input[value="${antes}"]`).check();
  await foto(pai.page, '12/X07-opcoes', { inteira: false });
  const gravado = (await um(`select mural_visivel from ra_familias where id=$1`, [FAM])).mural_visivel;
  return `${resumo(med)}; nada foi salvo (no banco continua “${gravado}”)`;
});

await c('X07b', 'Caixinha “Incluir no prompt” dos Relatos (administrador): o toque pega em 44 de altura (T35)', async () => {
  const adm = await t.abrirComo('admin'); await ir(adm, '/config/relatos');
  const med = await adm.page.evaluate(TOQUE, 'article.card > label.toque44 > input[type=checkbox]');
  if (!med.length) { await adm.ctx.close(); return 'sem relatos na lista nesta rodada: nada para medir (a mesma regra .toque44 foi medida no X07)'; }
  for (const m of med.slice(0, 3)) conferir(m.toque[0] >= DEDO && m.toque[1] >= DEDO && m.proprio, `“${m.txt}” com toque de ${m.toque.join('x')}`);
  await adm.ctx.close();
  return resumo(med.slice(0, 3));
});
await pai.ctx.close(); await lia.ctx.close(); await caio.ctx.close();

// ───────── T37: Esc nas folhas (computador) ─────────
const paiPC = await t.abrirComo('pai', { aparelho: t.PC });
const folha = (page, nome) => page.locator(`.folha[role=dialog][aria-label="${nome}"]`);
const abertaQual = (page) => page.evaluate(() => [...document.querySelectorAll('.folha[role=dialog]')].map((f) => f.getAttribute('aria-label')));
const esc = async (page) => { await page.keyboard.press('Escape'); await page.waitForTimeout(250); };

await c('X09', 'No computador, Esc fecha as folhas de Nova tarefa: Sugestões, Repetir, Personalizar (volta para Repetir) e Horário; o que foi digitado continua lá (T37)', async () => {
  await ir(paiPC, '/tarefas/nova');
  await paiPC.page.locator('input[name=titulo]').fill('Teste da tecla Esc');
  const passos = [];
  await paiPC.page.locator('button.sugestao-btn:visible').first().click(); await folha(paiPC.page, 'Sugestões').waitFor({ timeout: 5000 });
  await esc(paiPC.page); igual(await abertaQual(paiPC.page), [], 'depois do Esc em Sugestões, folhas abertas:'); passos.push('Sugestões fechou');
  await paiPC.page.locator('button#repetir').click(); await folha(paiPC.page, 'Repetir').waitFor({ timeout: 5000 });
  await folha(paiPC.page, 'Repetir').locator('.folha-lista button', { hasText: /Personalizar/ }).first().click(); await folha(paiPC.page, 'Personalizar').waitFor({ timeout: 5000 });
  await esc(paiPC.page); igual(await abertaQual(paiPC.page), ['Repetir'], 'Esc em Personalizar deve voltar para Repetir:'); passos.push('Personalizar voltou para Repetir');
  await esc(paiPC.page); igual(await abertaQual(paiPC.page), [], 'depois do Esc em Repetir, folhas abertas:'); passos.push('Repetir fechou');
  const hor = paiPC.page.locator('button.campo-botao:has(.relogio-ic)').first(); const antes = (await hor.innerText()).trim();
  await hor.click(); await paiPC.page.locator('.folha[role=dialog]').first().waitFor({ timeout: 5000 });
  const nomeFolha = (await abertaQual(paiPC.page))[0];
  await esc(paiPC.page); igual(await abertaQual(paiPC.page), [], `depois do Esc em “${nomeFolha}”, folhas abertas:`);
  igual((await hor.innerText()).trim(), antes, 'o campo de horário depois do Esc (nada escolhido):'); passos.push(`“${nomeFolha}” fechou e o campo continuou “${antes}”`);
  igual(await paiPC.page.locator('input[name=titulo]').inputValue(), 'Teste da tecla Esc', 'o título digitado:');
  conferir(new URL(paiPC.page.url()).pathname === '/tarefas/nova', `saiu da tela: ${paiPC.page.url()}`);
  // Esc sem folha aberta não faz nada de errado
  await esc(paiPC.page); conferir(new URL(paiPC.page.url()).pathname === '/tarefas/nova', 'Esc sem folha aberta tirou a pessoa da tela');
  return passos.join('; ');
});

await c('X10', 'Com um balão de explicação (ⓘ) aberto, Esc fecha só o balão; com a folha aberta por baixo de um balão, a folha continua aberta (T37)', async () => {
  await ir(paiPC, `/config/pessoas/${M.Lia}`);
  const info = paiPC.page.locator('button.info-i:visible').first();
  conferir(await info.count(), 'não achei nenhum ⓘ na tela da pessoa');
  await info.click(); await paiPC.page.locator('.balao[role=dialog]').first().waitFor({ timeout: 4000 });
  await esc(paiPC.page);
  igual(await paiPC.page.locator('.balao[role=dialog]').count(), 0, 'balões abertos depois do Esc:');
  conferir(new URL(paiPC.page.url()).pathname === `/config/pessoas/${M.Lia}`, 'Esc no balão tirou a pessoa da tela');
  await ir(paiPC, '/tarefas/nova');
  // folha aberta e, por cima dela, um balão de teste (montado na hora, igual aos do app): o Esc não pode fechar a folha por baixo
  await paiPC.page.locator('button#repetir').click(); await folha(paiPC.page, 'Repetir').waitFor({ timeout: 5000 });
  await paiPC.page.evaluate(() => { const f = document.createElement('div'); f.className = 'balao-fundo'; f.id = 'balao-de-teste'; f.innerHTML = '<div class="balao" role="dialog" aria-modal="true" aria-label="Teste"><h2>Balão de teste</h2></div>'; document.body.appendChild(f); });
  await esc(paiPC.page);
  igual(await abertaQual(paiPC.page), ['Repetir'], 'com um balão por cima, a folha deve continuar aberta:');
  await paiPC.page.evaluate(() => document.getElementById('balao-de-teste')?.remove());
  await esc(paiPC.page); igual(await abertaQual(paiPC.page), [], 'sem o balão, o Esc fecha a folha:');
  return 'ⓘ: Esc fechou só o balão; folha com balão por cima: continuou aberta; sem o balão: fechou';
});
await paiPC.ctx.close();
await t.fechar();
