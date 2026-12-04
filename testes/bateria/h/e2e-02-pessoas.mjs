// @arquivo  e2e-02-pessoas.mjs: roteiro 02: Cadastros > Pessoas: adicionar, convidar, editar, desativar e excluir.
// @tipo     teste
// @usa      h/lib/t.mjs e o ambiente local (montar-ambiente.sh)
// @usado-por h/r.sh, h/bateria.sh e h/cadeia.sh
// Roteiro 2: Cadastros > Pessoas pela tela de verdade: adicionar cada tipo de pessoa, convite por e-mail,
// entrada dos convidados, e-mail errado do convite, editar, desativar, excluir.
import fs from 'node:fs';
import { APP, abrir, caso, nota, conferir, igual, sql, um, ultimoLink, foto, texto, assentar, definirSuite, fechar, dormir,
  emailsPara, ultimoConvite, erroForm, okForm, chave, salvarEstado, estadoDe, entrarComoConvidado } from './lib/t.mjs';

definirSuite('02-pessoas');
const FAM = 'Família Teste Colmeia';
const E = { pai: 'pai.teste@beelo.test', mae: 'mae.teste@beelo.test', lia: 'lia.teste@beelo.test', caio: 'caio.teste@beelo.test', vovo: 'vovo.teste@beelo.test' };
const fam = await um(`select id from ra_familias where nome=$1`, [FAM]);
const membro = (nome) => um(`select * from ra_membros where familia_id=$1 and nome=$2`, [fam.id, nome]);

const { ctx, page } = await abrir({ estado: estadoDe('pai'), etiqueta: 'pai' });

async function preencher({ nome, email, papel, parentesco }) {
  await page.goto(`${APP}/config/pessoas/nova`);
  await page.waitForSelector('#p-nome');
  if (nome) await page.fill('#p-nome', nome);
  if (email) { await page.fill('#p-email', email); await page.locator('#p-nome').focus(); }
  if (papel) await page.selectOption('#p-papel', papel);
  if (parentesco) await page.selectOption('#p-parentesco', parentesco);
}
const botaoSalvar = () => page.locator('form.card button.btn.bloco');

await caso('P01', 'Cadastros (Responsável comum): mostra "Meu grupo" e "Pessoas"; não mostra as opções de administrador', async () => {
  await page.goto(`${APP}/config`);
  const t = await texto(page, 'main');
  conferir(t.includes('Meu grupo') && t.includes(FAM) && t.includes('Pessoas') && t.includes('1 pessoa'), 'itens: ' + t);
  for (const proibido of ['Relatos dos testadores', 'Contas para alternar', 'Layout do app', 'só você vê']) conferir(!t.includes(proibido), `Responsável comum vê "${proibido}"`);
  await foto(page, '02/cadastros-responsavel');
});

await caso('P02', 'Pessoas: lista mostra "Pai Teste (você)" e o botão + Pessoa abre o formulário', async () => {
  await page.goto(`${APP}/config/pessoas`);
  conferir((await texto(page, 'main')).includes('Pai Teste (você)'), 'sem a marca (você)');
  await page.click('a.btn:has-text("Pessoa")');
  await page.waitForURL(/\/config\/pessoas\/nova/);
  await foto(page, '02/pessoa-nova-vazia');
});

await caso('P03', 'Formulário vazio: botão travado e aviso "Falta: nome, papel"', async () => {
  conferir(await botaoSalvar().isDisabled(), 'botão liberado com tudo vazio');
  const f = await texto(page, 'p.falta');
  conferir(/nome/.test(f) && /papel/.test(f), 'aviso do que falta: ' + f);
  return f;
});

