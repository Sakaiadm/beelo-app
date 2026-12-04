// @arquivo  e2e-03-grupos.mjs: roteiro 03: grupos e administrador geral.
// @tipo     teste
// @usa      h/lib/t.mjs e o ambiente local (montar-ambiente.sh)
// @usado-por h/r.sh, h/bateria.sh e h/cadeia.sh
// Roteiro 3: grupos e administrador geral: Meu grupo, trocar responsável, áreas só do administrador,
// criar grupo pelo administrador, desativar/reativar grupo, seletor de layout, apagar grupo.
import { APP, abrir, caso, nota, conferir, igual, sql, um, ultimoLink, foto, texto, definirSuite, fechar, dormir,
  emailsPara, erroForm, okForm, chave, simDoBalao, salvarEstado, estadoDe, entrarPelaTela, W, H, emailsEnviados } from './lib/t.mjs';
import { execSync } from 'node:child_process';
import fs from 'node:fs';

definirSuite('03-grupos');
const FAM = 'Família Teste Colmeia';
const fam = await um(`select id from ra_familias where nome=$1`, [FAM]);
const outra = await um(`select id from ra_familias where nome='Nossa família'`);

const { ctx, page } = await abrir({ estado: estadoDe('pai'), etiqueta: 'pai' });

await caso('G10', 'Meu grupo: mostra nome, responsável e o resumo de pessoas', async () => {
  await page.goto(`${APP}/config/familias/${fam.id}`);
  const t = await texto(page, 'main');
  conferir(t.includes(FAM) && t.includes('Responsável') && t.includes('Pai Teste'), 'cabeçalho: ' + t.slice(0, 200));
  conferir(/2 responsáveis · 4 pessoas · 5 já entraram/.test(t), 'resumo: ' + t.slice(0, 300));
  conferir(!t.includes('Grupo ativo'), 'Responsável comum vê a chave "Grupo ativo"');
  await foto(page, '03/meu-grupo');
});

await caso('G11', 'Meu grupo: editar o nome salva ("Salvo.") e aparece no Painel; depois volta ao nome antigo', async () => {
  await page.click('button.link-btn:has-text("Editar")');
  await page.fill('input[aria-label="Nome do grupo"]', 'Família Teste Colmeia 2');
  await page.click('.acoes button.btn.peq:has-text("Salvar")');
  igual(await okForm(page), 'Salvo.', 'confirmação');
  await page.goto(`${APP}/painel`);
  igual(await texto(page, 'h1.titulo'), 'Família Teste Colmeia 2', 'título do Painel');
  await page.goto(`${APP}/config/familias/${fam.id}`);
  await page.click('button.link-btn:has-text("Editar")');
  await page.fill('input[aria-label="Nome do grupo"]', FAM);
  await page.click('.acoes button.btn.peq:has-text("Salvar")');
  await okForm(page);
  igual((await um(`select nome from ra_familias where id=$1`, [fam.id])).nome, FAM, 'nome no banco');
});

await caso('G12', 'Meu grupo: nome vazio não salva', async () => {
  await page.goto(`${APP}/config/familias/${fam.id}`);
  await page.click('button.link-btn:has-text("Editar")');
  await page.fill('input[aria-label="Nome do grupo"]', '   ');
  conferir(await page.locator('.acoes button.btn.peq:has-text("Salvar")').isDisabled(), 'Salvar liberado com nome vazio');
});

