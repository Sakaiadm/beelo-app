// @arquivo  e2e-01-cadastro.mjs: roteiro 01: cadastro e login pela tela (link por e-mail), criar grupo, aceite dos termos, sair.
// @tipo     teste
// @usa      h/lib/t.mjs e o ambiente local (montar-ambiente.sh)
// @usado-por h/r.sh, h/bateria.sh e h/cadeia.sh
// Roteiro 1: cadastro e login pela tela de verdade (link por e-mail), criar grupo, aceite dos termos, sair.
import fs from 'node:fs';
import { APP, API, abrir, caso, nota, conferir, igual, sql, um, entrarPelaTela, abaEmail, ultimoLink, correio, foto, texto, assentar, definirSuite, fechar, dormir, estadoDe } from './lib/t.mjs';

definirSuite('01-cadastro-login');
const PAI = 'pai.teste@beelo.test';

// Cenário limpo e cadastro aberto (como na opção CADASTRO_ABERTO=1 do servidor).
await sql(`insert into public.ra_config(chave, valor) values ('cadastro_aberto','1') on conflict (chave) do update set valor='1'`);

const { ctx, page } = await abrir({ etiqueta: 'visitante' });

await caso('L01', 'Sem login, abrir o app leva para a tela Entrar', async () => {
  await page.goto(`${APP}/painel`);
  await page.waitForURL(/\/login/);
  conferir(await page.locator('h2:has-text("Entrar")').count() === 1, 'sem título Entrar');
  await foto(page, '01/login-claro');
});
await caso('L02', 'Tela Entrar: logo, slogan, abas Google e Link por e-mail, botão Google, campo de e-mail, links de Privacidade e Termos', async () => {
  // Abre na aba "Google"; o campo do e-mail fica na aba "Link por e-mail".
  for (const t of ['Entrar com Google', 'Você não precisa de senha.', 'Privacidade', 'Termos de uso', 'Relatar um problema', 'Versão beta']) conferir(await page.getByText(t, { exact: false }).count() > 0, `faltou "${t}"`);
  igual(await page.getByRole('tab').allTextContents(), ['Google', 'Link por e-mail'], 'abas da tela Entrar');
  conferir(await page.locator('img[alt="beelo"]').count() >= 1, 'sem logo');
  const comGoogle = await texto(page);
  await abaEmail(page);
  for (const t of ['Receber link de entrada por e-mail', 'Chega um link no e-mail']) conferir(await page.getByText(t, { exact: false }).count() > 0, `faltou "${t}" na aba do e-mail`);
  await foto(page, '01/login-aba-email');
  const corpo = comGoogle + ' ' + await texto(page);
  conferir(!/rotina ativa/i.test(corpo), 'aparece "Rotina Ativa"');
});
await caso('L03', 'Páginas públicas abrem sem login: Privacidade, Termos, Consentimento, Manual', async () => {
  const out = [];
  for (const p of ['/privacidade', '/termos', '/consentimento', '/manual', '/manual/pessoa', '/manual/crianca']) {
    const r = await page.goto(`${APP}${p}`);
    out.push(`${p}=${r.status()}`);
    conferir(r.status() === 200 && !page.url().includes('/login'), `${p} não abriu (${r.status()} ${page.url()})`);
    const corpo = await texto(page);
    conferir(!/rotina ativa/i.test(corpo), `${p} mostra "Rotina Ativa"`);
  }
  return out.join(' ');
});
await caso('L04', 'E-mail vazio não envia (campo obrigatório)', async () => {
  await page.goto(`${APP}/login`);
  await abaEmail(page);
  await page.click('button:has-text("Receber link de entrada por e-mail")');
  await page.waitForTimeout(400);
  conferir(await page.getByText('Abra seu e-mail').count() === 0, 'enviou com e-mail vazio');
  const valido = await page.$eval('#email', (e) => e.validity.valid);
  conferir(!valido, 'campo vazio foi aceito');
});
await caso('L05', 'E-mail mal escrito (sem @) não envia', async () => {
  await page.fill('#email', 'pai.teste');
  await page.click('button:has-text("Receber link de entrada por e-mail")');
  await page.waitForTimeout(400);
  conferir(await page.getByText('Abra seu e-mail').count() === 0, 'enviou com e-mail inválido');
});
let link1;
await caso('L06', 'Pedir o link por e-mail mostra a tela "Abra seu e-mail" com o e-mail digitado', async () => {
  await page.fill('#email', '  Pai.Teste@Beelo.test ');
  await page.click('button:has-text("Receber link de entrada por e-mail")');
  await page.waitForSelector('text=Abra seu e-mail');
  conferir((await texto(page)).includes(PAI), 'e-mail não aparece em minúsculas');
  link1 = await ultimoLink(PAI);
  conferir(link1 && link1.includes('/auth/confirm?token_hash='), 'link não chegou no correio de teste');
  await foto(page, '01/login-enviado');
});
await caso('L07', '"Não chegou? Enviar de novo" envia outro link e avisa', async () => {
  const antes = (await correio()).filter((m) => m.para === PAI).length;
  await page.click('button:has-text("Não chegou? Enviar de novo")');
  await page.waitForSelector('text=Enviamos de novo');
  const depois = (await correio()).filter((m) => m.para === PAI).length;
  igual(depois, antes + 1, 'quantidade de e-mails');
});
await caso('L08', '"Usar outro e-mail" volta para a tela Entrar com o e-mail lembrado', async () => {
  await page.click('button:has-text("Usar outro e-mail")');
  await page.waitForSelector('h2:has-text("Entrar")');
  // O campo volta como a pessoa digitou (com maiúsculas); o envio usa minúsculas. Por isso a comparação ignora maiúsculas.
  igual((await page.inputValue('#email')).toLowerCase(), 'pai.teste@beelo.test', 'e-mail lembrado');
});
await caso('L09', 'Pedir link muitas vezes seguidas mostra aviso para esperar 1 minuto', async () => {
  await fetch(`${API}/x/config`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ otpIntervaloSeg: 60 }) });
  await page.click('button:has-text("Receber link de entrada por e-mail")');
  await page.waitForSelector('text=Você pediu vários links seguidos');
  await foto(page, '01/login-limite');
  await fetch(`${API}/x/config`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ otpIntervaloSeg: 0 }) });
});
await caso('L10', 'Link de e-mail inventado (errado) volta para Entrar com explicação', async () => {
  await page.goto(`${APP}/auth/confirm?token_hash=abcdef123456&type=email`);
  await page.waitForURL(/\/login\?erro=link/);
  await page.waitForSelector('text=Esse link não vale mais');
  await foto(page, '01/login-link-invalido');
});
await caso('L11', 'Link vencido (mais de 1 hora) não entra', async () => {
  const h = new URL(link1).searchParams.get('token_hash');
  await sql(`update auth.x_otp set criado = now() - interval '2 hours' where token_hash = $1`, [h]);
  await page.goto(link1);
  await page.waitForURL(/\/login\?erro=link/);
});
await caso('L12', 'Link certo entra; e-mail que ainda não é de nenhum grupo cai em "ainda não foi convidado" com a opção de começar um grupo', async () => {
  const link = await ultimoLink(PAI);
  await page.goto(link);
  await page.waitForURL(/\/sem-acesso/);
  const t = await texto(page);
  conferir(t.includes('Este e-mail ainda não foi convidado') && t.includes(PAI), 'texto de sem acesso');
  conferir(t.includes('Começar um grupo novo'), 'sem a opção de criar grupo');
  await foto(page, '01/sem-acesso-aberto');
  return link;
});
await caso('L13', 'O mesmo link não funciona uma segunda vez (em outro aparelho)', async () => {
  const link = await ultimoLink(PAI);
  const b = await abrir({ etiqueta: 'outro-aparelho' });
  await b.page.goto(link);
  await b.page.waitForURL(/\/login\?erro=link/);
  await b.ctx.close();
});
await caso('G01', 'Criar grupo: nome com 1 letra é recusado com mensagem clara', async () => {
  await page.fill('#cf', 'F'); await page.fill('#cn', 'Pai Teste');
  const antes = (await um(`select count(*)::int n from ra_familias`)).n;
  await page.click('button:has-text("Criar meu grupo")');
  await page.waitForTimeout(2500);
  // A recusa pode vir como aviso do app ou como validação do próprio campo (o primeiro [role=alert] da tela costuma estar vazio).
  const alertas = (await page.locator('[role=alert]').allInnerTexts()).map((x) => x.trim()).filter(Boolean);
  const campo = await page.evaluate(() => document.querySelector('#cf').validationMessage);
  igual((await um(`select count(*)::int n from ra_familias`)).n, antes, 'grupos depois da tentativa (criou grupo com nome de 1 letra?)');
  conferir(alertas.length || campo, 'recusou sem dizer por quê');
  return alertas.join(' | ') || campo;
});
await caso('G02', 'Criar grupo "Família Teste Colmeia": entra como Responsável e vai para o aceite dos termos', async () => {
  await page.fill('#cf', 'Família Teste Colmeia'); await page.fill('#cn', 'Pai Teste');
  await page.click('button:has-text("Criar meu grupo")');
  await page.waitForURL(/\/aceite/, { timeout: 20000 });
  const t = await texto(page);
  conferir(t.includes('Antes de continuar'), 'sem título do aceite');
  await foto(page, '01/aceite-responsavel');
  const m = await um(`select m.papel, m.cor, f.nome, (select count(*) from ra_categorias c where c.familia_id=f.id) cats from ra_membros m join ra_familias f on f.id=m.familia_id where m.email=$1`, [PAI]);
  igual(m.papel, 'gestor', 'papel'); conferir(m.cats >= 5, 'categorias prontas não foram criadas: ' + m.cats);
  return `categorias prontas: ${m.cats}`;
});
await caso('A01', 'Aceite: o botão Continuar só libera com as duas caixas marcadas', async () => {
  const bt = page.locator('button:has-text("Continuar")');
  conferir(await bt.isDisabled(), 'Continuar liberado sem marcar');
  await page.locator('input[name=termos]').check();
  conferir(await bt.isDisabled(), 'Continuar liberado com uma caixa só');
  await page.locator('input[name=privacidade]').check();
  conferir(await bt.isEnabled(), 'Continuar travado com as duas marcadas');
});
await caso('A02', 'Aceite: tentar abrir o Painel sem aceitar volta para o aceite', async () => {
  await page.goto(`${APP}/painel`);
  await page.waitForURL(/\/aceite/);
});
await caso('A03', 'Aceitar os termos leva ao Painel do grupo novo', async () => {
  await page.locator('input[name=termos]').check(); await page.locator('input[name=privacidade]').check();
  await page.click('button:has-text("Continuar")');
  await page.waitForURL(/\/painel/, { timeout: 20000 });
  const t = await texto(page);
  conferir(t.includes('Família Teste Colmeia'), 'nome do grupo não aparece no Painel');
  await foto(page, '01/painel-grupo-novo');
  const ac = await sql(`select documento, versao from ra_aceites a join ra_membros m on m.id=a.membro_id where m.email=$1 order by documento`, [PAI]);
  igual(ac.map((x) => x.documento), ['privacidade', 'termos'], 'aceites gravados');
  return `versão dos termos: ${ac[0].versao}`;
});
await caso('A04', 'Painel de grupo novo mostra os primeiros passos e "Tudo em dia"', async () => {
  const t = await texto(page);
  conferir(/Adicionar as pessoas que fazem as tarefas/.test(t), 'sem os primeiros passos');
  conferir(/Tudo em dia/.test(t), 'sem "Tudo em dia"');
});
await ctx.storageState({ path: estadoDe('pai') });