await caso('P04', 'E-mail mal escrito: explica o erro em português e trava o botão', async () => {
  const achados = [];
  for (const [e, esperado] of [['mae.teste', 'Falta o @'], ['mae@', 'Falta o endereço depois do @'], ['mae@gmail', 'Falta o ponto'], ['mae@@gmail.com', 'mais de um @'], ['mãe@gmail.com', 'caractere que não pode']]) {
    await preencher({ nome: 'Mãe Teste', email: e, papel: 'pai' });
    const m = await texto(page, 'p.erro-campo');
    conferir(m.includes(esperado), `"${e}": esperado "${esperado}", veio "${m}"`);
    conferir(await botaoSalvar().isDisabled(), `botão liberado com e-mail "${e}"`);
    achados.push(`${e} → ${m}`);
  }
  return achados.join(' | ');
});

await caso('P05', 'Erro de digitação comum (gmial.com) ganha a sugestão "Você quis dizer…" e 1 toque corrige', async () => {
  await preencher({ nome: 'Mãe Teste', email: 'mae.teste@gmial.com', papel: 'pai' });
  const s = await texto(page, 'p.sug-campo');
  conferir(s.includes('mae.teste@gmail.com'), 'sugestão: ' + s);
  await page.click('p.sug-campo button');
  igual(await page.inputValue('#p-email'), 'mae.teste@gmail.com', 'e-mail depois de corrigir');
});

await caso('P06', 'E-mail digitado com maiúsculas e espaços é limpo sozinho', async () => {
  await preencher({ nome: 'Mãe Teste', papel: 'pai' });
  await page.locator('#p-email').pressSequentially('  Mae.Teste@Beelo.TEST ');
  await page.locator('#p-nome').focus();
  igual(await page.inputValue('#p-email'), E.mae, 'e-mail limpo');
});

let idMae, papelEmail;
await caso('P07', 'Adicionar Responsável (Mãe Teste) com e-mail: salva, manda o convite e mostra "Convite enviado… Avisar pelo WhatsApp"', async () => {
  await preencher({ nome: 'Mãe Teste', email: E.mae, papel: 'pai', parentesco: 'mae' });
  conferir((await texto(page, '.caixa-papel')).includes('Responsável'), 'sem explicação do papel');
  await foto(page, '02/pessoa-nova-responsavel');
  igual((await botaoSalvar().innerText()).trim(), 'Adicionar e enviar convite', 'rótulo do botão');
  await botaoSalvar().click();
  await page.waitForURL(/\/config\/pessoas\?aviso=convite/, { timeout: 20000 });
  const av = await texto(page, '.convite-ok');
  conferir(av.includes('Convite enviado para Mãe Teste por e-mail.'), 'aviso: ' + av);
  const zap = await page.locator('a.btn.whats').getAttribute('href');
  const msg = decodeURIComponent(zap.split('text=')[1]);
  conferir(zap.startsWith('https://wa.me/?text=') && msg.includes('beelo') && msg.includes(E.mae) && msg.includes(FAM), 'mensagem do WhatsApp: ' + msg);
  conferir(!/rotina ativa/i.test(msg), 'WhatsApp fala em Rotina Ativa');
  await foto(page, '02/pessoas-convite-enviado');
  const m = await membro('Mãe Teste'); idMae = m.id;
  igual([m.papel, m.funcao, m.parentesco, m.email, !!m.convidado_em, m.ativo], ['gestor', 'pai', 'mae', E.mae, true, true], 'registro');
  return 'WhatsApp: ' + msg;
});