await caso('G13', 'Trocar responsável: escolher a Mãe pergunta antes, e o grupo passa a mostrar a Mãe como "atual"', async () => {
  await page.goto(`${APP}/config/familias/${fam.id}`);
  await page.click('button.link-btn:has-text("Trocar")');
  const folha = page.locator('.folha[role=dialog]');
  await folha.waitFor();
  await foto(page, '03/trocar-responsavel', { inteira: false });
  await folha.locator('button.cartao-l', { hasText: 'Mãe Teste' }).click();
  // Desde 04/12 trocar o Responsável pergunta antes, no balão padrão ("Trocar o responsável?").
  await page.locator('.balao:has-text("Trocar o responsável?")').waitFor();
  await foto(page, '03/trocar-responsavel-balao', { inteira: false });
  conferir(await simDoBalao(page), 'sem o botão de confirmar no balão');
  // Entre pessoas que já estão no grupo não aparece mais o texto "Responsável trocado.": a marca "atual" muda de linha.
  await folha.locator('.cartao-l', { hasText: 'Mãe Teste' }).locator('.pilula:has-text("atual")').waitFor();
  const mae = await um(`select id from ra_membros where nome='Mãe Teste'`);
  igual((await um(`select responsavel_id from ra_familias where id=$1`, [fam.id])).responsavel_id, mae.id, 'responsável no banco');
  // volta para o Pai
  await page.goto(`${APP}/config/familias/${fam.id}`);
  await page.click('button.link-btn:has-text("Trocar")');
  await page.locator('.folha button.cartao-l', { hasText: 'Pai Teste' }).click();
  conferir(await simDoBalao(page, 4000), 'sem o botão de confirmar no balão (volta para o Pai)');
  await page.locator('.folha .cartao-l', { hasText: 'Pai Teste' }).locator('.pilula:has-text("atual")').waitFor();
  igual((await um(`select responsavel_id from ra_familias where id=$1`, [fam.id])).responsavel_id, (await um(`select id from ra_membros where nome='Pai Teste'`)).id, 'responsável de volta para o Pai no banco');
});

await caso('G14', 'Responsável comum não abre as áreas do administrador (Grupos, Novo grupo, Relatos, Contas) nem o grupo de outra família', async () => {
  const out = [];
  for (const rota of ['/config/familias', '/config/familias/nova', '/config/relatos', '/config/contas', '/admin']) {
    const r = await page.goto(`${APP}${rota}`);
    await page.waitForLoadState('networkidle').catch(() => {});
    const u = new URL(page.url()).pathname;
    conferir(u !== rota || r.status() === 404, `abriu ${rota}`);
    out.push(`${rota}→${u}(${r.status()})`);
  }
  const r = await page.goto(`${APP}/config/familias/${outra.id}`);
  await page.waitForLoadState('networkidle').catch(() => {});
  const tx = await texto(page);
  // @cuidado  O servidor pode responder 200 e mesmo assim mostrar a tela "Página não encontrada" (a resposta já tinha começado
  //           a sair quando a tela recusou). O que vale é o que a pessoa vê: a tela de não encontrada e nada do outro grupo.
  const naoAchou = (await page.title()).includes('não encontrada') || /não (foi )?encontrad/i.test(tx);
  conferir(r.status() === 404 || naoAchou, `grupo de outra família abriu (resposta ${r.status()}): "${tx.slice(0, 90)}"`);
  conferir(!tx.includes('Nossa família') && await page.locator('input[name=nome]').count() === 0, 'mostrou o nome ou o formulário do outro grupo');
  out.push(`outro grupo→${r.status()}${naoAchou ? ' (tela "não encontrada")' : ''}`);
  return out.join(' ');
});

await caso('G15', 'Cookie layout=atual não muda nada para quem não é administrador (continua no layout novo)', async () => {
  await ctx.addCookies([{ name: 'layout', value: 'atual', domain: 'localhost', path: '/' }]);
  await page.goto(`${APP}/agenda`);
  conferir(await page.locator('main.agenda-tela.agn').count() === 1, 'Agenda nova não apareceu');
  await ctx.clearCookies({ name: 'layout' });
});

// ───────── administrador geral ─────────
const ADM = 'admin.teste@beelo.test';
const a = await abrir({ etiqueta: 'admin' });
await caso('G20', 'Preparo: administrador de teste cria o próprio grupo (cadastro aberto) e é marcado como administrador geral', async () => {
  await entrarPelaTela(a.page, ADM);
  await a.page.waitForURL(/\/sem-acesso/, { timeout: 20000 });
  await a.page.fill('#cf', 'Equipe beelo Teste'); await a.page.fill('#cn', 'Admin Teste');
  await a.page.click('button:has-text("Criar meu grupo")');
  await a.page.waitForURL(/\/aceite/, { timeout: 20000 });
  for (const cx of await a.page.locator('form input[type=checkbox]').all()) await cx.check();
  await a.page.click('button:has-text("Continuar")');
  await a.page.waitForURL(/\/painel/, { timeout: 20000 });
  await sql(`insert into ra_superadmins(email) values ($1) on conflict do nothing`, [ADM]);
  await dormir(31000); // a sessão do servidor guarda 30 s quem é administrador
  await salvarEstado(a.ctx, 'admin');
});

