// @arquivo  e2e-06-cheguei.mjs: roteiro 06: fluxo "Cheguei" e os avisos dele.
// @tipo     teste
// @usa      h/lib/t.mjs e o ambiente local (montar-ambiente.sh)
// @usado-por h/r.sh, h/bateria.sh e h/cadeia.sh
// Fluxo "Cheguei": tarefa de chegada criada pelo Responsável, toque da criança ("Cheguei") e do adolescente ("Tudo certo"),
// avisos para os Responsáveis (sino e celular), lembrete de 15 min para a pessoa e aviso de 30 min para os pais.
import fs from 'node:fs';
import * as t from './lib/t.mjs';
import { decifrar } from './lib/push.mjs';
const { APP, W, caso, nota, conferir, igual, sql, um, foto, texto, novaTarefa, hojeBR, maisDias } = t;
t.definirSuite('06-cheguei');

const FAM = (await um(`select id from ra_familias where nome='Família Teste Colmeia'`)).id;
const M = Object.fromEntries((await sql(`select nome, id from ra_membros where familia_id=$1`, [FAM])).map((r) => [r.nome, r.id]));
const HOJE = hojeBR(), ONTEM = maisDias(HOJE, -1);
const oc = (titulo, data = HOJE) => um(`select o.*, to_char(o.hora_inicio,'HH24:MI') hi, to_char(o.concluida_em at time zone 'America/Sao_Paulo','HH24"h"MI') feito_as, t.titulo from ra_ocorrencias o join ra_tarefas t on t.id=o.tarefa_id where o.familia_id=$1 and t.titulo=$2 and o.data=$3 and t.ativa order by t.criado_em desc limit 1`, [FAM, titulo, data]);
const avisos = async (nome, desde) => (await sql(`select titulo, link from ra_notificacoes where para_membro=$1 and criado_em > $2 order by criado_em`, [M[nome], desde])).map((r) => `${r.titulo} -> ${r.link}`);
const agoraBanco = async () => (await um(`select now() n`)).n;
const ate = async (fn, ms = 15000) => { const fim = Date.now() + ms; let v; while (Date.now() < fim) { v = await fn(); if (v) return v; await new Promise((r) => setTimeout(r, 400)); } return v; };
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const maisMin = (n) => new Date(Date.now() + n * 60000).toLocaleTimeString('en-GB', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' });
const hH = (hhmm) => hhmm.replace(':', 'h');
const AP = JSON.parse(fs.readFileSync(`${W}/run/push/aparelhos.json`, 'utf8'));
const lerPush = () => fs.readFileSync(`${W}/run/push/recebidos.jsonl`, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
const marca = () => lerPush().length;
const chegou = (desde, id) => lerPush().slice(desde).filter((l) => l.url.split('/')[2] === id).map((l) => { try { return JSON.parse(decifrar(l.corpo, AP[id])).corpo; } catch (e) { return 'ERRO ' + e.message; } });

const pai = await t.abrirComo('pai'), lia = await t.abrirComo('lia'), caio = await t.abrirComo('caio');
const apiPai = t.api(pai.sessao.access_token), apiLia = t.api(lia.sessao.access_token), apiCaio = t.api(caio.sessao.access_token);
const SO = process.env.SO ? process.env.SO.split(',') : null;
let telaAtual = pai.page;
const c = async (id, titulo, fn) => { if (SO && !SO.includes(id)) return true; const ok = await caso(id, titulo, fn); if (!ok) await foto(telaAtual, `06/falha-${id}`, { inteira: false }).catch(() => {}); return ok; };
const cartao = (page, titulo) => page.locator('.tarefa', { has: page.locator('.tt', { hasText: titulo }) }).first();
const ir = async (ctx, caminho) => { await ctx.page.goto(`${APP}${caminho}`); await ctx.page.waitForLoadState('networkidle').catch(() => {}); };
let t0, m0, H20, H35;

await c('G00', 'Preparação: avisos do Pai todos ligados e os 3 celulares simulados cadastrados', async () => {
  await sql(`update ra_membros set notif = coalesce(notif,'{}'::jsonb) || '{"concluida":"todas","chegada":true}'::jsonb where id = any($1)`, [[M['Pai Teste'], M['Mãe Teste']]]);
  const ap = await sql(`select m.nome from ra_push_inscricoes i join ra_membros m on m.id=i.membro_id order by 1`);
  igual(ap.map((r) => r.nome), ['Caio', 'Lia', 'Pai Teste'], 'celulares simulados');
  return 'ok';
});

await c('G01', 'O Pai cria tarefas de Chegada (tipo "Chegada" no formulário), com horário esperado e as duas opções de lembrete', async () => {
  await pai.page.goto(`${APP}/tarefas/nova?volta=/painel`);
  await pai.page.waitForSelector('#titulo');
  await pai.page.click('[role=radiogroup][aria-label=Tipo] button:has-text("Chegada")');
  await pai.page.waitForTimeout(300);
  const form = (await texto(pai.page, 'main')).slice(0, 700);
  const padrao = await pai.page.evaluate(() => ({ lembrar: document.querySelector('input[name=chegada_lembrar]')?.checked, pais: document.querySelector('input[name=chegada_avisar_pais]')?.checked, chaves: [...document.querySelectorAll('.chaves-form input[type=checkbox]')].filter((i) => !i.name.startsWith('chegada_')).length, sug: [...document.querySelectorAll('.sugestao-btn')].map((b) => b.textContent.trim()) }));
  await foto(pai.page, '06/G01-form-chegada');
  igual([padrao.lembrar, padrao.pais, padrao.chaves], [true, false, 0], 'padrão do formulário de chegada (lembrar a pessoa, avisar os pais, chaves de tarefa comum)');
  H20 = maisMin(-20); H35 = maisMin(-35);
  t0 = await agoraBanco();
  await novaTarefa(pai.page, { titulo: 'Chegar no inglês', para: 'Lia', repetir: 'Uma vez', hora: H20, chegada: true });
  await novaTarefa(pai.page, { titulo: 'Chegar na casa da vovó', para: 'Caio', repetir: 'Uma vez', hora: H35, chegada: true, avisarPais: true });
  await novaTarefa(pai.page, { titulo: 'Chegar no treino', para: 'Caio', repetir: 'Uma vez', hora: H20, chegada: true, lembrarPessoa: false });
  await novaTarefa(pai.page, { titulo: 'Chegar na natação', para: 'Lia', repetir: 'Uma vez', chegada: true });
  const b = await sql(`select t.titulo, t.especial, t.chegada_lembrar l, t.chegada_avisar_pais p, t.exige_foto f, t.permite_adiar a from ra_tarefas t where t.familia_id=$1 and t.criado_em > $2 order by t.criado_em`, [FAM, t0]);
  igual(b.map((r) => `${r.titulo}|${r.especial}|${r.l}|${r.p}|${r.f}|${r.a}`), ['Chegar no inglês|chegada|true|false|false|false', 'Chegar na casa da vovó|chegada|true|true|false|false', 'Chegar no treino|chegada|false|false|false|false', 'Chegar na natação|chegada|true|false|false|false'], 'tarefas de chegada gravadas');
  return `texto do formulário: "${form.replace(/\s+/g, ' ').slice(0, 330)}"; sugestões: ${padrao.sug.join(', ') || 'botão Sugestões'}`;
});

telaAtual = lia.page;
await c('G02', 'Lia (criança) vê a chegada em "Hoje": etiqueta "Chegada", "Esperado HH:MM" e o botão grande "Cheguei" (sem bolinha de marcar)', async () => {
  await ir(lia, '/hoje');
  const k = cartao(lia.page, 'Chegar no inglês');
  await k.scrollIntoViewIfNeeded();
  await foto(lia.page, '06/G02-hoje-lia');
  const d = await k.evaluate((el) => ({ cls: el.className, selos: [...el.querySelectorAll('.selo-st, .tg')].map((s) => s.textContent.trim()), botoes: [...el.querySelectorAll('button')].map((b) => (b.textContent.trim() || b.getAttribute('aria-label') || '').slice(0, 40)), bolinhaBotao: !!el.querySelector('button.circulo'), alt: Math.round(el.querySelector('button.btn.bloco')?.getBoundingClientRect().height || 0) }));
  conferir(d.selos.includes('Chegada') && d.selos.includes(`Esperado ${H20}`), 'etiquetas da chegada: ' + d.selos.join(' | '));
  conferir(d.botoes.includes('Cheguei') && !d.bolinhaBotao, 'botões do cartão: ' + d.botoes.join(' | '));
  conferir(!/atrasada/.test(d.cls) && !d.selos.some((s) => /Atrasada/i.test(s)), 'a chegada passou do horário e ficou como atrasada: ' + d.cls + ' / ' + d.selos.join(' | '));
  conferir(d.alt >= 44, `botão "Cheguei" baixo demais para o dedo: ${d.alt}px`);
  return `etiquetas [${d.selos.join(', ')}]; botão "Cheguei" com ${d.alt}px de altura; 20 min depois do horário NÃO aparece como atrasada`;
});

await c('G03', 'Lembrete de 15 min: a Lia recebe "Já chegou…? Toque em Cheguei" (sino e celular) uma única vez; os pais não recebem nada', async () => {
  const veio = await ate(async () => (await avisos('Lia', t0)).find((x) => /^Já chegou no inglês/.test(x)), 25000);
  conferir(veio, 'o lembrete não chegou: ' + (await avisos('Lia', t0)).join(' | '));
  igual(veio, 'Já chegou no inglês? Toque em Cheguei quando chegar. -> /hoje', 'texto do lembrete');
  await dormir(12000);
  igual((await avisos('Lia', t0)).filter((x) => /^Já chegou no inglês/.test(x)).length, 1, 'quantidade de lembretes');
  const p = (await avisos('Pai Teste', t0)).filter((x) => /inglês/.test(x));
  igual(p, [], 'avisos para o Pai sobre o inglês (não foi pedido)');
  const push = lerPush().map((l) => { const id = l.url.split('/')[2]; try { return id === 'lia-a' ? JSON.parse(decifrar(l.corpo, AP[id])).corpo : null; } catch { return null; } }).filter((x) => x && /^Já chegou no inglês/.test(x));
  igual(push.length, 1, 'lembrete no celular da Lia');
  const sem = (await avisos('Lia', t0)).filter((x) => /natação/.test(x) && /Já chegou/.test(x));
  igual(sem, [], 'lembrete de chegada sem horário');
  return veio.replace(' -> /hoje', '');
});

await c('G04', 'Lia toca em "Cheguei": fica "Chegou às HHhMM", já conferida, e Pai e Mãe recebem "Lia chegou no inglês, HHhMM" (sino e celular do Pai)', async () => {
  t0 = await agoraBanco(); m0 = marca();
  await ir(lia, '/hoje');
  const k = cartao(lia.page, 'Chegar no inglês');
  const ini = Date.now();
  await k.locator('button.btn.bloco:has-text("Cheguei")').click();
  conferir(await ate(async () => (await oc('Chegar no inglês')).status === 'cumprida', 15000), 'a chegada não foi gravada');
  const ms = Date.now() - ini;
  await lia.page.waitForTimeout(1800);
  await foto(lia.page, '06/G04-cheguei', { inteira: false });
  const o = await oc('Chegar no inglês');
  igual([o.status, o.conferido], ['cumprida', 'conferido'], 'situação da chegada');
  await ir(lia, '/hoje');
  const k2 = cartao(lia.page, 'Chegar no inglês');
  const selos = await k2.evaluate((el) => [...el.querySelectorAll('.selo-st, .tg')].map((s) => s.textContent.trim()));
  conferir(selos.includes(`Chegou às ${o.feito_as}`), 'sem "Chegou às": ' + selos.join(' | '));
  igual(await k2.locator('button:has-text("Cheguei")').count(), 0, 'botão "Cheguei" depois de avisar');
  const p = await avisos('Pai Teste', t0), m = await avisos('Mãe Teste', t0);
  const esperado = `Lia chegou no inglês, ${o.feito_as} -> /painel`;
  conferir(p.includes(esperado) && m.includes(esperado), `avisos dos pais: Pai [${p.join(' | ')}] Mãe [${m.join(' | ')}]`);
  conferir(await ate(async () => chegou(m0, 'pai-a').includes(`Lia chegou no inglês, ${o.feito_as}`), 25000), 'o aviso não chegou no celular do Pai: ' + chegou(m0, 'pai-a').join(' | '));
  return `${ms} ms do toque até gravar; cartão: [${selos.join(', ')}]; pais: "${esperado.replace(' -> /painel', '')}"`;
});

telaAtual = pai.page;
await c('G05', 'Painel e Agenda do Pai: a chegada feita aparece como "Chegou às…", não entra em "Para conferir"; o Pai não consegue marcar a chegada pela criança', async () => {
  await ir(pai, '/painel');
  const paraConferir = await pai.page.evaluate(() => [...document.querySelectorAll('.atn2 .rw2')].map((r) => r.textContent.replace(/\s+/g, ' ').trim()));
  conferir(!paraConferir.some((x) => /Chegar no inglês/.test(x)), 'a chegada entrou na lista de atenção do Painel: ' + paraConferir.join(' | '));
  await pai.page.goto(`${APP}/agenda?v=dia&d=${HOJE}&m=${M.Lia}`); await pai.page.waitForLoadState('networkidle').catch(() => {});
  await pai.page.waitForTimeout(500);
  const PEND = 'Chegar na escola';
  const feita = cartao(pai.page, 'Chegar no inglês'), pend = cartao(pai.page, PEND);
  await pend.scrollIntoViewIfNeeded();
  await foto(pai.page, '06/G05-agenda-pai', { inteira: false });
  const selos = await feita.evaluate((el) => [...el.querySelectorAll('.selo-st, .tg')].map((s) => s.textContent.trim()));
  conferir(selos.some((s) => /^Chegou às \d{2}h\d{2}$/.test(s)), 'Agenda do Pai sem "Chegou às": ' + selos.join(' | '));
  igual(await pend.locator('button:has-text("Cheguei"), button:has-text("Tudo certo")').count(), 0, 'botão de chegada aparecendo para o Pai');
  await pend.locator('button.circulo').click();
  await pai.page.waitForTimeout(600);
  const aviso = (await pend.innerText()).replace(/\s+/g, ' ');
  conferir(/A chegada é avisada pela própria pessoa, com um toque\./.test(aviso), 'sem a explicação ao tocar: ' + aviso);
  igual((await oc(PEND)).status, 'pendente', 'chegada da Lia depois do toque do Pai');
  const direto = await apiPai.rpc('ra_cheguei', { p_oc: (await oc(PEND)).id });
  conferir(direto.st >= 400 && /Tarefa não encontrada/.test(JSON.stringify(direto.b)), 'o Pai marcou a chegada da Lia direto pelo banco: ' + JSON.stringify(direto));
  const outro = await apiCaio.rpc('ra_cheguei', { p_oc: (await oc(PEND)).id });
  conferir(outro.st >= 400, 'o Caio marcou a chegada da Lia: ' + JSON.stringify(outro));
  return `cartão da chegada feita: [${selos.join(', ')}]; ao tocar na pendente: "A chegada é avisada pela própria pessoa, com um toque."`;
});

telaAtual = caio.page;
await c('G06', 'Caio (adolescente): botão "Tudo certo"; recebeu o lembrete de 15 min e os pais receberam o "Ainda sem confirmação" de 30 min, uma vez cada', async () => {
  await ir(caio, '/hoje');
  const k = cartao(caio.page, 'Chegar na casa da vovó');
  await k.scrollIntoViewIfNeeded();
  await foto(caio.page, '06/G06-hoje-caio', { inteira: false });
  const bts = await k.locator('button.btn.bloco').allInnerTexts();
  igual(bts.map((b) => b.trim()), ['Tudo certo'], 'botão da chegada do adolescente');
  const tIni = (await um(`select criado_em from ra_tarefas where titulo='Chegar na casa da vovó' and familia_id=$1 order by criado_em desc limit 1`, [FAM])).criado_em;
  const cv = (await avisos('Caio', tIni)).filter((x) => /casa da vovó/.test(x) && !/^Nova tarefa/.test(x));
  igual(cv, ['Já chegou na casa da vovó? Toque em Tudo certo quando chegar. -> /hoje'], 'lembrete do Caio');
  const p = (await avisos('Pai Teste', tIni)).filter((x) => /casa da vovó/.test(x)), m = (await avisos('Mãe Teste', tIni)).filter((x) => /casa da vovó/.test(x));
  const esp = `Ainda sem confirmação: Caio, Chegar na casa da vovó (esperada às ${hH(H35)}) -> /painel`;
  igual(p, [esp], 'aviso do Pai'); igual(m, [esp], 'aviso da Mãe');
  const treino = (await avisos('Caio', tIni)).filter((x) => /treino/.test(x) && !/^Nova tarefa/.test(x));
  igual(treino, [], 'lembrete de "Chegar no treino" (estava desligado)');
  return `Caio: "${cv[0].replace(' -> /hoje', '')}"; pais: "${esp.replace(' -> /painel', '')}"`;
});

await c('G07', 'O Pai desliga "Quando alguém avisar que chegou"; Caio toca em "Tudo certo": só a Mãe é avisada; depois o Pai religa', async () => {
  telaAtual = pai.page;
  await ir(pai, '/perfil');
  const det = pai.page.locator('details.av-tipos'); if (!(await det.evaluate((d) => d.open))) await det.locator('summary').click();
  await t.chave(pai.page, 'Quando alguém avisar que chegou', false);
  conferir(await ate(async () => (await um(`select notif from ra_membros where id=$1`, [M['Pai Teste']])).notif.chegada === false), 'a escolha não gravou');
  telaAtual = caio.page;
  t0 = await agoraBanco(); m0 = marca();
  await ir(caio, '/hoje');
  await cartao(caio.page, 'Chegar na casa da vovó').locator('button.btn.bloco:has-text("Tudo certo")').click();
  conferir(await ate(async () => (await oc('Chegar na casa da vovó')).status === 'cumprida', 15000), 'a chegada não foi gravada');
  const o = await oc('Chegar na casa da vovó');
  await caio.page.waitForTimeout(1500);
  await foto(caio.page, '06/G07-tudo-certo', { inteira: false });
  const p = await avisos('Pai Teste', t0), m = await avisos('Mãe Teste', t0);
  igual(p, [], 'avisos do Pai com a chegada desligada');
  igual(m, [`Caio chegou na casa da vovó, ${o.feito_as} -> /painel`], 'aviso da Mãe');
  await dormir(11000);
  igual(chegou(m0, 'pai-a'), [], 'celular do Pai');
  telaAtual = pai.page;
  await ir(pai, '/perfil');
  const det2 = pai.page.locator('details.av-tipos'); if (!(await det2.evaluate((d) => d.open))) await det2.locator('summary').click();
  await t.chave(pai.page, 'Quando alguém avisar que chegou', true);
  conferir(await ate(async () => (await um(`select notif from ra_membros where id=$1`, [M['Pai Teste']])).notif.chegada === true), 'não religou');
  return `Mãe: "${m[0].replace(' -> /painel', '')}"`;
});

telaAtual = caio.page;
await c('G08', 'Título que não começa com "Chegar": o aviso aos pais ainda fica natural?', async () => {
  telaAtual = pai.page;
  await novaTarefa(pai.page, { titulo: 'Saí da escola', para: 'Caio', repetir: 'Uma vez', chegada: true });
  telaAtual = caio.page;
  t0 = await agoraBanco();
  await ir(caio, '/hoje');
  await cartao(caio.page, 'Saí da escola').locator('button.btn.bloco:has-text("Tudo certo")').click();
  conferir(await ate(async () => (await oc('Saí da escola')).status === 'cumprida', 15000), 'não gravou');
  const o = await oc('Saí da escola');
  const m = await avisos('Mãe Teste', t0);
  igual(m, [`Caio avisou: Saí da escola, ${o.feito_as} -> /painel`], 'aviso da Mãe');
  return m[0].replace(' -> /painel', '');
});

await c('G09', 'Sem internet: tocar em "Cheguei" mostra a explicação e NÃO guarda para depois (chegada precisa ser na hora)', async () => {
  telaAtual = lia.page;
  await ir(lia, '/hoje');
  const k = cartao(lia.page, 'Chegar na natação');
  await lia.ctx.setOffline(true);
  await k.locator('button.btn.bloco:has-text("Cheguei")').click();
  await lia.page.waitForTimeout(2500);
  const txt = (await texto(lia.page, 'main')).replace(/\s+/g, ' ');
  await foto(lia.page, '06/G09-sem-internet', { inteira: false });
  const fila = await lia.page.evaluate(() => localStorage.getItem('ra_fila_v1'));
  await lia.ctx.setOffline(false);
  conferir(/O aviso de chegada precisa de internet/.test(txt), 'sem a explicação de falta de internet: ' + txt.slice(0, 300));
  igual((await oc('Chegar na natação')).status, 'pendente', 'chegada sem internet');
  conferir(!fila || !/cheguei/i.test(fila), 'a chegada ficou guardada na fila do aparelho: ' + fila);
  return 'mensagem "Sem internet. O aviso de chegada precisa de internet. Tente de novo quando a conexão voltar."';
});

await c('G10', 'Chegada pelo caminho errado: concluir como tarefa comum (T27: recusado), marcar de ontem ou de amanhã direto pelo banco', async () => {
  const nat = await oc('Chegar na natação');
  const t27 = await agoraBanco();
  const comum = await apiLia.rpc('ra_concluir2', { p_oc: nat.id, p_foto: null, p_foto_em: null });
  const antiga = await apiLia.rpc('ra_concluir', { p_oc: nat.id, p_foto: null });
  const depois = await oc('Chegar na natação');
  const saida = [`concluir como tarefa comum: resposta ${comum.st} ${JSON.stringify(comum.b || '').slice(0, 90)}; situação ${depois.status}`];
  // T27 (migração 0046): o banco recusa, a tarefa continua pendente e ninguém recebe "Lia concluiu: Chegar na natação"
  conferir(comum.st >= 400 && /Esta tarefa é de chegada/.test(JSON.stringify(comum.b || '')), 'T27: o banco aceitou concluir a chegada como tarefa comum: ' + comum.st + ' ' + JSON.stringify(comum.b || '').slice(0, 120));
  conferir(antiga.st >= 400, 'T27: a função antiga (ra_concluir) aceitou concluir a chegada: ' + antiga.st);
  igual(depois.status, 'pendente', 'T27: situação da chegada depois da tentativa');
  const errados = (await sql(`select titulo from ra_notificacoes where familia_id=$1 and criado_em > $2 and titulo like '%concluiu: Chegar na natação%'`, [FAM, t27])).length;
  igual(errados, 0, 'T27: avisos "concluiu: Chegar na natação"');
  // chegada diária que começou ontem: a de ontem some em silêncio; a de amanhã não aceita toque
  await novaTarefa(pai.page, { titulo: 'Chegar no balé', para: 'Lia', repetir: 'Diariamente', inicio: ONTEM, chegada: true, hora: '07:30' });
  await dormir(12000);
  const ontem = await oc('Chegar no balé', ONTEM), amanha = await oc('Chegar no balé', maisDias(HOJE, 1));
  conferir(ontem, 'não existe a chegada de ontem');
  saida.push(`chegada de ontem sem toque: ${ontem.status}`);
  const rOntem = await apiLia.rpc('ra_cheguei', { p_oc: ontem.id });
  saida.push(`tocar na de ontem: ${rOntem.st} ${JSON.stringify(rOntem.b || '').slice(0, 80)}`);
  if (amanha) { const rAm = await apiLia.rpc('ra_cheguei', { p_oc: amanha.id }); saida.push(`tocar na de amanhã: ${rAm.st} ${JSON.stringify(rAm.b || '').slice(0, 80)}`); conferir(rAm.st >= 400, 'aceitou chegada de amanhã'); }
  igual(ontem.status, 'cancelada', 'chegada de ontem sem toque');
  conferir(rOntem.st >= 400, 'aceitou chegada de ontem');
  const lateAv = (await sql(`select titulo from ra_notificacoes where familia_id=$1 and titulo ~ 'balé' and titulo !~ '^Nova tarefa'`, [FAM])).map((r) => r.titulo);
  saida.push(`avisos sobre a chegada perdida: ${lateAv.join(' | ') || 'nenhum'}`);
  return saida.join('; ');
});

telaAtual = lia.page;
await c('G11', 'D8: o cartão "Já chegou…?" só fica no topo de Hoje de 15 minutos até 2 horas depois do horário esperado', async () => {
  const bale = () => lia.page.locator('.avisos-conv', { hasText: 'Já chegou no balé?' });
  const o = await oc('Chegar no balé');
  // muda o horário esperado na tarefa e na ocorrência de hoje (direto na cópia local) e abre Hoje de novo
  const por = async (minAtras) => {
    await sql(`update ra_tarefas set hora_inicio = ((now() at time zone 'America/Sao_Paulo') - make_interval(mins => $2))::time where id=$1`, [o.tarefa_id, minAtras]);
    await sql(`update ra_ocorrencias set hora_inicio = ((now() at time zone 'America/Sao_Paulo') - make_interval(mins => $2))::time where id=$1`, [o.id, minAtras]);
    await ir(lia, '/hoje'); await lia.page.waitForTimeout(400); return bale().count();
  };
  // esperado 07:30 e agora já é noite: passou de 2 horas, o cartão não aparece mais (antes ficava o dia todo)
  await ir(lia, '/hoje');
  const cartoes = await lia.page.locator('.avisos-conv').allInnerTexts();
  await foto(lia.page, '06/G11-sem-cartao-depois-de-2h', { inteira: false });
  igual(await bale().count(), 0, `cartão do balé com o esperado às 07:30 e agora ${maisMin(0)}`);
  // a tarefa continua na lista, com o botão de chegada
  conferir((await cartao(lia.page, 'Chegar no balé').locator('button:has-text("Cheguei")').count()) === 1, 'a tarefa de chegada sumiu da lista ou ficou sem o botão');
  const vistos = [];
  for (const [min, esperado] of [[10, 0], [16, 1], [118, 1], [122, 0], [40, 1]]) { const n = await por(min); vistos.push(`${min} min depois: ${n ? 'aparece' : 'não aparece'}`); igual(n, esperado, `cartão ${min} minutos depois do horário esperado`); }
  await foto(lia.page, '06/G11-cartao-lembrete', { inteira: false });
  return `cartões às ${maisMin(0)} com o esperado às 07:30: ${cartoes.length}; ${vistos.join('; ')}`;
});

await c('G11b', 'Cartão "Já chegou…?": "Ainda não" só esconde (sem culpa) e "Cheguei" pelo cartão avisa os pais', async () => {
  const bale = () => lia.page.locator('.avisos-conv', { hasText: 'Já chegou no balé?' });
  await ir(lia, '/hoje');
  conferir((await bale().count()) === 1, 'sem o cartão do balé (esperado há 40 minutos)');
  await bale().locator('button:has-text("Ainda não")').click();
  await lia.page.waitForTimeout(300);
  igual(await bale().count(), 0, 'cartão depois de "Ainda não"');
  igual((await oc('Chegar no balé')).status, 'pendente', 'tarefa depois de "Ainda não"');
  await ir(lia, '/hoje');
  igual(await bale().count(), 1, 'cartão ao abrir a tela de novo');
  t0 = await agoraBanco();
  await bale().locator('button:has-text("Cheguei")').click();
  conferir(await ate(async () => (await oc('Chegar no balé')).status === 'cumprida', 15000), 'a chegada pelo cartão não gravou');
  const o = await oc('Chegar no balé');
  const p = await avisos('Pai Teste', t0);
  igual(p, [`Lia chegou no balé, ${o.feito_as} -> /painel`], 'aviso do Pai');
  await lia.page.waitForTimeout(1500);
  igual(await bale().count(), 0, 'cartão depois de avisar a chegada');
  return `Pai: "${p[0].replace(' -> /painel', '')}"`;
});

nota('G99', 'Resumo 06', `chegadas de hoje: ${(await sql(`select t.titulo, o.status from ra_ocorrencias o join ra_tarefas t on t.id=o.tarefa_id where o.familia_id=$1 and o.data=$2 and t.especial='chegada' and t.ativa order by 1`, [FAM, HOJE])).map((r) => `${r.titulo}=${r.status}`).join(', ')}`);
await t.fechar();