await caso('P08', 'E-mail do convite: assunto, remetente beelo, texto, papel e link certos', async () => {
  const c = ultimoConvite(E.mae);
  conferir(c, 'nenhum e-mail chegou para a Mãe');
  igual(c.assunto, 'Pai Teste convidou você para o beelo', 'assunto');
  conferir(/beelo/.test(c.de) && /contato@beeloapp\.com/.test(c.de), 'remetente: ' + c.de);
  conferir(c.html.includes('Olá, Mãe Teste!') && c.html.includes(FAM) && c.html.includes('Como entrar, em 3 passos') && c.html.includes('Abrir o beelo'), 'corpo do e-mail incompleto');
  const papel = (c.html.match(/Seu papel no grupo:[^<]*<b[^>]*>([^<]*)</) || [])[1]; papelEmail = papel; conferir(papel, 'e-mail sem o papel');
  conferir(!/rotina ativa/i.test(c.html + c.texto + c.assunto), 'e-mail fala em Rotina Ativa');
  const u = new URL(c.link);
  igual([u.pathname, u.searchParams.get('email'), u.searchParams.get('convite'), u.searchParams.get('de'), u.searchParams.get('grupo')], ['/login', E.mae, '1', 'Pai Teste', FAM], 'link do convite');
  
  return c.link;
});

await caso('P09', 'Acompanhado(a): botão só libera depois de marcar a autorização do responsável (LGPD)', async () => {
  await preencher({ nome: 'Lia', email: E.lia, papel: 'filho', parentesco: 'filho' });
  conferir(await botaoSalvar().isDisabled(), 'liberado sem autorização');
  conferir((await texto(page, 'p.falta')).includes('marcar a autorização'), 'não avisa que falta a autorização');
  conferir((await texto(page, 'label.aceite')).includes('autorizo o uso dos dados no beelo'), 'texto da autorização');
  await chave(page, 'Modo criança', true);
  await foto(page, '02/pessoa-nova-crianca');
  await page.locator('input[name=autorizo]').check();
  conferir(await botaoSalvar().isEnabled(), 'travado com a autorização marcada');
});

await caso('P10', 'Adicionar Lia (Acompanhada, modo criança): salva com autorização registrada e convite', async () => {
  await botaoSalvar().click();
  await page.waitForURL(/\/config\/pessoas\?aviso=convite/, { timeout: 20000 });
  const m = await membro('Lia');
  igual([m.papel, m.funcao, m.modo_crianca, !!m.autorizado_em, m.tela_ativo, m.parentesco], ['filho', 'filho', true, true, true, 'filho'], 'registro');
  conferir(ultimoConvite(E.lia)?.html.includes('Olá, Lia!'), 'convite da Lia não chegou');
  return JSON.stringify(m.permissoes);
});

await caso('P11', 'Adicionar Caio (Acompanhado adolescente, cria tarefa para si)', async () => {
  await preencher({ nome: 'Caio', email: E.caio, papel: 'filho', parentesco: 'filho' });
  await chave(page, 'Cria tarefa para si', true);
  await page.locator('input[name=autorizo]').check();
  await botaoSalvar().click();
  await page.waitForURL(/\/config\/pessoas\?aviso=convite/, { timeout: 20000 });
  const m = await membro('Caio');
  igual([m.papel, m.modo_crianca, m.permissoes.criar_tarefa_si, m.permissoes.lancar_previsto], ['filho', false, true, false], 'registro');
});

await caso('P12', 'Adicionar Vovó Nena (Outro, confere tarefas e vê relatórios)', async () => {
  await preencher({ nome: 'Vovó Nena', email: E.vovo, papel: 'outro', parentesco: 'avoa' });
  conferir(await page.locator('input[name=autorizo]').count() === 0, 'pede autorização para adulto');
  await chave(page, 'Confere tarefas', true);
  await chave(page, 'Vê relatórios', true);
  await foto(page, '02/pessoa-nova-outro');
  await botaoSalvar().click();
  await page.waitForURL(/\/config\/pessoas\?aviso=convite/, { timeout: 20000 });
  const m = await membro('Vovó Nena');
  igual([m.papel, m.funcao, m.permissoes.conferir, m.permissoes.ver_relatorios], ['filho', 'outro', true, true], 'registro');
});