await caso('G21', 'Administrador: Cadastros mostra Grupos, Relatos, Contas e as chaves (guia, desafios, layout)', async () => {
  await a.page.goto(`${APP}/config`);
  const t = await texto(a.page, 'main');
  for (const x of ['Grupos', 'só você vê', 'Relatos dos testadores', 'Contas para alternar', 'Desafios, Mural e Vitrine (beta)', 'Layout do app (teste)']) conferir(t.includes(x), `faltou "${x}": ${t.slice(0, 300)}`);
  await foto(a.page, '03/cadastros-admin');
});

await caso('G22', 'Administrador: lista de Grupos mostra todos os grupos, com quantas pessoas e quem é o responsável', async () => {
  await a.page.goto(`${APP}/config/familias`);
  const t = await texto(a.page, 'main');
  for (const x of [FAM, 'Nossa família', 'Equipe beelo Teste', 'sua']) conferir(t.includes(x), `faltou "${x}"`);
  await foto(a.page, '03/grupos-lista');
  return t.slice(0, 200);
});

await caso('G23', 'Novo grupo: botão travado até preencher nome do grupo, nome e e-mail certo do responsável', async () => {
  await a.page.goto(`${APP}/config/familias/nova`);
  const bt = a.page.locator('button:has-text("Criar grupo")');
  conferir(await bt.isDisabled(), 'liberado vazio');
  await a.page.fill('#nf-f', 'Família Vizinha'); await a.page.fill('#nf-n', 'Vizinho Teste'); await a.page.fill('#nf-e', 'vizinho.teste@');
  conferir(await bt.isDisabled(), 'liberado com e-mail errado');
  await a.page.fill('#nf-e', 'vizinho.teste@beelo.test');
  conferir(await bt.isEnabled(), 'travado com tudo certo');
  await foto(a.page, '03/grupo-novo');
});

let viz;
await caso('G24', 'Novo grupo: cria "Família Vizinha", volta para a lista de grupos e avisa que o convite foi enviado', async () => {
  await a.page.click('button:has-text("Criar grupo")');
  await a.page.waitForURL(/\/config\/familias\?aviso=convite$/, { timeout: 20000 });
  const tl = await texto(a.page, 'main');
  conferir(tl.includes('Família Vizinha'), 'não aparece na lista');
  conferir(tl.includes('Grupo criado. Convite enviado por e-mail ao responsável.'), 'sem o aviso de convite enviado: ' + tl.slice(0, 200));
  await foto(a.page, '03/grupo-criado-convite-enviado');
  viz = await um(`select f.id, m.nome, m.email, m.papel, m.convidado_em, (select count(*)::int from ra_categorias c where c.familia_id=f.id) cats from ra_familias f join ra_membros m on m.familia_id=f.id where f.nome='Família Vizinha'`);
  igual([viz.nome, viz.email, viz.papel], ['Vizinho Teste', 'vizinho.teste@beelo.test', 'gestor'], 'responsável criado');
  conferir(viz.cats >= 5, 'grupo novo sem as categorias prontas: ' + viz.cats);
  return `categorias: ${viz.cats}`;
});

await caso('G25', 'Novo grupo: o responsável recebe um e-mail de convite para entrar', async () => {
  const es = emailsPara('vizinho.teste@beelo.test');
  conferir(es.length === 1, 'Esperava 1 e-mail de convite para o responsável do grupo novo, vieram ' + es.length);
  const e = es[0];
  conferir(e.texto.includes('Admin Teste convidou você para o grupo Família Vizinha'), 'convite sem quem convidou ou sem o nome do grupo: ' + e.texto.slice(0, 300));
  conferir(/login\?email=vizinho\.teste/.test(e.texto), 'convite sem o link de entrar com o e-mail da pessoa: ' + e.texto.slice(0, 400));
  conferir(!/rotina ativa/i.test(e.assunto + e.texto + e.html), 'convite fala em "Rotina Ativa"');
  return `${e.assunto} :: ${e.texto.replace(/\s+/g, ' ').slice(0, 200)}`;
});