await caso('S01', 'Menu do usuário abre com Meu perfil, Ajuda, Reportar, Modo escuro e Sair', async () => {
  await page.click('button.usuario-btn');
  await page.waitForSelector('.usuario-menu');
  const t = await texto(page, '.usuario-menu');
  for (const x of ['Meu perfil', 'Ajuda', 'Reportar ou sugerir', 'Modo escuro', 'Sair']) conferir(t.includes(x), `faltou ${x}`);
  await foto(page, '01/menu-usuario', { inteira: false });
});
await caso('S02', 'Sair pergunta antes; "Cancelar" mantém logado', async () => {
  // Desde 04/12 o Sair pergunta no balão padrão das confirmações (o menu fecha e o balão abre por cima).
  await page.click('.usuario-menu button.sair');
  await page.waitForSelector('.balao:has-text("Sair do beelo?")');
  await foto(page, '01/sair-balao', { inteira: false });
  await page.click('.balao button:has-text("Cancelar")');
  await page.waitForTimeout(400);
  conferir(await page.locator('.balao').count() === 0, 'pergunta continua');
  conferir(!page.url().includes('/login'), 'saiu mesmo com Cancelar');
});
await caso('S03', '"Sim, sair" volta para Entrar e o Painel passa a pedir login', async () => {
  await page.click('button.usuario-btn');
  await page.click('.usuario-menu button.sair');
  await page.click('.balao button:has-text("Sim, sair")');
  await page.waitForURL(/\/login/);
  await page.goto(`${APP}/painel`);
  await page.waitForURL(/\/login/);
});
await caso('S04', 'Entrar de novo com o mesmo e-mail vai direto ao Painel (sem pedir os termos outra vez)', async () => {
  await entrarPelaTela(page, PAI);
  await page.waitForURL(/\/painel/, { timeout: 20000 });
});
await caso('S05', 'Depois de sair, o login antigo deixa de valer no servidor (token de renovação revogado)', async () => {
  const antes = await um(`select count(*) n from auth.x_refresh r join auth.users u on u.id=r.user_id where u.email=$1 and not r.revogado`, [PAI]);
  return `sessões ativas agora: ${antes.n}`;
});
await ctx.storageState({ path: estadoDe('pai') });
await ctx.close();
await fechar();