await caso('P13', 'Adicionar pessoa sem e-mail (Bebê): botão vira "Adicionar pessoa" e a lista avisa "Sem e-mail: não entra no app"', async () => {
  await preencher({ nome: 'Bebê Sem Email', papel: 'filho' });
  await chave(page, 'Tempo de tela', false);
  await page.locator('input[name=autorizo]').check();
  igual((await botaoSalvar().innerText()).trim(), 'Adicionar pessoa', 'rótulo');
  await botaoSalvar().click();
  await page.waitForURL(/\/config\/pessoas$/, { timeout: 20000 });
  conferir((await texto(page, 'main')).includes('Sem e-mail: não entra no app'), 'lista não avisa');
  const m = await membro('Bebê Sem Email');
  igual([m.email, m.tela_ativo], [null, false], 'registro');
});

await caso('P14', 'Nome repetido no grupo é recusado com explicação', async () => {
  await preencher({ nome: 'lia', papel: 'filho' });
  await page.locator('input[name=autorizo]').check();
  await botaoSalvar().click();
  const m = await erroForm(page);
  conferir(m.includes('Já existe uma pessoa com esse nome'), 'mensagem: ' + m);
  return m;
});

await caso('P15', 'E-mail de quem já está no grupo: não duplica; o botão vira "Reenviar convite" e avisa', async () => {
  const antes = emailsPara(E.lia).length;
  await preencher({ nome: 'Outra Lia', email: E.lia, papel: 'filho' });
  const cx = await texto(page, '.caixa-papel[role=status]');
  conferir(cx.includes('já está neste grupo com este e-mail'), 'aviso: ' + cx);
  igual((await botaoSalvar().innerText()).trim(), 'Reenviar convite', 'rótulo');
  await botaoSalvar().click();
  await page.waitForURL(/aviso=reconvite/, { timeout: 20000 });
  conferir((await texto(page, '.aviso.ok')).includes('Lia já está no grupo. Convite enviado.'), 'aviso final');
  igual(emailsPara(E.lia).length, antes + 1, 'e-mails para a Lia');
  igual((await sql(`select count(*)::int n from ra_membros where email=$1`, [E.lia]))[0].n, 1, 'cadastros com o e-mail');
});

await caso('P16', 'E-mail que já é de OUTRO grupo é recusado sem revelar de qual grupo', async () => {
  // Existe um cadastro em outro grupo (o do Thomas, que vem com o banco de exemplo): usa um e-mail de teste nesse outro grupo.
  const outro = await um(`select id from ra_familias where nome='Nossa família'`);
  await sql(`insert into ra_membros(familia_id, nome, email, papel, funcao) values ($1,'Pessoa de Outro Grupo','deoutro.teste@beelo.test','filho','outro') on conflict do nothing`, [outro.id]);
  await preencher({ nome: 'Intruso', email: 'deoutro.teste@beelo.test', papel: 'outro' });
  await botaoSalvar().click();
  const m = await erroForm(page);
  igual(m, 'Este e-mail já está cadastrado em outro grupo', 'mensagem');
  conferir(!m.includes('Nossa família'), 'revelou o nome do outro grupo');
  return m;
});

await caso('P17', 'Lista de pessoas: convidados aparecem com "Convite enviado · ainda não entrou" e o botão Reenviar', async () => {
  await page.goto(`${APP}/config/pessoas`);
  const t = await texto(page, 'main');
  conferir(t.includes('6 pessoas'), 'contagem: ' + t.slice(0, 80));
  igual(await page.locator('small.st-conv.espera').count(), 4, 'pessoas esperando convite');
  igual(await page.locator('button:has-text("Reenviar")').count(), 4, 'botões Reenviar');
  for (const r of ['Mãe · Responsável', 'Filho(a) · Acompanhado(a)', 'Avó · Outro']) conferir(t.includes(r), `faltou o papel "${r}"`);
  await foto(page, '02/pessoas-lista');
});