await caso('G25b', 'Página do grupo (administrador): o responsável que ainda não entrou tem o botão "Enviar convite", que manda outro e-mail', async () => {
  await a.page.goto(`${APP}/config/familias/${viz.id}`);
  const bt = a.page.locator('.cartao-l button:has-text("Enviar convite")');
  igual(await bt.count(), 1, 'botões "Enviar convite"');
  const antes = emailsPara('vizinho.teste@beelo.test').length;
  await bt.click();
  const m = await okForm(a.page);
  await foto(a.page, '03/grupo-enviar-convite');
  igual(emailsPara('vizinho.teste@beelo.test').length, antes + 1, 'e-mails depois do botão');
  return m;
});

await caso('G25c', 'Página do MEU grupo e grupo de quem já entrou: sem botão "Enviar convite"', async () => {
  await a.page.goto(`${APP}/config/familias/${fam.id}`);
  igual(await a.page.locator('button:has-text("Enviar convite")').count(), 0, 'botão no grupo em que todos os responsáveis já entraram');
  await page.goto(`${APP}/config/familias/${fam.id}`);
  igual(await page.locator('button:has-text("Enviar convite")').count(), 0, 'botão para o Responsável comum');
});

await caso('G25d', 'Responsável comum não consegue mandar convite para o grupo de outra família (forjando o formulário)', async () => {
  // O Pai (Responsável comum) pega um formulário de e-mail que ele tem (o da Mãe), troca a pessoa e acrescenta o grupo do vizinho:
  // tem de ser recusado e nenhum e-mail pode sair.
  const mae = await um(`select id from ra_membros where email='mae.teste@beelo.test'`);
  const alvo = await um(`select id from ra_membros where email='vizinho.teste@beelo.test'`);
  await page.goto(`${APP}/config/pessoas/${mae.id}`);
  const f = page.locator('form:has(button:has-text("Enviar e-mail de acesso"))').first();
  await f.waitFor();
  const antes = emailsEnviados().length;
  await f.evaluate((el, d) => {
    el.querySelector('input[name=id]').value = d.id;
    const h = document.createElement('input'); h.type = 'hidden'; h.name = 'familia'; h.value = d.fam; el.appendChild(h);
  }, { id: alvo.id, fam: viz.id });
  await f.locator('button').click();
  const m = await erroForm(page);
  igual(emailsEnviados().length, antes, 'e-mails depois da tentativa');
  return m;
});

await caso('G25e', 'Se o e-mail não sai, o grupo fica criado e a tela avisa; depois o botão "Enviar convite" resolve', async () => {
  const guardado = fs.readFileSync('/tmp/emails-teste.json', 'utf8');   // o correio falso zera a lista ao ligar: guarda e devolve
  execSync(`bash ${H}/srv.sh smtp stop`, { stdio: 'ignore' });
  let sc;
  try {
    await a.page.goto(`${APP}/config/familias/nova`);
    await a.page.fill('#nf-f', 'Família Sem Correio'); await a.page.fill('#nf-n', 'Fulana Sem Correio'); await a.page.fill('#nf-e', 'semcorreio.teste@beelo.test');
    await a.page.click('button:has-text("Criar grupo")');
    await a.page.waitForURL(/\/config\/familias\?aviso=semconvite$/, { timeout: 20000 });
    const tl = await texto(a.page, 'main');
    await foto(a.page, '03/grupo-criado-sem-convite');
    conferir(tl.includes('Família Sem Correio'), 'grupo não aparece na lista');
    conferir(tl.includes('Grupo criado, mas o convite não saiu. Abra o grupo e toque em Enviar convite.'), 'sem o aviso: ' + tl.slice(0, 200));
    sc = await um(`select id from ra_familias where nome='Família Sem Correio'`);
    conferir(!!sc, 'grupo não foi criado');
    igual(emailsPara('semcorreio.teste@beelo.test').length, 0, 'e-mails com o correio parado');
  } finally {
    execSync(`bash ${H}/srv.sh smtp start`, { stdio: 'ignore' });
    await dormir(1500);
    fs.writeFileSync('/tmp/emails-teste.json', guardado);
  }
  await a.page.goto(`${APP}/config/familias/${sc.id}`);
  await a.page.locator('.cartao-l button:has-text("Enviar convite")').click();
  const m = await okForm(a.page);
  igual(emailsPara('semcorreio.teste@beelo.test').length, 1, 'e-mails depois do botão');
  await sql(`delete from ra_familias where id=$1`, [sc.id]);   // some da cópia local para não mexer nos casos seguintes
  return m;
});

