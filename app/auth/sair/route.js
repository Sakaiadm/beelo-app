// @arquivo  route.js: rota que encerra a sessão e volta para o login.
// @tipo     tela
// @usa      lib/supabase/server, lib/origem, rpc ra_push_cancelar, rpc ra_push_conferir
// @usado-por Next.js (rota /auth/sair); formulários em components/MenuUsuario.js, app/sem-acesso/page.js e app/aceite/page.js
import { NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabase/server';
import { origem } from '@/lib/origem';

export async function POST(request) {
  const supabase = await supabaseServer();
  const fd = await request.formData().catch(() => null);
  // @regra T7 (testes de 03/12): quem sai deixa de receber os avisos neste aparelho. O menu manda o endereço de avisos do
  // aparelho no campo "aparelho" e ele sai do cadastro ANTES de a sessão acabar (depois não dá mais para saber quem era).
  // @cuidado se falhar (sem o SQL 0045, sem o campo), o Sair segue normal: quem entrar depois confere o aparelho de novo.
  const aparelho = String(fd?.get('aparelho') || '');
  if (/^https:\/\//.test(aparelho) && aparelho.length < 2000) {
    try {
      await supabase.rpc('ra_push_cancelar', { p_endpoint: aparelho });               // o meu cadastro neste aparelho
      await supabase.rpc('ra_push_conferir', { p_endpoint: aparelho, p_tirar: true }); // e o de outra conta que tenha ficado nele
    } catch {}
  }
  await supabase.auth.signOut();
  // "Entrar com o e-mail do convite": volta ao login já com o e-mail certo preenchido.
  const email = String(fd?.get('email') || '').trim().toLowerCase();
  const destino = new URL('/login', origem(request));
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 120) { destino.searchParams.set('email', email); destino.searchParams.set('convite', '1'); }
  const r = NextResponse.redirect(destino, { status: 303 });
  r.cookies.delete('inicio');
  r.cookies.delete('ra_u');
  return r;
}