await caso('P18', 'Reenviar convite pela lista manda outro e-mail e confirma na tela', async () => {
  const antes = emailsPara(E.caio).length;
  const linha = page.locator('.linha-pessoa', { hasText: 'Caio' });
  await linha.locator('button:has-text("Reenviar")').click();
  await linha.locator('.aviso.ok').waitFor();
  igual((await linha.locator('.aviso.ok').innerText()).trim(), 'Convite enviado.', 'confirmação');
  igual(emailsPara(E.caio).length, antes + 1, 'e-mails para o Caio');
});

// ───────── convidados entram ─────────
const telas = {};
await caso('C01', 'Link do convite abre a tela Entrar dizendo quem convidou, com o e-mail já preenchido', async () => {
  const b = await abrir({ etiqueta: 'mae' });
  telas.mae = b;
  await b.page.goto(ultimoConvite(E.mae).link);
  await b.page.waitForSelector('#email');
  const t = await texto(b.page);
  conferir(t.includes('Pai Teste convidou você para o grupo ' + FAM), 'faixa do convite: ' + t.slice(0, 300));
  igual(await b.page.inputValue('#email'), E.mae, 'e-mail preenchido');
  await foto(b.page, '02/login-convite');
});

await caso('C02', 'Mãe (Responsável convidada) entra, aceita os termos e cai no Painel do grupo', async () => {
  const { page: p, ctx: c } = telas.mae;
  await p.click('button:has-text("Receber link de entrada por e-mail")');
  await p.waitForSelector('text=Abra seu e-mail');
  await p.goto(await ultimoLink(E.mae));
  await p.waitForURL(/\/aceite/, { timeout: 20000 });
  const t = await texto(p);
  conferir(t.includes('Antes de continuar'), 'sem o aceite');
  for (const cx of await p.locator('form input[type=checkbox]').all()) await cx.check();
  await p.click('button:has-text("Continuar")');
  await p.waitForURL(/\/painel/, { timeout: 20000 });
  igual(await texto(p, 'h1.titulo'), FAM, 'título do Painel');
  const m = await membro('Mãe Teste');
  conferir(m.user_id && m.termos_versao, 'não ficou vinculada/aceite');
  await salvarEstado(c, 'mae');
});

await caso('C03', 'Lia (criança) entra pelo convite: aceite em linguagem de criança ("Oi, Lia!") e cai em Hoje', async () => {
  const b = await abrir({ etiqueta: 'lia' }); telas.lia = b;
  await b.page.goto(ultimoConvite(E.lia).link);
  await b.page.click('button:has-text("Receber link de entrada por e-mail")');
  await b.page.waitForSelector('text=Abra seu e-mail');
  await b.page.goto(await ultimoLink(E.lia));
  await b.page.waitForURL(/\/aceite/, { timeout: 20000 });
  const t = await texto(b.page);
  conferir(t.includes('Oi, Lia'), 'aceite da criança: ' + t.slice(0, 200));
  conferir(await b.page.locator('input[name=aviso_crianca]').count() === 1 && await b.page.locator('input[name=termos]').count() === 0, 'caixas do aceite da criança');
  await foto(b.page, '02/aceite-crianca');
  await b.page.locator('input[name=aviso_crianca]').check();
  await b.page.click('button:has-text("Continuar")');
  await b.page.waitForURL(/\/hoje/, { timeout: 20000 });
  await foto(b.page, '02/hoje-crianca-vazio');
  await salvarEstado(b.ctx, 'lia');
  return (await texto(b.page, 'nav.navbaixo')).trim();
});

await caso('C04', 'Caio (adolescente) e Vovó (Outro) entram pelo convite e caem em Hoje', async () => {
  const out = [];
  for (const [k, nome] of [['caio', 'Caio'], ['vovo', 'Vovó Nena']]) {
    const b = await abrir({ etiqueta: k }); telas[k] = b;
    await entrarComoConvidado(b.page, E[k]);
    conferir(/\/hoje/.test(b.page.url()), `${nome} caiu em ${b.page.url()}`);
    await salvarEstado(b.ctx, k);
    out.push(`${nome}: menu = ${(await texto(b.page, 'nav.navbaixo')).trim()}`);
  }
  await foto(telas.caio.page, '02/hoje-adolescente-vazio');
  await foto(telas.vovo.page, '02/hoje-outro-vazio');
  return out.join(' | ');
});