await caso('G26', 'Novo grupo com e-mail que já está em outro grupo é recusado com explicação', async () => {
  await a.page.goto(`${APP}/config/familias/nova`);
  await a.page.fill('#nf-f', 'Grupo Repetido'); await a.page.fill('#nf-n', 'Pai Teste'); await a.page.fill('#nf-e', 'pai.teste@beelo.test');
  await a.page.click('button:has-text("Criar grupo")');
  const m = await erroForm(a.page);
  conferir(!(await um(`select 1 from ra_familias where nome='Grupo Repetido'`)), 'criou o grupo mesmo assim');
  return m;
});

await caso('G27', 'Administrador abre o grupo de outra família: vê as pessoas, mas sem link para editar cada uma', async () => {
  await a.page.goto(`${APP}/config/familias/${fam.id}`);
  const t = await texto(a.page, 'main');
  conferir(t.includes(FAM) && t.includes('Pai Teste') && t.includes('Grupo ativo'), 'página do grupo: ' + t.slice(0, 200));
  igual(await a.page.locator('a.cartao-l[href^="/config/pessoas/"]').count(), 0, 'links de pessoas de outro grupo');
  await foto(a.page, '03/grupo-de-outra-familia');
});

const v = await abrir({ etiqueta: 'vizinho' });
await caso('G28', 'Responsável do grupo novo entra só com o e-mail (sem convite), aceita os termos e vê o Painel do grupo dele', async () => {
  await entrarPelaTela(v.page, 'vizinho.teste@beelo.test');
  await v.page.waitForURL(/\/aceite/, { timeout: 20000 });
  for (const cx of await v.page.locator('form input[type=checkbox]').all()) await cx.check();
  await v.page.click('button:has-text("Continuar")');
  await v.page.waitForURL(/\/painel/, { timeout: 20000 });
  igual(await texto(v.page, 'h1.titulo'), 'Família Vizinha', 'título');
  await salvarEstado(v.ctx, 'vizinho');
});

await caso('G28b', 'Depois que o responsável entrou, o botão "Enviar convite" some da página do grupo', async () => {
  await a.page.goto(`${APP}/config/familias/${viz.id}`);
  igual(await a.page.locator('button:has-text("Enviar convite")').count(), 0, 'botões "Enviar convite"');
});

await caso('G29', 'Desativar grupo pede confirmação; depois de desativado a lista mostra "desativado"', async () => {
  await a.page.goto(`${APP}/config/familias/${viz.id}`);
  await a.page.click('[role=switch][aria-label="Grupo ativo"]');
  const b = a.page.locator('.balao[role=alertdialog]');
  await b.waitFor();
  conferir((await b.innerText()).includes('Desativar grupo?'), 'sem confirmação');
  await foto(a.page, '03/desativar-grupo-balao', { inteira: false });
  await b.locator('button:has-text("Sim, desativar")').click();
  await a.page.waitForFunction(() => document.querySelector('[role=switch][aria-label="Grupo ativo"]')?.getAttribute('aria-checked') === 'false', null, { timeout: 15000 });
  igual((await um(`select ativa from ra_familias where id=$1`, [viz.id])).ativa, false, 'ativa no banco');
  await a.page.goto(`${APP}/config/familias`);
  conferir((await texto(a.page, 'a.cartao-l.apagado')).includes('desativado'), 'lista sem a marca');
});

await caso('G30', 'Grupo desativado: o responsável dele não entra mais no app e recebe um aviso claro', async () => {
  await dormir(1000);
  await v.page.goto(`${APP}/agenda`);
  await v.page.waitForLoadState('networkidle').catch(() => {});
  const u = new URL(v.page.url()).pathname;
  const t = await texto(v.page);
  await foto(v.page, '03/grupo-desativado-o-que-ve');
  conferir(u !== '/agenda', `Com o grupo desativado, a pessoa continua abrindo o app (ficou em ${u}), tudo vazio: "${t.slice(0, 140)}". Os dados ficam protegidos, mas falta o aviso.`);
  return `foi para ${u}: ${t.slice(0, 160)}`;
});

