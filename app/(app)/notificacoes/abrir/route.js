// @arquivo  route.js: rota que marca um aviso como lido e abre o link dele.
// @tipo     tela
// @usa      banco ra_notificacoes, lib/supabase/server, lib/origem, lib/sessao
// @usado-por Next.js (rota /notificacoes/abrir)
import { NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabase/server';
import { origem } from '@/lib/origem';
import { esquecerSessoes } from '@/lib/sessao';

// @regra T30 (testes de 03/12): o aviso só abre endereço de DENTRO do app. O link é montado em cima do endereço do próprio app e,
// se o resultado cair em outro site (ex.: "//site", "/\\site"), é descartado e a pessoa vai para o início.
function destinoInterno(link, base) {
  if (typeof link !== 'string' || !link.startsWith('/')) return null;
  try {
    const u = new URL(link, base);
    return u.origin === new URL(base).origin ? u.pathname + u.search + u.hash : null;
  } catch { return null; }
}

// Abre a notificação: marca como lida e leva para o assunto.
export async function GET(request) {
  const id = new URL(request.url).searchParams.get('id') || '';
  const base = origem(request);
  let destino = '/';
  if (/^[0-9a-f-]{36}$/i.test(id)) {
    const supabase = await supabaseServer();
    const { data } = await supabase.from('ra_notificacoes').select('link').eq('id', id).maybeSingle();
    destino = destinoInterno(data?.link, base) || '/';
    // U40: pedido ainda sem resposta abre o Painel já no cartão dele, destacado.
    const foco = new URL(request.url).searchParams.get('foco') || '';
    if (/^[ajp]-[0-9a-f-]{36}$/i.test(foco)) destino = `/painel#${foco}`;
    await supabase.from('ra_notificacoes').update({ lida: true }).eq('id', id);
    esquecerSessoes();
  }
  return NextResponse.redirect(new URL(destino, base));
}