await caso('C05', 'Quem não é Responsável não abre Cadastros nem o Painel (volta para Hoje)', async () => {
  const out = [];
  for (const k of ['lia', 'caio', 'vovo']) {
    for (const rota of ['/config', '/config/pessoas', '/config/pessoas/nova', '/painel']) {
      await telas[k].page.goto(`${APP}${rota}`);
      await telas[k].page.waitForLoadState('networkidle').catch(() => {});
      const u = new URL(telas[k].page.url()).pathname;
      conferir(!u.startsWith('/config') && u !== '/painel', `${k} abriu ${rota} (ficou em ${u})`);
      out.push(`${k}${rota}→${u}`);
    }
  }
  return out.join(' ');
});

await caso('C06', 'Entrar com e-mail diferente do convite: explica "Este não é o e-mail do convite" e oferece entrar com o certo', async () => {
  const b = await abrir({ etiqueta: 'intruso' });
  await sql(`insert into ra_membros(familia_id, nome, email, papel, funcao, autorizado_em) values ($1,'Convidado Trocado','trocado.teste@beelo.test','filho','outro', now())`, [fam.id]);
  await b.page.goto(`${APP}/login?email=${encodeURIComponent('trocado.teste@beelo.test')}&convite=1&de=${encodeURIComponent('Pai Teste')}&grupo=${encodeURIComponent(FAM)}`);
  await b.page.fill('#email', 'intruso.teste@beelo.test');
  await b.page.click('button:has-text("Receber link de entrada por e-mail")');
  await b.page.waitForSelector('text=Abra seu e-mail');
  await b.page.goto(await ultimoLink('intruso.teste@beelo.test'));
  await b.page.waitForURL(/\/sem-acesso/, { timeout: 20000 });
  const t = await texto(b.page);
  conferir(t.includes('Este não é o e-mail do convite') && t.includes('trocado.teste@beelo.test') && t.includes('intruso.teste@beelo.test'), 'texto: ' + t.slice(0, 300));
  await foto(b.page, '02/sem-acesso-email-trocado');
  await b.page.click('button:has-text("Entrar com trocado.teste@beelo.test")');
  await b.page.waitForURL(/\/login/);
  igual(await b.page.inputValue('#email'), 'trocado.teste@beelo.test', 'e-mail sugerido depois de sair');
  await b.ctx.close();
});

// ───────── editar, desativar, excluir ─────────
await caso('D01', 'Depois que entram, a lista some com "Reenviar" e mostra a setinha; sobra só quem não entrou', async () => {
  await page.goto(`${APP}/config/pessoas`);
  igual(await page.locator('small.st-conv.espera').count(), 1, 'ainda esperando (só o Convidado Trocado)');
});

await caso('D02', 'Editar pessoa (Vovó): trocar nome, parentesco e uma permissão; "Salvo." e fica gravado', async () => {
  const v = await membro('Vovó Nena');
  await page.goto(`${APP}/config/pessoas/${v.id}`);
  await page.waitForSelector('#p-nome');
  conferir((await texto(page, 'main')).includes('Já entrou no app'), 'sem "Já entrou no app"');
  await page.fill('#p-nome', 'Vovó Nena Silva');
  await page.selectOption('#p-parentesco', 'tia');
  await chave(page, 'Vê relatórios', false);
  await foto(page, '02/pessoa-editar-outro');
  await page.click('.salvar-fixo button.btn.bloco');
  igual(await okForm(page), 'Salvo.', 'confirmação');
  const d = await um(`select nome, parentesco, permissoes from ra_membros where id=$1`, [v.id]);
  igual([d.nome, d.parentesco, d.permissoes.ver_relatorios, d.permissoes.conferir], ['Vovó Nena Silva', 'tia', false, true], 'gravado');
  // volta ao que era, para os próximos roteiros
  await page.fill('#p-nome', 'Vovó Nena'); await page.selectOption('#p-parentesco', 'avoa'); await chave(page, 'Vê relatórios', true);
  await page.click('.salvar-fixo button.btn.bloco'); await okForm(page);
});