await caso('G31', 'Reativar o grupo devolve o acesso', async () => {
  await a.page.goto(`${APP}/config/familias/${viz.id}`);
  await a.page.click('[role=switch][aria-label="Grupo ativo"]');
  await a.page.waitForFunction(() => document.querySelector('[role=switch][aria-label="Grupo ativo"]')?.getAttribute('aria-checked') === 'true', null, { timeout: 15000 });
  await v.page.goto(`${APP}/painel`);
  await v.page.waitForLoadState('networkidle').catch(() => {});
  igual(await texto(v.page, 'h1.titulo'), 'Família Vizinha', 'Painel depois de reativar');
});

await caso('G32', 'Seletor de layout (só administrador): "Atual" troca o Painel e a Agenda para o layout antigo; "Novo" volta', async () => {
  await a.page.goto(`${APP}/config`);
  await a.page.click('[role=group][aria-label="Layout do app"] button:has-text("Atual")');
  await a.page.waitForTimeout(800);
  await a.page.goto(`${APP}/agenda`);
  const antigo = await a.page.locator('main.agenda-tela.agn').count() === 0;
  await foto(a.page, '03/agenda-layout-atual');
  await a.page.goto(`${APP}/painel`);
  await foto(a.page, '03/painel-layout-atual');
  await a.page.goto(`${APP}/config`);
  await a.page.click('[role=group][aria-label="Layout do app"] button:has-text("Novo")');
  await a.page.waitForTimeout(800);
  await a.page.goto(`${APP}/agenda`);
  const novo = await a.page.locator('main.agenda-tela.agn').count() === 1;
  conferir(antigo && novo, `atual=${antigo} novo=${novo}`);
});

await caso('G33', 'Relatos dos testadores: a tela abre com as abas Novos, Vistos e Resolvidos', async () => {
  await a.page.goto(`${APP}/config/relatos`);
  const t = await texto(a.page, 'main');
  conferir(/Novos · \d+/.test(t) && /Vistos · \d+/.test(t) && /Resolvidos · \d+/.test(t), 'abas: ' + t.slice(0, 200));
  await foto(a.page, '03/relatos-vazio');
});

// ───────── apagar grupo ─────────
const d = await abrir({ etiqueta: 'descartavel' });
await caso('G40', 'Apagar o grupo (Meu perfil): só libera digitando o nome exato; apaga tudo, sai e volta para Entrar', async () => {
  await entrarPelaTela(d.page, 'apagar.teste@beelo.test');
  await d.page.waitForURL(/\/sem-acesso/, { timeout: 20000 });
  await d.page.fill('#cf', 'Grupo Para Apagar'); await d.page.fill('#cn', 'Fulano Apagar');
  await d.page.click('button:has-text("Criar meu grupo")');
  await d.page.waitForURL(/\/aceite/, { timeout: 20000 });
  for (const cx of await d.page.locator('form input[type=checkbox]').all()) await cx.check();
  await d.page.click('button:has-text("Continuar")');
  await d.page.waitForURL(/\/painel/, { timeout: 20000 });
  await d.page.goto(`${APP}/perfil`);
  await d.page.click('button:has-text("Apagar o grupo")');
  await foto(d.page, '03/apagar-grupo');
  const bt = d.page.locator('button:has-text("Apagar para sempre")');
  conferir(await bt.isDisabled(), 'liberado sem digitar');
  await d.page.fill('#ag-nome', 'Grupo Para Apaga');
  conferir(await bt.isDisabled(), 'liberado com nome errado');
  await d.page.fill('#ag-nome', 'grupo para apagar');
  conferir(await bt.isEnabled(), 'travado com o nome certo');
  await bt.click();
  await d.page.waitForURL(/\/login/, { timeout: 20000 });
  const t = await texto(d.page);
  await foto(d.page, '03/login-depois-de-apagar');
  conferir(!(await um(`select 1 from ra_familias where nome='Grupo Para Apagar'`)), 'grupo continua no banco');
  conferir(!(await um(`select 1 from ra_membros where email='apagar.teste@beelo.test'`)), 'pessoa continua no banco');
  return t.slice(0, 160);
});

await caso('G41', 'Depois de apagar o grupo, a tela Entrar confirma que o grupo foi apagado', async () => {
  const t = await texto(d.page);
  conferir(/apagad/i.test(t), 'A tela Entrar (login?apagado=1) não diz nada sobre o grupo apagado: ' + t.slice(0, 200));
});

await a.ctx.close(); await v.ctx.close(); await d.ctx.close(); await ctx.close();
await fechar();
