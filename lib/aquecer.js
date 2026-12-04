// @arquivo  aquecer.js: (desligado por padrão desde 04/12) mantinha o banco "acordado" com 5 consultas leves a cada 10 minutos.
// @tipo     aviso
// @cuidado  sem login, então nenhum dado de ninguém é lido. Ligado por instrumentation.js.
// Mantém o banco "acordado" para quem abre o app.
// Medido nos registros do Supabase (19 e 20/11): depois de uns 50 minutos sem ninguém usar o app,
// as primeiras consultas que chegam juntas (o topo de toda tela faz 5 ao mesmo tempo) demoravam
// de 5 a 10 segundos; as seguintes, 0,1 a 0,3 s. Aqui, a cada 10 minutos (o banco só esfriava depois de uns 50), o servidor do app faz
// 5 consultas leves ao mesmo tempo (sem login, então o banco não devolve dados de ninguém),
// para as conexões do banco não esfriarem.
const TABELAS = ['ra_membros', 'ra_familias', 'ra_ocorrencias', 'ra_notificacoes', 'ra_tarefas'];
let ligado = false;

export async function aquecerUmaVez(url, chave) {
  await Promise.all(TABELAS.map((t) =>
    fetch(`${url}/rest/v1/${t}?select=id&limit=1`, { headers: { apikey: chave } }).then((r) => r.arrayBuffer()).catch(() => {})));
}

export function iniciarAquecimento(env = process.env) {
  const url = env.NEXT_PUBLIC_SUPABASE_URL, chave = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  // @decisao 04/12 (desempenho): DESLIGADO por padrão. Os registros do Supabase mostraram que não adiantava:
  // as conexões do banco "esfriam" depois de 30 segundos paradas (não 50 minutos), então um toque a cada 10 minutos
  // não mantinha nada aquecido; e as 5 consultas eram recusadas (sem login), enchendo o registro de erros do banco.
  // O que resolveu foi pedir menos coisas por tela (lib/sessao.js e lib/dados.js). Para religar: AQUECER_BANCO=1 no .env.
  if (ligado || !url || !chave || env.AQUECER_BANCO !== '1') return false;
  ligado = true;
  setInterval(() => aquecerUmaVez(url, chave), 10 * 60 * 1000).unref?.();
  return true;
}