await caso('D03', 'O botão Salvar fica preso no pé da tela e não cobre o último campo', async () => {
  const v = await membro('Vovó Nena');
  await page.goto(`${APP}/config/pessoas/${v.id}`);
  await page.waitForSelector('.salvar-fixo');
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.waitForTimeout(300);
  const r = await page.evaluate(() => {
    const s = document.querySelector('.salvar-fixo').getBoundingClientRect();
    const ex = [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Excluir pessoa')?.getBoundingClientRect();
    const nav = document.querySelector('nav.navbaixo')?.getBoundingClientRect();
    return { salvar: [Math.round(s.top), Math.round(s.bottom)], excluir: ex ? [Math.round(ex.top), Math.round(ex.bottom)] : null, nav: nav ? [Math.round(nav.top), Math.round(nav.bottom)] : null, alt: innerHeight };
  });
  await foto(page, '02/pessoa-editar-fim', { inteira: false });
  conferir(r.excluir, 'sem botão Excluir pessoa');
  conferir(r.excluir[1] <= r.salvar[0] + 1 || r.excluir[0] >= r.salvar[1] - 1, 'o Salvar fixo cobre o botão Excluir no fim da tela: ' + JSON.stringify(r));
  return JSON.stringify(r);
});

await caso('D04', 'Não dá para desativar a si mesmo (chave travada com explicação)', async () => {
  const eu = await membro('Pai Teste');
  await page.goto(`${APP}/config/pessoas/${eu.id}`);
  const c = page.locator('[role=switch][aria-label="Acesso ativo"]');
  conferir(await c.isDisabled(), 'chave liberada');
  conferir((await texto(page, 'main')).includes('Você não pode desativar a si mesmo'), 'sem explicação');
  conferir(await page.locator('button:has-text("Excluir pessoa")').count() === 0, 'oferece excluir a si mesmo');
});

await caso('D05', 'Desativar a Vovó ("Acesso ativo" desligado): salva e a lista mostra "desativada"', async () => {
  const v = await membro('Vovó Nena');
  await page.goto(`${APP}/config/pessoas/${v.id}`);
  await chave(page, 'Acesso ativo', false);
  await page.click('.salvar-fixo button.btn.bloco'); await okForm(page);
  await page.goto(`${APP}/config/pessoas`);
  conferir((await texto(page, '.linha-pessoa.apagado')).includes('desativada'), 'lista sem "desativada"');
  igual((await membro('Vovó Nena')).ativo, false, 'ativo no banco');
});

await caso('D06', 'Pessoa desativada não entra mais no app e recebe um aviso claro', async () => {
  await telas.vovo.page.goto(`${APP}/agenda`);
  await telas.vovo.page.waitForLoadState('networkidle').catch(() => {});
  const u = new URL(telas.vovo.page.url()).pathname;
  const t = await texto(telas.vovo.page);
  await foto(telas.vovo.page, '02/desativada-o-que-ve');
  conferir(u !== '/agenda', `A pessoa desativada continua abrindo o app (ficou em ${u}), com o nome dela e tudo vazio: "${t.slice(0, 140)}". Os dados ficam protegidos (o banco não entrega nada), mas falta o aviso de acesso desligado.`);
});

await caso('D07', 'Reativar a Vovó devolve o acesso sem perder nada', async () => {
  const v = await membro('Vovó Nena');
  await page.goto(`${APP}/config/pessoas/${v.id}`);
  await chave(page, 'Acesso ativo', true);
  await page.click('.salvar-fixo button.btn.bloco'); await okForm(page);
  await telas.vovo.page.goto(`${APP}/hoje`);
  await telas.vovo.page.waitForLoadState('networkidle').catch(() => {});
  conferir(/\/hoje/.test(telas.vovo.page.url()), 'depois de reativar foi para ' + telas.vovo.page.url());
  await salvarEstado(telas.vovo.ctx, 'vovo');
});

await caso('D08', 'Responsável não consegue tirar o próprio papel de Responsável', async () => {
  const eu = await membro('Pai Teste');
  await page.goto(`${APP}/config/pessoas/${eu.id}`);
  await page.selectOption('#p-papel', 'outro');
  await page.click('.salvar-fixo button.btn.bloco');
  const m = await erroForm(page);
  conferir(m.includes('Você não pode tirar o seu próprio acesso'), 'mensagem: ' + m);
  igual((await membro('Pai Teste')).papel, 'gestor', 'papel no banco');
  return m;
});

await caso('D09', 'Excluir pessoa pede confirmação com o nome; "Cancelar" não apaga', async () => {
  const x = await membro('Convidado Trocado');
  await page.goto(`${APP}/config/pessoas/${x.id}`);
  await page.click('button:has-text("Excluir pessoa")');
  const b = page.locator('.balao[role=alertdialog]');
  await b.waitFor();
  const t = (await b.innerText()).replace(/\s+/g, ' ');
  conferir(t.includes('Excluir pessoa?') && t.includes('Convidado Trocado') && t.includes('apaga também as tarefas'), 'balão: ' + t);
  await foto(page, '02/excluir-pessoa-balao', { inteira: false });
  await b.locator('button:has-text("Cancelar")').click();
  await b.waitFor({ state: 'detached' });
  conferir(await membro('Convidado Trocado'), 'apagou no Cancelar');
});

await caso('D10', '"Sim, excluir" apaga a pessoa e volta para a lista', async () => {
  await page.click('button:has-text("Excluir pessoa")');
  await page.locator('.balao button:has-text("Sim, excluir")').click();
  await page.waitForURL(/\/config\/pessoas$/, { timeout: 20000 });
  conferir(!(await membro('Convidado Trocado')), 'continua no banco');
  conferir(!(await texto(page, 'main')).includes('Convidado Trocado'), 'continua na lista');
});

await caso('D11', 'Pessoa excluída que já tinha login: ao abrir o app cai em "ainda não foi convidado" (sem erro)', async () => {
  // Cria, faz entrar e exclui uma pessoa descartável.
  await preencher({ nome: 'Descartável', email: 'descartavel.teste@beelo.test', papel: 'outro' });
  await botaoSalvar().click();
  await page.waitForURL(/aviso=convite/, { timeout: 20000 });
  const b = await abrir({ etiqueta: 'descartavel' });
  await entrarComoConvidado(b.page, 'descartavel.teste@beelo.test');
  conferir(/\/hoje/.test(b.page.url()), 'descartável não entrou: ' + b.page.url());
  const x = await membro('Descartável');
  await page.goto(`${APP}/config/pessoas/${x.id}`);
  await page.click('button:has-text("Excluir pessoa")');
  await page.locator('.balao button:has-text("Sim, excluir")').click();
  await page.waitForURL(/\/config\/pessoas$/, { timeout: 20000 });
  const r = await b.page.goto(`${APP}/hoje`);
  await b.page.waitForLoadState('networkidle').catch(() => {});
  const u = new URL(b.page.url()).pathname;
  conferir(u === '/sem-acesso', `foi para ${u} (status ${r.status()})`);
  await b.ctx.close();
  return u;
});

for (const k of Object.keys(telas)) await telas[k].ctx.close().catch(() => {});
await salvarEstado(ctx, 'pai');
await ctx.close();
await fechar();
